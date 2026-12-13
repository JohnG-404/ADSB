import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildUsherUrl, clearBackupCache, findCleanPlaylist } from '../../src/twitch/worker/backup';

const fixture = (name: string) => readFileSync(resolve(__dirname, '../fixtures/playlists', name), 'utf8');

const MASTER = 'https://usher.ttvnw.net/api/channel/hls/canal.m3u8?allow_source=true&sig=old&token=old';

/** fetch falso: o tipo de player "embed" recebe playlist com anúncio, "popout" recebe limpa. */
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
      return new Response(fixture('master.m3u8').replaceAll('/v1/playlist/', `/v1/playlist/${type}/`));
    }
    if (url.includes('/v1/playlist/embed/')) return new Response(fixture('ad-midroll.m3u8'));
    if (url.includes('/v1/playlist/popout/')) return new Response(fixture('live.m3u8'));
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

  it('tenta os tipos de player em ordem até achar uma playlist sem anúncio', async () => {
    const calls: string[] = [];
    const result = await findCleanPlaylist(fakeTwitch(calls), req);
    expect(result?.option.playerType).toBe('popout');
    expect(result?.variant.video).toBe('720p60');
    expect(result?.playlist).toContain('live-1000.ts');
  });

  it('reaproveita a opção que funcionou na próxima vez', async () => {
    await findCleanPlaylist(fakeTwitch([]), req);
    const calls: string[] = [];
    const result = await findCleanPlaylist(fakeTwitch(calls), req);
    expect(result?.option.playerType).toBe('popout');
    expect(calls.filter((c) => c.includes('gql'))).toHaveLength(0);
  });

  it('devolve undefined quando nenhuma opção está limpa', async () => {
    const allAds = (async () => new Response('', { status: 500 })) as typeof fetch;
    expect(await findCleanPlaylist(allAds, req)).toBeUndefined();
  });
});
