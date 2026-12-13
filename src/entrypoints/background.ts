import { settings } from '../shared/storage';
import type { ToBackground } from '../twitch/messages';

export default defineBackground(() => {
  const updateBadge = async () => {
    const enabled = await settings.enabled.getValue();
    await browser.action.setBadgeBackgroundColor({ color: '#9147ff' });
    await browser.action.setBadgeText({ text: enabled ? '' : 'off' });
  };

  void updateBadge();
  settings.enabled.watch(() => void updateBadge());

  browser.runtime.onMessage.addListener((message: unknown, sender) => {
    const msg = message as ToBackground;
    // Só aceita mensagens dos nossos próprios content scripts.
    if (sender.id !== browser.runtime.id || msg?.type !== 'ad-blocked') return;
    void (async () => {
      const count = await settings.blockedCount.getValue();
      await settings.blockedCount.setValue(count + 1);
    })();
  });
});
