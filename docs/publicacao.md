# Publicação nas lojas

> **Em espera:** o projeto não é publicado em lojas por enquanto. Este é o
> roteiro para se isso mudar. Os termos da Twitch não permitem contornar anúncios.

Ordem planejada: primeiro a Firefox Add-ons (AMO), depois a Chrome Web Store.
Os dois envios precisam de uma conta de desenvolvedor do dono do projeto.

## Antes de enviar

- [ ] `npm run zip` gera `.output/adsb-<versão>-chrome.zip`, `-firefox.zip` e `-sources.zip`
- [ ] Testar o zip de cada navegador instalado manualmente, numa live da Twitch e em 3 sites comuns
- [ ] Publicar a política de privacidade (`docs/privacidade.md`) numa URL pública.
      O repositório é público, então o link do arquivo no GitHub serve.
- [ ] Capturas de tela 1280x800: popup aberto numa live, página de configurações, um site com banners escondidos

## Firefox Add-ons (addons.mozilla.org)

1. Criar conta em <https://addons.mozilla.org/developers/> (gratuito).
2. "Submit a New Add-on" → "On this site" (listada) → enviar `adsb-<versão>-firefox.zip`.
3. O código do worker da Twitch é minificado no build, então a AMO pede o código-fonte:
   enviar `adsb-<versão>-sources.zip` com as instruções abaixo.
4. Preencher a ficha com o texto da seção "Texto das lojas".

Instruções de build para os revisores da AMO:

```
Requisitos: Node.js 22 e npm 10.
npm ci
npm run build:firefox
O resultado fica em .output/firefox-mv3 (idêntico ao zip enviado).
```

## Chrome Web Store

1. Criar conta em <https://chrome.google.com/webstore/devconsole> (taxa única de US$ 5).
2. "Novo item" → enviar `adsb-<versão>-chrome.zip`.
3. Aba "Privacidade": finalidade única = bloquear anúncios e rastreadores;
   justificar cada permissão com a tabela de `docs/privacidade.md`;
   declarar que não coleta dados; informar a URL da política.
4. A revisão costuma levar de alguns dias a algumas semanas.

Regras da loja que afetam o projeto:

- Nada de código remoto: toda mudança no bloqueio da Twitch exige nova versão e nova revisão.
- Permissão de acesso a todos os sites costuma alongar a revisão; ela é necessária para os filtros cosméticos.

## Texto das lojas

**Nome:** ADSB - bloqueador de anúncios

**Resumo (até 132 caracteres):**
Bloqueia anúncios nas lives da Twitch e em outros sites. Sem coleta de dados.

**Descrição:**

> O ADSB bloqueia anúncios e rastreadores enquanto você navega.
>
> Na Twitch, os anúncios vêm dentro do próprio vídeo. O ADSB percebe o intervalo
> comercial e troca a playlist da live por uma versão sem anúncio. Se não houver
> uma, ele silencia e cobre o player até o intervalo acabar.
>
> Nos outros sites, usa as listas EasyList e EasyPrivacy para bloquear anúncios e
> rastreadores e esconder os espaços que sobram.
>
> - Liga e desliga em um clique, e por site
> - Não coleta nenhum dado
> - Código aberto sob a licença GPL-3.0

**Categoria:** Privacidade e segurança (Chrome) / Privacy & Security (Firefox)
