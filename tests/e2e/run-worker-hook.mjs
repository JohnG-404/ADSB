// Teste de integração do hook do worker num Chromium de verdade, sem a Twitch:
// as respostas da Twitch são simuladas com playlists de tests/fixtures.
// Uso: node tests/e2e/run-worker-hook.mjs
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fx = (n) => readFileSync(resolve(root, 'tests/fixtures/playlists', n), 'utf8');

const bundle = await build({ entryPoints: [resolve(root, 'tests/e2e/harness-entry.ts')], bundle: true, write: false, format: 'iife' });
const server = createServer((req, res) => {
  if (req.url === '/harness.js') return res.end(bundle.outputFiles[0].text);
  res.setHeader('content-type', 'text/html');
  res.end('<!doctype html><div><video></video></div><script src="/harness.js"></script>');
}).listen(0);
const port = server.address().port;

// O que as playlists devolvem muda durante o teste.
let channelHasAd = true;
let cleanBackup = true;

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const context = await browser.newContext();
await context.route('**/*', (route) => {
  const url = route.request().url();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  if (url.startsWith('https://gql.twitch.tv/')) {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const t = JSON.parse(route.request().postData()).variables.playerType;
    return route.fulfill({ headers: cors, json: { data: { streamPlaybackAccessToken: { value: `tok-${t}`, signature: 's' } } } });
  }
  if (url.startsWith('https://usher.ttvnw.net/')) {
    const tok = new URL(url).searchParams.get('token');
    const type = tok.startsWith('tok-') ? tok.slice(4) : 'main';
    return route.fulfill({ headers: cors, body: fx('master.m3u8').replaceAll('/v1/playlist/', `/v1/playlist/${type}/`) });
  }
  if (url.includes('/v1/playlist/main/') || url.includes('/v1/playlist/embed/')) return route.fulfill({ headers: cors, body: fx(channelHasAd ? 'ad-midroll.m3u8' : 'live.m3u8') });
  if (url.includes('/v1/playlist/popout/')) return route.fulfill({ headers: cors, body: fx(cleanBackup ? 'live.m3u8' : 'ad-midroll.m3u8') });
  if (url.includes('ttvnw.net') || url.includes('twitch.tv')) return route.fulfill({ status: 404, headers: cors, body: '' });
  return route.continue();
});

const page = await context.newPage();
await page.goto(`http://localhost:${port}/`);
await page.waitForFunction(() => window.poll, null, { timeout: 10000 });

/** Uma atualização da playlist e o que aparece na tela depois dela. */
async function poll() {
  const { media } = await page.evaluate(() => window.poll());
  return page.evaluate((m) => ({ media: m, notice: document.getElementById('adsb-overlay')?.textContent ?? '', muted: document.querySelector('video').muted }), media);
}

const failures = [];
const check = (ok, what) => (ok ? console.log('OK: ' + what) : failures.push(what));

const replaced = await poll();
check(replaced.media.includes('live-1000.ts') && !replaced.media.includes('stitched-ad'), 'o player recebeu a playlist limpa');
check(!replaced.notice && !replaced.muted, 'com alternativa limpa não há aviso');

cleanBackup = false;
const lost = await poll();
check(!lost.media.includes('stitched-ad'), 'sem alternativa, o anúncio sai da playlist');
check(lost.notice.includes('Anúncio bloqueado') && lost.muted, 'sem alternativa no meio do intervalo, aparece o aviso e o vídeo fica mudo');

// O player da Twitch pode redesenhar a área e apagar o aviso.
await page.evaluate(() => document.getElementById('adsb-overlay')?.remove());
const redrawn = await poll();
check(redrawn.notice !== '', 'o aviso volta se a página o remover');

channelHasAd = false;
const ended = await poll();
check(!ended.notice && !ended.muted, 'no fim do intervalo o aviso some e o som volta');

const events = await page.evaluate(() => window.adsbEvents);
check(events.some((e) => e.type === 'ad-start' && e.replaced === true), 'o intervalo foi registrado');
await browser.close();
server.close();

console.log(JSON.stringify(events));
if (failures.length) console.log('FALHOU: ' + failures.join('; '));
process.exit(failures.length ? 1 : 0);
