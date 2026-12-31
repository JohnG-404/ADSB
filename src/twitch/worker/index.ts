// Código que roda DENTRO do Web Worker do player da Twitch.
//
// A página (mundo MAIN) cria o worker com este código na frente do código
// original da Twitch. Aqui trocamos self.fetch para ver cada playlist que o
// player baixa:
//  - playlist mestre (usher.ttvnw.net): guardamos as qualidades e o canal;
//  - playlist de mídia: se tiver anúncio, buscamos uma alternativa limpa;
//    se não houver, removemos os segmentos de anúncio e avisamos a página
//    para silenciar e cobrir o vídeo (plano B).
//
// Este arquivo é empacotado sozinho (scripts/build-worker.mjs) e vira uma
// string; por isso não pode depender de APIs de extensão.

import { analyzeMediaPlaylist, stripAds } from '../detect';
import { ADSB_KEY, isAdsbMessage, type FromWorker, type GqlHeaders, type ToWorker } from '../messages';
import { channelFromMasterUrl, parseMasterPlaylist } from '../playlist';
import { clearBackupCache, endBackup, findCleanPlaylist, prepareBackups } from './backup';

// Tipagem mínima do escopo do worker (o projeto compila com a lib DOM).
declare const self: {
  fetch: typeof fetch;
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
};

interface MediaInfo {
  channel: string;
  masterUrl: string;
  resolution: string;
  frameRate: number;
}

const state = {
  enabled: true,
  headers: {} as GqlHeaders,
  /** URL da playlist de mídia -> de onde ela veio. */
  media: new Map<string, MediaInfo>(),
  /** Canais em intervalo comercial agora. */
  inAd: new Set<string>(),
};

function post(msg: FromWorker extends infer M ? (M extends unknown ? Omit<M, typeof ADSB_KEY> : never) : never): void {
  self.postMessage({ [ADSB_KEY]: true, ...msg });
}

self.addEventListener('message', (event: MessageEvent) => {
  const data = event.data as unknown;
  if (!isAdsbMessage(data)) return;
  // Nosso listener é registrado antes do código da Twitch, então dá para
  // impedir que o player receba mensagens que não são dele.
  event.stopImmediatePropagation();
  const msg = data as ToWorker;
  if (msg.type === 'config') state.enabled = msg.enabled;
  else if (msg.type === 'headers') state.headers = { ...state.headers, ...msg.headers };
});

const realFetch: typeof fetch = self.fetch.bind(self);

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function withText(original: Response, text: string): Response {
  return new Response(text, { status: original.status, statusText: original.statusText, headers: original.headers });
}

async function handleMaster(url: string, channel: string, res: Response): Promise<Response> {
  const text = await res.text();
  for (const v of parseMasterPlaylist(text, url)) {
    state.media.set(v.url, { channel, masterUrl: url, resolution: v.resolution, frameRate: v.frameRate });
  }
  // Nova sessão de playlist: descarta alternativas antigas e já prepara as novas,
  // para que no início de um anúncio só falte baixar a playlist de mídia.
  clearBackupCache(channel);
  void prepareBackups(realFetch, channel, url, state.headers).catch(() => undefined);
  return withText(res, text);
}

async function handleMedia(info: MediaInfo, res: Response): Promise<Response> {
  const text = await res.text();
  const analysis = analyzeMediaPlaylist(text);
  const wasInAd = state.inAd.has(info.channel);

  if (!analysis.hasAds) {
    if (wasInAd) {
      state.inAd.delete(info.channel);
      endBackup(info.channel);
      post({ type: 'ad-end', channel: info.channel });
    }
    return withText(res, text);
  }

  const backup = await findCleanPlaylist(realFetch, {
    channel: info.channel,
    originalMasterUrl: info.masterUrl,
    wanted: { resolution: info.resolution, frameRate: info.frameRate },
    headers: state.headers,
  });

  if (!wasInAd) {
    state.inAd.add(info.channel);
    post({ type: 'ad-start', channel: info.channel, replaced: backup !== undefined });
  } else {
    // A alternativa pode aparecer ou sumir no meio do intervalo: a página precisa
    // saber para tirar ou pôr o aviso.
    post({ type: backup ? 'ad-replaced' : 'ad-uncovered', channel: info.channel });
  }

  if (backup) return withText(res, backup.playlist);
  return withText(res, stripAds(text));
}

self.fetch = async function adsbFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = urlOf(input);
  if (!state.enabled || !url.includes('.m3u8')) return realFetch(input, init);

  const channel = channelFromMasterUrl(url);
  const info = channel ? undefined : state.media.get(url);
  if (!channel && !info) return realFetch(input, init);

  const res = await realFetch(input, init);
  if (!res.ok) return res;
  try {
    if (channel) return await handleMaster(url, channel, res.clone());
    return await handleMedia(info!, res.clone());
  } catch (err) {
    post({ type: 'log', message: `erro ao tratar playlist: ${String(err)}` });
    return res;
  }
};
