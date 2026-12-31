// Plano B: quando não há playlist limpa, silencia o vídeo e cobre o player
// com um aviso até o intervalo acabar.

const OVERLAY_ID = 'adsb-overlay';

interface Saved {
  video: HTMLVideoElement;
  muted: boolean;
}

let saved: Saved[] = [];

function players(): HTMLVideoElement[] {
  return Array.from(document.querySelectorAll('video'));
}

export function showAdCover(): void {
  if (document.getElementById(OVERLAY_ID)) return;
  // Se a página apagou o aviso, o vídeo já está mudo por nossa causa: vale o som de antes.
  const before = new Map(saved.map((s) => [s.video, s.muted]));
  saved = players().map((video) => ({ video, muted: before.get(video) ?? video.muted }));
  for (const { video } of saved) video.muted = true;

  const host = saved[0]?.video.parentElement;
  if (!host) return;
  const cover = document.createElement('div');
  cover.id = OVERLAY_ID;
  cover.setAttribute('role', 'status');
  cover.textContent = 'Anúncio bloqueado. A live volta assim que o intervalo acabar.';
  Object.assign(cover.style, {
    position: 'absolute',
    inset: '0',
    zIndex: '9999',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '24px',
    textAlign: 'center',
    font: '600 16px system-ui, sans-serif',
    color: '#fff',
    background: '#0e0e10',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>);
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  host.appendChild(cover);
}

export function hideAdCover(): void {
  document.getElementById(OVERLAY_ID)?.remove();
  for (const { video, muted } of saved) video.muted = muted;
  saved = [];
}
