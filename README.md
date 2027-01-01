# ADSB

Estudo técnico de uma extensão de navegador (Manifest V3) que bloqueia anúncios na Twitch e em outros sites, para uso pessoal.

> **Aviso:** os termos de uso da Twitch não permitem contornar anúncios. Este
> projeto existe para estudo e uso pessoal e não é publicado em lojas de extensões.
> Quem usa assume o risco.

## Estado do projeto

Versão 0.3.0, experimental. Compila para Chrome (e navegadores baseados nele, como
Brave e Edge) e para Firefox 128 ou mais novo.

- **Na `main`:** troca de playlist na Twitch e bloqueio genérico com EasyList e EasyPrivacy.
- **Fora da `main`, em pull request aberto:** anúncios em vídeo de outros streamings ([JohnG-404/ADSB#4](https://github.com/JohnG-404/ADSB/pull/4)).

<img src="docs/imagens/popup.png" width="260" alt="Popup da extensão em example.com: bloqueio ligado, opção de bloquear neste site, contador de intervalos da Twitch em zero e lista de sites permitidos vazia">

## Instalação

```bash
git clone https://github.com/JohnG-404/ADSB
cd ADSB
npm install
npm run build           # Chrome  -> .output/chrome-mv3
npm run build:firefox   # Firefox -> .output/firefox-mv3
```

- **Chrome / Edge / Brave:** abra `chrome://extensions`, ligue o "Modo do
  desenvolvedor", clique em "Carregar sem compactação" e escolha `.output/chrome-mv3`.
- **Firefox (128 ou mais novo):** abra `about:debugging#/runtime/this-firefox`,
  clique em "Carregar extensão temporária" e escolha `.output/firefox-mv3/manifest.json`.
  Se o ícone da extensão pedir, conceda o acesso aos sites.

Não use junto com outros bloqueadores específicos da Twitch (vaft, TTV LOL PRO):
eles mexem no mesmo player e um atrapalha o outro.

Para desenvolver com recarga automática: `npm run dev` ou `npm run dev:firefox`.

## Configurações

Pelo link "Configurações" no popup dá para adicionar e remover sites em que o
bloqueio fica desligado. A política de privacidade está em
[docs/privacidade.md](docs/privacidade.md), e o roteiro de publicação (em espera)
em [docs/publicacao.md](docs/publicacao.md).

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

## Permissões e privacidade

- **Permissões:** `storage` (configurações), `declarativeNetRequest` (regras de rede) e
  acesso a todos os sites (regras das listas, filtros cosméticos e nome do site no popup).
- **Dados:** a extensão não envia dados a terceiros. Na Twitch, ela lê os cabeçalhos que o
  site manda para `gql.twitch.tv`, inclusive `Authorization`, `Client-Integrity` e
  `Device-ID`, e os reenvia só para lá, para pedir outro token de reprodução.
- **Armazenamento:** as configurações e o contador ficam em `storage.local`, no navegador.

Detalhes em [docs/permissoes-e-privacidade.md](docs/permissoes-e-privacidade.md).

## Limitações

- O último teste real na Twitch está **pendente**: a versão atual não tem teste confirmado
  em uma live de verdade. Os testes automáticos usam uma Twitch simulada.
- Funciona só em lives. Vídeos gravados (VODs) não são tratados.
- Depende de detalhes internos da Twitch (formato das playlists, tipos de player, API
  `gql` e worker do player) e pode parar de funcionar quando eles mudam.

Detalhes em [docs/limitacoes.md](docs/limitacoes.md).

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

As listas ficam em `filters/`. O cabeçalho das duas cópias registra
**13/12/2026, 18:27:53 GMT**. Essa pode não ser a data da lista original: quando monta as
listas a partir de um clone, o `update-filters.mjs` grava a hora da montagem.

As listas são mantidas pelos [autores da EasyList](https://easylist.to), com
[licença própria](https://easylist.to/pages/licence.html).

Para atualizar:

```bash
npm run update:filters                       # baixa de easylist.to
node scripts/update-filters.mjs ../easylist  # ou monta a partir de um clone de github.com/easylist/easylist
```

## Testes

```bash
npm test          # testes de unidade (Vitest)
npm run test:e2e  # Chromium de verdade: hook do worker da Twitch (simulada) e bloqueio genérico
```

Os testes de ponta a ponta usam o Chromium do Playwright (`npx playwright install chromium`).

O `.gitattributes` mantém as playlists de teste com fim de linha LF, também no Windows.
Em um clone feito antes desse ajuste, os testes ainda podem falhar por causa do CRLF: clone de novo.

As playlists de teste ficam em `tests/fixtures/playlists`. Quando a Twitch mudar
o formato dos anúncios, grave a playlist real, salve lá e escreva o teste antes
da correção.

## Estrutura

O caminho entre página, worker, playlist e plano B está em [docs/arquitetura.md](docs/arquitetura.md).

```
src/
  entrypoints/
    background.ts              service worker: regras, sites permitidos, cosméticos
    cosmetic.content.ts        filtros cosméticos em todos os sites
    twitch-page.content.ts     roda na página (mundo MAIN): hook do Worker e do fetch
    twitch-bridge.content.ts   ponte entre a página e a extensão
    popup/                     liga e desliga, contador
    options/                   sites permitidos
  twitch/
    playlist.ts                leitura de playlists HLS
    detect.ts                  detecção e remoção de anúncios
    messages.ts                mensagens entre worker, página e extensão
    worker/                    código que roda dentro do worker do player
    page/                      hook do Worker, captura de cabeçalhos, plano B
  shared/                      configurações, filtros cosméticos, mensagens
filters/                       listas EasyList e EasyPrivacy (texto)
scripts/
  build-worker.mjs             empacota o código do worker como string
  build-rules.mjs              listas -> regras DNR e cosmetic.json (gerados em public/)
  update-filters.mjs           atualiza as listas
tests/
```

## Licença

GPL-3.0. Veja `LICENSE`. As listas EasyList e EasyPrivacy são distribuídas sob GPL-3.0 ou CC BY-SA 3.0.
