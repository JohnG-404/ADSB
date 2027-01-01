# Política de privacidade do ADSB

Última atualização: 1º de janeiro de 2027.

O ADSB é uma extensão de navegador que bloqueia anúncios e rastreadores.

## O que a extensão coleta

Nada. A extensão não tem telemetria nem servidor próprio, e não envia a
terceiros dados pessoais, histórico de navegação ou informações de uso.

## O que fica guardado no seu navegador

No armazenamento local da extensão (`storage.local`), e só nele:

- se o bloqueio está ligado ou desligado;
- a lista de sites em que você desligou o bloqueio;
- quantos intervalos comerciais da Twitch foram bloqueados.

Esses dados não saem do seu computador e são apagados quando você remove a extensão.

## Com quem a extensão se comunica

- **Twitch:** na Twitch, a extensão pede à própria Twitch playlists de vídeo
  alternativas, sem anúncio. Para isso, lê os cabeçalhos que o site manda para
  `gql.twitch.tv`, inclusive `Authorization` (que identifica a sua conta),
  `Client-Integrity` e `Device-ID`, e os reenvia só para lá. Eles ficam apenas
  na memória da aba. Detalhes em [permissoes-e-privacidade.md](permissoes-e-privacidade.md).

As listas de filtros (EasyList e EasyPrivacy) vêm dentro da extensão e são
atualizadas junto com ela. A extensão não baixa listas nem código de servidores externos.

## Permissões

| Permissão | Para quê |
| --- | --- |
| `declarativeNetRequest` | Bloquear pedidos de anúncio e rastreio com as listas de filtros |
| `storage` | Guardar as configurações acima |
| Acesso a todos os sites | Esconder banners que sobram na página e mostrar o site atual no popup |

## Contato

Dúvidas: abra uma issue no repositório do projeto.
