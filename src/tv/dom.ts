/** Élément HTML avec sa classe et son contenu ; les chaînes sont ajoutées comme du texte. */
export function element(tag: string, className: string, ...content: (Node | string)[]): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  el.append(...content);
  return el;
}
