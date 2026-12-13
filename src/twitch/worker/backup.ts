// Busca uma playlist alternativa, sem anúncio, para o mesmo canal.
//
// A Twitch decide se vai inserir anúncio conforme o "tipo de player" e a
// plataforma pedidos no token de acesso. Alguns tipos (embed, popout,
// autoplay...) costumam vir sem anúncio. Pedimos um token novo com esses
// tipos, um por vez, até achar uma playlist limpa.

import { analyzeMediaPlaylist } from '../detect';
import type { GqlHeaders } from '../messages';
import { parseMasterPlaylist, pickClosestVariant, type Variant } from '../playlist';

/** Client-ID público do site da Twitch, usado quando ainda não capturamos o da página. */
export const DEFAULT_CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';

export interface BackupOption {
  playerType: string;
  platform: string;
}

/** Ordem de tentativa. Ajustável sem mudar o resto do código. */
export const BACKUP_OPTIONS: readonly BackupOption[] = [
  { playerType: 'embed', platform: 'web' },
  { playerType: 'popout', platform: 'web' },
  { playerType: 'autoplay', platform: 'android' },
  { playerType: 'site', platform: 'ios' },
];

const ACCESS_TOKEN_QUERY =
  'query PlaybackAccessToken_Template($login: String!, $isLive: Boolean!, $vodID: ID!, $isVod: Boolean!, $playerType: String!, $platform: String!) {' +
  '  streamPlaybackAccessToken(channelName: $login, params: {platform: $platform, playerBackend: "mediaplayer", playerType: $playerType}) @include(if: $isLive) { value signature __typename }' +
  '  videoPlaybackAccessToken(id: $vodID, params: {platform: $platform, playerBackend: "mediaplayer", playerType: $playerType}) @include(if: $isVod) { value signature __typename }' +
  '}';

export interface AccessToken {
  value: string;
  signature: string;
}

type FetchFn = typeof fetch;

export async function fetchAccessToken(
  doFetch: FetchFn,
  channel: string,
  option: BackupOption,
  headers: GqlHeaders,
): Promise<AccessToken | undefined> {
  const h: Record<string, string> = { 'Content-Type': 'text/plain;charset=UTF-8' };
  for (const [k, v] of Object.entries(headers)) if (v) h[k] = v;
  h['Client-ID'] ??= DEFAULT_CLIENT_ID;
  const res = await doFetch('https://gql.twitch.tv/gql', {
    method: 'POST',
    headers: h,
    body: JSON.stringify({
      operationName: 'PlaybackAccessToken_Template',
      query: ACCESS_TOKEN_QUERY,
      variables: { isLive: true, login: channel, isVod: false, vodID: '', playerType: option.playerType, platform: option.platform },
    }),
  });
  if (!res.ok) return undefined;
  const json = (await res.json()) as { data?: { streamPlaybackAccessToken?: AccessToken | null } };
  const token = json.data?.streamPlaybackAccessToken;
  return token?.value && token.signature ? { value: token.value, signature: token.signature } : undefined;
}

/** Monta a URL da playlist mestre com o token novo, mantendo os outros parâmetros da original. */
export function buildUsherUrl(originalMasterUrl: string, token: AccessToken): string {
  const url = new URL(originalMasterUrl);
  url.searchParams.set('sig', token.signature);
  url.searchParams.set('token', token.value);
  url.searchParams.set('p', String(Math.floor(Math.random() * 1e7)));
  return url.toString();
}

export interface BackupResult {
  option: BackupOption;
  masterUrl: string;
  variant: Variant;
  playlist: string;
}

export interface BackupRequest {
  channel: string;
  originalMasterUrl: string;
  wanted: Pick<Variant, 'resolution' | 'frameRate'>;
  headers: GqlHeaders;
}

/** Guarda por canal a última opção que funcionou, para tentar ela primeiro. */
const lastGood = new Map<string, { option: BackupOption; masterUrl: string; variants: Variant[] }>();

export function clearBackupCache(channel?: string): void {
  if (channel) lastGood.delete(channel);
  else lastGood.clear();
}

async function tryVariants(doFetch: FetchFn, variants: Variant[], req: BackupRequest): Promise<{ variant: Variant; playlist: string } | undefined> {
  const variant = pickClosestVariant(variants, req.wanted);
  if (!variant) return undefined;
  const res = await doFetch(variant.url);
  if (!res.ok) return undefined;
  const playlist = await res.text();
  return analyzeMediaPlaylist(playlist).hasAds ? undefined : { variant, playlist };
}

export async function findCleanPlaylist(doFetch: FetchFn, req: BackupRequest): Promise<BackupResult | undefined> {
  const cached = lastGood.get(req.channel);
  if (cached) {
    try {
      const hit = await tryVariants(doFetch, cached.variants, req);
      if (hit) return { option: cached.option, masterUrl: cached.masterUrl, ...hit };
    } catch {
      // segue para as outras opções
    }
    lastGood.delete(req.channel);
  }
  for (const option of BACKUP_OPTIONS) {
    try {
      const token = await fetchAccessToken(doFetch, req.channel, option, req.headers);
      if (!token) continue;
      const masterUrl = buildUsherUrl(req.originalMasterUrl, token);
      const res = await doFetch(masterUrl);
      if (!res.ok) continue;
      const variants = parseMasterPlaylist(await res.text(), masterUrl);
      const hit = await tryVariants(doFetch, variants, req);
      if (!hit) continue;
      lastGood.set(req.channel, { option, masterUrl, variants });
      return { option, masterUrl, ...hit };
    } catch {
      // tenta a próxima opção
    }
  }
  return undefined;
}
