import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyzeMediaPlaylist, stripAds, stripDisplayAds } from '../../src/twitch/detect';

const fixture = (name: string) => readFileSync(resolve(__dirname, '../fixtures/playlists', name), 'utf8');

describe('analyzeMediaPlaylist', () => {
  it('não vê anúncio numa live normal', () => {
    expect(analyzeMediaPlaylist(fixture('live.m3u8'))).toEqual({ hasAds: false, adSegments: 0, liveSegments: 3 });
  });

  it('detecta anúncio no meio da live', () => {
    expect(analyzeMediaPlaylist(fixture('ad-midroll.m3u8'))).toEqual({ hasAds: true, adSegments: 2, liveSegments: 2 });
  });

  it('detecta anúncio antes da live começar', () => {
    expect(analyzeMediaPlaylist(fixture('ad-preroll.m3u8'))).toEqual({ hasAds: true, adSegments: 2, liveSegments: 1 });
  });

  it('detecta só pelo marcador, mesmo sem títulos de segmento', () => {
    const text = '#EXTM3U\n#EXT-X-DATERANGE:ID="x",CLASS="twitch-stitched-ad"\n#EXTINF:2.000,\nseg.ts\n';
    expect(analyzeMediaPlaylist(text).hasAds).toBe(true);
  });

  it('não confunde VOD (segmentos sem título) com anúncio', () => {
    const text = '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:0\n#EXTINF:10.000,\n0.ts\n#EXTINF:10.000,\n1.ts\n';
    expect(analyzeMediaPlaylist(text).hasAds).toBe(false);
  });
});

describe('stripAds', () => {
  it('remove segmentos, marcações e pré-carregamento do anúncio', () => {
    const out = stripAds(fixture('ad-midroll.m3u8'));
    expect(out).not.toMatch(/ad-\d\.ts/);
    expect(out).not.toContain('stitched-ad');
    expect(out).not.toContain('#EXT-X-TWITCH-PREFETCH');
    expect(out).toContain('live-2000.ts');
    expect(out).toContain('live-2001.ts');
    expect(analyzeMediaPlaylist(out).hasAds).toBe(false);
  });

  it('ajusta a numeração quando remove segmentos do início', () => {
    const out = stripAds(fixture('ad-preroll.m3u8'));
    expect(out).toContain('#EXT-X-MEDIA-SEQUENCE:52');
    expect(out).toContain('live-52.ts');
    expect(out).not.toContain('ad-50.ts');
  });

  it('não mexe numa playlist sem anúncio', () => {
    const text = fixture('live.m3u8');
    expect(stripAds(text)).toBe(text);
  });
});

// Anúncio em quadro ao lado da live (twitch-maf-ad): os segmentos continuam sendo a live.
describe('twitch-maf-ad sem segmento de anúncio', () => {
  it('não conta como intervalo, para a live não ser coberta', () => {
    const a = analyzeMediaPlaylist(fixture('maf-ad.m3u8'));
    expect(a.hasAds).toBe(false);
    expect(a.adSegments).toBe(0);
  });

  it('tira só a marcação e mantém todos os segmentos', () => {
    expect(stripDisplayAds(fixture('maf-ad.m3u8'))).toBe(fixture('live.m3u8'));
  });
});
