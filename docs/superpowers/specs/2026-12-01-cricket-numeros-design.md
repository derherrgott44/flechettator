# Le Fléchettator — Évolution V1.4 : choix des numéros du Cricket

*Rédigé le 2026-12-01, à partir de l'atelier avec le product owner. Complète le cahier des charges V1 (`2026-11-30-cricket-v1-design.md`).*

## 1. Intention

Pouvoir jouer au Cricket sur d'autres numéros que 15-20 + Bull, soit en les **choisissant soi-même**, soit en les **tirant au sort** (Random Cricket), tout en gardant le **mode classique**. C'est une première étape vers les variantes du Cricket (Cut-Throat, No Score… viendront plus tard).

Pratiques constatées sur le net (2026-12-01) : plages étendues (10-20 + B en Tactics, 12-20 aux États-Unis), sélection libre (Dart Scoreboard Pro), Random Cricket (Dartsmind, cibles électroniques), Hidden Cricket (Granboard, DARTSLIVE), Wild Cricket, Tactics / Mickey Mouse avec des cases « Doubles / Triples ».

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Trois modes de numéros sur l'écran de préparation : **Classique**, **Au choix**, **Aléatoire**.
- Toujours **7 cases** à fermer, comme le Cricket classique (décision PO).
- Le Bull n'est pas obligatoire (décision PO).

**Non-objectifs** (pour plus tard)
- Nombre de cases variable (plage 10-20, etc.) : il imposerait de revoir la hauteur des lignes de la grille.
- Hidden Cricket, Wild Cricket, Tactics / Mickey Mouse (cases Doubles / Triples) : ils changent la façon de saisir.
- Variantes de calcul des points (Cut-Throat, No Score).

**Anti-objectifs**
- Changer l'écran de partie (taille des cases, rapidité de saisie) : la grille garde ses 7 lignes.
- Perdre une partie en cours lors de la mise à jour.
- Rendre la préparation plus lente pour qui joue en Classique : rien à toucher de plus qu'aujourd'hui.

## 3. Règles

- Les règles du Cricket Standard (§ 4 du cahier V1) s'appliquent telles quelles aux 7 cases de la partie : 3 marques pour fermer, chaque marque au-delà rapporte la **valeur du numéro** (Bull = 25) si au moins un adversaire ne l'a pas fermé, victoire quand on a fermé les 7 cases avec un score ≥ celui des autres. Partie solo inchangée.
- Les petits numéros rapportent peu de points : accepté, c'est le principe du Random Cricket (aucun garde-fou).

## 4. Écran de préparation

