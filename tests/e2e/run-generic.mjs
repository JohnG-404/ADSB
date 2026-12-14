// Teste de ponta a ponta do bloqueio genérico com a extensão carregada num
// Chromium de verdade: regras de rede (DNR) e filtros cosméticos.
// Uso: npm run build && node tests/e2e/run-generic.mjs
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ext = resolve(root, '.output/chrome-mv3');

const html = `<!doctype html><body>
<div id="conteudo">conteúdo</div>
<div class="adsbygoogle-box" id="generico">anúncio genérico</div>
<script>
  window.blocked = fetch('https://securepubads.g.doubleclick.net/tag/js/gpt.js').then(() => false, () => true);
</script></body>`;
const server = createServer((req, res) => {
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(html);
}).listen(0);
const port = server.address().port;

const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'adsb-')), {
  // Extensões não rodam no "headless shell" padrão do Playwright: o canal
  // "chromium" usa o Chromium completo em modo headless.
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chromium' }),
  headless: true,
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});
// Dá tempo do service worker ativar as regras.
let [sw] = context.serviceWorkers();
sw ??= await context.waitForEvent('serviceworker', { timeout: 10000 });
await new Promise((r) => setTimeout(r, 1500));

// Se a requisição passar pela extensão, respondemos aqui (sem ir à internet).
await context.route('**/*doubleclick.net/**', (route) => route.fulfill({ status: 200, body: '', headers: { 'access-control-allow-origin': '*' } }));
const page = await context.newPage();
const check = async () => {
  await page.goto(`http://localhost:${port}/`);
  await page.waitForTimeout(1000);
  return page.evaluate(async () => ({
    blocked: await window.blocked,
    genericHidden: getComputedStyle(document.getElementById('generico')).display === 'none',
    contentVisible: getComputedStyle(document.getElementById('conteudo')).display !== 'none',
  }));
};
const result = await check();

// Com o site na lista de permitidos, nada deve ser bloqueado.
await sw.evaluate(() => chrome.storage.local.set({ allowlist: ['localhost'] }));
// Espera a regra dinâmica de site permitido ser criada (no CI pode demorar).
for (let i = 0; i < 50; i++) {
  const rules = await sw.evaluate(() => chrome.declarativeNetRequest.getDynamicRules());
  if (rules.some((r) => r.action.type === 'allowAllRequests')) break;
  await page.waitForTimeout(200);
}
const allowed = await check();
await context.close();
server.close();

console.log({ result, allowed });
const ok = result.blocked && result.genericHidden && result.contentVisible && !allowed.blocked && !allowed.genericHidden;
console.log(ok ? 'OK: bloqueio de rede e cosmético funcionando' : 'FALHOU');
process.exit(ok ? 0 : 1);
