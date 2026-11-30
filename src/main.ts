import { fr } from './i18n/fr';

const app = document.querySelector<HTMLElement>('#app');
if (app) {
  app.textContent = fr.appName;
}
