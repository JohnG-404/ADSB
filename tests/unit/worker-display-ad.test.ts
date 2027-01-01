// O caso visto em live real: a playlist do player só tem a marcação twitch-maf-ad
// e todas as alternativas estão com anúncio. A página não pode cobrir a live.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

const fixture = (name: string) => readFileSync(resolve(__dirname, '../fixtures/playlists', name), 'utf8');

const messages: { type: string }[] = [];

async function twitch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input);
  if (url.startsWith('https://gql.twitch.tv/')) {
    const type = JSON.parse(String(init?.body)).variables.playerType;
    return Response.json({ data: { streamPlaybackAccessToken: { value: `tok-${type}`, signature: 's' } } });
  }
  if (url.startsWith('https://usher.ttvnw.net/')) {
    const token = new URL(url).searchParams.get('token') ?? '';
    const type = token.startsWith('tok-') ? 'backup' : 'main';
    return new Response(fixture('master.m3u8').replaceAll('/v1/playlist/', `/v1/playlist/${type}/`));
  }
  return new Response(fixture(url.includes('/backup/') ? 'ad-preroll.m3u8' : 'maf-ad.m3u8'));
}

const scope = {
  fetch: twitch as typeof fetch,
  postMessage: (m: { type: string }) => messages.push(m),
  addEventListener: () => undefined,
};

describe('worker com playlist só de twitch-maf-ad', () => {
  afterAll(() => vi.unstubAllGlobals());

  it('não avisa intervalo e entrega a live inteira', async () => {
    vi.stubGlobal('self', scope);
    await import('../../src/twitch/worker/index');

    const master = await (await scope.fetch('https://usher.ttvnw.net/api/channel/hls/canal.m3u8?token=a&sig=b')).text();
    const url = master.split('\n').find((l) => l.includes('720p60.m3u8'))!;
    const media = await (await scope.fetch(url)).text();

    expect(messages).toEqual([]);
    expect(media).toBe(fixture('live.m3u8'));
  });
});
