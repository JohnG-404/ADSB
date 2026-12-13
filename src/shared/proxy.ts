// Proxy opcional para a playlist da Twitch.
//
// A Twitch decide se insere anúncio pela região de quem pede a playlist.
// Com um proxy num país com poucos anúncios, só a playlist mestre
// (usher.ttvnw.net) passa por ele; vídeo, chat e login continuam diretos.

export type ProxyScheme = 'http' | 'https' | 'socks5';

export interface ProxyConfig {
  enabled: boolean;
  scheme: ProxyScheme;
  host: string;
  port: number;
}

/** Únicos endereços enviados pelo proxy. */
export const PROXIED_HOSTS = ['usher.ttvnw.net'] as const;

export const DEFAULT_PROXY: ProxyConfig = { enabled: false, scheme: 'http', host: '', port: 8080 };

/** Lê "host:porta" ou "esquema://host:porta". Devolve uma mensagem de erro se for inválido. */
export function parseProxyAddress(input: string, fallbackScheme: ProxyScheme = 'http'): Omit<ProxyConfig, 'enabled'> | string {
  const text = input.trim();
  if (!text) return 'Informe o endereço do proxy.';
  const withScheme = /^[a-z0-9]+:\/\//i.test(text) ? text : `${fallbackScheme}://${text}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return 'Endereço inválido. Use o formato host:porta.';
  }
  const scheme = url.protocol.replace(':', '').replace(/^socks$/, 'socks5') as ProxyScheme;
  if (!['http', 'https', 'socks5'].includes(scheme)) return 'Tipo de proxy não suportado. Use http, https ou socks5.';
  if (url.username || url.password) return 'Proxies com usuário e senha ainda não são suportados.';
  // new URL() apaga portas padrão (ex.: :80 em http), então lemos a porta do texto.
  const port = Number(/:(\d{1,5})\/?$/.exec(withScheme.replace(/^[a-z0-9]+:\/\//i, ''))?.[1]);
  if (!port || port > 65535) return 'Informe a porta, por exemplo proxy.exemplo.com:8080.';
  return { scheme, host: url.hostname, port };
}

export function isProxiedHost(host: string): boolean {
  const h = host.toLowerCase();
  return PROXIED_HOSTS.some((p) => h === p || h.endsWith(`.${p}`));
}

/** Script PAC para o Chrome: só os PROXIED_HOSTS vão pelo proxy. */
export function buildPacScript(config: ProxyConfig): string {
  const kind = config.scheme === 'socks5' ? 'SOCKS5' : config.scheme === 'https' ? 'HTTPS' : 'PROXY';
  const target = `${kind} ${config.host}:${config.port}`;
  const conds = PROXIED_HOSTS.map((h) => `host === ${JSON.stringify(h)} || dnsDomainIs(host, ${JSON.stringify(`.${h}`)})`).join(' || ');
  // Se o proxy cair, a playlist segue direto em vez de a live parar.
  return `function FindProxyForURL(url, host) {\n  if (${conds}) return ${JSON.stringify(`${target}; DIRECT`)};\n  return "DIRECT";\n}`;
}

/** Resposta para proxy.onRequest do Firefox. */
export function firefoxProxyInfo(config: ProxyConfig, host: string): { type: string; host: string; port: number; failoverTimeout?: number } | { type: 'direct' } {
  if (!config.enabled || !config.host || !isProxiedHost(host)) return { type: 'direct' };
  const type = config.scheme === 'socks5' ? 'socks' : config.scheme;
  return { type, host: config.host, port: config.port, failoverTimeout: 5 };
}
