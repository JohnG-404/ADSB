// Leitura dos filtros cosméticos no formato Adblock Plus / EasyList:
//   ##.anuncio                    esconde em todos os sites
//   exemplo.com,outro.com##.ad    esconde só nesses sites
//   ~exemplo.com##.ad             esconde em todos, menos nesse
//   exemplo.com#@#.ad             exceção: não esconde nesse site
// Filtros estendidos (#?#, #$#, #%#) e seletores :-abp-* ficam de fora por enquanto.

export function parseCosmeticLine(line) {
  const m = /^([^#]*)(##|#@#)(.+)$/.exec(line);
  if (!m) return undefined;
  const [, domainPart, sep, selector] = m;
  if (selector.includes(':-abp-') || selector.startsWith('+js(')) return undefined;
  const include = [];
  const exclude = [];
  for (const d of domainPart.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)) {
    if (d.startsWith('~')) exclude.push(d.slice(1));
    else include.push(d);
  }
  return { exception: sep === '#@#', selector, include, exclude };
}

export function emptyCosmetic() {
  return {
    /** Seletores para todos os sites. */
    generic: [],
    /** Seletor genérico -> domínios onde NÃO aplicar. */
    genericExcept: {},
    /** Domínio -> seletores só desse domínio. */
    specific: {},
    /** Domínio -> seletores que não devem ser escondidos ("*" = todos os sites). */
    exceptions: {},
  };
}

function push(map, key, value) {
  (map[key] ??= []).push(value);
}

export function addCosmetic(c, f) {
  if (f.exception) {
    const domains = f.include.length ? f.include : ['*'];
    for (const d of domains) push(c.exceptions, d, f.selector);
    return;
  }
  if (f.include.length === 0) {
    c.generic.push(f.selector);
    for (const d of f.exclude) push(c.genericExcept, f.selector, d);
    return;
  }
  for (const d of f.include) push(c.specific, d, f.selector);
}
