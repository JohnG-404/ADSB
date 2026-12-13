// Streamings com plano com anúncios e o que fazemos em cada um.
//
// As técnicas vêm das listas do uBlock Origin (uAssets) e do AdGuard, ambas
// GPL-3.0 como este projeto. Cada regra traz o link da issue de origem para
// facilitar a atualização quando o site mudar.
//
// Tudo aqui vale só para o site no navegador: os apps de TV e celular não
// passam pela extensão.

/** Remove caminhos de um objeto JSON (equivalente ao json-prune do uBlock). */
export interface JsonPrune {
  /** Caminhos a remover, separados por ponto. "*" e "[-]" casam com qualquer chave ou item. */
  remove: string[];
  /** Só remove se o objeto tiver todos estes caminhos. */
  require?: string[];
}

/** Troca valores em respostas JSON de certas URLs (trusted-json-edit-fetch-response). */
export interface JsonEdit {
  /** Parte da URL da resposta. */
  url: string;
  /** Toda chave com este nome, em qualquer nível, recebe o valor. */
  key: string;
  value: unknown;
}

/** Remove períodos de anúncio de manifestos DASH (.mpd). */
export interface MpdPrune {
  /** Parte da URL do manifesto. */
  url: string;
  /** Qual regra decide que um <Period> é anúncio (ver streaming/mpd.ts). */
  period: PeriodRule;
  /** Se presente, só vale nestes domínios do serviço. */
  domains?: string[];
}

export type PeriodRule =
  /** Algum elemento dentro do período tem o atributo value com um destes textos. */
  | { type: 'value'; values: string[] }
  /** Algum <BaseURL> do período contém um destes trechos. */
  | { type: 'base-url'; contains: string[] }
  /** O período não tem DRM (<ContentProtection>): o conteúdo é cifrado e o anúncio não. */
  | { type: 'unprotected' }
  /** O período tem um <EventStream> com este schemeIdUri (sinalização de anúncio). */
  | { type: 'event-stream'; scheme: string };

export interface Service {
  id: string;
  name: string;
  /** Domínios do serviço (o próprio e os subdomínios). */
  domains: string[];
  /** Funciona com menos garantia: pode falhar ou ter efeitos colaterais. */
  experimental?: boolean;
  jsonPrune?: JsonPrune[];
  jsonEdit?: JsonEdit[];
  mpdPrune?: MpdPrune[];
  /** Variáveis globais que o site usa para detectar bloqueador. */
  constants?: Record<string, unknown>;
  /** Seletores CSS a esconder (anúncios na pausa, por exemplo). */
  hide?: string[];
}

/** Domínios onde o Prime Video toca (primevideo.com e as lojas da Amazon). */
export const PRIME_DOMAINS = [
  'primevideo.com',
  'amazon.com',
  'amazon.com.br',
  'amazon.co.uk',
  'amazon.de',
  'amazon.co.jp',
  'amazon.es',
  'amazon.fr',
  'amazon.it',
  'amazon.ca',
  'amazon.com.mx',
];

export const SERVICES: Service[] = [
  {
    // https://github.com/uBlockOrigin/uAssets/issues/24914
    // https://github.com/AdguardTeam/AdguardFilters/pull/135052
    id: 'netflix',
    name: 'Netflix',
    domains: ['netflix.com'],
    jsonPrune: [{ remove: ['result.adverts'] }],
    hide: ['div[data-uia="pause-ad"]'],
  },
  {
    // https://github.com/uBlockOrigin/uAssets/issues/29826 (e as citadas ali)
    // As regras de rede (GetPlaybackResources, getVideoAds) ficam em streaming/rules.ts.
    id: 'prime',
    name: 'Prime Video',
    domains: PRIME_DOMAINS,
    jsonPrune: [
      {
        remove: [
          'cuepointPlaylist',
          'vodPlaybackUrls.result.playbackUrls.cuepoints',
          'vodPlaylistedPlaybackUrls.result.playbackUrls.pauseBehavior',
          'vodPlaylistedPlaybackUrls.result.playbackUrls.pauseAdsResolution',
          'vodPlaylistedPlaybackUrls.result.playbackUrls.intraTitlePlaylist.[-].shouldShowOnScrubBar',
        ],
        require: ['ads'],
      },
      { remove: ['cuepointPlaylist', 'vodPlaybackUrls.result.playbackUrls.cuepoints'] },
    ],
    mpdPrune: [
      { url: '.mpd', period: { type: 'value', values: ['Ad', 'Draper'] } },
      { url: '.mpd', period: { type: 'base-url', contains: ['/interstitial/'] } },
    ],
    constants: { ue_adb_chk: 1 },
  },
  {
    // https://github.com/uBlockOrigin/uAssets/issues/34277
    id: 'mercadoplay',
    name: 'Mercado Play',
    domains: ['play.mercadolivre.com.br', 'play.mercadolibre.com.ar', 'play.mercadolibre.com.mx'],
    jsonEdit: [{ url: '-ssai-vod-', key: 'durationInSeconds', value: 0 }],
    mpdPrune: [
      { url: '/dash', period: { type: 'event-stream', scheme: 'urn:sva:advertising-wg:ad-id-signaling' } },
    ],
  },
  {
    // https://github.com/AdguardTeam/AdguardFilters/issues/171300
    id: 'pluto',
    name: 'Pluto TV',
    domains: ['pluto.tv'],
    jsonPrune: [{ remove: ['adBreaks.*'] }],
    hide: ['.pause-panel-ad-container', '.pauseAdContainer'],
  },
  {
    // uAssets, filters.txt (crunchyroll.com)
    id: 'crunchyroll',
    name: 'Crunchyroll',
    domains: ['crunchyroll.com'],
    jsonPrune: [{ remove: ['value.media.ad_breaks'] }],
  },
  {
    // https://github.com/AdguardTeam/AdguardFilters/issues/230981
    // https://github.com/AdguardTeam/AdguardFilters/issues/245677
    // O AdGuard não corta o manifesto em play.max.com porque isso tirava as
    // legendas em outros idiomas; fazemos igual.
    id: 'hbomax',
    name: 'HBO Max',
    domains: ['hbomax.com', 'max.com'],
    experimental: true,
    jsonPrune: [
      { remove: ['ssaiInfo', 'fallback.ssaiInfo', 'manifest.url'] },
      { remove: ['adtech-brightline', 'adtech-google-pal', 'adtech-iab-om'] },
    ],
    mpdPrune: [{ url: '.mpd', period: { type: 'unprotected' }, domains: ['hbomax.com'] }],
  },
  {
    // AdGuard Base (disneyplus.com)
    id: 'disneyplus',
    name: 'Disney+',
    domains: ['disneyplus.com'],
    experimental: true,
    jsonPrune: [{ remove: ['ads.metadata', 'ads.document', 'ads.dxc', 'ads.live', 'ads.vod'] }],
  },
];

/** O host é o domínio ou um subdomínio dele? */
export function onDomain(host: string, domains: string[]): boolean {
  const h = host.toLowerCase().replace(/\.$/, '');
  return domains.some((d) => h === d || h.endsWith(`.${d}`));
}

/** "play.hbomax.com" -> o serviço do HBO Max. */
export function serviceForHost(host: string, services: Service[] = SERVICES): Service | undefined {
  return services.find((s) => onDomain(host, s.domains));
}

/** Padrões de URL dos content scripts dos streamings (manifesto). */
export const STREAMING_MATCHES = SERVICES.flatMap((s) => s.domains.map((d) => `*://*.${d}/*`));
