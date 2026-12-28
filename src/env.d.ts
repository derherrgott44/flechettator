/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/vanillajs" />

/** Version de l'application (date et identifiant du dernier commit), injectée par Vite : voir vite.config.ts. */
declare const __APP_VERSION__: string;

/** Adresse du fichier des animations du Killer, en développement comme une fois construit : voir vite.config.ts. */
declare module 'virtual:killer-scenes-url' {
  const url: string;
  export default url;
}
