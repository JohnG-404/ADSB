// Roda na página dos streamings (mundo MAIN), antes dos scripts do site, para
// filtrar as respostas do player (JSON e manifestos DASH) e tirar os anúncios.

import {
  STREAMING_BRIDGE_SOURCE,
  STREAMING_PAGE_SOURCE,
  type StreamingBridgeToPage,
  type StreamingPageToBridge,
} from '../streaming/messages';
import { installHideStyle, installStreamingHooks } from '../streaming/page/hooks';
import { STREAMING_MATCHES, serviceForHost } from '../streaming/services';

/** Intervalo mínimo entre duas contagens do mesmo streaming (um intervalo gera várias respostas). */
const COUNT_EVERY_MS = 30_000;

export default defineContentScript({
  matches: STREAMING_MATCHES,
  world: 'MAIN',
  runAt: 'document_start',
  allFrames: true,
  main() {
    const service = serviceForHost(location.hostname);
    if (!service) return;

    // Até a ponte responder, vale ligado: os primeiros pedidos do player saem cedo.
    let enabled = true;
    let lastCount = 0;
    const setHidden = installHideStyle(service.hide ?? []);

    installStreamingHooks({
      service,
      host: location.hostname,
      isEnabled: () => enabled,
      onBlocked() {
        const now = Date.now();
        if (now - lastCount < COUNT_EVERY_MS) return;
        lastCount = now;
        window.postMessage(
          { source: STREAMING_PAGE_SOURCE, type: 'ad-blocked', service: service.id } satisfies StreamingPageToBridge,
          location.origin,
        );
      },
    });

    window.addEventListener('message', (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data as StreamingBridgeToPage | undefined;
      if (data?.source !== STREAMING_BRIDGE_SOURCE || data.type !== 'config') return;
      enabled = data.enabled;
      setHidden(enabled);
    });
    window.postMessage({ source: STREAMING_PAGE_SOURCE, type: 'ready' } satisfies StreamingPageToBridge, location.origin);
  },
});
