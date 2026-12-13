import { storage } from '#imports';

export const settings = {
  /** Bloqueio ligado ou desligado (vale para tudo: Twitch, regras de rede e cosméticos). */
  enabled: storage.defineItem<boolean>('local:enabled', { fallback: true }),
  /** Quantos intervalos comerciais da Twitch foram bloqueados no total. */
  blockedCount: storage.defineItem<number>('local:blockedCount', { fallback: 0 }),
  /** Sites onde o bloqueio fica desligado (domínios, sem "www."). */
  allowlist: storage.defineItem<string[]>('local:allowlist', { fallback: [] }),
  /** Streamings (ids de streaming/services.ts) onde o filtro de anúncios no vídeo fica desligado. */
  streamingOff: storage.defineItem<string[]>('local:streamingOff', { fallback: [] }),
};
