# Le Fléchettator — Évolution V1.5 : variante Cut Throat du Cricket

*Rédigé le 2026-12-03, à partir de l'atelier avec le product owner. Complète le cahier des charges V1 (`2026-11-30-cricket-v1-design.md`) et l'évolution V1.4 (`2026-12-01-cricket-numeros-design.md`).*

## 1. Intention

Ajouter la variante **Cut Throat** du Cricket, à côté du Cricket **Standard** : les points marqués sur un numéro fermé vont aux adversaires qui ne l'ont pas fermé, et **le score le plus bas gagne**. Variante prisée à 3 ou 4 joueurs, où une volée peut pénaliser plusieurs adversaires à la fois.

Règles constatées sur le net (2026-12-03) : Dolf Darts, Wikipedia (Cricket (darts)), Gran Darts, Dart-O-Mat 3000, Autodarts.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Choisir la variante (Standard / Cut Throat) sur l'écran de préparation.
- Cut Throat compatible avec les trois modes de numéros (Classique, Au choix, Aléatoire).

**Non-objectifs** (pour plus tard)
- Autres variantes (No Score, fermeture instantanée, numéros 13-14 en plus).
- Classement complet en fin de partie.

**Anti-objectifs**
- Ralentir la préparation en Standard : rien de plus à toucher qu'aujourd'hui.
- Perdre une partie en cours lors de la mise à jour.
- Qu'un joueur ne sache pas, pendant la partie, s'il faut viser un score haut ou bas.

## 3. Règles du Cut Throat

- 3 marques pour fermer un numéro, comme en Standard.
- Chaque marque au-delà de la 3ᵉ sur un numéro ajoute sa **valeur** (Bull = 25) au score de **chaque adversaire qui ne l'a pas encore fermé** (< 3 marques). Le score du joueur qui marque ne change pas.
- Numéro mort (fermé par tous) : inerte, comme en Standard.
- **Victoire** : avoir fermé ses 7 cases **et** avoir un score **≤** celui de chaque autre joueur. Sinon, la partie continue. À égalité, le premier à remplir la condition gagne (même règle de rejeu qu'en Standard : la victoire est vérifiée pour le joueur qui vient de marquer).
  - Point d'attention : un joueur qui a tout fermé avec un score plus élevé ne peut plus faire baisser le sien ; il attend que les autres le dépassent. La vérification de victoire ne porte que sur le joueur qui vient de marquer : il faut donc la faire **pour tous les joueurs** après chaque marque en Cut Throat (un adversaire qui reçoit des points peut faire gagner un joueur déjà fermé). *(choix assistant : vérifier tous les joueurs, dans l'ordre du tour en partant du joueur qui a marqué, dans les deux variantes, la règle Standard restant inchangée en pratique.)*
- **Solo** : Cut Throat impossible (personne à pénaliser), partie en Standard (décision PO).
- **2 joueurs** : Cut Throat autorisé, même s'il équivaut presque au Standard (décision PO).

## 4. Écran de préparation

Nouveau bloc **« Variante »** (nom choisi par le PO), placé **juste avant le bloc « Numéros »** *(choix assistant)* :

```
Variante  [Standard] [Cut Throat]
Numéros   [Classique] [Au choix] [Aléatoire]
```

- Sélecteur à 2 boutons à bascule (`aria-pressed`), même construction et même style que le sélecteur « Numéros ». Défaut : **Standard**.
- **Mémorisé sur l'appareil** à chaque changement, comme « Ordre aléatoire ».
- **1 seul joueur** : le bouton « Cut Throat » est désactivé (`disabled`) et la partie se lance en Standard ; le réglage mémorisé n'est pas modifié et revient dès qu'on ajoute un joueur (même logique que la case « Ordre aléatoire »). Si Cut Throat était mémorisé, c'est « Standard » qui apparaît sélectionné tant qu'il n'y a qu'un joueur.
- Le bloc n'ajoute aucune aide sous « Commencer ».

## 5. Partie

- **Indication de la variante** en Cut Throat : une mention discrète au-dessus de la grille, « Cut Throat · le plus bas gagne ». Rien en Standard *(choix assistant : la grille ne change pas pour qui joue en Standard)*. Une seule ligne de petite taille (comme le libellé « Score »), sans toucher à la taille des cases de marque.
- **Retour visuel** : quand une marque donne des points en Cut Throat, la cellule de score de **chaque adversaire touché** clignote (même animation que les cases), en plus du clignotement de la case marquée. « Corriger » et « Rétablir » : même retour, sur les mêmes scores.
- Marques, numéro mort, Corriger / Rétablir, confettis : inchangés.
- **Reprendre** rouvre la partie avec sa propre variante, quel que soit le réglage actuel.

## 6. Victoire et Rejouer

- Fenêtre de victoire inchangée (scores finaux dans l'ordre des joueurs).
- **Rejouer** reprend la variante de la partie terminée, comme pour les numéros.

## 7. Moteur et sauvegarde

- Type `Variant = 'standard' | 'cutthroat'`.
- `computeState(playerCount, log, targets, variant)` ; `scoring.ts` reste l'unique endroit des règles de points : répartition des points d'une marque au-delà de la 3ᵉ et comparaison des scores pour la victoire, selon la variante.
- La partie sauvegardée contient `variant`. **Format v3.** Une sauvegarde v1 ou v2 est relue en **Standard** (v1 aussi en Classique, comme aujourd'hui). Une v3 dont la variante est invalide → `none` sans effacer. Toute autre version → `incompatible`.
- Réglage mémorisé invalide ou absent → Standard.
- Une partie à 1 joueur ne peut pas être en Cut Throat : à la relecture, une sauvegarde v3 solo en `cutthroat` est jouée en Standard *(choix assistant)*.

## 8. Approches étudiées

1. **Variante passée au moteur, règles de points regroupées dans `scoring.ts`** : petit changement, dans la logique prévue par le code. **Retenue** *(choix assistant, PO d'accord pour lui laisser le comment)*.
2. **Un module par variante** (objet de règles) : plus de structure que nécessaire pour deux variantes ; à reconsidérer si No Score arrive.

## 9. Laissé au développeur

- Noms des clés de stockage et des fonctions.
- Détails visuels de la mention « Cut Throat » et du sélecteur, dans le style existant.
- Textes exacts, centralisés dans `src/i18n/fr.ts`.
- Mise à jour du cahier V1 (entrées *Évolution V1.5*), du README si besoin, et des tests.
