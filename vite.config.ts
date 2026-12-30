/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { appVersion } from './scripts/version.mjs';

/** Point d'entrée des animations du Killer, que la télé charge à part (src/tv/killer-show.ts). */
const KILLER_SCENES = 'src/tv/killer-scenes/index.ts';

/**
 * Module `virtual:killer-scenes-url` : adresse du fichier des animations du
 * Killer, que l'`import()` ne donne pas ; la télé en a besoin pour réessayer.
 * À la construction, elle n'est connue qu'une fois tous les fichiers nommés :
 * un repère tient sa place jusque-là. Le nom du script de la télé reste juste,
 * car il dépend déjà de cette adresse par l'`import()`.
 */
function killerScenesUrl(): Plugin {
  const id = 'virtual:killer-scenes-url';
  const mark = '__KILLER_SCENES_URL__';
  let base = '/';
  let url = mark;
  return {
    name: 'killer-scenes-url',
    configResolved(config) {
      base = config.base;
      if (config.command === 'serve') url = base + KILLER_SCENES;
    },
    resolveId: (source) => (source === id ? `\0${id}` : null),
    load: (source) => (source === `\0${id}` ? `export default ${JSON.stringify(url)}` : null),
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
      const scenes = chunks.find(({ facadeModuleId }) => facadeModuleId?.endsWith(`/${KILLER_SCENES}`));
      const users = chunks.filter(({ code }) => code.includes(mark));
      if (!scenes || users.length === 0) this.error('Adresse des animations du Killer introuvable');
      for (const chunk of users) chunk.code = chunk.code.replaceAll(mark, base + scenes.fileName);
    },
  };
}

// Serveur de développement (et tests) : « -dev », le code peut différer du commit.
export default defineConfig(({ command }) => ({
  base: '/flechettator/',
  define: {
    __APP_VERSION__: JSON.stringify(appVersion() + (command === 'serve' ? '-dev' : '')),
  },
  build: {
    // Sans ce complément (0,4 Ko), un navigateur ancien charge les mêmes fichiers, un peu moins tôt.
    modulePreload: { polyfill: false },
    rolldownOptions: {
      input: { index: 'index.html', tv: 'tv/index.html' },
      output: {
        // Animations du Killer, que la télé charge à part (src/tv/killer-show.ts).
        chunkFileNames: ({ facadeModuleId }) =>
          facadeModuleId?.endsWith(`/${KILLER_SCENES}`)
            ? 'assets/tv-killer-[hash].js'
            : 'assets/[name]-[hash].js',
        // Préfixes « tv- » et « peer- » : fichiers propres à la télé, hors du précache
        // et comptés à part (scripts/check-size.mjs). La page télé donne « tv-* » à
        // son script et à ses styles.
        assetFileNames: ({ names }) => {
          if (names.includes('awake.mp4')) return 'assets/tv-[name]-[hash][extname]';
          // PeerJS, livré tel quel et chargé à la demande par src/tv/transport.ts.
          if (names.includes('peerjs.min.js')) return 'assets/peer-[hash][extname]';
          return 'assets/[name]-[hash][extname]';
        },
      },
    },
  },
  plugins: [
    killerScenesUrl(),
    VitePWA({
      // Mise à jour à la demande : l'application décide quand recharger (src/pwa.ts).
      registerType: 'prompt',
      // Logo de l'accueil, à précacher pour l'affichage hors ligne.
      includeAssets: ['icons/logo.svg'],
      workbox: {
        // La télé n'est pas téléchargée d'office ; le code partagé avec elle l'est.
        globIgnores: ['tv/**', 'assets/tv-*', 'assets/peer-*'],
        // Sur un appareil où l'application est installée, /tv/ reste la page télé.
        navigateFallbackDenylist: [/^\/flechettator\/tv(?:[/?]|$)/],
      },
      manifest: {
        name: 'Le Fléchettator',
        // Nom sous l'icône : Android coupe au-delà d'environ 12 caractères.
        short_name: 'Fléchettator',
        lang: 'fr',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#2b2d33',
        theme_color: '#2b2d33',
        start_url: '/flechettator/',
        scope: '/flechettator/',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
  },
}));
