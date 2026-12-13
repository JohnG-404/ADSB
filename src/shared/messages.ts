// Mensagens dos content scripts para o service worker.

import type { CosmeticsForHost } from './cosmetic';

export type ToBackground =
  | { type: 'ad-blocked'; channel: string }
  | { type: 'cosmetic'; host: string };

export type CosmeticReply = CosmeticsForHost | null;
