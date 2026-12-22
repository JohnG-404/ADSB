# Permissões e privacidade

Conferido nos manifestos gerados por `npm run build` e `npm run build:firefox` (versão 0.2.0).
As permissões são as mesmas nos dois navegadores.

## Permissões

| Permissão | Motivo |
| --- | --- |
| `storage` | Guardar as configurações e o contador no próprio navegador (`src/shared/storage.ts`). |
| `declarativeNetRequest` | Aplicar as regras de rede das listas e liberar os sites permitidos (`src/entrypoints/background.ts`). |
| Acesso a todos os sites (`<all_urls>` em `host_permissions`) | Regras das listas que redirecionam ou mudam cabeçalhos, e o nome do site atual no popup. |

Scripts que a extensão coloca nas páginas:

| Script | Onde roda | O que faz |
| --- | --- | --- |
| `cosmetic.js` | Todos os sites | Esconde elementos de anúncio com CSS. |
| `twitch-bridge.js` | `*.twitch.tv` | Leva a configuração até a página e conta os intervalos bloqueados. |
| `twitch-page.js` | `*.twitch.tv`, no contexto da página | Coloca o código na frente do worker do player e lê os cabeçalhos descritos abaixo. |

### `<all_urls>` é mesmo necessário?

Sim, para manter tudo o que a versão atual faz. O teste foi feito no Chromium com uma
cópia da extensão sem `host_permissions` e com `activeTab`:

- O bloqueio de rede simples e os filtros cosméticos continuaram funcionando.
- As listas atuais geram 16 regras que redirecionam (9) ou mudam cabeçalhos (7). Segundo a
  [documentação](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/declarativeNetRequest),
  essas ações exigem permissão de acesso ao site. Esta parte não foi testada.
- O nome do site no popup poderia vir de `activeTab`, que vale quando a pessoa clica no
  ícone. O teste automático não simula esse clique, então isso não foi confirmado.

Trocar por `activeTab` também não tiraria o acesso a todos os sites, porque o script
cosmético precisa rodar em todos eles. No Firefox, a pessoa pode retirar o acesso
aos sites a qualquer momento, e aí os scripts deixam de rodar neles.

## Privacidade

**A extensão não envia dados a terceiros.** No código dela não há telemetria nem servidor
próprio. Os pedidos que ela mesma faz são estes:

| Destino | O que envia | Quando |
| --- | --- | --- |
| `gql.twitch.tv` | Nome do canal, tipo de player e os cabeçalhos abaixo | Ao abrir uma live e, se preciso, durante um intervalo |
| `usher.ttvnw.net` (Twitch) | O token recebido e os parâmetros do pedido original do player | Logo depois do pedido acima |
| Endereços de playlist devolvidos pela Twitch | O pedido da playlist | Durante um intervalo |

### Cabeçalhos da Twitch

Na página da Twitch, a extensão lê os cabeçalhos que o próprio site manda para
`gql.twitch.tv`: `Client-ID`, `Client-Integrity`, `Client-Session-Id`,
`Client-Version`, `Device-ID` e `Authorization`. O `Device-ID` também pode vir do
cookie `unique_id`.

- **`Authorization` identifica a conta de quem está conectado.** É um dado sensível.
- Eles são reenviados só para `gql.twitch.tv`, para pedir outro token de reprodução.
- Ficam apenas na memória da aba. Não são gravados.
- A leitura continua com o bloqueio desligado, mas nesse caso eles não são reenviados.

### O que fica guardado

Só em `storage.local`, no próprio navegador:

- se o bloqueio está ligado;
- quantos intervalos da Twitch foram bloqueados;
- os sites que a pessoa permitiu.

O nome do site aberto vai do script cosmético para a própria extensão, para escolher
os filtros. Ele não é gravado nem enviado para fora.
