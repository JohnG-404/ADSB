# ADSB

Bloqueador de anúncios para a Twitch e, nas próximas fases, para outros sites.
É uma extensão Manifest V3 para Chrome (e navegadores baseados nele) e Firefox.

O plano completo do produto está no documento "Plano do Adblock para Twitch e outros apps".

## Como funciona na Twitch

A Twitch coloca os anúncios dentro do próprio stream de vídeo (playlists HLS
`.m3u8`), então bloquear domínios não adianta. A extensão:

1. Injeta um script na página da Twitch antes do site carregar e troca
   `window.Worker`, para colocar o nosso código na frente do worker do player.
2. Dentro do worker, observa cada playlist que o player baixa. Quando encontra
   segmentos de anúncio, pede à Twitch um token para outro tipo de player
   (embed, popout...) e entrega ao player uma playlist sem anúncio.
3. Se nenhuma alternativa estiver limpa, remove os segmentos de anúncio e
   silencia e cobre o player até o intervalo acabar (plano B).

Nenhum dado sai do navegador. A extensão só fala com servidores da própria Twitch.

## Instalar para testar

```bash
npm install
npm run build           # Chrome  -> .output/chrome-mv3
npm run build:firefox   # Firefox -> .output/firefox-mv3
```

- **Chrome / Edge / Brave:** abra `chrome://extensions`, ligue o "Modo do
  desenvolvedor", clique em "Carregar sem compactação" e escolha `.output/chrome-mv3`.
- **Firefox (128 ou mais novo):** abra `about:debugging#/runtime/this-firefox`,
  clique em "Carregar extensão temporária" e escolha `.output/firefox-mv3/manifest.json`.
  No Firefox, conceda o acesso aos sites da Twitch quando o ícone da extensão pedir.

Não use junto com outros bloqueadores específicos da Twitch (vaft, TTV LOL PRO):
eles mexem no mesmo player e um atrapalha o outro.

Para desenvolver com recarga automática: `npm run dev` ou `npm run dev:firefox`.

## Testes

```bash
npm test          # testes de unidade (Vitest)
npm run test:e2e  # hook do worker num Chromium de verdade, com a Twitch simulada
```

As playlists de teste ficam em `tests/fixtures/playlists`. Quando a Twitch mudar
o formato dos anúncios, grave a playlist real, salve lá e escreva o teste antes
da correção.

## Estrutura

```
src/
  entrypoints/
    background.ts              service worker: contador e selo do ícone
    twitch-page.content.ts     roda na página (mundo MAIN): hook do Worker e do fetch
    twitch-bridge.content.ts   ponte entre a página e a extensão
    popup/                     liga e desliga, contador
  twitch/
    playlist.ts                leitura de playlists HLS
    detect.ts                  detecção e remoção de anúncios
    messages.ts                mensagens entre worker, página e extensão
    worker/                    código que roda dentro do worker do player
    page/                      hook do Worker, captura de cabeçalhos, plano B
  shared/storage.ts            configurações
scripts/build-worker.mjs       empacota o código do worker como string
tests/
```

## Aviso

Os termos de uso da Twitch não permitem contornar anúncios. Projeto para uso pessoal.

## Licença

GPL-3.0. Veja `LICENSE`.
