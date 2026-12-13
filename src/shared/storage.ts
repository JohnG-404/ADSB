import { storage } from '#imports';
import { DEFAULT_PROXY, type ProxyConfig } from './proxy';

export const settings = {
  /** Bloqueio ligado ou desligado (vale para tudo: Twitch, regras de rede e cosméticos). */
  enabled: storage.defineItem<boolean>('local:enabled', { fallback: true }),
  /** Quantos intervalos comerciais da Twitch foram bloqueados no total. */
  blockedCount: storage.defineItem<number>('local:blockedCount', { fallback: 0 }),
  /** Sites onde o bloqueio fica desligado (domínios, sem "www."). */
  allowlist: storage.defineItem<string[]>('local:allowlist', { fallback: [] }),
  /** Proxy opcional para a playlist da Twitch. */
  proxy: storage.defineItem<ProxyConfig>('local:proxy', { fallback: DEFAULT_PROXY }),
};
