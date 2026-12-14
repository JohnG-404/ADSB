// Confere no Chromium de verdade que o script PAC gerado é válido e manda só
// a playlist da Twitch para o proxy. Um proxy local anota os destinos.
// Uso: node tests/e2e/run-proxy-pac.mjs
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const mod = await build({ entryPoints: [resolve(root, 'src/shared/proxy.ts')], bundle: true, write: false, format: 'esm' });
const { buildPacScript } = await import(`data:text/javascript,${encodeURIComponent(mod.outputFiles[0].text)}`);

const seen = [];
// O mesmo servidor serve o script PAC (GET /proxy.pac) e faz o papel de proxy.
let pac = '';
const proxy = createServer((req, res) => {
  res.setHeader('content-type', 'application/x-ns-proxy-autoconfig');
  res.end(pac);
}).listen(0);
proxy.on('connect', (req, socket) => {
  seen.push(req.url.split(':')[0]);
  socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
});
const port = proxy.address().port;
pac = buildPacScript({ enabled: true, scheme: 'http', host: '127.0.0.1', port });

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chromium' }),
  args: [`--proxy-pac-url=http://127.0.0.1:${port}/proxy.pac`],
});
const page = await browser.newPage();
for (const url of [
  'https://usher.ttvnw.net/api/channel/hls/canal.m3u8',
  'https://abc.playlist.ttvnw.net/v1/playlist/x.m3u8',
  'https://video-edge-1.gru01.abs.hls.ttvnw.net/v1/segment/x.ts',
  'https://example.invalid/',
]) {
  await page.goto(url, { timeout: 8000 }).catch(() => undefined);
}
await browser.close();
proxy.close();

console.log('pelo proxy:', seen);
const ok =
  seen.includes('usher.ttvnw.net') &&
  seen.includes('abc.playlist.ttvnw.net') &&
  !seen.includes('video-edge-1.gru01.abs.hls.ttvnw.net') &&
  !seen.includes('example.invalid');
console.log(ok ? 'OK: só as playlists da Twitch passaram pelo proxy' : 'FALHOU');
process.exit(ok ? 0 : 1);
