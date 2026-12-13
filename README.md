# ADSB

Bloqueador de anúncios para a Twitch e para outros sites.
É uma extensão Manifest V3 para Chrome (e navegadores baseados nele, como Brave e Edge) e Firefox.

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

## Bloqueio nos outros sites

- **Regras de rede:** as listas [EasyList](https://easylist.to) (anúncios) e
  EasyPrivacy (rastreadores) são convertidas no build em regras
  `declarativeNetRequest` com o conversor do Adblock Plus (mesmo do [abp2dnr](https://gitlab.com/eyeo/adblockplus/abc/abp2dnr), sem o módulo nativo).
  Regras do tipo `||dominio^` são agrupadas: cerca de 112 mil filtros viram
  13 mil regras, abaixo do limite de 30 mil que o Chrome garante.
- **Filtros cosméticos:** escondem com CSS os banners e espaços que sobram. Os
  seletores específicos do site entram de uma vez; os genéricos simples
  (milhares de `.classe` e `#id`) só são aplicados quando aparecem na página.
- **Sites permitidos:** no popup, desmarque "Bloquear neste site" para
  desligar tudo naquele site (inclusive a Twitch).

## Streamings (Netflix, Prime Video, HBO Max...)

Nos planos com anúncios, os streamings mandam os intervalos junto com o vídeo.
A extensão filtra as respostas do player antes do site usá-las (`src/streaming/`),
com as mesmas técnicas mantidas pelo [uBlock Origin](https://github.com/uBlockOrigin/uAssets)
e pelo [AdGuard](https://github.com/AdguardTeam/AdguardFilters):

| Serviço | O que fazemos |
|---|---|
| Netflix | tira `adverts` da resposta do player e esconde o anúncio da pausa |
| Prime Video | pede o vídeo sem anúncios embutidos, tira as marcações dos intervalos e corta os períodos de anúncio do manifesto DASH |
| Mercado Play | zera a duração dos anúncios e corta os períodos de anúncio do manifesto |
| Pluto TV, Crunchyroll | tira os intervalos (`adBreaks`, `ad_breaks`) da resposta |
| HBO Max (experimental) | tira as informações de inserção de anúncios e corta os períodos sem DRM |
| Disney+ (experimental) | tira os blocos `ads` da resposta |

Globoplay e YouTube não estão na lista: no Globoplay os anúncios vêm do Google
já dentro do vídeo, sem marcação para cortar; no YouTube a detecção muda toda
semana e fica para uma fase própria.

Compatibilidade: a EasyList bloqueia o SDK de vídeo do Google em todos os sites,
mas o Globoplay e o Pluto TV precisam dele para tocar. Por isso a extensão libera
esse SDK só nesses dois sites (`src/streaming/rules.ts`).

Em cada streaming, o popup mostra "Tirar anúncios dos vídeos" para desligar só
essa parte. Só vale no site pelo navegador; os apps de TV e celular não passam
pela extensão.

As listas ficam em `filters/`. Para atualizar:

```bash
npm run update:filters                       # baixa de easylist.to
node scripts/update-filters.mjs ../easylist  # ou monta a partir de um clone de github.com/easylist/easylist
```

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
npm run test:e2e  # Chromium de verdade: hook do worker da Twitch (simulada), bloqueio genérico e streamings (simulados)
```

As playlists de teste ficam em `tests/fixtures/playlists`. Quando a Twitch mudar
o formato dos anúncios, grave a playlist real, salve lá e escreva o teste antes
da correção.

## Estrutura

```
src/
  entrypoints/
    background.ts              service worker: regras, sites permitidos, cosméticos
    cosmetic.content.ts        filtros cosméticos em todos os sites
    twitch-page.content.ts     roda na página (mundo MAIN): hook do Worker e do fetch
    twitch-bridge.content.ts   ponte entre a página e a extensão
    streaming-page.content.ts  streamings: filtra as respostas do player (mundo MAIN)
    streaming-bridge.content.ts ponte dos streamings
    popup/                     liga e desliga, contador
  twitch/
    playlist.ts                leitura de playlists HLS
    detect.ts                  detecção e remoção de anúncios
    messages.ts                mensagens entre worker, página e extensão
    worker/                    código que roda dentro do worker do player
    page/                      hook do Worker, captura de cabeçalhos, plano B
  streaming/
    services.ts                regras de cada streaming
    json.ts, mpd.ts            remoção em respostas JSON e manifestos DASH
    rules.ts                   regras de rede (Prime Video e exceções de compatibilidade)
    page/hooks.ts              ganchos de JSON.parse, fetch e XMLHttpRequest na página
  shared/                      configurações, filtros cosméticos, mensagens
filters/                       listas EasyList e EasyPrivacy (texto)
scripts/
  build-worker.mjs             empacota o código do worker como string
  build-rules.mjs              listas -> regras DNR e cosmetic.json (gerados em public/)
  update-filters.mjs           atualiza as listas
tests/
```

## Aviso

Os termos de uso da Twitch e dos streamings não permitem contornar anúncios. Projeto para uso pessoal.

## Licença

GPL-3.0. Veja `LICENSE`. As listas EasyList e EasyPrivacy são distribuídas sob GPL-3.0 ou CC BY-SA 3.0.
