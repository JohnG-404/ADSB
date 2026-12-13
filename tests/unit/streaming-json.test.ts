import { describe, expect, it } from 'vitest';
import { editJson, hasPath, pruneJson, removePath } from '../../src/streaming/json';
import { SERVICES, STREAMING_MATCHES, serviceForHost } from '../../src/streaming/services';

const service = (id: string) => SERVICES.find((s) => s.id === id)!;

describe('caminhos JSON', () => {
  it('remove caminhos simples e com curinga', () => {
    const obj = { a: { b: 1, c: 2 }, list: [{ x: 1, y: 2 }, { x: 3 }] };
    expect(removePath(obj, 'a.b')).toBe(1);
    expect(removePath(obj, 'list.[-].x')).toBe(2);
    expect(obj).toEqual({ a: { c: 2 }, list: [{ y: 2 }, {}] });
  });

  it('esvazia objetos e listas com "*" no fim', () => {
    const obj = { adBreaks: [{ id: 1 }, { id: 2 }], other: { k: 1 } };
    removePath(obj, 'adBreaks.*');
    expect(obj.adBreaks).toEqual([]);
    expect(obj.other).toEqual({ k: 1 });
  });

  it('não falha com caminhos que não existem', () => {
    expect(removePath({ a: 1 }, 'x.y.z')).toBe(0);
    expect(hasPath({ a: { b: 0 } }, 'a.b')).toBe(true);
    expect(hasPath({ a: { b: 0 } }, 'a.c')).toBe(false);
  });

  it('edita a chave em qualquer nível', () => {
    const obj = { ads: [{ durationInSeconds: 30 }, { nested: { durationInSeconds: 15 } }], durationInSeconds: 0 };
    expect(editJson(obj, { key: 'durationInSeconds', value: 0 })).toBe(2);
    expect(JSON.stringify(obj)).not.toMatch(/[1-9]/);
  });
});

describe('regras dos streamings', () => {
  it('Netflix: tira result.adverts', () => {
    const resp = { result: { movieId: 1, adverts: { adBreaks: [{ start: 0 }] } } };
    expect(pruneJson(resp, service('netflix').jsonPrune!)).toBe(1);
    expect(resp).toEqual({ result: { movieId: 1 } });
  });

  it('Prime Video: só tira os campos com "ads" presente na primeira regra', () => {
    const rules = service('prime').jsonPrune!;
    const withAds = {
      ads: {},
      cuepointPlaylist: {},
      vodPlaylistedPlaybackUrls: { result: { playbackUrls: { pauseBehavior: 1, intraTitlePlaylist: [{ shouldShowOnScrubBar: true, url: 'u' }] } } },
    };
    pruneJson(withAds, rules);
    expect(withAds).toEqual({ ads: {}, vodPlaylistedPlaybackUrls: { result: { playbackUrls: { intraTitlePlaylist: [{ url: 'u' }] } } } });

    const noAds = { vodPlaylistedPlaybackUrls: { result: { playbackUrls: { pauseBehavior: 1 } } } };
    pruneJson(noAds, rules);
    expect(noAds.vodPlaylistedPlaybackUrls.result.playbackUrls.pauseBehavior).toBe(1);
  });

  it('HBO Max: tira as informações de inserção de anúncio', () => {
    const resp = { ssaiInfo: { a: 1 }, fallback: { ssaiInfo: {}, manifest: { url: 'clear' } }, manifest: { url: 'ssai' } };
    pruneJson(resp, service('hbomax').jsonPrune!);
    expect(resp).toEqual({ fallback: { manifest: { url: 'clear' } }, manifest: {} });
  });

  it('Disney+, Pluto TV e Crunchyroll', () => {
    const d = { ads: { vod: 1, live: 2, keep: 3 } };
    pruneJson(d, service('disneyplus').jsonPrune!);
    expect(d).toEqual({ ads: { keep: 3 } });
    const p = { adBreaks: [{}, {}], stitched: true };
    pruneJson(p, service('pluto').jsonPrune!);
    expect(p).toEqual({ adBreaks: [], stitched: true });
    const c = { value: { media: { ad_breaks: [1], id: 'x' } } };
    pruneJson(c, service('crunchyroll').jsonPrune!);
    expect(c).toEqual({ value: { media: { id: 'x' } } });
  });

  it('reconhece o serviço pelo host', () => {
    expect(serviceForHost('www.netflix.com')?.id).toBe('netflix');
    expect(serviceForHost('play.hbomax.com')?.id).toBe('hbomax');
    expect(serviceForHost('play.max.com')?.id).toBe('hbomax');
    expect(serviceForHost('www.amazon.com.br')?.id).toBe('prime');
    expect(serviceForHost('play.mercadolivre.com.br')?.id).toBe('mercadoplay');
    expect(serviceForHost('www.mercadolivre.com.br')).toBeUndefined();
    expect(serviceForHost('notnetflix.com')).toBeUndefined();
    expect(STREAMING_MATCHES).toContain('*://*.netflix.com/*');
  });
});
