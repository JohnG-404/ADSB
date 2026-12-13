// Filtros cosméticos: escolhe, para um site, quais seletores CSS esconder.
// Os dados vêm de cosmetic.json, gerado no build a partir das listas
// (scripts/build-rules.mjs + scripts/cosmetic-parser.mjs).

export interface CosmeticData {
  /** Seletores para todos os sites. */
  generic: string[];
  /** Seletor genérico -> domínios onde NÃO aplicar. */
  genericExcept: Record<string, string[]>;
  /** Domínio -> seletores só desse domínio. */
  specific: Record<string, string[]>;
  /** Domínio -> seletores que não devem ser escondidos ("*" = todos os sites). */
  exceptions: Record<string, string[]>;
}

export interface CosmeticsForHost {
  /** Regras CSS prontas, uma por seletor, aplicadas assim que a página abre. */
  css: string;
  /**
   * Seletores genéricos simples (".classe" ou "#id"). São milhares, então a
   * página só aplica os que existem nela, procurando classes e ids no DOM.
   */
  generic: string[];
}

const SIMPLE = /^[.#][A-Za-z0-9_-]+$/;

/** "a.b.exemplo.com" -> ["a.b.exemplo.com", "b.exemplo.com", "exemplo.com", "com"] */
export function hostChain(host: string): string[] {
  const parts = host.toLowerCase().replace(/\.$/, '').split('.');
  return parts.map((_, i) => parts.slice(i).join('.')).filter(Boolean);
}

export function hideRule(selector: string): string {
  return `${selector}{display:none!important}`;
}

export function cosmeticsForHost(data: CosmeticData, host: string): CosmeticsForHost {
  const chain = hostChain(host);
  const onThisSite = (domains: string[] | undefined) => !!domains && domains.some((d) => chain.includes(d));

  const unhidden = new Set<string>(data.exceptions['*'] ?? []);
  for (const d of chain) for (const s of data.exceptions[d] ?? []) unhidden.add(s);

  const css: string[] = [];
  const generic: string[] = [];
  for (const s of data.generic) {
    if (unhidden.has(s) || onThisSite(data.genericExcept[s])) continue;
    if (SIMPLE.test(s)) generic.push(s);
    else css.push(hideRule(s));
  }
  for (const d of chain) {
    for (const s of data.specific[d] ?? []) if (!unhidden.has(s)) css.push(hideRule(s));
  }
  return { css: css.join('\n'), generic };
}

/** Normaliza o que o usuário digita ou a URL da aba para um domínio. */
export function normalizeHost(input: string): string {
  const trimmed = input.trim().toLowerCase();
  try {
    return new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** O site está na lista de permitidos (ele mesmo ou um domínio acima dele)? */
export function isAllowlisted(allowlist: string[], host: string): boolean {
  const chain = hostChain(host.replace(/^www\./, ''));
  return allowlist.some((d) => chain.includes(d));
}
