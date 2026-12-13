// Ponte entre a página (mundo MAIN, sem acesso às APIs da extensão) e o
// resto da extensão: repassa a configuração e conta os anúncios bloqueados.

import { isAllowlisted } from '../shared/cosmetic';
import type { ToBackground } from '../shared/messages';
import { settings } from '../shared/storage';
import { BRIDGE_SOURCE, PAGE_SOURCE, type BridgeToPage, type PageToBridge } from '../twitch/messages';

export default defineContentScript({
  matches: ['*://*.twitch.tv/*'],
  runAt: 'document_start',
  allFrames: true,
  async main() {
    const sendConfig = async () => {
      const enabled = (await settings.enabled.getValue()) && !isAllowlisted(await settings.allowlist.getValue(), location.hostname);
      window.postMessage({ source: BRIDGE_SOURCE, type: 'config', enabled } satisfies BridgeToPage, location.origin);
    };

    await sendConfig();
    settings.enabled.watch(() => void sendConfig());
    settings.allowlist.watch(() => void sendConfig());

    window.addEventListener('message', (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data as PageToBridge | undefined;
      if (data?.source !== PAGE_SOURCE || data.type !== 'ad-blocked') return;
      void browser.runtime.sendMessage({ type: 'ad-blocked', channel: String(data.channel) } satisfies ToBackground);
    });
  },
});