Nouveau bloc **« Numéros »** (option 1 retenue par le PO : tout sur l'écran, pas de fenêtre), placé juste avant « Commencer », après les joueurs récents *(choix assistant)* :

```
Numéros  [Classique] [Au choix] [Aléatoire]
         (Au choix)  1  2  3  4  5  6  7
                     8  9 10 11 12 13 14
                    15 16 17 18 19 20  B    5/7
         (Aléatoire) ☑ Inclure le Bull
```

- **Sélecteur à 3 choix** (boutons à bascule, un seul actif), zones tactiles ≥ 48 px. Défaut : **Classique**.
- **Classique** : 20, 19, 18, 17, 16, 15, B. Rien d'autre n'est affiché.
- **Au choix** : 21 puces (1 à 20 et B) à cocher / décocher, avec un compteur `n/7`. 7 puces par ligne dès ~390 px de large (la plupart des téléphones), 6 sur les écrans de 360 px, pour garder des puces d'au moins 48 px *(choix assistant pendant la réalisation)*.
  - Sélection initiale : la dernière sélection Au choix mémorisée, sinon celle du Classique *(choix assistant : on part d'une partie connue et on remplace des numéros)*.
  - Une fois 7 cases cochées, les puces non cochées sont désactivées : il faut en décocher une pour en cocher une autre.
  - **Aperçu sur une cible** *(ajout PO après essai)* : sous les puces et le compteur, une cible simplifiée d'environ 200 px de diamètre, non interactive (`aria-hidden`), qui montre en rouge les cases cochées : 20 secteurs pleins (sans anneaux double ni triple) à leur place réelle (20 en haut, puis 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5 dans le sens des aiguilles d'une montre), alternance sombre / crème, Bull au centre, numéros autour (en rouge quand ils sont choisis). Mise à jour à chaque toucher. Seulement en Au choix (pas en Classique, décision PO ; pas en Aléatoire, numéros inconnus avant le lancement). Une cible cliquable à la place des puces a été maquettée puis écartée par le PO : secteurs jugés trop difficiles à viser au doigt.
  - « Commencer » est désactivé tant que 7 cases ne sont pas cochées, avec l'aide « Choisissez 7 numéros » sous le bouton (un problème de nom de joueur est signalé en priorité).
- **Aléatoire** : case à cocher **« Inclure le Bull »** (cochée par défaut).
  - cochée : 6 numéros tirés uniformément parmi 1 à 20, plus le Bull ;
  - décochée : 7 numéros tirés uniformément parmi 1 à 20.
  - Le tirage a lieu au clic sur « Commencer » (après le tirage de l'ordre des joueurs s'il est demandé). Pas d'annonce dédiée : les numéros tirés apparaissent dans la grille de partie *(choix assistant)*.
- **Mémorisé sur l'appareil** (comme « Ordre aléatoire ») : le mode, la sélection Au choix et la case « Inclure le Bull », enregistrés **à chaque changement** *(choix assistant)*. Une sélection Au choix incomplète (ex. 5/7) est mémorisée telle quelle et relue ainsi : on reprend là où on s'était arrêté.
- **Accessibilité** *(choix assistant)* : même construction que le choix du nombre de joueurs (boutons avec `aria-pressed`) pour le sélecteur et les puces ; les puces bloquées après 7 cases sont réellement `disabled`.
- **Aide sous « Commencer »** : un seul message, par priorité : nom manquant, nom en double, puis « Choisissez 7 numéros ». En Classique et Aléatoire, le bloc Numéros n'ajoute jamais d'aide.

## 5. Partie

- La grille affiche les 7 cases de la partie, **triées du plus grand au plus petit numéro, Bull en bas**. Libellés : le numéro, ou « B » pour le Bull.
- Aucun autre changement (marques, points, numéro mort, Corriger / Rétablir, victoire, confettis).
- **Reprendre** une partie la rouvre avec ses propres numéros, quel que soit le réglage actuel de la préparation.

## 6. Rejouer

« Rejouer » reprend la configuration de **la partie qui vient de se terminer**, pas le réglage actuel de la préparation *(choix assistant : « Rejouer » = la même partie ; le réglage a pu changer entre-temps, par exemple pour une partie reprise)* :
- Classique ou Au choix → les mêmes 7 cases ;
- Aléatoire → **nouveau tirage**, avec la même règle pour le Bull (inclus ou non) que la partie terminée.

La partie sauvegardée retient donc aussi son mode de numéros (`classic` / `custom` / `random`) et, en aléatoire, si le Bull était inclus. L'ordre des joueurs, lui, continue de suivre la case « Ordre aléatoire » comme aujourd'hui.

## 7. Moteur et sauvegarde

- Le moteur ne s'appuie plus sur la liste fixe `TARGETS` : les fonctions (`computeState`, `isMarkAllowed`, `isDeadTarget`, victoire) reçoivent les cases de la partie. Une marque sur une case hors de la partie est ignorée au rejeu du journal, comme aujourd'hui.
- La partie sauvegardée contient ses cases : `targets` (7 valeurs distinctes parmi 1-20 et 25, triées).
- **Format v2.** Une sauvegarde **v1** est relue comme une partie Classique au lieu d'être abandonnée *(choix assistant : simple et évite de perdre une partie à la mise à jour)*. v1 et v2 sont acceptées ; toute autre version reste `incompatible` (sauvegarde effacée, comportement actuel ; le test existant prend une autre version d'exemple). Une sauvegarde v2 dont `targets` ou le mode est invalide renvoie `none` sans effacer, comme les autres structures invalides.
- Réglages mémorisés invalides ou absents → Classique, Bull inclus, sélection Au choix = Classique.

## 8. Approches étudiées

1. **Tout sur l'écran de préparation** (sélecteur + puces en ligne) : réglage visible d'un coup d'œil, un toucher pour changer ; l'écran s'allonge un peu en Au choix. **Retenue par le PO.**
2. **Résumé + bouton « Modifier » ouvrant une fenêtre** : préparation plus épurée, mais un toucher et une fenêtre de plus à chaque changement. Écartée.

Côté moteur, une seule voie raisonnable : enregistrer les cases dans la partie (stocker seulement le mode ne permettrait pas de reprendre une partie aléatoire).

## 9. Laissé au développeur

- Structure du code (module de tirage / réglages, types), noms des clés de stockage.
- Détails visuels du sélecteur et des puces, dans le style existant (puces des joueurs récents, case « Ordre aléatoire »).
- Textes exacts, centralisés dans `src/i18n/fr.ts`.
- Mise à jour du cahier des charges V1 (entrées *Évolution V1.4*) et des tests.
