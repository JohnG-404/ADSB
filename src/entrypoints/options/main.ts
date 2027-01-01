import { normalizeHost } from '../../shared/cosmetic';
import { settings } from '../../shared/storage';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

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
void renderAllowlist();
