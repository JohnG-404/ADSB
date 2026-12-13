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
  res.end('<!doctype html><script src="/harness.js"></script>');
}).listen(0);
const port = server.address().port;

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
  if (url.includes('/v1/playlist/main/') || url.includes('/v1/playlist/embed/')) return route.fulfill({ headers: cors, body: fx('ad-midroll.m3u8') });
  if (url.includes('/v1/playlist/popout/')) return route.fulfill({ headers: cors, body: fx('live.m3u8') });
  if (url.includes('ttvnw.net') || url.includes('twitch.tv')) return route.fulfill({ status: 404, headers: cors, body: '' });
  return route.continue();
});

const page = await context.newPage();
await page.goto(`http://localhost:${port}/`);
await page.waitForFunction(() => window.result, null, { timeout: 10000 });
const result = await page.evaluate(() => ({ result: window.result, events: window.adsbEvents }));
await browser.close();
server.close();

const ok = result.result.media.includes('live-1000.ts') && !result.result.media.includes('stitched-ad') && result.events.some((e) => e.type === 'ad-start' && e.replaced === true);
console.log(JSON.stringify(result.events));
console.log(ok ? 'OK: o player recebeu a playlist limpa' : 'FALHOU:\n' + result.result.media);
process.exit(ok ? 0 : 1);
