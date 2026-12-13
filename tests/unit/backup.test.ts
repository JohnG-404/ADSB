import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildUsherUrl, clearBackupCache, findCleanPlaylist, prepareBackups } from '../../src/twitch/worker/backup';

const fixture = (name: string) => readFileSync(resolve(__dirname, '../fixtures/playlists', name), 'utf8');

const MASTER = 'https://usher.ttvnw.net/api/channel/hls/canal.m3u8?allow_source=true&sig=old&token=old';

/**
 * fetch falso:
 *  - embed: playlist com anúncio;
 *  - popout: limpa, mas só até 480p (como acontece com alguns tipos de player);
 *  - site: limpa e com todas as qualidades.
 */
function fakeTwitch(calls: string[]) {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input.toString();
    calls.push(url);
    if (url === 'https://gql.twitch.tv/gql') {
      const body = JSON.parse(String(init?.body)) as { variables: { playerType: string } };
      const t = body.variables.playerType;
      return Response.json({ data: { streamPlaybackAccessToken: { value: `tok-${t}`, signature: `sig-${t}` } } });
    }
    if (url.startsWith('https://usher.ttvnw.net/')) {
      const type = new URL(url).searchParams.get('token')!.slice(4);
      let master = fixture('master.m3u8').replaceAll('/v1/playlist/', `/v1/playlist/${type}/`);
      if (type === 'popout') master = master.split('\n').filter((l, i, all) => !/720p60|source|1920x1080|1280x720/.test(l + (all[i - 1] ?? ''))).join('\n');
      return new Response(master);
    }
    if (url.includes('/v1/playlist/embed/')) return new Response(fixture('ad-midroll.m3u8'));
    if (url.includes('/v1/playlist/popout/') || url.includes('/v1/playlist/site/')) return new Response(fixture('live.m3u8'));
    return new Response('', { status: 404 });
  }) as typeof fetch;
}

describe('buildUsherUrl', () => {
  it('troca token e assinatura e mantém os outros parâmetros', () => {
    const url = new URL(buildUsherUrl(MASTER, { value: 'T', signature: 'S' }));
    expect(url.searchParams.get('token')).toBe('T');
    expect(url.searchParams.get('sig')).toBe('S');
    expect(url.searchParams.get('allow_source')).toBe('true');
  });
});

describe('findCleanPlaylist', () => {
  beforeEach(() => clearBackupCache());

  const req = { channel: 'canal', originalMasterUrl: MASTER, wanted: { resolution: '1280x720', frameRate: 60 }, headers: {} };

  it('entre as alternativas limpas, escolhe a de qualidade igual à atual', async () => {
    const result = await findCleanPlaylist(fakeTwitch([]), req);
    expect(result?.option.playerType).toBe('site');
    expect(result?.variant.video).toBe('720p60');
    expect(result?.playlist).toContain('live-1000.ts');
  });

  it('aceita qualidade menor quando é a única limpa', async () => {
    const only480 = { ...req, wanted: { resolution: '852x480', frameRate: 30 } };
    const result = await findCleanPlaylist(fakeTwitch([]), only480);
    expect(result?.variant.resolution).toBe('852x480');
  });

  it('prepara as alternativas antes do anúncio e não pede tokens de novo', async () => {
    await prepareBackups(fakeTwitch([]), 'canal', MASTER, {});
    const calls: string[] = [];
    const result = await findCleanPlaylist(fakeTwitch(calls), req);
    expect(result?.option.playerType).toBe('site');
    expect(calls.filter((c) => c.includes('gql') || c.includes('usher'))).toHaveLength(0);
  });

  it('fica na mesma alternativa durante o intervalo', async () => {
    await findCleanPlaylist(fakeTwitch([]), req);
    const calls: string[] = [];
    await findCleanPlaylist(fakeTwitch(calls), req);
    // Só a playlist de mídia da alternativa atual é baixada.
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('/v1/playlist/site/');
  });

  it('devolve undefined quando nenhuma opção está limpa', async () => {
    const allAds = (async () => new Response('', { status: 500 })) as typeof fetch;
    expect(await findCleanPlaylist(allAds, req)).toBeUndefined();
  });
});
