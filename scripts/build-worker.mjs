// Empacota o código que roda dentro do worker do player da Twitch em um único
// script (IIFE) e o salva como string em src/twitch/generated/worker-code.ts.
// A página injeta essa string na frente do código do worker.
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'src/twitch/generated/worker-code.ts');

const result = await build({
  entryPoints: [resolve(root, 'src/twitch/worker/index.ts')],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  write: false,
  legalComments: 'none',
});

const code = result.outputFiles[0].text;
await mkdir(dirname(out), { recursive: true });
await writeFile(
  out,
  '// Gerado por scripts/build-worker.mjs. Não edite à mão.\n' +
    `export const WORKER_CODE = ${JSON.stringify(code)};\n`,
);
console.log(`worker-code.ts gerado (${code.length} bytes)`);
