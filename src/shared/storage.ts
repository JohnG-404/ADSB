import { storage } from '#imports';

export const settings = {
  /** Bloqueio ligado ou desligado. */
  enabled: storage.defineItem<boolean>('local:enabled', { fallback: true }),
  /** Quantos intervalos comerciais foram bloqueados no total. */
  blockedCount: storage.defineItem<number>('local:blockedCount', { fallback: 0 }),
};
