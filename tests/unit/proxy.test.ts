import { describe, expect, it } from 'vitest';
import { buildPacScript, firefoxProxyInfo, isProxiedHost, parseProxyAddress, type ProxyConfig } from '../../src/shared/proxy';

const cfg: ProxyConfig = { enabled: true, scheme: 'http', host: 'proxy.exemplo.com', port: 8080 };

function runPac(script: string, host: string): string {
  // shExpMatch do PAC: * casa com qualquer sequência.
  const shExpMatch = (h: string, p: string) => new RegExp(`^${p.replace(/[.]/g, '\\.').replace(/\*/g, '.*')}$`).test(h);
  // eslint-disable-next-line no-new-func
  return new Function('shExpMatch', `${script}; return FindProxyForURL('https://' + arguments[1] + '/', arguments[1]);`)(shExpMatch, host);
}

describe('parseProxyAddress', () => {
  it('aceita host:porta e esquema://host:porta', () => {
    expect(parseProxyAddress('proxy.exemplo.com:8080')).toEqual({ scheme: 'http', host: 'proxy.exemplo.com', port: 8080 });
    expect(parseProxyAddress('socks5://1.2.3.4:1080')).toEqual({ scheme: 'socks5', host: '1.2.3.4', port: 1080 });
  });

  it('recusa endereços sem porta, com senha ou de tipo desconhecido', () => {
    expect(parseProxyAddress('proxy.exemplo.com')).toMatch(/porta/);
    expect(parseProxyAddress('http://u:s@p.com:80')).toMatch(/senha/);
    expect(parseProxyAddress('ftp://p.com:21')).toMatch(/não suportado/);
  });
});

describe('buildPacScript', () => {
  it('manda só as playlists da Twitch pelo proxy, com volta direta se ele falhar', () => {
    const pac = buildPacScript(cfg);
    for (const host of ['usher.ttvnw.net', 'abc123.playlist.ttvnw.net', 'abc123.playlist.live-video.net', 'video-weaver.gru01.hls.ttvnw.net']) {
      expect(runPac(pac, host)).toBe('PROXY proxy.exemplo.com:8080; DIRECT');
    }
    expect(runPac(pac, 'video-edge-abc.gru01.abs.hls.ttvnw.net')).toBe('DIRECT');
    expect(runPac(pac, 'www.twitch.tv')).toBe('DIRECT');
  });

  it('usa SOCKS5 e HTTPS quando pedido', () => {
    expect(buildPacScript({ ...cfg, scheme: 'socks5' })).toContain('SOCKS5 proxy.exemplo.com:8080');
    expect(buildPacScript({ ...cfg, scheme: 'https' })).toContain('HTTPS proxy.exemplo.com:8080');
  });
});

describe('firefoxProxyInfo', () => {
  it('só usa o proxy para a playlist e quando ligado', () => {
    expect(firefoxProxyInfo(cfg, 'usher.ttvnw.net')).toMatchObject({ type: 'http', host: 'proxy.exemplo.com', port: 8080 });
    expect(firefoxProxyInfo(cfg, 'gql.twitch.tv')).toEqual({ type: 'direct' });
    expect(firefoxProxyInfo({ ...cfg, enabled: false }, 'usher.ttvnw.net')).toEqual({ type: 'direct' });
    expect(firefoxProxyInfo({ ...cfg, scheme: 'socks5' }, 'usher.ttvnw.net')).toMatchObject({ type: 'socks' });
  });

  it('reconhece o host da playlist', () => {
    expect(isProxiedHost('USHER.ttvnw.net')).toBe(true);
    expect(isProxiedHost('x1.playlist.live-video.net')).toBe(true);
    expect(isProxiedHost('notusher.ttvnw.net')).toBe(false);
    expect(isProxiedHost('video-edge-1.gru01.abs.hls.ttvnw.net')).toBe(false);
  });
});
