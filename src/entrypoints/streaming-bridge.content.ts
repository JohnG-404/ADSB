// Ponte entre a página do streaming (mundo MAIN) e a extensão: diz se o
// bloqueio está ligado para este site e conta os anúncios removidos.

import { isAllowlisted } from '../shared/cosmetic';
import type { ToBackground } from '../shared/messages';
import { settings } from '../shared/storage';
import {
  STREAMING_BRIDGE_SOURCE,
  STREAMING_PAGE_SOURCE,
  type StreamingBridgeToPage,
  type StreamingPageToBridge,
} from '../streaming/messages';
import { STREAMING_MATCHES, serviceForHost } from '../streaming/services';

export default defineContentScript({
  matches: STREAMING_MATCHES,
  runAt: 'document_start',
  allFrames: true,
  async main() {
    const service = serviceForHost(location.hostname);
    if (!service) return;

    const sendConfig = async () => {
      const enabled =
        (await settings.enabled.getValue()) &&
        !isAllowlisted(await settings.allowlist.getValue(), location.hostname) &&
        !(await settings.streamingOff.getValue()).includes(service.id);
      window.postMessage({ source: STREAMING_BRIDGE_SOURCE, type: 'config', enabled } satisfies StreamingBridgeToPage, location.origin);
    };

    window.addEventListener('message', (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data as StreamingPageToBridge | undefined;
      if (data?.source !== STREAMING_PAGE_SOURCE) return;
      if (data.type === 'ready') return void sendConfig();
      if (data.type !== 'ad-blocked') return;
      void browser.runtime.sendMessage({ type: 'ad-blocked', channel: service.id } satisfies ToBackground);
    });

    await sendConfig();
    settings.enabled.watch(() => void sendConfig());
    settings.allowlist.watch(() => void sendConfig());
    settings.streamingOff.watch(() => void sendConfig());
  },
});
