// Página de teste: instala o hook como a extensão faz e cria um "worker do
// player" falso que baixa a playlist mestre e a de mídia, igual ao player.
import { installWorkerHook } from '../../src/twitch/page/hook-worker';
import { WORKER_CODE } from '../../src/twitch/generated/worker-code';

const events: unknown[] = [];
(window as unknown as { adsbEvents: unknown[] }).adsbEvents = events;
installWorkerHook(WORKER_CODE, (m) => events.push(m), () => [{ type: 'config', enabled: true }]);

const playerSource = `// amazon-ivs-wasmworker (falso)
self.onmessage = async () => {
  const master = await (await fetch('https://usher.ttvnw.net/api/channel/hls/canal.m3u8?sig=a&token=b')).text();
  const url = master.split('\\n').find((l) => l.includes('720p60.m3u8'));
  const media = await (await fetch(url)).text();
  self.postMessage({ media });
};`;
const worker = new Worker(URL.createObjectURL(new Blob([playerSource])));
worker.onmessage = (e) => ((window as unknown as { result: unknown }).result = e.data);
worker.postMessage('start');
