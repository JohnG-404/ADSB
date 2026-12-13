// Filtros cosméticos: esconde banners e espaços de anúncio que sobram depois
// do bloqueio de rede.
//  - Seletores específicos do site e genéricos complexos entram de uma vez.
//  - Seletores genéricos simples (".classe", "#id") são milhares; só aplicamos
//    os que aparecem na página, procurando classes e ids no DOM.

import { hideRule } from '../shared/cosmetic';
import type { CosmeticReply, ToBackground } from '../shared/messages';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_start',
  allFrames: true,
  async main() {
    const reply = (await browser.runtime.sendMessage({ type: 'cosmetic', host: location.hostname } satisfies ToBackground)) as CosmeticReply;
    if (!reply) return;

    const style = document.createElement('style');
    style.id = 'adsb-cosmetic';
    style.textContent = reply.css;
    (document.head ?? document.documentElement).append(style);

    const tokens = new Set(reply.generic);
    const applied = new Set<string>();
    const pending = new Set<string>();

    const check = (el: Element) => {
      if (el.id) {
        const s = `#${el.id}`;
        if (tokens.has(s) && !applied.has(s)) pending.add(s);
      }
      for (const c of el.classList) {
        const s = `.${c}`;
        if (tokens.has(s) && !applied.has(s)) pending.add(s);
      }
    };
    const scan = (root: Element) => {
      check(root);
      for (const el of root.querySelectorAll('[id],[class]')) check(el);
    };
    const flush = () => {
      const sheet = style.sheet;
      for (const s of pending) {
        applied.add(s);
        try {
          sheet?.insertRule(hideRule(s), sheet.cssRules.length);
        } catch {
          // seletor inválido neste navegador: ignora só ele
        }
      }
      pending.clear();
    };

    let scheduled = false;
    const queued: Element[] = [];
    const changed: Element[] = [];
    const schedule = () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        for (const el of queued.splice(0)) if (el.isConnected) scan(el);
        for (const el of changed.splice(0)) check(el);
        flush();
      });
    };

    new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'attributes' && m.target instanceof Element) changed.push(m.target);
        for (const n of m.addedNodes) if (n instanceof Element) queued.push(n);
      }
      if (queued.length || changed.length) schedule();
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['id', 'class'] });

    queued.push(document.documentElement);
    schedule();
  },
});
