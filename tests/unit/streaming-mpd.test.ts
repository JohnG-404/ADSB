// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { formatDuration, parseDuration, pruneMpd } from '../../src/streaming/mpd';
import { streamingRules } from '../../src/streaming/rules';

const NS = 'xmlns="urn:mpeg:dash:schema:mpd:2011"';
const drm = '<ContentProtection schemeIdUri="urn:uuid:edef8ba9-79d6-4ace-a3c8-27dcd51d21ed"/>';

const mpd = (periods: string, attrs = 'mediaPresentationDuration="PT100S"') =>
  `<?xml version="1.0"?><MPD ${NS} type="static" ${attrs}>${periods}</MPD>`;

const parse = (text: string) => new DOMParser().parseFromString(text, 'application/xml');
const periodsOf = (text: string) => Array.from(parse(text).getElementsByTagName('*')).filter((e) => e.localName === 'Period');

describe('durações ISO 8601', () => {
  it('lê e escreve', () => {
    expect(parseDuration('PT1H2M3.5S')).toBe(3723.5);
    expect(parseDuration('PT30S')).toBe(30);
    expect(parseDuration('P1DT1S')).toBe(86401);
    expect(parseDuration('x')).toBeUndefined();
    expect(formatDuration(12.3456)).toBe('PT12.346S');
  });
});

describe('pruneMpd', () => {
  it('Prime Video: tira o período marcado como Ad e refaz a linha do tempo', () => {
    const text = mpd(
      `<Period id="c1" start="PT0S"><AdaptationSet>${drm}</AdaptationSet></Period>` +
        `<Period id="ad" start="PT40S"><SupplementalProperty value="Ad"/><AdaptationSet/></Period>` +
        `<Period id="c2" start="PT70S"><AdaptationSet>${drm}</AdaptationSet></Period>`,
    );
    const out = pruneMpd(text, [{ type: 'value', values: ['Ad', 'Draper'] }])!;
    expect(out.removed).toBe(1);
    const ps = periodsOf(out.text);
    expect(ps.map((p) => p.getAttribute('id'))).toEqual(['c1', 'c2']);
    expect(ps.map((p) => p.getAttribute('duration'))).toEqual(['PT40S', 'PT30S']);
    expect(ps.every((p) => !p.hasAttribute('start'))).toBe(true);
    expect(parse(out.text).documentElement.getAttribute('mediaPresentationDuration')).toBe('PT70S');
  });

  it('HBO Max: período sem DRM é anúncio, mas não mexe se tudo estiver sem DRM', () => {
    const text = mpd(
      `<Period id="ad" duration="PT15S"><BaseURL>ads/</BaseURL><AdaptationSet/></Period>` +
        `<Period id="c" duration="PT85S"><AdaptationSet>${drm}<SegmentTemplate><SegmentTimeline/></SegmentTemplate></AdaptationSet></Period>`,
    );
    const out = pruneMpd(text, [{ type: 'unprotected' }])!;
    expect(periodsOf(out.text).map((p) => p.getAttribute('id'))).toEqual(['c']);

    const trailer = mpd('<Period id="t" duration="PT60S"><BaseURL>t/</BaseURL></Period>');
    expect(pruneMpd(trailer, [{ type: 'unprotected' }])).toBeNull();
  });

  it('Mercado Play: período com sinalização de anúncio', () => {
    const scheme = 'urn:sva:advertising-wg:ad-id-signaling';
    const text = mpd(
      `<Period id="ad" duration="PT10S"><EventStream schemeIdUri="${scheme}"/></Period><Period id="c" duration="PT90S"/>`,
    );
    const out = pruneMpd(text, [{ type: 'event-stream', scheme }])!;
    expect(periodsOf(out.text).map((p) => p.getAttribute('id'))).toEqual(['c']);
  });

  it('não mexe em transmissões ao vivo nem em manifestos sem anúncio', () => {
    const rule = [{ type: 'base-url' as const, contains: ['/interstitial/'] }];
    const live = mpd('<Period><BaseURL>/interstitial/</BaseURL></Period><Period/>', 'type="dynamic"').replace('type="static" ', '');
    expect(pruneMpd(live, rule)).toBeNull();
    expect(pruneMpd(mpd('<Period/><Period/>'), rule)).toBeNull();
    expect(pruneMpd('não é xml', rule)).toBeNull();
  });
});

describe('regras de rede', () => {
  it('exceções de compatibilidade ficam sempre; as do Prime seguem a configuração', () => {
    const all = streamingRules(true, []);
    const ids = all.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(all.some((r) => r.condition.initiatorDomains?.includes('globo.com') && r.action.type === 'allow')).toBe(true);
    expect(all.some((r) => r.action.type === 'redirect')).toBe(true);
    expect(streamingRules(false, []).every((r) => r.action.type === 'allow')).toBe(true);
    expect(streamingRules(true, ['prime']).every((r) => r.action.type === 'allow')).toBe(true);
  });

  it('a troca de URL tira só o CuepointPlaylist', () => {
    const rule = streamingRules(true, []).find((r) => r.condition.regexFilter?.includes('Cuepoint'))!;
    const url = 'https://atv-ps.primevideo.com/cdp/catalog/GetPlaybackResources?asin=X&desiredResources=PlaybackUrls%2CCuepointPlaylist%2CSubtitleUrls';
    const re = new RegExp(rule.condition.regexFilter!);
    const out = url.replace(re, rule.action.redirect!.regexSubstitution!.replace(/\\(\d)/g, '$$$1'));
    expect(out).toBe('https://atv-ps.primevideo.com/cdp/catalog/GetPlaybackResources?asin=X&desiredResources=PlaybackUrls%2CSubtitleUrls');
  });
});
