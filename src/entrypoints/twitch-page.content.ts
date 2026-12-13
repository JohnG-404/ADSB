// Roda no contexto da própria página da Twitch (mundo MAIN), antes dos scripts
// do site, para conseguir trocar window.Worker e window.fetch a tempo.

import { BRIDGE_SOURCE, PAGE_SOURCE, type BridgeToPage, type FromWorker, type PageToBridge } from '../twitch/messages';
import { installGqlHeaderCapture } from '../twitch/page/gql-headers';
import { installWorkerHook } from '../twitch/page/hook-worker';
import { hideAdCover, showAdCover } from '../twitch/page/overlay';
import { WORKER_CODE } from '../twitch/generated/worker-code';

export default defineContentScript({
  matches: ['*://*.twitch.tv/*'],
  world: 'MAIN',
  runAt: 'document_start',
  allFrames: true,
  main() {
    let enabled = true;

    const toBridge = (msg: Omit<PageToBridge, 'source'>) => window.postMessage({ source: PAGE_SOURCE, ...msg }, location.origin);

    const getHeaders = installGqlHeaderCapture((headers) => hook.broadcast({ type: 'headers', headers }));

    const onWorkerMessage = (msg: FromWorker) => {
      switch (msg.type) {
        case 'ad-start':
          toBridge({ type: 'ad-blocked', channel: msg.channel });
          if (!msg.replaced) showAdCover();
          break;
        case 'ad-replaced':
        case 'ad-end':
          hideAdCover();
          break;
        case 'log':
          console.debug('[ADSB]', msg.message);
          break;
      }
    };

    const hook = installWorkerHook(WORKER_CODE, onWorkerMessage, () => [
      { type: 'config', enabled },
      { type: 'headers', headers: getHeaders() },
    ]);

    window.addEventListener('message', (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data as BridgeToPage | undefined;
      if (data?.source !== BRIDGE_SOURCE || data.type !== 'config') return;
      enabled = data.enabled;
      hook.broadcast({ type: 'config', enabled });
      if (!enabled) hideAdCover();
    });
  },
});
