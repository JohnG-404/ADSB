// O que a página mostra para cada mensagem do worker sobre o intervalo.

import type { FromWorker } from '../messages';
import { hideAdCover, showAdCover } from './overlay';

export function handleAdMessage(msg: FromWorker): void {
  switch (msg.type) {
    case 'ad-start':
      if (!msg.replaced) showAdCover();
      break;
    case 'ad-uncovered':
      showAdCover();
      break;
    case 'ad-replaced':
    case 'ad-end':
      hideAdCover();
      break;
    case 'log':
      console.debug('[ADSB]', msg.message);
      break;
  }
}
