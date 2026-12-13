// Troca window.Worker para colocar nosso código na frente do worker do player.
//
// O player da Twitch (Amazon IVS) cria um Web Worker a partir de um blob que
// faz importScripts(".../amazon-ivs-wasmworker...js"). Lemos esse blob, juntamos
// o nosso código antes dele e criamos o worker com o resultado. Como nosso
// código roda primeiro, o self.fetch que o player usa já é o nosso.

import { ADSB_KEY, isAdsbMessage, type FromWorker, type ToWorker } from '../messages';

type ToWorkerBody = ToWorker extends infer M ? (M extends unknown ? Omit<M, typeof ADSB_KEY> : never) : never;

export interface WorkerHook {
  broadcast(msg: ToWorkerBody): void;
}

/** Só mexemos em workers do player, reconhecidos pelo conteúdo. */
export function isPlayerWorkerSource(source: string): boolean {
  return /amazon-ivs|wasmworker/i.test(source);
}

function readSync(url: string): string | undefined {
  try {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, false);
    xhr.send();
    return xhr.status === 200 || xhr.status === 0 ? xhr.responseText : undefined;
  } catch {
    return undefined;
  }
}

function sameOriginOrBlob(url: string): boolean {
  try {
    const u = new URL(url, location.href);
    return u.protocol === 'blob:' || u.origin === location.origin;
  } catch {
    return false;
  }
}

export function installWorkerHook(
  workerCode: string,
  onMessage: (msg: FromWorker) => void,
  initialMessages: () => ToWorkerBody[],
): WorkerHook {
  const OriginalWorker = window.Worker;
  const workers = new Set<Worker>();

  class AdsbWorker extends OriginalWorker {
    constructor(scriptURL: string | URL, options?: WorkerOptions) {
      const url = scriptURL.toString();
      const source = sameOriginOrBlob(url) ? readSync(url) : undefined;
      if (!source || !isPlayerWorkerSource(source)) {
        super(scriptURL, options);
        return;
      }
      const blob = new Blob([workerCode, '\n;\n', source], { type: 'text/javascript' });
      super(URL.createObjectURL(blob), options);

      // Registrado antes do onmessage da Twitch: as mensagens nossas param aqui.
      this.addEventListener('message', (event: MessageEvent) => {
        if (!isAdsbMessage(event.data)) return;
        event.stopImmediatePropagation();
        onMessage(event.data as FromWorker);
      });
      workers.add(this);
      for (const m of initialMessages()) this.postMessage({ [ADSB_KEY]: true, ...m });
    }

    override terminate(): void {
      workers.delete(this);
      super.terminate();
    }
  }

  // Mantém o nome e o toString parecidos com o original para não chamar atenção.
  Object.defineProperty(AdsbWorker, 'name', { value: 'Worker' });
  window.Worker = AdsbWorker;

  return {
    broadcast(msg) {
      for (const w of workers) w.postMessage({ [ADSB_KEY]: true, ...msg });
    },
  };
}
