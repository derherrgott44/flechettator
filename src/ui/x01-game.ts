/**
 * Écran de partie X01 (301, 501, 701 ou départ libre), affiché par le routeur
 * à la place de l'écran Cricket quand la partie sauvegardée est une partie X01.
 *
 * Version provisoire de l'étape « sauvegarde v4 » de l'évolution 301 / 501 :
 * l'écran n'affiche qu'une section vide ; ses scores et sa saisie sont ajoutés
 * à l'étape suivante (écran de partie X01), qui garde les classes `screen x01`.
 */
export function render(root: HTMLElement): void {
  const screen = document.createElement('section');
  screen.className = 'screen x01';
  root.append(screen);
}
