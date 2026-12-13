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

/** Uma alternativa pronta: token já pedido e qualidades já conhecidas. */
interface Candidate {
  option: BackupOption;
  masterUrl: string;
  variants: Variant[];
}

/** Tokens da Twitch duram alguns minutos; renovamos antes disso. */
export const CANDIDATE_TTL_MS = 4 * 60 * 1000;

interface ChannelCache {
  at: number;
  candidates: Promise<Candidate[]>;
  /** Opção em uso no intervalo atual. Ficamos nela para não trocar de stream a cada atualização. */
  current?: BackupOption;
}

const cache = new Map<string, ChannelCache>();

export function clearBackupCache(channel?: string): void {
  if (channel) cache.delete(channel);
  else cache.clear();
}

async function loadCandidate(doFetch: FetchFn, channel: string, originalMasterUrl: string, option: BackupOption, headers: GqlHeaders): Promise<Candidate | undefined> {
  try {
    const token = await fetchAccessToken(doFetch, channel, option, headers);
    if (!token) return undefined;
    const masterUrl = buildUsherUrl(originalMasterUrl, token);
    const res = await doFetch(masterUrl);
    if (!res.ok) return undefined;
    const variants = parseMasterPlaylist(await res.text(), masterUrl);
    return variants.length > 0 ? { option, masterUrl, variants } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Pede, em paralelo, os tokens e as playlists mestre de todas as opções
 * alternativas. Chamado assim que a live abre, para que no início do anúncio
 * só falte baixar a playlist de mídia (menos tempo de travada).
 */
export function prepareBackups(doFetch: FetchFn, channel: string, originalMasterUrl: string, headers: GqlHeaders, now = Date.now()): Promise<Candidate[]> {
  const cached = cache.get(channel);
  if (cached && now - cached.at < CANDIDATE_TTL_MS) return cached.candidates;
  const candidates = Promise.all(BACKUP_OPTIONS.map((o) => loadCandidate(doFetch, channel, originalMasterUrl, o, headers))).then((list) =>
    list.filter((c): c is Candidate => c !== undefined),
  );
  cache.set(channel, { at: now, candidates, current: cached?.current });
  return candidates;
}

function pixels(resolution: string): number {
  const [w, h] = resolution.split('x').map(Number);
  return (w ?? 0) * (h ?? 0);
}

/** Nota para comparar alternativas: igual à qualidade atual vale mais; depois, a maior. */
export function qualityScore(variant: Variant, wanted: Pick<Variant, 'resolution' | 'frameRate'>): number {
  const sameRes = variant.resolution === wanted.resolution;
  const sameFps = Math.round(variant.frameRate) === Math.round(wanted.frameRate);
  return (sameRes ? 2e7 : 0) + (sameRes && sameFps ? 1e7 : 0) + Math.min(pixels(variant.resolution), 9e6) + variant.frameRate;
}

async function tryCandidate(doFetch: FetchFn, c: Candidate, req: BackupRequest): Promise<BackupResult | undefined> {
  const variant = pickClosestVariant(c.variants, req.wanted);
  if (!variant) return undefined;
  try {
    const res = await doFetch(variant.url);
    if (!res.ok) return undefined;
    const playlist = await res.text();
    return analyzeMediaPlaylist(playlist).hasAds ? undefined : { option: c.option, masterUrl: c.masterUrl, variant, playlist };
  } catch {
    return undefined;
  }
}

async function bestOf(doFetch: FetchFn, candidates: Candidate[], req: BackupRequest, current?: BackupOption): Promise<BackupResult | undefined> {
  // Se já estamos numa alternativa e ela continua limpa, ficamos nela:
  // trocar de stream no meio do intervalo causa outra travada.
  const sticky = current && candidates.find((c) => c.option === current);
  if (sticky) {
    const hit = await tryCandidate(doFetch, sticky, req);
    if (hit) return hit;
  }
  const results = await Promise.all(candidates.map((c) => tryCandidate(doFetch, c, req)));
  let best: BackupResult | undefined;
  for (const r of results) if (r && (!best || qualityScore(r.variant, req.wanted) > qualityScore(best.variant, req.wanted))) best = r;
  return best;
}

export async function findCleanPlaylist(doFetch: FetchFn, req: BackupRequest, now = Date.now()): Promise<BackupResult | undefined> {
  let candidates = await prepareBackups(doFetch, req.channel, req.originalMasterUrl, req.headers, now);
  let best = await bestOf(doFetch, candidates, req, cache.get(req.channel)?.current);
  if (!best) {
    // Tokens podem ter expirado ou sido pedidos antes de termos os cabeçalhos: tenta de novo uma vez.
    cache.delete(req.channel);
    candidates = await prepareBackups(doFetch, req.channel, req.originalMasterUrl, req.headers, now);
    best = await bestOf(doFetch, candidates, req);
  }
  const entry = cache.get(req.channel);
  if (entry) entry.current = best?.option;
  return best;
}

/** Fim do intervalo: a próxima escolha começa do zero. */
export function endBackup(channel: string): void {
  const entry = cache.get(channel);
  if (entry) entry.current = undefined;
}
