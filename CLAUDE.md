# Notes de développement

## Thèmes : garder l'application homogène

Un thème (aujourd'hui Noël, `src/noel.ts`) habille **toute** l'application, sur le téléphone et sur la télé. Tout écran, fenêtre, message ou bandeau ajouté ou modifié doit être prévu avec et sans thème.

Avant de terminer un développement qui touche à l'affichage :

1. Vérifier chaque surface concernée avec le thème actif **et** coupé : écrans (accueil, préparation, les quatre jeux), fenêtres, annonces de tirage, message de volée, victoire, bandeau de mise à jour ; sur la télé, attente, préparation, tirages, jeux, message de volée, animations et écran final.
2. Réutiliser l'existant plutôt que d'inventer un décor : `src/ui/noel-decor.ts` et `src/noel.css` (commun), `src/tv/noel.ts` (télé). Une fenêtre passe par `openDialog`, une annonce par `showReveal` : elles sont déjà habillées.
3. Pas de fond gris écrit en dur pour une surface plein écran ou une fenêtre : utiliser `--bg`, que le thème remplace.
4. Traiter les quatre jeux de la même façon.
5. Compléter `tests/ui/theme.test.ts` et le tableau du cahier `docs/superpowers/specs/2026-12-27-theme-noel-design.md`.

Le décor reste discret : aucun texte recouvert, aucun toucher capté, immobile si l'appareil demande de réduire les animations, budgets de poids respectés (`npm run check-size`).

## Le téléphone d'abord

La plupart du temps, l'application est utilisée **sans télé**. Le téléphone doit se suffire à lui-même : toute information, réaction ou animation importante prévue pour la télé doit avoir son équivalent, plus court et plus léger, sur le téléphone. Vérifier chaque nouveauté sans télé reliée, puis avec.
