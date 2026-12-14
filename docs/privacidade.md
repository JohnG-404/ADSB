# Política de privacidade do ADSB

Última atualização: 13 de dezembro de 2026.

O ADSB é uma extensão de navegador que bloqueia anúncios e rastreadores.

## O que a extensão coleta

Nada. A extensão não coleta, não guarda fora do seu navegador e não envia a
ninguém dados pessoais, histórico de navegação ou informações de uso.

## O que fica guardado no seu navegador

No armazenamento local da extensão (`storage.local`), e só nele:

- se o bloqueio está ligado ou desligado;
- a lista de sites em que você desligou o bloqueio;
- quantos intervalos comerciais da Twitch foram bloqueados;
- o endereço do proxy, se você configurar um.

Esses dados não saem do seu computador e são apagados quando você remove a extensão.

## Com quem a extensão se comunica

- **Twitch:** na Twitch, a extensão pede à própria Twitch playlists de vídeo
  alternativas, sem anúncio, usando os mesmos cabeçalhos que o site já usa.
  Nenhum dado é enviado a terceiros.
- **Proxy (opcional):** se você configurar um proxy, apenas os pedidos de
  playlist da Twitch (`usher.ttvnw.net` e as playlists de mídia) passam por ele. O dono do proxy
  consegue ver quais canais você assiste. O proxy é escolhido por você;
  a extensão não fornece nenhum.

As listas de filtros (EasyList e EasyPrivacy) vêm dentro da extensão e são
atualizadas junto com ela. A extensão não baixa listas nem código de servidores externos.

## Permissões

| Permissão | Para quê |
| --- | --- |
| `declarativeNetRequest` | Bloquear pedidos de anúncio e rastreio com as listas de filtros |
| `storage` | Guardar as configurações acima |
| Acesso a todos os sites | Esconder banners que sobram na página e mostrar o site atual no popup |
| `proxy` (opcional) | Só se você ativar o proxy da Twitch nas configurações |

## Contato

Dúvidas: abra uma issue no repositório do projeto.
