// Junta regras do tipo "||dominio.com^" em poucas regras com requestDomains.
// A EasyList tem dezenas de milhares dessas regras; juntas elas cabem com folga
// no limite de 30.000 regras garantidas que o Chrome dá a cada extensão.

const DOMAIN_ONLY = /^\|\|([a-z0-9.-]+)\^$/i;
const CHUNK = 5000;

export function compactRules(rules) {
  const groups = new Map();
  const rest = [];
  for (const rule of rules) {
    const { urlFilter, ...otherCondition } = rule.condition;
    const m = urlFilter && DOMAIN_ONLY.exec(urlFilter);
    if (!m || 'requestDomains' in otherCondition || rule.condition.isUrlFilterCaseSensitive) {
      rest.push(rule);
      continue;
    }
    const key = JSON.stringify([rule.action, rule.priority ?? 1, otherCondition]);
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { action: rule.action, priority: rule.priority, condition: otherCondition, domains: new Set() }));
    g.domains.add(m[1].toLowerCase());
  }
  const out = [...rest];
  for (const g of groups.values()) {
    const domains = [...g.domains].sort();
    for (let i = 0; i < domains.length; i += CHUNK) {
      out.push({
        priority: g.priority,
        action: g.action,
        condition: { ...g.condition, requestDomains: domains.slice(i, i + CHUNK) },
      });
    }
  }
  return out.map((r, i) => ({ ...r, id: i + 1 }));
}
