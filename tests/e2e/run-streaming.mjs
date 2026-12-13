// Teste de ponta a ponta dos streamings com a extensão num Chromium de verdade.
// As páginas e respostas dos sites são simuladas (context.route): nada sai
// para a internet e não é preciso conta em nenhum serviço.
// Uso: npm run build && node tests/e2e/run-streaming.mjs
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ext = resolve(root, '.output/chrome-mv3');

const DRM = '<ContentProtection schemeIdUri="urn:uuid:edef8ba9-79d6-4ace-a3c8-27dcd51d21ed"/>';
const PRIME_MPD = `<?xml version="1.0"?><MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT100S">
<Period id="c1" start="PT0S"><AdaptationSet>${DRM}</AdaptationSet></Period>
<Period id="ad" start="PT40S"><SupplementalProperty value="Ad"/><AdaptationSet/></Period>
<Period id="c2" start="PT70S"><AdaptationSet>${DRM}</AdaptationSet></Period></MPD>`;

const page = (script) => `<!doctype html><html><body><div data-uia="pause-ad" id="pause">anúncio</div><script>${script}</script></body></html>`;

const NETFLIX = page(`
window.result = (async () => {
  const viaJson = await (await fetch('/playapi/manifest')).json();
  const viaParse = JSON.parse(await (await fetch('/playapi/manifest')).text());
  return { viaJson: 'adverts' in viaJson.result, viaParse: 'adverts' in viaParse.result, kept: viaJson.result.movieId === 1 };
})();`);

const PRIME = page(`
window.result = (async () => {
  const r = await fetch('https://cdn.primevideo.test/v/manifest.mpd');
  const fetchText = await r.text();
  const xhr = (type) => new Promise((ok) => {
    const x = new XMLHttpRequest();
    x.open('GET', 'https://cdn.primevideo.test/v/manifest.mpd');
    x.responseType = type;
    x.onload = () => ok(type === 'arraybuffer' ? new TextDecoder().decode(x.response) : x.responseText);
    x.send();
  });
  const gpr = await (await fetch('https://atv-ps.primevideo.com/cdp/catalog/GetPlaybackResources?asin=X&deviceAdInsertionTypeOverride=SSAI&desiredResources=PlaybackUrls%2CCuepointPlaylist%2CSubtitleUrls')).text();
  const videoAds = await fetch('https://prime.amazon.dev/getVideoAds?x=1').then(() => 'passou', () => 'bloqueado');
  return { url: r.url, fetchText, xhrText: await xhr('text'), xhrBuffer: await xhr('arraybuffer'), gpr, videoAds };
})();`);

const IMA = page(`
window.result = new Promise((ok) => {
  const s = document.createElement('script');
  s.src = 'https://imasdk.googleapis.com/js/sdkloader/ima3_dai.js';
  s.onload = () => ok('carregou');
  s.onerror = () => ok('bloqueado');
  document.head.append(s);
});`);

const cors = { 'access-control-allow-origin': '*' };

const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'adsb-')), {
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chromium' }),
  headless: true,
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});
let [sw] = context.serviceWorkers();
sw ??= await context.waitForEvent('serviceworker', { timeout: 10000 });
await new Promise((r) => setTimeout(r, 1500));

await context.route('**/*', (route) => {
  const url = new URL(route.request().url());
  const html = (body) => route.fulfill({ contentType: 'text/html; charset=utf-8', body });
  if (url.hostname === 'www.netflix.com') {
    if (url.pathname === '/playapi/manifest') return route.fulfill({ json: { result: { movieId: 1, adverts: { adBreaks: [{ t: 0 }] } } } });
    return html(NETFLIX);
  }
  if (url.hostname === 'www.primevideo.com') return html(PRIME);
  if (url.hostname === 'cdn.primevideo.test') return route.fulfill({ headers: cors, contentType: 'application/dash+xml', body: PRIME_MPD });
  if (url.pathname.endsWith('/GetPlaybackResources')) return route.fulfill({ headers: cors, body: url.search });
  if (url.hostname.endsWith('amazon.dev')) return route.fulfill({ headers: cors, body: '{}' });
  if (url.hostname === 'globoplay.globo.com' || url.hostname === 'www.exemplo.com') return html(IMA);
  if (url.hostname === 'imasdk.googleapis.com') return route.fulfill({ contentType: 'text/javascript', body: '' });
  return route.fulfill({ status: 404, body: '' });
});

const tab = await context.newPage();
const run = async (url) => {
  await tab.goto(url);
  const result = await tab.evaluate(() => window.result);
  if (typeof result === 'string') return result;
  const pauseHidden = await tab.evaluate(() => getComputedStyle(document.getElementById('pause')).display === 'none');
  return { ...result, pauseHidden };
};
const periods = (xml) => [...xml.matchAll(/<Period[^>]*id="(\w+)"/g)].map((m) => m[1]).join(',');

const netflix = await run('https://www.netflix.com/watch/1');
const prime = await run('https://www.primevideo.com/detail/X');
const globo = await run('https://globoplay.globo.com/v/1/');
const other = await run('https://www.exemplo.com/');

// Com o streaming desligado no popup, a resposta chega intacta.
await sw.evaluate(() => chrome.storage.local.set({ streamingOff: ['netflix'] }));
await tab.waitForTimeout(500);
const netflixOff = await run('https://www.netflix.com/watch/1');
await context.close();

const checks = {
  'Netflix: adverts removido (Response.json)': netflix.viaJson === false,
  'Netflix: adverts removido (JSON.parse)': netflix.viaParse === false,
  'Netflix: resto da resposta intacto': netflix.kept === true,
  'Netflix: anúncio da pausa escondido': netflix.pauseHidden === true,
  'Prime: período de anúncio cortado (fetch)': periods(prime.fetchText) === 'c1,c2',
  'Prime: período de anúncio cortado (XHR texto)': periods(prime.xhrText) === 'c1,c2',
  'Prime: período de anúncio cortado (XHR arraybuffer)': periods(prime.xhrBuffer) === 'c1,c2',
  'Prime: response.url preservado': prime.url === 'https://cdn.primevideo.test/v/manifest.mpd',
  'Prime: duração total refeita': prime.fetchText.includes('mediaPresentationDuration="PT70S"'),
  'Prime: sem deviceAdInsertionTypeOverride': !prime.gpr.includes('deviceAdInsertionTypeOverride'),
  'Prime: sem CuepointPlaylist': !prime.gpr.includes('CuepointPlaylist') && prime.gpr.includes('PlaybackUrls%2CSubtitleUrls'),
  'Prime: getVideoAds bloqueado': prime.videoAds === 'bloqueado',
  'Globoplay: SDK do Google liberado': globo === 'carregou',
  'Outros sites: SDK do Google segue bloqueado': other === 'bloqueado',
  'Netflix desligado: resposta intacta': netflixOff.viaJson === true && netflixOff.pauseHidden === false,
};

let ok = true;
for (const [name, pass] of Object.entries(checks)) {
  console.log(`${pass ? 'ok  ' : 'FALHOU'} ${name}`);
  ok &&= pass;
}
if (!ok) console.log({ netflix, prime, globo, other, netflixOff });
process.exit(ok ? 0 : 1);
