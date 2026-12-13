import { isAllowlisted, normalizeHost } from '../../shared/cosmetic';
import { settings } from '../../shared/storage';
import { serviceForHost } from '../../streaming/services';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const enabled = $<HTMLInputElement>('enabled');
const siteBox = $<HTMLElement>('site');
const hostEl = $<HTMLElement>('host');
const siteEnabled = $<HTMLInputElement>('site-enabled');
const reload = $<HTMLElement>('reload');
const count = $<HTMLElement>('count');
const allowCount = $<HTMLElement>('allow-count');
const list = $<HTMLUListElement>('allowlist');
const streaming = $<HTMLElement>('streaming');
const streamingEnabled = $<HTMLInputElement>('streaming-enabled');
const streamingName = $<HTMLElement>('streaming-name');
const streamingNote = $<HTMLElement>('streaming-note');

let host = '';

async function currentHost(): Promise<string> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url || !/^https?:/.test(tab.url)) return '';
  return normalizeHost(tab.url);
}

function renderAllowlist(allow: string[]) {
  allowCount.textContent = String(allow.length);
  list.replaceChildren(
    ...allow.map((d) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = d;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remover';
      remove.addEventListener('click', async () => {
        await settings.allowlist.setValue((await settings.allowlist.getValue()).filter((x) => x !== d));
      });
      li.append(name, remove);
      return li;
    }),
  );
}

async function render() {
  enabled.checked = await settings.enabled.getValue();
  count.textContent = String(await settings.blockedCount.getValue());
  const allow = await settings.allowlist.getValue();
  renderAllowlist(allow);
  if (host) {
    siteBox.hidden = false;
    hostEl.textContent = host;
    siteEnabled.checked = !isAllowlisted(allow, host);
    siteEnabled.disabled = !enabled.checked;
    const service = serviceForHost(host);
    if (service) {
      streaming.hidden = false;
      streamingName.textContent = service.name;
      streamingNote.hidden = !service.experimental;
      streamingEnabled.checked = !(await settings.streamingOff.getValue()).includes(service.id);
      streamingEnabled.disabled = !enabled.checked || !siteEnabled.checked;
    }
  }
}

enabled.addEventListener('change', () => void settings.enabled.setValue(enabled.checked));
siteEnabled.addEventListener('change', async () => {
  const allow = await settings.allowlist.getValue();
  const next = siteEnabled.checked ? allow.filter((d) => !isAllowlisted([d], host)) : [...new Set([...allow, host])];
  await settings.allowlist.setValue(next);
  reload.hidden = false;
});
streamingEnabled.addEventListener('change', async () => {
  const service = serviceForHost(host);
  if (!service) return;
  const off = (await settings.streamingOff.getValue()).filter((id) => id !== service.id);
  await settings.streamingOff.setValue(streamingEnabled.checked ? off : [...off, service.id]);
  reload.hidden = false;
});
settings.streamingOff.watch(() => void render());
settings.blockedCount.watch((n) => (count.textContent = String(n)));
settings.allowlist.watch(() => void render());
settings.enabled.watch(() => void render());

void (async () => {
  host = await currentHost();
  await render();
})();
