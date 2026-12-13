import { settings } from '../../shared/storage';

const toggle = document.getElementById('enabled') as HTMLInputElement;
const count = document.getElementById('count') as HTMLElement;

async function render() {
  toggle.checked = await settings.enabled.getValue();
  count.textContent = String(await settings.blockedCount.getValue());
}

toggle.addEventListener('change', () => void settings.enabled.setValue(toggle.checked));
settings.blockedCount.watch((n) => (count.textContent = String(n)));
void render();
