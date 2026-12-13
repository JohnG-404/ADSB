import { describe, expect, it } from 'vitest';
import { cosmeticsForHost, hostChain, isAllowlisted, normalizeHost, type CosmeticData } from '../../src/shared/cosmetic';
import { addCosmetic, emptyCosmetic, parseCosmeticLine } from '../../scripts/cosmetic-parser.mjs';

function build(lines: string[]): CosmeticData {
  const c = emptyCosmetic();
  for (const l of lines) {
    const f = parseCosmeticLine(l);
    if (f) addCosmetic(c, f);
  }
  return c as CosmeticData;
}

describe('parseCosmeticLine', () => {
  it('lê filtros genéricos, específicos, negados e exceções', () => {
    expect(parseCosmeticLine('##.ad')).toEqual({ exception: false, selector: '.ad', include: [], exclude: [] });
    expect(parseCosmeticLine('a.com,~b.a.com##.x')).toEqual({ exception: false, selector: '.x', include: ['a.com'], exclude: ['b.a.com'] });
    expect(parseCosmeticLine('a.com#@#.ad')?.exception).toBe(true);
  });

  it('ignora filtros de rede e estendidos', () => {
    expect(parseCosmeticLine('||ads.example^')).toBeUndefined();
    expect(parseCosmeticLine('a.com#?#.ad:-abp-has(.x)')).toBeUndefined();
  });
});

describe('cosmeticsForHost', () => {
  const data = build([
    '##.ad',
    '##div[id^="banner-"]',
    '~semanuncio.com##.sponsor',
    'noticias.com##.patrocinado',
    'noticias.com#@#.ad',
    '#@#.permitido',
    '##.permitido',
  ]);

  it('separa genéricos simples (aplicados pelo DOM) dos complexos (CSS direto)', () => {
    const r = cosmeticsForHost(data, 'www.qualquer.com');
    expect(r.generic).toEqual(['.ad', '.sponsor']);
    expect(r.css).toBe('div[id^="banner-"]{display:none!important}');
  });

  it('aplica filtros específicos no site e nos subdomínios', () => {
    expect(cosmeticsForHost(data, 'm.noticias.com').css).toContain('.patrocinado{display:none!important}');
    expect(cosmeticsForHost(data, 'outro.com').css).not.toContain('patrocinado');
  });

  it('respeita exceções e domínios negados', () => {
    expect(cosmeticsForHost(data, 'noticias.com').generic).not.toContain('.ad');
    expect(cosmeticsForHost(data, 'semanuncio.com').generic).not.toContain('.sponsor');
    expect(cosmeticsForHost(data, 'qualquer.com').generic).not.toContain('.permitido');
  });
});

describe('domínios', () => {
  it('hostChain sobe do subdomínio até o fim', () => {
    expect(hostChain('a.b.com')).toEqual(['a.b.com', 'b.com', 'com']);
  });

  it('normalizeHost aceita URL ou domínio e tira o www', () => {
    expect(normalizeHost('https://www.Exemplo.com/caminho')).toBe('exemplo.com');
    expect(normalizeHost('exemplo.com')).toBe('exemplo.com');
  });

  it('isAllowlisted vale para o site e os subdomínios', () => {
    expect(isAllowlisted(['exemplo.com'], 'www.exemplo.com')).toBe(true);
    expect(isAllowlisted(['exemplo.com'], 'loja.exemplo.com')).toBe(true);
    expect(isAllowlisted(['exemplo.com'], 'outroexemplo.com')).toBe(false);
  });
});
