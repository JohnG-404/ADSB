import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { channelFromMasterUrl, parseAttributes, parseMasterPlaylist, parseMediaPlaylist, pickClosestVariant, serializeMediaPlaylist } from '../../src/twitch/playlist';

const fixture = (name: string) => readFileSync(resolve(__dirname, '../fixtures/playlists', name), 'utf8');

describe('parseAttributes', () => {
  it('lê valores com e sem aspas, inclusive com vírgula dentro das aspas', () => {
    expect(parseAttributes('BANDWIDTH=1400000,CODECS="avc1.4D401F,mp4a.40.2",VIDEO="480p30"')).toEqual({
      BANDWIDTH: '1400000',
      CODECS: 'avc1.4D401F,mp4a.40.2',
      VIDEO: '480p30',
    });
  });
});

describe('parseMasterPlaylist', () => {
  const variants = parseMasterPlaylist(fixture('master.m3u8'));

  it('lista todas as qualidades', () => {
    expect(variants.map((v) => v.video)).toEqual(['chunked', '720p60', '480p30', 'audio_only']);
  });

  it('lê resolução, frame rate e URL', () => {
    expect(variants[1]).toMatchObject({
      resolution: '1280x720',
      frameRate: 60,
      url: 'https://video-weaver.gru01.hls.ttvnw.net/v1/playlist/720p60.m3u8',
    });
  });

  it('resolve URLs relativas', () => {
    const v = parseMasterPlaylist('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=640x360\nlow.m3u8\n', 'https://a.example/x/master.m3u8');
    expect(v[0]?.url).toBe('https://a.example/x/low.m3u8');
  });
});

describe('pickClosestVariant', () => {
  const variants = parseMasterPlaylist(fixture('master.m3u8'));

  it('prefere a mesma resolução e frame rate', () => {
    expect(pickClosestVariant(variants, { resolution: '1280x720', frameRate: 60 })?.video).toBe('720p60');
  });

  it('cai para a maior qualidade que não passa da pedida', () => {
    expect(pickClosestVariant(variants, { resolution: '1600x900', frameRate: 60 })?.video).toBe('720p60');
  });

  it('usa a menor quando a pedida é menor que todas', () => {
    expect(pickClosestVariant(variants, { resolution: '426x240', frameRate: 30 })?.video).toBe('480p30');
  });
});

describe('parseMediaPlaylist / serializeMediaPlaylist', () => {
  it('separa cabeçalho, segmentos e pré-carregamento', () => {
    const p = parseMediaPlaylist(fixture('live.m3u8'));
    expect(p.header).toContain('#EXT-X-MEDIA-SEQUENCE:1000');
    expect(p.segments).toHaveLength(3);
    expect(p.segments[0]?.title).toBe('live');
    expect(p.segments[0]?.tags[0]).toMatch(/^#EXT-X-PROGRAM-DATE-TIME/);
    expect(p.trailer).toHaveLength(2);
  });

  it('volta ao mesmo texto (sem linhas em branco)', () => {
    const text = fixture('live.m3u8');
    expect(serializeMediaPlaylist(parseMediaPlaylist(text))).toBe(text);
  });
});

describe('channelFromMasterUrl', () => {
  it('extrai o canal da URL do usher', () => {
    expect(channelFromMasterUrl('https://usher.ttvnw.net/api/channel/hls/Gaules.m3u8?sig=x&token=y')).toBe('gaules');
    expect(channelFromMasterUrl('https://usher.ttvnw.net/api/v2/channel/hls/xqc.m3u8?a=1')).toBe('xqc');
  });

  it('ignora outras URLs', () => {
    expect(channelFromMasterUrl('https://video-weaver.gru01.hls.ttvnw.net/v1/playlist/720p60.m3u8')).toBeUndefined();
  });
});
