// Leitura de playlists HLS (.m3u8) da Twitch.
// Este módulo é puro (sem APIs do navegador) para poder rodar dentro do
// Web Worker do player e nos testes.

export interface Variant {
  /** URL da playlist de mídia desta qualidade. */
  url: string;
  /** Ex.: "1920x1080". Vazio para "audio_only". */
  resolution: string;
  frameRate: number;
  bandwidth: number;
  /** Nome do grupo de vídeo (ex.: "chunked", "720p60"). */
  video: string;
}

const STREAM_INF = '#EXT-X-STREAM-INF:';

/** Lê os atributos de uma tag HLS: KEY=VALUE,KEY="VALUE COM, VÍRGULA". */
export function parseAttributes(input: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input)) !== null) {
    const key = m[1]!;
    let value = m[2]!;
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    out[key] = value;
  }
  return out;
}

/** Lista as qualidades de uma playlist mestre (a que vem de usher.ttvnw.net). */
export function parseMasterPlaylist(text: string, baseUrl?: string): Variant[] {
  const lines = text.split(/\r?\n/);
  const variants: Variant[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (!line.startsWith(STREAM_INF)) continue;
    const attrs = parseAttributes(line.slice(STREAM_INF.length));
    // A URL é a próxima linha que não é comentário.
    let j = i + 1;
    while (j < lines.length && (lines[j]!.trim() === '' || lines[j]!.trim().startsWith('#'))) j++;
    const rawUrl = lines[j]?.trim();
    if (!rawUrl) continue;
    variants.push({
      url: baseUrl ? new URL(rawUrl, baseUrl).toString() : rawUrl,
      resolution: attrs['RESOLUTION'] ?? '',
      frameRate: Number(attrs['FRAME-RATE'] ?? 0),
      bandwidth: Number(attrs['BANDWIDTH'] ?? 0),
      video: attrs['VIDEO'] ?? '',
    });
    i = j;
  }
  return variants;
}

function pixels(resolution: string): number {
  const [w, h] = resolution.split('x').map(Number);
  return (w ?? 0) * (h ?? 0);
}

/**
 * Escolhe na lista a qualidade mais parecida com a desejada:
 * mesma resolução e frame rate se existir; senão a maior que não passe dela;
 * senão a menor disponível.
 */
export function pickClosestVariant(variants: Variant[], wanted: Pick<Variant, 'resolution' | 'frameRate'>): Variant | undefined {
  const video = variants.filter((v) => v.resolution !== '');
  if (video.length === 0) return variants[0];
  const exact = video.find((v) => v.resolution === wanted.resolution && Math.round(v.frameRate) === Math.round(wanted.frameRate));
  if (exact) return exact;
  const sameRes = video.find((v) => v.resolution === wanted.resolution);
  if (sameRes) return sameRes;
  const target = pixels(wanted.resolution);
  const sorted = [...video].sort((a, b) => pixels(b.resolution) - pixels(a.resolution) || b.frameRate - a.frameRate);
  return sorted.find((v) => pixels(v.resolution) <= target) ?? sorted.at(-1);
}

/** Um segmento de mídia com todas as tags que vêm antes dele. */
export interface Segment {
  tags: string[];
  title: string;
  uri: string;
}

export interface MediaPlaylist {
  /** Tags do cabeçalho (antes do primeiro segmento). */
  header: string[];
  segments: Segment[];
  /** Tags que sobram depois do último segmento (ex.: #EXT-X-TWITCH-PREFETCH). */
  trailer: string[];
}

export function parseMediaPlaylist(text: string): MediaPlaylist {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  const header: string[] = [];
  const segments: Segment[] = [];
  let pending: string[] = [];
  let seenSegment = false;
  let title = '';
  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith('#')) {
      if (line.startsWith('#EXTINF:')) {
        const comma = line.indexOf(',');
        title = comma >= 0 ? line.slice(comma + 1) : '';
        seenSegment = true;
      }
      if (!seenSegment && segments.length === 0 && !isSegmentScopedTag(line)) header.push(line);
      else pending.push(line);
      continue;
    }
    segments.push({ tags: pending, title, uri: line });
    pending = [];
    title = '';
    seenSegment = false;
  }
  return { header, segments, trailer: pending };
}

/** Tags que pertencem ao próximo segmento, mesmo quando aparecem antes do primeiro. */
function isSegmentScopedTag(line: string): boolean {
  return (
    line.startsWith('#EXT-X-PROGRAM-DATE-TIME') ||
    line.startsWith('#EXT-X-DATERANGE') ||
    line.startsWith('#EXT-X-DISCONTINUITY') ||
    line.startsWith('#EXTINF:')
  );
}

export function serializeMediaPlaylist(p: MediaPlaylist): string {
  const out = [...p.header];
  for (const s of p.segments) out.push(...s.tags, s.uri);
  out.push(...p.trailer);
  return out.join('\n') + '\n';
}

/** Ex.: https://usher.ttvnw.net/api/channel/hls/gaules.m3u8?... -> "gaules" */
export function channelFromMasterUrl(url: string): string | undefined {
  const m = /usher\.ttvnw\.net\/api\/(?:v2\/)?channel\/hls\/([^/.?]+)\.m3u8/i.exec(url);
  return m?.[1]?.toLowerCase();
}
