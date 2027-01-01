// Detecção de anúncios inseridos pelo servidor (SSAI) nas playlists da Twitch.
//
// Durante um intervalo comercial a Twitch troca os segmentos da live por
// segmentos de anúncio na própria playlist de mídia. Eles aparecem com:
//  - uma tag #EXT-X-DATERANGE com CLASS="twitch-stitched-ad" (ou parecida);
//  - um título de segmento (depois da vírgula no #EXTINF) diferente de "live";
//  - às vezes a marca X-TV-TWITCH-AD em atributos.
// Os marcadores ficam numa lista para que, quando a Twitch mudar o formato,
// a correção seja só acrescentar um item aqui e um arquivo de teste.

import { parseMediaPlaylist, serializeMediaPlaylist, type MediaPlaylist, type Segment } from './playlist';

export const AD_MARKERS: readonly string[] = [
  'stitched-ad',
  'twitch-stitched-ad',
  'X-TV-TWITCH-AD',
  'twitch-ad-quartile',
];

/**
 * Anúncios mostrados em volta da live, que não trocam os segmentos. A marcação
 * sai da playlist, mas não conta como intervalo: cobrir o vídeo esconderia a live.
 */
const DISPLAY_AD_MARKERS: readonly string[] = ['twitch-maf-ad'];

export function stripDisplayAds(text: string): string {
  return text
    .split('\n')
    .filter((line) => !(line.startsWith('#EXT-X-DATERANGE') && DISPLAY_AD_MARKERS.some((m) => line.includes(m))))
    .join('\n');
}

/** Títulos usados pelos segmentos de conteúdo ao vivo. */
const LIVE_TITLES = new Set(['live']);

export function hasAdMarkers(text: string): boolean {
  return AD_MARKERS.some((m) => text.includes(m));
}

function isAdSegment(segment: Segment, liveTitledPlaylist: boolean): boolean {
  if (segment.tags.some((t) => t.startsWith('#EXT-X-DATERANGE') && hasAdMarkers(t))) return true;
  // Só confiamos no título quando a playlist usa títulos (as lives usam "live").
  if (liveTitledPlaylist && !LIVE_TITLES.has(segment.title)) return true;
  return false;
}

export interface AdAnalysis {
  /** A playlist tem algum sinal de anúncio. */
  hasAds: boolean;
  /** Quantos segmentos são anúncio. */
  adSegments: number;
  /** Quantos segmentos são da live. */
  liveSegments: number;
}

export function analyzeMediaPlaylist(text: string): AdAnalysis {
  const p = parseMediaPlaylist(text);
  const titled = p.segments.some((s) => LIVE_TITLES.has(s.title));
  let adSegments = 0;
  for (const s of p.segments) if (isAdSegment(s, titled)) adSegments++;
  const markers = hasAdMarkers(text);
  return {
    hasAds: markers || adSegments > 0,
    adSegments,
    liveSegments: p.segments.length - adSegments,
  };
}

/**
 * Remove da playlist os segmentos de anúncio, as marcações de anúncio e as
 * tags de pré-carregamento (#EXT-X-TWITCH-PREFETCH), que durante o intervalo
 * apontam para segmentos de anúncio.
 *
 * Se todos os segmentos forem anúncio, a playlist resultante fica sem
 * segmentos e o player espera; por isso a página também silencia e cobre o
 * vídeo nesse caso (plano B).
 */
export function stripAds(input: string): string {
  const text = stripDisplayAds(input);
  if (!analyzeMediaPlaylist(text).hasAds) return text;
  const p = parseMediaPlaylist(text);
  const titled = p.segments.some((s) => LIVE_TITLES.has(s.title));
  const cleanTags = (tags: string[]) => tags.filter((t) => !(t.startsWith('#EXT-X-DATERANGE') && hasAdMarkers(t)));
  // Segmentos removidos do início deslocam a numeração (#EXT-X-MEDIA-SEQUENCE).
  let leadingRemoved = 0;
  for (const s of p.segments) {
    if (!isAdSegment(s, titled)) break;
    leadingRemoved++;
  }
  const header = cleanTags(p.header).map((t) => {
    if (leadingRemoved === 0 || !t.startsWith('#EXT-X-MEDIA-SEQUENCE:')) return t;
    const seq = Number(t.slice('#EXT-X-MEDIA-SEQUENCE:'.length));
    return Number.isFinite(seq) ? `#EXT-X-MEDIA-SEQUENCE:${seq + leadingRemoved}` : t;
  });
  const out: MediaPlaylist = {
    header,
    segments: p.segments
      .filter((s) => !isAdSegment(s, titled))
      .map((s) => ({ ...s, tags: cleanTags(s.tags) })),
    trailer: cleanTags(p.trailer).filter((t) => !t.startsWith('#EXT-X-TWITCH-PREFETCH')),
  };
  return serializeMediaPlaylist(out);
}
