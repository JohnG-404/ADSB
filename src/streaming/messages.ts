// Página do streaming (mundo MAIN) <-> ponte (content script), via window.postMessage.

export const STREAMING_PAGE_SOURCE = 'adsb-streaming-page';
export const STREAMING_BRIDGE_SOURCE = 'adsb-streaming-bridge';

export type StreamingPageToBridge =
  | { source: typeof STREAMING_PAGE_SOURCE; type: 'ad-blocked'; service: string }
  /** A página pede a configuração (caso a primeira tenha chegado antes dela ouvir). */
  | { source: typeof STREAMING_PAGE_SOURCE; type: 'ready' };
export type StreamingBridgeToPage = { source: typeof STREAMING_BRIDGE_SOURCE; type: 'config'; enabled: boolean };
