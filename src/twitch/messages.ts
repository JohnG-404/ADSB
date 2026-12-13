// Mensagens trocadas entre as partes do módulo da Twitch.
//
//  worker do player  <->  página (mundo MAIN)  <->  ponte (content script)  <->  service worker
//
// Toda mensagem leva a chave ADSB_KEY para ser reconhecida e ignorada pelo
// código da própria Twitch.

export const ADSB_KEY = '__adsb';

/** Cabeçalhos que a Twitch usa nas chamadas ao GQL e que reaproveitamos. */
export interface GqlHeaders {
  'Client-ID'?: string;
  'Client-Integrity'?: string;
  'Client-Session-Id'?: string;
  'Client-Version'?: string;
  'Device-ID'?: string;
  Authorization?: string;
}

/** Página -> worker. */
export type ToWorker =
  | { [ADSB_KEY]: true; type: 'config'; enabled: boolean }
  | { [ADSB_KEY]: true; type: 'headers'; headers: GqlHeaders };

/** Worker -> página. */
export type FromWorker =
  | { [ADSB_KEY]: true; type: 'ad-start'; channel: string; replaced: boolean }
  | { [ADSB_KEY]: true; type: 'ad-replaced'; channel: string }
  | { [ADSB_KEY]: true; type: 'ad-end'; channel: string }
  | { [ADSB_KEY]: true; type: 'log'; message: string };

/** Página <-> ponte, via window.postMessage. */
export const PAGE_SOURCE = 'adsb-page';
export const BRIDGE_SOURCE = 'adsb-bridge';

export type PageToBridge = { source: typeof PAGE_SOURCE; type: 'ad-blocked'; channel: string };
export type BridgeToPage = { source: typeof BRIDGE_SOURCE; type: 'config'; enabled: boolean };

/** Ponte -> service worker, via runtime.sendMessage. */
export type ToBackground = { type: 'ad-blocked'; channel: string };

export function isAdsbMessage(data: unknown): data is { [ADSB_KEY]: true; type: string } {
  return typeof data === 'object' && data !== null && (data as Record<string, unknown>)[ADSB_KEY] === true;
}
