import { describe, expect, it } from 'vitest';
import { compactRules } from '../../scripts/compact-rules.mjs';

const block = (urlFilter: string, extra = {}) => ({ priority: 1000, action: { type: 'block' }, condition: { urlFilter, ...extra } });

describe('compactRules', () => {
  it('junta regras "||dominio^" iguais em uma regra com requestDomains', () => {
    const out = compactRules([block('||a.com^'), block('||b.com^'), block('/banner/*'), block('||c.com^', { domainType: 'thirdParty' })]);
    expect(out).toHaveLength(3);
    expect(out.find((r: any) => r.condition.urlFilter === '/banner/*')).toBeTruthy();
    expect(out.find((r: any) => r.condition.requestDomains?.length === 2)?.condition.requestDomains).toEqual(['a.com', 'b.com']);
    expect(out.find((r: any) => r.condition.domainType === 'thirdParty')?.condition.requestDomains).toEqual(['c.com']);
  });

  it('não junta regras com caminho ou curinga', () => {
    const out = compactRules([block('||a.com/ads^'), block('||*.b.com^')]);
    expect(out.map((r: any) => r.condition.urlFilter)).toEqual(['||a.com/ads^', '||*.b.com^']);
  });

  it('dá ids únicos a partir de 1', () => {
    const out = compactRules([block('||a.com^'), block('/x')]);
    expect(out.map((r: any) => r.id).sort()).toEqual([1, 2]);
  });
});
