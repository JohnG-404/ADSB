import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  manifest: ({ browser }) => ({
    name: 'ADSB - bloqueador de anúncios',
    description: 'Bloqueia anúncios nas lives da Twitch trocando a playlist de vídeo por uma sem anúncio.',
    permissions: ['storage'],
    host_permissions: ['*://*.twitch.tv/*', '*://*.ttvnw.net/*'],
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'adsb@johng-404',
          // 128 é a primeira versão com content scripts no mundo MAIN.
          strict_min_version: '128.0',
        },
      },
    }),
  }),
});
