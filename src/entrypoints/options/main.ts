import { normalizeHost } from '../../shared/cosmetic';
import { parseProxyAddress, type ProxyScheme } from '../../shared/proxy';
import { settings } from '../../shared/storage';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ---- Proxy ----
const proxyForm = $<HTMLFormElement>('proxy-form');
const scheme = $<HTMLSelectElement>('proxy-scheme');
const address = $<HTMLInputElement>('proxy-address');
const proxyEnabled = $<HTMLInputElement>('proxy-enabled');
const proxyStatus = $<HTMLElement>('proxy-status');

async function renderProxy() {
  const p = await settings.proxy.getValue();
  scheme.value = p.scheme;
  address.value = p.host ? `${p.host}:${p.port}` : '';
  proxyEnabled.checked = p.enabled;
}

proxyForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  proxyStatus.textContent = '';
  const wantsOn = proxyEnabled.checked;
  if (!address.value.trim() && !wantsOn) {
    await settings.proxy.setValue({ enabled: false, scheme: scheme.value as ProxyScheme, host: '', port: 8080 });
    proxyStatus.textContent = 'Proxy desligado.';
    return;
  }
  const parsed = parseProxyAddress(address.value, scheme.value as ProxyScheme);
  if (typeof parsed === 'string') {
    proxyStatus.textContent = parsed;
    return;
  }
  if (wantsOn) {
    // A permissão precisa ser pedida aqui, no clique do usuário.
    const granted = await browser.permissions.request({ permissions: ['proxy'] });
    if (!granted) {
      proxyStatus.textContent = 'Sem a permissão de proxy, não dá para ativar.';
      proxyEnabled.checked = false;
      return;
    }
  }
  await settings.proxy.setValue({ enabled: wantsOn, ...parsed });
  await renderProxy();
  proxyStatus.textContent = wantsOn ? 'Salvo. Recarregue a live para usar o proxy.' : 'Salvo, com o proxy desligado.';
});

// ---- Sites permitidos ----
const allowForm = $<HTMLFormElement>('allow-form');
const allowInput = $<HTMLInputElement>('allow-input');
const list = $<HTMLUListElement>('allowlist');

async function renderAllowlist() {
  const allow = await settings.allowlist.getValue();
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
  if (allow.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Nenhum site.';
    list.append(li);
  }
}

allowForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const host = normalizeHost(allowInput.value);
  if (!host) return;
  await settings.allowlist.setValue([...new Set([...(await settings.allowlist.getValue()), host])]);
  allowInput.value = '';
});

settings.allowlist.watch(() => void renderAllowlist());
void renderProxy();
void renderAllowlist();
