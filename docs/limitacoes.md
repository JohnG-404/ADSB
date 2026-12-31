# Limitações

## Último teste real na Twitch

**PENDENTE.** Nenhum teste confirmado da versão atual (0.2.0) em uma live de verdade.

| Data | Versão | Resultado |
| --- | --- | --- |
| 13/12/2026 | 0.1.0 | Testada na Twitch: queda de qualidade e travadas de 1 segundo. |
| sem data | 0.1.1 | Correção para os dois problemas acima. Sem teste real confirmado. |
| sem data | 0.2.0 | Sem teste real confirmado. |

Os testes automáticos não substituem esse teste: eles usam uma Twitch simulada, com
playlists escritas à mão em `tests/fixtures/playlists`, e só rodam no Chromium.
Não há teste automático no Firefox.

## O que os testes automáticos cobrem

- O player simulado recebe a playlist limpa quando uma das alternativas não tem anúncio.
- Leitura de playlists, detecção e remoção de anúncios.
- No Chromium com a extensão carregada: uma requisição de anúncio é bloqueada, um
  elemento de anúncio é escondido e a lista de sites permitidos desliga os dois.

## O que quebra quando a Twitch muda

| O que muda | Onde está no código | Efeito provável |
| --- | --- | --- |
| Marcação dos anúncios na playlist | `AD_MARKERS` e o título `live` em `src/twitch/detect.ts` | O anúncio não é detectado e passa normalmente. |
| Endereço da playlist mestre (`usher.ttvnw.net`) | `channelFromMasterUrl` em `src/twitch/playlist.ts` | A extensão deixa de agir na live. |
| Tipos de player que vêm sem anúncio | `BACKUP_OPTIONS` em `src/twitch/worker/backup.ts` | Nenhuma alternativa limpa: entra o plano B. |
| Consulta ou cabeçalhos exigidos por `gql.twitch.tv` | `src/twitch/worker/backup.ts` e `src/twitch/page/gql-headers.ts` | O token é recusado: entra o plano B. |
| Forma de criar o worker do player | `isPlayerWorkerSource` em `src/twitch/page/hook-worker.ts` | O código não é injetado e a extensão deixa de agir na live. |

## Limitações conhecidas

- **Só lives.** O código reconhece apenas playlists de canal ao vivo. Vídeos gravados
  (VODs) passam sem alteração.
- **O plano B não mostra a live.** Ele tira os segmentos de anúncio, silencia o vídeo e
  cobre o player até o intervalo acabar.
- **O aviso depende das atualizações da playlist.** Se a alternativa limpa some no meio
  do intervalo, o vídeo é silenciado e coberto na atualização seguinte. Uma parada sem
  anúncio na playlist (rede, erro do player) não gera aviso.
- **A qualidade pode mudar.** Se a alternativa não tiver a mesma resolução, entra a mais próxima.
- **Filtros não suportados.** Regras das listas com sintaxe estendida (como `#?#` e
  `#$#`) e as que o conversor não aceita são ignoradas.
