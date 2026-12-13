// Atualiza as listas de filtros guardadas em filters/.
//
// Por padrão baixa de easylist.to. Se não houver acesso, passe o caminho de um
// clone de https://github.com/easylist/easylist e as listas são montadas a
// partir dos modelos (.template) desse repositório:
//
//   node scripts/update-filters.mjs [caminho-do-clone-easylist]
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LISTS = {
  easylist: { url: 'https://easylist.to/easylist/easylist.txt', template: 'easylist.template' },
  easyprivacy: { url: 'https://easylist.to/easylist/easyprivacy.txt', template: 'easyprivacy.template' },
};

async function fromTemplate(repo, template) {
  const text = await readFile(resolve(repo, template), 'utf8');
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^%include easylist:(.+)%$/.exec(line.trim());
    if (m) out.push((await readFile(resolve(repo, m[1]), 'utf8')).trimEnd());
    else out.push(line.replace('%timestamp%', new Date().toUTCString()));
  }
  return out.join('\n') + '\n';
}

const repo = process.argv[2];
for (const [name, { url, template }] of Object.entries(LISTS)) {
  let text;
  if (repo) {
    text = await fromTemplate(repo, template);
  } else {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    text = await res.text();
  }
  await writeFile(resolve(root, 'filters', `${name}.txt`), text);
  console.log(`${name}: ${text.split('\n').length} linhas`);
}
