// Ganchos instalados na página do streaming (mundo MAIN), antes dos scripts do
// site: JSON.parse, Response.json, fetch e XMLHttpRequest passam por aqui para
// que as respostas do player cheguem sem os anúncios.

import { editJson, pruneJson } from '../json';
import { pruneMpd } from '../mpd';
import type { Service } from '../services';
import { onDomain } from '../services';

export interface HookOptions {
  service: Service;
  host: string;
  /** Lido a cada resposta: desligar a extensão vale na hora. */
  isEnabled(): boolean;
  /** Chamado quando algo foi removido. */
  onBlocked(what: string): void;
}

/** Faz a função trocada parecer nativa para quem chama toString nela. */
function disguise<T extends object>(fake: T, original: object): T {
  try {
    Object.defineProperty(fake, 'toString', { value: () => Function.prototype.toString.call(original), configurable: true });
  } catch {
    // ignora
  }
  return fake;
}

export function installStreamingHooks(opts: HookOptions) {
  const { service, host } = opts;
  const prunes = service.jsonPrune ?? [];
  const mpdRules = (service.mpdPrune ?? []).filter((r) => !r.domains || onDomain(host, r.domains));
  const edits = service.jsonEdit ?? [];

  const pruneObject = <T>(value: T): T => {
    if (!opts.isEnabled() || !prunes.length) return value;
    try {
      if (pruneJson(value, prunes) > 0) opts.onBlocked('json');
    } catch {
      // nunca quebrar o site por causa do filtro
    }
    return value;
  };

  /** Texto de uma resposta de rede, já filtrado (ou null se não muda). */
  const filterText = (url: string, text: string): string | null => {
    if (!opts.isEnabled()) return null;
    try {
      const rules = mpdRules.filter((r) => url.includes(r.url)).map((r) => r.period);
      if (rules.length && text.includes('<MPD')) {
        const out = pruneMpd(text, rules);
        if (out) {
          opts.onBlocked('mpd');
          return out.text;
        }
        return null;
      }
      const urlEdits = edits.filter((e) => url.includes(e.url));
      if (urlEdits.length && /^\s*[[{]/.test(text)) {
        const obj: unknown = nativeParse(text);
        let changed = 0;
        for (const e of urlEdits) changed += editJson(obj, e);
        if (changed) {
          opts.onBlocked('json-edit');
          return JSON.stringify(obj);
        }
      }
    } catch {
      // resposta que não entendemos: segue intacta
    }
    return null;
  };
  const wantsText = (url: string) => mpdRules.some((r) => url.includes(r.url)) || edits.some((e) => url.includes(e.url));

  // JSON.parse
  const nativeParse = JSON.parse;
  JSON.parse = disguise(function parse(this: unknown, text: string, reviver?: (k: string, v: unknown) => unknown) {
    return pruneObject(nativeParse.call(JSON, text, reviver));
  }, nativeParse);

  // Response.prototype.json
  const nativeJson = Response.prototype.json;
  Response.prototype.json = disguise(function json(this: Response) {
    return nativeJson.call(this).then(pruneObject);
  }, nativeJson);

  // fetch
  const nativeFetch = window.fetch;
  window.fetch = disguise(async function fetch(this: unknown, input: RequestInfo | URL, init?: RequestInit) {
    const response = await nativeFetch.call(this ?? window, input, init);
    const url = response.url || (input instanceof Request ? input.url : String(input));
    if (!opts.isEnabled() || !wantsText(url)) return response;
    const text = await response.clone().text();
    const filtered = filterText(url, text);
    if (filtered === null) return response;
    const headers = new Headers(response.headers);
    headers.delete('content-length');
    headers.delete('content-encoding');
    const copy = new Response(filtered, { status: response.status, statusText: response.statusText, headers });
    // O player resolve endereços relativos do manifesto a partir de response.url.
    Object.defineProperties(copy, {
      url: { value: response.url },
      redirected: { value: response.redirected },
      type: { value: response.type },
    });
    return copy;
  }, nativeFetch);

  // XMLHttpRequest
  const XHR = XMLHttpRequest.prototype;
  const nativeOpen = XHR.open;
  const urls = new WeakMap<XMLHttpRequest, string>();
  XHR.open = disguise(function open(this: XMLHttpRequest, ...args: unknown[]) {
    urls.set(this, String(args[1]));
    return (nativeOpen as (...a: unknown[]) => void).apply(this, args);
  }, nativeOpen);

  const descriptor = (name: 'response' | 'responseText') => Object.getOwnPropertyDescriptor(XHR, name)!;
  const nativeResponse = descriptor('response').get!;
  const nativeResponseText = descriptor('responseText').get!;
  const cache = new WeakMap<XMLHttpRequest, { response: unknown; text?: string }>();

  const filtered = (xhr: XMLHttpRequest) => {
    if (xhr.readyState !== 4) return undefined;
    const hit = cache.get(xhr);
    if (hit) return hit;
    const url = xhr.responseURL || urls.get(xhr) || '';
    const raw = nativeResponse.call(xhr);
    let entry: { response: unknown; text?: string } = { response: raw };
    if (opts.isEnabled()) {
      if (xhr.responseType === 'json') entry = { response: pruneObject(raw) };
      else if (wantsText(url)) {
        if (xhr.responseType === '' || xhr.responseType === 'text') {
          const out = filterText(url, raw as string);
          if (out !== null) entry = { response: out, text: out };
        } else if (xhr.responseType === 'arraybuffer' && raw instanceof ArrayBuffer) {
          const out = filterText(url, new TextDecoder().decode(raw));
          if (out !== null) entry = { response: new TextEncoder().encode(out).buffer };
        }
      }
    }
    cache.set(xhr, entry);
    return entry;
  };

  Object.defineProperty(XHR, 'response', {
    ...descriptor('response'),
    get: disguise(function (this: XMLHttpRequest) {
      return filtered(this)?.response ?? nativeResponse.call(this);
    }, nativeResponse),
  });
  Object.defineProperty(XHR, 'responseText', {
    ...descriptor('responseText'),
    get: disguise(function (this: XMLHttpRequest) {
      const f = filtered(this);
      return f?.text ?? nativeResponseText.call(this);
    }, nativeResponseText),
  });

  // Variáveis de detecção de bloqueador.
  for (const [name, value] of Object.entries(service.constants ?? {})) {
    try {
      Object.defineProperty(window, name, { get: () => value, set: () => {}, configurable: false });
    } catch {
      // já definida pelo site
    }
  }
}

/** Esconde elementos de anúncio (pausa etc.) com uma folha de estilo. */
export function installHideStyle(selectors: string[]): (on: boolean) => void {
  if (!selectors.length) return () => {};
  const style = document.createElement('style');
  style.textContent = selectors.map((s) => `${s}{display:none!important}`).join('\n');
  const attach = () => (document.head ?? document.documentElement).append(style);
  if (document.documentElement) attach();
  else document.addEventListener('DOMContentLoaded', attach, { once: true });
  return (on) => {
    style.disabled = !on;
  };
}
