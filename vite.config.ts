/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { appVersion } from './scripts/version.mjs';

// Serveur de développement (et tests) : « -dev », le code peut différer du commit.
export default defineConfig(({ command }) => ({
  base: '/flechettator/',
  define: {
    __APP_VERSION__: JSON.stringify(appVersion() + (command === 'serve' ? '-dev' : '')),
  },
  plugins: [
    VitePWA({
      // Mise à jour à la demande : l'application décide quand recharger (src/pwa.ts).
      registerType: 'prompt',
      // Logo de l'accueil, à précacher pour l'affichage hors ligne.
      includeAssets: ['icons/logo.svg'],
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
