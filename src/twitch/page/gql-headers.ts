// Captura os cabeçalhos que o site da Twitch manda para gql.twitch.tv.
//
// O worker precisa deles para pedir um token de acesso alternativo que a
// Twitch aceite (Client-Integrity, Device-ID etc.). Só lemos os cabeçalhos;
// a requisição original segue sem mudança.

import type { GqlHeaders } from '../messages';

const WANTED: (keyof GqlHeaders)[] = [
  'Client-ID',
  'Client-Integrity',
  'Client-Session-Id',
  'Client-Version',
  'Device-ID',
  'Authorization',
];

export function pickGqlHeaders(headers: HeadersInit | undefined): GqlHeaders {
  if (!headers) return {};
  const h = new Headers(headers);
  const out: GqlHeaders = {};
  for (const key of WANTED) {
    const v = h.get(key);
    if (v) out[key] = v;
  }
  return out;
}

function deviceIdFromCookie(): string | undefined {
  const m = /(?:^|;\s*)unique_id=([^;]+)/.exec(document.cookie);
  return m?.[1];
}

export function installGqlHeaderCapture(onChange: (headers: GqlHeaders) => void): () => GqlHeaders {
  let current: GqlHeaders = {};
  const deviceId = deviceIdFromCookie();
  if (deviceId) current['Device-ID'] = deviceId;

  const realFetch = window.fetch;
  window.fetch = function (input: RequestInfo | URL, init?: RequestInit) {
    try {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('gql.twitch.tv')) {
        const found = {
          ...(input instanceof Request ? pickGqlHeaders(input.headers) : {}),
          ...pickGqlHeaders(init?.headers),
        };
        const changed = WANTED.some((k) => found[k] && found[k] !== current[k]);
        if (changed) {
          current = { ...current, ...found };
          onChange(current);
        }
      }
    } catch {
      // nunca atrapalhar a requisição da página
    }
    return realFetch.call(this, input, init);
  };
  return () => current;
}
