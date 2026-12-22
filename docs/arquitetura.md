# Arquitetura

## Caminho de uma live na Twitch

```mermaid
flowchart TD
    subgraph ext[Extensão]
        bg[Service worker<br/>background.ts]
        ponte[Ponte<br/>twitch-bridge.content.ts]
    end
    subgraph pagina[Página da Twitch]
        hook[Script da página<br/>twitch-page.content.ts]
        aviso[Silencia e cobre o player<br/>overlay.ts]
    end
    subgraph worker[Worker do player]
        fetchw[self.fetch trocado<br/>worker/index.ts]
        tipo{Qual playlist?}
        anuncio{Tem anúncio?}
        busca[Procura uma alternativa<br/>worker/backup.ts]
        limpa{Achou uma limpa?}
        remove[Remove os segmentos de anúncio<br/>detect.ts]
        player[Código do player da Twitch]
    end

    ponte -->|ligado ou desligado| hook
    hook -->|código injetado, configuração e cabeçalhos| fetchw
    player -->|pede .m3u8| fetchw
    fetchw --> tipo
    tipo -->|mestre: guarda as qualidades e prepara alternativas| player
    tipo -->|mídia| anuncio
    anuncio -->|não| player
    anuncio -->|sim| busca
    busca --> limpa
    limpa -->|sim: playlist limpa| player
    limpa -->|não: plano B| remove
    remove --> player
    remove -.->|ad-start sem troca| hook
    hook -.-> aviso
    hook -->|ad-blocked| ponte
    ponte -->|ad-blocked| bg
    bg -->|soma 1 ao contador| guarda[(storage.local)]
```

1. **Página.** `twitch-page.content.ts` roda antes do site e troca `window.Worker` e
   `window.fetch`. A troca do `fetch` serve só para ler os cabeçalhos enviados a `gql.twitch.tv`.
2. **Worker.** Quando a Twitch cria o worker do player, `hook-worker.ts` reconhece o
   conteúdo dele e coloca o nosso código na frente. Outros workers não são alterados.
3. **Playlist mestre.** O worker guarda as qualidades do canal e já pede, em paralelo,
   tokens para os outros tipos de player.
4. **Playlist de mídia.** Sem anúncio, segue como veio. Com anúncio, o worker procura
   entre as alternativas uma limpa, de preferência na mesma qualidade.
5. **Plano B.** Sem alternativa limpa, os segmentos de anúncio saem da playlist. Se isso
   acontece no início do intervalo, a página também silencia e cobre o player. O aviso some
   quando o intervalo acaba ou quando aparece uma alternativa limpa.

O código do worker é empacotado por `scripts/build-worker.mjs` e vira uma string em
`src/twitch/generated/`, que não vai para o Git.

## Outros sites

```mermaid
flowchart LR
    listas[filters/*.txt] --> build[scripts/build-rules.mjs]
    build --> regras[public/rules/*.json]
    build --> cosm[public/cosmetic.json]
    regras --> dnr[declarativeNetRequest<br/>do navegador]
    cosm --> bg[background.ts]
    pag[cosmetic.content.ts] -->|nome do site| bg
    bg -->|seletores| pag
```

O navegador aplica as regras de rede sozinho. A lista de sites permitidos vira uma regra
dinâmica com prioridade acima das outras.
