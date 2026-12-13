// Regras de rede (declarativeNetRequest) dos streamings, aplicadas como regras
// dinâmicas pelo service worker:
//  - exceções que mantêm os players funcionando apesar da EasyList;
//  - bloqueios e trocas de URL que pedem o vídeo sem anúncios (Prime Video).

import { PRIME_DOMAINS } from './services';

type Rule = Browser.declarativeNetRequest.Rule;

/** Faixa de ids reservada para estas regras. */
export const STREAMING_RULE_FIRST_ID = 100;
export const STREAMING_RULE_LAST_ID = 199;

/** Acima das listas (que vão até 2010) e abaixo da lista de permitidos (1.000.000). */
const ALLOW_PRIORITY = 5000;
const BLOCK_PRIORITY = 4000;

/**
 * Exceções de compatibilidade. A EasyList bloqueia o SDK de vídeo do Google
 * (imasdk.googleapis.com) em todos os sites, mas o Globoplay e o Pluto TV
 * precisam dele para tocar. O uBlock Origin e o AdGuard têm as mesmas exceções.
 */
function compatRules(): Omit<Rule, 'id'>[] {
  return [
    {
      // uAssets unbreak.txt + AdGuard Base (globoplay.globo.com)
      priority: ALLOW_PRIORITY,
      action: { type: 'allow' },
      condition: {
        regexFilter: '^https://imasdk\\.googleapis\\.com/js/sdkloader/ima3(_dai)?\\.js',
        initiatorDomains: ['globo.com'],
        resourceTypes: ['script'],
      },
    },
    {
      // uAssets unbreak.txt + AdGuard Base (pluto.tv)
      priority: ALLOW_PRIORITY,
      action: { type: 'allow' },
      condition: {
        urlFilter: '||imasdk.googleapis.com/pal/sdkloader/pal.js',
        initiatorDomains: ['pluto.tv'],
        resourceTypes: ['script'],
      },
    },
  ];
}

/** Regras do Prime Video (uAssets, issue 29826 e relacionadas). */
function primeRules(): Omit<Rule, 'id'>[] {
  const initiatorDomains = PRIME_DOMAINS;
  const block = (urlFilter: string): Omit<Rule, 'id'> => ({
    priority: BLOCK_PRIORITY,
    action: { type: 'block' },
    condition: { urlFilter, initiatorDomains },
  });
  return [
    block('||amazon.dev/getVideoAds'),
    block('||amazon.dev/getAds'),
    block('/cdp/getVideoAds'),
    {
      // Sem este parâmetro, o servidor não pede a versão com anúncios embutidos.
      priority: BLOCK_PRIORITY,
      action: { type: 'redirect', redirect: { transform: { queryTransform: { removeParams: ['deviceAdInsertionTypeOverride'] } } } },
      condition: { urlFilter: '/GetPlaybackResources?*deviceAdInsertionTypeOverride', initiatorDomains, resourceTypes: ['xmlhttprequest'] },
    },
    {
      // Tira "CuepointPlaylist" da lista de recursos pedidos (as marcações dos intervalos).
      priority: BLOCK_PRIORITY,
      action: { type: 'redirect', redirect: { regexSubstitution: '\\1\\2' } },
      condition: {
        regexFilter: '^(https://[^?]+/GetPlaybackResources\\?.*)%2CCuepointPlaylist(.*)$',
        initiatorDomains,
        resourceTypes: ['xmlhttprequest'],
      },
    },
  ];
}

/**
 * Regras dinâmicas dos streamings para a configuração atual.
 * @param enabled bloqueio ligado
 * @param off ids dos streamings com o filtro desligado
 */
export function streamingRules(enabled: boolean, off: string[]): Rule[] {
  const rules = [...compatRules()];
  if (enabled && !off.includes('prime')) rules.push(...primeRules());
  return rules.map((r, i) => ({ ...r, id: STREAMING_RULE_FIRST_ID + i }) as Rule);
}

export const STREAMING_RULE_IDS = Array.from(
  { length: STREAMING_RULE_LAST_ID - STREAMING_RULE_FIRST_ID + 1 },
  (_, i) => STREAMING_RULE_FIRST_ID + i,
);
