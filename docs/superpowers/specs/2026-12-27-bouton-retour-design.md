# Fléchettator V1.10 : le bouton Retour ne ferme plus l'application

Date : 2026-12-27 — demande et comportement validés par le PO.

## 1. Besoin

En pleine partie, un appui involontaire sur le bouton (ou le geste) Retour d'Android ferme l'application. La partie est sauvegardée, mais il faut la rouvrir et la reprendre.

## 2. Comportement

| Où l'on est | Effet de Retour |
|---|---|
| Fenêtre ouverte (quitter, code de l'écran, confirmation) | ferme cette fenêtre seulement, comme Échap |
| Message de fin de volée | ferme le message seulement |
| Partie en cours | ouvre la fenêtre « Quitter », avec « Continuer à jouer » |
| Écran de victoire | revient à l'accueil ; la partie reste enregistrée, « Corriger » reste possible en la reprenant *(choix assistant)* |
| Préparation, tirage au sort compris | revient à l'accueil ; aucune partie n'est lancée *(tirage : choix assistant)* |
| Accueil | quitte l'application, comme avant |

- Des appuis répétés, sans toucher l'écran entre deux, ne ferment pas l'application pendant une partie : la fenêtre « Quitter » s'ouvre, se ferme, s'ouvre…
- Clavier ouvert : Android ferme d'abord le clavier, sans prévenir l'application.
- Dans un onglet de Chrome, glisser vers le bas ne recharge plus la page.

## 3. Limites

- Le bouton Accueil, le passage à une autre application et la fermeture depuis les applications récentes ne peuvent pas être bloqués par une application web. L'épinglage d'écran d'Android le permet.
- Navigateur sans `CloseWatcher` : Retour se comporte comme avant.
- Sur ordinateur, Échap suit les mêmes règles que Retour : pendant une partie, il ouvre la fenêtre « Quitter ».
- La page de la télé ne change pas.

## 4. Approches

1. **`CloseWatcher`** (retenue) : l'outil de Chrome prévu pour le Retour d'Android. Un seul est actif à la fois, recréé après chaque appui. Vérifié dans Chrome 146 avec Échap, que Chrome traite de la même façon : 8 appuis successifs sans toucher la page, 8 interceptés.
2. **Historique du navigateur** (`pushState` / `popstate`) : plus ancien, mais Chrome saute les étapes ajoutées sans action de l'utilisateur ; des appuis répétés peuvent donc fermer l'application. Écartée.

## 5. Recette

Sur le téléphone du PO, avant la mise en ligne : chaque ligne du tableau, puis plusieurs appuis rapides pendant une partie. Après la mise en ligne : même essai dans l'application installée.
