import { cosmeticsForHost, isAllowlisted, type CosmeticData } from '../shared/cosmetic';
import type { CosmeticReply, ToBackground } from '../shared/messages';
import { buildPacScript, firefoxProxyInfo, PROXIED_HOSTS, type ProxyConfig } from '../shared/proxy';
import { settings } from '../shared/storage';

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

  // Proxy da playlist da Twitch. A permissão "proxy" é opcional: só existe
  // depois que o usuário ativa o proxy nas configurações.
  async function effectiveProxy(): Promise<ProxyConfig> {
    const config = await settings.proxy.getValue();
    const enabled = await settings.enabled.getValue();
    return { ...config, enabled: config.enabled && enabled && !!config.host };
  }

  type FirefoxOnRequest = { addListener(l: (d: { url: string }) => unknown, f: { urls: string[] }): void };
  const firefoxOnRequest = () => (browser as unknown as { proxy?: { onRequest?: FirefoxOnRequest } }).proxy?.onRequest;
  let firefoxRegistered = false;
  function registerFirefoxProxy() {
    // Firefox: decide requisição por requisição. Registrado logo no início para
    // que o evento acorde o service worker.
    const onRequest = firefoxOnRequest();
    if (!onRequest || firefoxRegistered) return;
    firefoxRegistered = true;
    onRequest.addListener(async (details) => firefoxProxyInfo(await effectiveProxy(), new URL(details.url).hostname), {
      urls: PROXIED_HOSTS.map((h) => `*://${h}/*`),
    });
  }
  registerFirefoxProxy();

  async function applyProxy() {
    if (!(await browser.permissions.contains({ permissions: ['proxy'] }))) return;
    if (firefoxOnRequest()) return registerFirefoxProxy();
    // Chrome: script PAC só com os endereços da playlist.
    const config = await effectiveProxy();
    if (config.enabled) {
      await browser.proxy.settings.set({ value: { mode: 'pac_script', pacScript: { data: buildPacScript(config) } }, scope: 'regular' });
    } else {
      await browser.proxy.settings.clear({ scope: 'regular' });
    }
  }

  void applyEnabled();
  void applyAllowlist();
  void applyProxy();
  settings.enabled.watch(() => {
    void applyEnabled();
    void applyProxy();
  });
  settings.allowlist.watch(() => void applyAllowlist());
  settings.proxy.watch(() => void applyProxy());
  browser.permissions.onAdded.addListener(() => void applyProxy());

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
