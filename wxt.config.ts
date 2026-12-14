import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  manifest: ({ browser }) => ({
    name: 'ADSB - bloqueador de anúncios',
    description: 'Bloqueia anúncios nas lives da Twitch e em outros sites, com as listas EasyList e EasyPrivacy.',
    permissions: ['storage', 'declarativeNetRequest'],
    // Pedida só quando o usuário liga o proxy da Twitch nas configurações.
    optional_permissions: ['proxy'],
    // <all_urls>: filtros cosméticos em todos os sites e nome do site atual no popup.
    host_permissions: ['<all_urls>'],
    declarative_net_request: {
      rule_resources: [
        { id: 'easylist', enabled: true, path: 'rules/easylist.json' },
        { id: 'easyprivacy', enabled: true, path: 'rules/easyprivacy.json' },
      ],
    },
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
