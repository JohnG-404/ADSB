// Converte as listas de filtros de filters/ em:
//  - public/rules/<lista>.json  regras de rede do Chrome (declarativeNetRequest)
//  - public/cosmetic.json       filtros cosméticos (seletores CSS para esconder)
// Os arquivos gerados não vão para o Git; rodam a cada build.
import { convertFilter, converterName } from './dnr-converter.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compactRules } from './compact-rules.mjs';
import { parseCosmeticLine, emptyCosmetic, addCosmetic } from './cosmetic-parser.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LISTS = ['easylist', 'easyprivacy'];
const outDir = resolve(root, 'public/rules');
await mkdir(outDir, { recursive: true });

const cosmetic = emptyCosmetic();
const summary = {};

for (const name of LISTS) {
  const text = await readFile(resolve(root, 'filters', `${name}.txt`), 'utf8');
  const rules = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('!') || line.startsWith('[')) continue;
    const cos = parseCosmeticLine(line);
    if (cos) {
      addCosmetic(cosmetic, cos);
      continue;
    }
    if (line.includes('#')) continue; // outros tipos (#?#, #$#...) que ainda não suportamos
    let converted;
    try {
      converted = await convertFilter(line);
    } catch {
      continue;
    }
    rules.push(...converted);
  }
  const compacted = compactRules(rules);
  await writeFile(resolve(outDir, `${name}.json`), JSON.stringify(compacted));
  summary[name] = `${rules.length} filtros -> ${compacted.length} regras`;
}

await writeFile(resolve(root, 'public/cosmetic.json'), JSON.stringify(cosmetic));
console.log(`regras de rede (conversor: ${converterName}):`, summary);
console.log('cosméticos:', {
  genericos: cosmetic.generic.length,
  dominios: Object.keys(cosmetic.specific).length,
  excecoes: Object.keys(cosmetic.exceptions).length,
});
