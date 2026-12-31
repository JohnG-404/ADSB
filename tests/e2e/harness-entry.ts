// Página de teste: instala o hook como a extensão faz e cria um "worker do
// player" falso que baixa a playlist mestre e a de mídia, igual ao player.
import { installWorkerHook } from '../../src/twitch/page/hook-worker';
import { handleAdMessage } from '../../src/twitch/page/ad-messages';
import { WORKER_CODE } from '../../src/twitch/generated/worker-code';

const events: unknown[] = [];
(window as unknown as { adsbEvents: unknown[] }).adsbEvents = events;
installWorkerHook(
  WORKER_CODE,
  (m) => {
    events.push(m);
    handleAdMessage(m);
  },
  () => [{ type: 'config', enabled: true }],
);

// Cada 'start' faz o player baixar as playlists de novo, como numa atualização.
const playerSource = `// amazon-ivs-wasmworker (falso)
let url;
self.onmessage = async () => {
  if (!url) {
    const master = await (await fetch('https://usher.ttvnw.net/api/channel/hls/canal.m3u8?sig=a&token=b')).text();
    url = master.split('\\n').find((l) => l.includes('720p60.m3u8'));
  }
  const media = await (await fetch(url)).text();
  self.postMessage({ media });
};`;
const worker = new Worker(URL.createObjectURL(new Blob([playerSource])));
(window as unknown as { poll: () => Promise<{ media: string }> }).poll = () =>
  new Promise((done) => {
    worker.onmessage = (e) => done(e.data);
    worker.postMessage('start');
  });
