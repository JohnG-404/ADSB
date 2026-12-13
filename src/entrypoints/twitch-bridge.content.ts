// Ponte entre a página (mundo MAIN, sem acesso às APIs da extensão) e o
// resto da extensão: repassa a configuração e conta os anúncios bloqueados.

import { BRIDGE_SOURCE, PAGE_SOURCE, type BridgeToPage, type PageToBridge, type ToBackground } from '../twitch/messages';
import { settings } from '../shared/storage';

export default defineContentScript({
  matches: ['*://*.twitch.tv/*'],
  runAt: 'document_start',
  allFrames: true,
  async main() {
    const sendConfig = (enabled: boolean) =>
      window.postMessage({ source: BRIDGE_SOURCE, type: 'config', enabled } satisfies BridgeToPage, location.origin);

    sendConfig(await settings.enabled.getValue());
    settings.enabled.watch((enabled) => sendConfig(enabled));

    window.addEventListener('message', (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data as PageToBridge | undefined;
      if (data?.source !== PAGE_SOURCE || data.type !== 'ad-blocked') return;
      void browser.runtime.sendMessage({ type: 'ad-blocked', channel: String(data.channel) } satisfies ToBackground);
    });
  },
});
