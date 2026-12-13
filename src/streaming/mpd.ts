// Corta períodos de anúncio de manifestos DASH (.mpd).
//
// Nos planos com anúncios, vários streamings montam o vídeo como uma sequência
// de <Period>: conteúdo, anúncio, conteúdo... Tirando os períodos de anúncio, o
// player só vê o conteúdo. Depois do corte, a linha do tempo é refeita: cada
// período fica com a sua duração (@duration) e sem início fixo (@start), e a
// duração total passa a ser a soma do que sobrou.

import type { PeriodRule } from './services';

/** "PT1H2M3.5S" -> 3723.5 segundos. */
export function parseDuration(value: string | null): number | undefined {
  if (!value) return undefined;
  const m = /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(value.trim());
  if (!m) return undefined;
  const [, d = '0', h = '0', min = '0', s = '0'] = m;
  return +d * 86400 + +h * 3600 + +min * 60 + +s;
}

/** 3723.5 -> "PT3723.5S" (formato aceito por todos os players). */
export function formatDuration(seconds: number): string {
  return `PT${Math.round(seconds * 1000) / 1000}S`;
}

/** Elementos dentro de `el` com este nome local, com ou sem namespace. */
const descendants = (el: Element, name: string) => Array.from(el.getElementsByTagName('*')).filter((e) => e.localName === name);

export function isAdPeriod(period: Element, rule: PeriodRule): boolean {
  switch (rule.type) {
    case 'value':
      return Array.from(period.querySelectorAll('[value]')).some((el) => rule.values.includes(el.getAttribute('value') ?? ''));
    case 'base-url':
      return descendants(period, 'BaseURL').some((el) => rule.contains.some((c) => (el.textContent ?? '').includes(c)));
    case 'unprotected':
      // Mesma ideia do AdGuard: período sem DRM e com mídia é anúncio.
      return (
        descendants(period, 'ContentProtection').length === 0 &&
        (descendants(period, 'SegmentTimeline').length === 0 || descendants(period, 'BaseURL').length > 0)
      );
    case 'event-stream':
      return descendants(period, 'EventStream').some((el) => el.getAttribute('schemeIdUri') === rule.scheme);
  }
}

export interface MpdTools {
  parse(text: string): Document;
  serialize(doc: Document): string;
}

const defaultTools = (): MpdTools => ({
  parse: (text) => new DOMParser().parseFromString(text, 'application/xml'),
  serialize: (doc) => new XMLSerializer().serializeToString(doc),
});

/**
 * Remove os períodos que alguma regra considera anúncio.
 * Retorna o novo manifesto e quantos períodos saíram, ou null se nada mudou.
 */
export function pruneMpd(text: string, rules: PeriodRule[], tools: MpdTools = defaultTools()): { text: string; removed: number } | null {
  if (!rules.length || !text.includes('Period')) return null;
  const doc = tools.parse(text);
  const mpd = doc.documentElement;
  if (!mpd || mpd.localName !== 'MPD' || doc.getElementsByTagName('parsererror').length) return null;
  // Transmissões ao vivo têm a linha do tempo presa ao relógio: não mexemos.
  if (mpd.getAttribute('type') === 'dynamic') return null;

  const periods = Array.from(mpd.children).filter((el) => el.localName === 'Period');
  const ads = periods.filter((p) => rules.some((r) => isAdPeriod(p, r)));
  // Sem anúncio, ou tudo "anúncio" (um trailer sem DRM, por exemplo): não mexe.
  if (!ads.length || ads.length === periods.length) return null;

  // Duração de cada período antes do corte (pelo @duration ou pelo início do próximo).
  const total = parseDuration(mpd.getAttribute('mediaPresentationDuration'));
  const starts = periods.map((p) => parseDuration(p.getAttribute('start')));
  const durations = periods.map((p, i) => {
    const own = parseDuration(p.getAttribute('duration'));
    if (own !== undefined) return own;
    const start = starts[i];
    const end = i + 1 < periods.length ? starts[i + 1] : total;
    return start !== undefined && end !== undefined ? end - start : undefined;
  });

  let kept = 0;
  let known = true;
  periods.forEach((p, i) => {
    if (ads.includes(p)) {
      p.remove();
      return;
    }
    const d = durations[i];
    p.removeAttribute('start');
    if (d === undefined) known = false;
    else {
      if (!p.hasAttribute('duration')) p.setAttribute('duration', formatDuration(d));
      kept += d;
    }
  });
  if (known) mpd.setAttribute('mediaPresentationDuration', formatDuration(kept));
  else mpd.removeAttribute('mediaPresentationDuration');

  return { text: tools.serialize(doc), removed: ads.length };
}
