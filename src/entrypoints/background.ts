import { cosmeticsForHost, isAllowlisted, type CosmeticData } from '../shared/cosmetic';
import type { CosmeticReply, ToBackground } from '../shared/messages';
import { settings } from '../shared/storage';
import { STREAMING_RULE_IDS, streamingRules } from '../streaming/rules';

/** Conjuntos de regras declarados no manifesto (wxt.config.ts). */
const RULESETS = ['easylist', 'easyprivacy'];
/** Regra dinâmica que libera os sites da lista de permitidos. */
const ALLOWLIST_RULE_ID = 1;

export default defineBackground(() => {
  let cosmeticData: Promise<CosmeticData> | undefined;
  const loadCosmetic = () =>
    (cosmeticData ??= fetch(browser.runtime.getURL('/cosmetic.json')).then((r) => r.json() as Promise<CosmeticData>));

  async function siteActive(host: string): Promise<boolean> {
    return (await settings.enabled.getValue()) && !isAllowlisted(await settings.allowlist.getValue(), host);
  }

  async function applyEnabled() {
    const enabled = await settings.enabled.getValue();
    await browser.declarativeNetRequest.updateEnabledRulesets(
      enabled ? { enableRulesetIds: RULESETS } : { disableRulesetIds: RULESETS },
    );
    await browser.action.setBadgeBackgroundColor({ color: '#9147ff' });
    await browser.action.setBadgeText({ text: enabled ? '' : 'off' });
  }

  async function applyAllowlist() {
    const allowlist = await settings.allowlist.getValue();
    await browser.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: [ALLOWLIST_RULE_ID],
      addRules:
        allowlist.length === 0
          ? []
          : [
              {
                id: ALLOWLIST_RULE_ID,
                // Acima de qualquer regra das listas.
                priority: 1_000_000,
                action: { type: 'allowAllRequests' },
                condition: { requestDomains: allowlist, resourceTypes: ['main_frame', 'sub_frame'] },
              },
            ],
    });
  }

  async function applyStreaming() {
    await browser.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: STREAMING_RULE_IDS,
      addRules: streamingRules(await settings.enabled.getValue(), await settings.streamingOff.getValue()),
    });
  }

  void applyEnabled();
  void applyAllowlist();
  void applyStreaming();
  settings.enabled.watch(() => {
    void applyEnabled();
    void applyStreaming();
  });
  settings.allowlist.watch(() => void applyAllowlist());
  settings.streamingOff.watch(() => void applyStreaming());

  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    // Só aceita mensagens dos nossos próprios scripts.
    if (sender.id !== browser.runtime.id) return;
    const msg = message as ToBackground;
    switch (msg?.type) {
      case 'ad-blocked':
        void (async () => {
          await settings.blockedCount.setValue((await settings.blockedCount.getValue()) + 1);
        })();
        return;
      case 'cosmetic':
        void (async () => {
          const reply: CosmeticReply = (await siteActive(msg.host)) ? cosmeticsForHost(await loadCosmetic(), msg.host) : null;
          sendResponse(reply);
        })();
        return true; // resposta assíncrona
    }
  });
});
