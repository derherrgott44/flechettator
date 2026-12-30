# Le Fléchettator — Cahier des charges V1 : Cricket

*Rédigé le 2026-11-30, à partir de l'atelier avec le product owner.*

## 1. Intention

Remplacer l'ardoise par un tableau de score de Cricket sur smartphone, posé près de la cible, pour des parties entre amis — y compris dans des lieux sans réseau (cave, bar). L'application doit être **installable**, **jouable entièrement hors ligne** et **performante** (réaction instantanée, démarrage immédiat).

Le modèle de référence est une application existante (capture fournie par le PO) : grille numéros × joueurs, saisie d'une marque par toucher sur la case, symboles `/ ✕ ⊗`, thème sombre, gros bouton Annuler.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs V1**
- Tenir le score d'une partie de Cricket Standard de 1 à 4 joueurs, sur un seul téléphone Android.
- Fonctionner sans réseau après la première visite ; installable sur l'écran d'accueil.
- Saisie aussi rapide qu'une ardoise : un toucher = une marque.

**Non-objectifs V1** (feuille de route future)
- Variantes Cut-Throat et No Score.
- Équipes, manches / matchs en N manches.
- Historique des parties, statistiques, palmarès, export/import.
- Gestion des tours (joueur actif, compteur de fléchettes, limite de tours).
  - *Évolution V1.6* : jeux **301 / 501** (aussi 701 et départ libre) ajoutés à côté du Cricket, avec gestion des tours propre à ces jeux (joueur actif, volée de 3 fléchettes, bust) ; le Cricket reste en saisie libre, sans joueur actif (voir `2026-12-04-x01-design.md`). Restent hors périmètre : suggestions de finish, manches et sets, équipes, statistiques détaillées et classement complet, variantes « master out » et handicaps.
- Écran « Règles » (résumé des règles dans l'application).
- iOS / Safari, autres langues que le français, publication sur les stores.

**Anti-objectifs** (échec même si « ça marche »)
- Une saisie lente ou imprécise au pouce (cases trop petites, latence perceptible).
- Une application qui ne se met pas à jour, ou qui perd la partie en cours si elle est fermée.
- Une dépendance au réseau, à un compte ou à un serveur pour jouer.

## 3. Contraintes

- **Cible** : Android 10+ avec Chrome récent (Chromium). iOS non supporté en V1.
- **Hors ligne** : tout fonctionne sans réseau après le premier chargement en HTTPS.
  - *Évolution V1.9* : le jeu ne dépend toujours pas du réseau ; seul l'affichage sur la télé en a besoin (voir `2026-12-26-ecran-tele-design.md`).
- **Stockage** : uniquement local au téléphone (`localStorage` ou IndexedDB). Aucune donnée transmise.
  - *Évolution V1.9* : si une télé est reliée, les noms et les scores lui sont envoyés directement (voir `2026-12-26-ecran-tele-design.md` § 5).
- **Hébergement** : GitHub Pages (`https://derherrgott44.github.io/flechettator/`). ⚠ Le dépôt est actuellement privé : Pages gratuit impose de le passer en public — action à valider explicitement avec le PO au moment du premier déploiement. La V1 inclut la configuration du build pour Pages (`base: '/flechettator/'`) et le workflow GitHub Actions ; seule la mise en ligne effective attend cette validation *(choix assistant)*.
- **Langue** : français uniquement, textes centralisés dans un seul module pour une traduction future.

## 4. Règles du Cricket Standard (V1)

- Numéros en jeu : 15, 16, 17, 18, 19, 20 et Bull (B).
  - *Évolution V1.4* : c'est le mode **Classique** ; on peut aussi choisir soi-même les 7 cases ou les tirer au sort (voir `2026-12-01-cricket-numeros-design.md`). Les règles ci-dessous s'appliquent aux 7 cases de la partie, chaque marque au-delà de la 3ᵉ rapportant la valeur du numéro.
- **Marque** : chaque toucher sur une case ajoute 1 marque au joueur sur ce numéro. Un double se saisit en 2 touchers, un triple en 3. Bull : l'anneau extérieur (25) = 1 marque, le centre (double bull, 50) = 2 marques, donc 2 touchers.
- **Fermeture** : un numéro est fermé pour un joueur à 3 marques.
- **Points** : chaque marque au-delà de la 3ᵉ rapporte la valeur du numéro (Bull = 25) au joueur, **à condition qu'au moins un adversaire n'ait pas encore fermé ce numéro**.
- **Case inerte** *(choix assistant)* : quand un joueur a fermé un numéro et que tous ses adversaires l'ont aussi fermé, un toucher sur sa case ne fait rien (ni marque, ni vibration, rien d'enregistré). « Corriger » ne porte donc que sur des marques réellement comptées.
- **Numéro mort** : quand tous les joueurs ont fermé un numéro, la ligne est grisée.
- **Victoire** : un joueur gagne dès qu'il a fermé les 7 numéros **et** que son score est ≥ celui de chacun des autres joueurs. Vérifiée après chaque marque, pour le joueur qui vient de marquer *(choix assistant : à égalité, le premier à remplir la condition gagne)*. Un joueur qui a tout fermé mais est mené au score continue de marquer sur les numéros encore ouverts chez un adversaire ; la partie se termine quand un joueur remplit la condition. Pas de bouton « Terminer » : « Quitter » suffit *(choix assistant)*.
- **Partie à 1 joueur** (entraînement) : pas d'adversaire, donc aucun point ; la partie se termine quand les 7 numéros sont fermés.
  - *Évolution V1.5* : variante **Cut Throat** au choix (voir `2026-12-03-cricket-cut-throat-design.md`) : chaque marque au-delà de la 3ᵉ ajoute la valeur du numéro (Bull = 25) au score de chaque adversaire qui ne l'a pas encore fermé, celui du joueur qui marque ne change pas ; victoire avec les 7 cases fermées **et** un score ≤ celui de chacun des autres joueurs (le plus bas gagne). Une partie à 1 joueur se joue toujours en Standard.
- **Sources** (vérifiées le 2026-11-30) : [Wikipedia — Cricket (darts)](https://en.wikipedia.org/wiki/Cricket_(darts)) (« has equal or more points than his opponent, that player wins » ; bull extérieur 1 marque, centre 2 marques) et [DARTSLIVE — Cricket](https://www.dartslive.com/beginner/en/cricket/). Ni l'une ni l'autre ne formule la règle à 3-4 joueurs en Standard ; Wikipedia l'implique (« scoring points on closed numbers until all players have closed a given number »), d'où la règle « au moins un adversaire » retenue par le PO.
- Le calcul des points est isolé dans une fonction/module unique, pour pouvoir ajouter Cut-Throat et No Score sans réécrire le moteur.
- *Évolution V1.6* : règles des jeux 301 / 501 (départ, entrée et sortie double, bust, victoire au premier à zéro) dans `2026-12-04-x01-design.md` § 3, moteur séparé (`src/x01/`). **Sources** (vérifiées le 2026-12-04) : [Wikipedia — Darts](https://en.wikipedia.org/wiki/Darts), section « Games » (« Each player begins with the same initial score, commonly 301 or 501 » ; dernière fléchette « in either the bullseye or a double segment » ; bust : « reduces a player's score below zero, to exactly one, or to zero but not ending with a double or bullseye », score remis à sa valeur du début de la volée, fléchettes restantes perdues ; entrée double : « sometimes a double must be hit to begin scoring ») et [WDF — Playing and Tournament Rules, 20ᵉ édition révisée, 28 février 2018](https://site.dartswdf.com/wp-content/uploads/2020/05/2018-02-28_WDF_Playing_and_Tournament_Rules_rev20.pdf), règles 2.01 à 2.05 et 2.09 (départ simple, « double finish » avec le Bull compté comme « double '25' », bust si la volée dépasse le reste, l'égale sans double ou « leaves a score of one »). Règles PDC (Darts Regulation Authority, [DRA Rules](https://www.pdc.tv/sites/default/files/2020-08/DRA-Rules.pdf)) : *à vérifier*, le document n'a pas pu être lu le 2026-12-04.

## 5. Parcours et écrans

**Règles du jeu** *(évolution du 29/12/2026, choix PO sur maquette, dans les trois jeux)* : un bouton rond « ? » ouvre une fenêtre avec le but du jeu, puis un dessin et une phrase par règle, et « Compris » (`src/ui/rules.ts`). Il est à côté du choix du jeu dans la préparation, et au bout de la rangée « Corriger / Rétablir / Quitter » pendant la partie, qu'il n'interrompt pas. Les règles suivent les réglages : entrée et sortie double, Cut Throat, partie en solo, nombre de vies, « Doubles seulement ». Rien sur la télé.

### 5.1 Accueil
- Bouton **Nouvelle partie**.
- Bouton **Reprendre la partie** si une partie en cours est sauvegardée.
- Bouton **Installer l'application** quand Chrome le permet (événement `beforeinstallprompt`), masqué une fois installée.

### 5.2 Préparation
- *Évolution V1.6* : sélecteur **« Jeu »** en haut de l'écran (« Cricket » / « 301 / 501 », même construction que « Variante » et « Numéros », Cricket par défaut, mémorisé sur l'appareil). Les joueurs (nombre, noms, joueurs récents, ordre, « Ordre aléatoire ») sont communs aux deux jeux. Avec « 301 / 501 », les blocs « Variante » et « Numéros » sont remplacés par les réglages **Départ** (301 / 501 / 701 / Autre de 2 à 9999, 501 par défaut), **Entrée double** (décochée), **Sortie double** (cochée), tous mémorisés sur l'appareil ; le mode de saisie se choisit sur l'écran de partie *(décision PO, après essai)* (voir `2026-12-04-x01-design.md` § 4).
- Choix du nombre de joueurs : 1 à 4.
- Un champ prénom par joueur, 15 caractères max ; vide → nom par défaut `J1`, `J2`…
  - *Évolution V1.3* : plus de nom par défaut, chaque joueur doit avoir un nom. « Commencer » reste désactivé tant qu'un champ affiché est vide (ou ne contient que des espaces), avec l'aide discrète « Saisissez le nom de chaque joueur » sous le bouton.
  - *Évolution V1.3* : **pas de noms en double** (comparaison sans tenir compte de la casse ni des espaces de bord, comme pour les joueurs récents : « tom » = « Tom ») : « Commencer » désactivé, aide « Deux joueurs ne peuvent pas avoir le même nom » (le nom manquant est signalé en priorité), champs concernés encadrés en rouge. La puce d'un joueur récent déjà saisi dans un champ est grisée.
- **Joueurs récents** proposés en puces à toucher (stockés localement, les plus récents d'abord, ~10 max).
- **Supprimer un joueur récent** *(évolution V1.1)* : appui long (~500 ms) sur une puce → fenêtre de confirmation « Supprimer {nom} des joueurs récents ? » avec **Garder** / **Supprimer**. L'appui long est annulé si le doigt se relève, quitte la puce ou bouge de plus de 10 px ; il ne remplit pas de champ et le menu contextuel natif est bloqué. « Supprimer » retire le nom de la liste stockée (sans tenir compte de la casse) ; les champs déjà remplis et la partie en cours ne sont pas touchés. Texte d'aide discret sous les puces : « Appui long pour supprimer un joueur ».
- Ordre des joueurs modifiable par glisser-déposer (indicatif : l'application ne gère pas les tours), codé sans bibliothèque (Pointer Events), avec boutons ↑/↓ en complément pour l'accessibilité *(choix assistant)*.
- **Ordre aléatoire** *(évolution V1.1)* : bouton « 🎲 Ordre aléatoire » qui mélange uniformément (Fisher-Yates) les noms des joueurs en jeu ; les champs au-delà du nombre choisi ne bougent pas. On joue dans l'ordre affiché (pas de numéro ni de pastille). Bouton inactif avec un seul joueur *(choix assistant)*. « Rejouer » garde l'ordre de la partie précédente.
  - *Évolution V1.3* : le bouton devient une **case à cocher** « 🎲 Ordre aléatoire » (décochée par défaut, choix mémorisé sur l'appareil, désactivée avec un seul joueur). L'ordre n'est plus mélangé à l'avance mais **tiré au sort au clic sur « Commencer »** : le bouton devient « Tirage au sort… », l'écran ne réagit plus aux touchers et les lignes de saisie sont remplacées par de simples étiquettes (rectangles avec le nom, sans champ, poignée ni flèche), qui glissent et s'échangent de plus en plus lentement (~2,1 s), l'ordre tiré reste affiché ~0,5 s, puis il est **annoncé en grand** : panneau plein écran « Ordre de jeu », joueurs numérotés (numéros en rouge) et alignés à gauche, la liste étant centrée dans l'écran, barre qui se vide en 3 s ; la partie démarre à la fin du délai, ou tout de suite si l'on touche le panneau. Le glisser-déposer et ↑/↓ restent disponibles (ordre utilisé quand la case est décochée). Quitter l'écran pendant le tirage ou l'annonce ne lance pas de partie. Si le système demande de réduire les animations : pas de mélange animé (l'ordre est quand même annoncé, sans barre animée).
  - *Évolution V1.3* : avec la case cochée, **« Rejouer »** tire aussi un nouvel ordre : la fenêtre de victoire affiche « Tirage au sort… » et la liste des joueurs qui se mélange de la même façon, l'ordre est annoncé en grand comme ci-dessus, puis la partie démarre. Case décochée : « Rejouer » garde l'ordre de la partie précédente.
  - *Évolution du 29/12/2026 (demande PO)* : dans les deux cas, le tirage se joue **en plein écran**, plus dans le formulaire ni dans la fenêtre de victoire : de grandes étiquettes grises se mélangent, puis chacune prend son rang et la couleur du joueur, au même endroit. Un toucher pendant le mélange montre l'ordre, le suivant lance la suite. Mêmes durées qu'avant, au même rythme que la télé.
  - *Évolution du 29/12/2026 (demande PO)* : case cochée, la poignée et les boutons ↑/↓ sont **masqués** et les noms passent à **deux par ligne**, dans les trois jeux ; ils reviennent, avec l'ordre saisi, dès qu'on la décoche.
- **Handicap** *(évolution du 30/12/2026, décision PO)* : chaque joueur a son nombre de touches pour fermer un numéro, de **2 à 5** (3 sans handicap), réglé dans la même fenêtre que les autres jeux (`2026-12-04-x01-design.md` § 4.3). Un double vaut toujours 2 touches, un triple 3 ; une fois le numéro fermé, les points suivent la variante.
  - **Le cercle en morceaux** *(décision PO, parmi cinq affichages)* : « / » puis « ✕ » comme d'habitude, puis le cercle se ferme en 2 moitiés (4 touches) ou 3 tiers (5 touches) ; à 2 touches, la première donne « ✕ ». Un cercle complet veut toujours dire « fermé ». Même dessin sur la télé.
- **Numéros** *(évolution V1.4, détail dans `2026-12-01-cricket-numeros-design.md`)* : sélecteur « Classique / Au choix / Aléatoire » juste avant « Commencer » (Classique par défaut), toujours 7 cases. « Au choix » : puces 1 à 20 et B avec compteur `n/7` (7 par ligne dès ~390 px de large, 6 à 360 px pour garder des puces de 48 px), les autres puces bloquées une fois 7 cases cochées, « Commencer » désactivé avec l'aide « Choisissez 7 numéros » tant qu'il n'y en a pas 7 (un problème de nom est signalé en priorité). Sous les puces, un **aperçu sur une cible** simplifiée (non interactif, ~200 px) montre en rouge les cases cochées à leur place réelle. « Aléatoire » : case « Inclure le Bull » (cochée par défaut) ; 6 numéros tirés parmi 1 à 20 + Bull, ou 7 numéros sans Bull, au clic sur « Commencer » (après le tirage de l'ordre). Réglage mémorisé sur l'appareil à chaque changement.
- **Variante** *(évolution V1.5, détail dans `2026-12-03-cricket-cut-throat-design.md`)* : sélecteur « Standard / Cut Throat » juste avant « Numéros », même construction que ce dernier, Standard par défaut, mémorisé sur l'appareil. Avec un seul joueur, « Cut Throat » est désactivé et la partie se lance en Standard, sans changer le réglage mémorisé.
- Bouton **Commencer**.

### 5.3 Partie

```
        Léa    Tom    Max    Zoé
Score    40      0      0     25
 20      ⊗     ( )    ( )    ( )
 19     ( )    ( )    ( )    ( )
 18     ( )     ✕     ( )    ( )
 17     ( )    ( )    ( )    ( )
 16     ( )    ( )     ✕     ( )
 15     ( )     /     ( )    ( )
  B     ( )    ( )    ( )     ⊗
[↶ CORRIGER] [↷ RÉTABLIR] [QUITTER]
```

- *Évolution V1.6* : une partie 301 / 501 s'affiche sur un écran propre (voir `2026-12-04-x01-design.md` § 5) : une ligne par joueur avec son score restant en très grand et sa moyenne par volée, joueur actif mis en évidence (▶), « Bust ! » signalé sur la ligne du joueur ; saisie par volée (pavé numérique, « Fini sur un double ? » quand la volée amène à zéro en sortie double) ou fléchette par fléchette (Double / Triple, 1 à 20, 25, 50, Fin de volée ; pas de touche « Raté », les ratés passent par « Fin de volée »), au choix par une touche de 48 px dans chaque pavé (« Volée » / « Fléchettes », avec picto), à tout moment entre deux volées, le dernier mode choisi avec cette touche étant mémorisé sur l'appareil (le retour automatique en mode fléchettes quand une volée est rouverte ne l'est pas) *(décision PO, après essai)*. Corriger / Rétablir / Quitter, écran maintenu allumé et sauvegarde après chaque saisie comme au Cricket ; à 4 joueurs, le tableau et le pavé tiennent sans défilement sur 360 × 640 px.
  - *Évolution V1.7* : suggestions de finish en 301 / 501, jusqu'à 3 choix sur la ligne du joueur actif quand il peut finir dans sa volée (voir `2026-12-26-x01-finish-design.md`).
  - *Évolution V1.8* : en 301 / 501, le score de chaque volée s'affiche en plein écran pendant 2 secondes (un toucher ferme le message sans rien saisir), « Bust ! » compris, qui n'est donc plus signalé sur la ligne du joueur ; la dernière volée de chaque joueur reste ensuite sous son nom jusqu'à son prochain tour (voir `2026-12-26-x01-message-volee-design.md`).
- Grille : numéros à gauche (20 en haut → 15, puis B), une colonne par joueur, scores en haut.
  - *Évolution V1.4* : la grille affiche les 7 cases de la partie, du plus grand numéro au plus petit, Bull en bas. Une partie reprise garde ses propres numéros.
  - *Évolution V1.5* : en Cut Throat, une ligne discrète « Cut Throat · le plus bas gagne » au-dessus de la grille (rien en Standard), et les scores modifiés par une marque, « Corriger » ou « Rétablir » clignotent comme les cases. Une partie reprise garde sa propre variante (voir `2026-12-03-cricket-cut-throat-design.md`).
- Noms en en-tête sur **une seule ligne** : la police se réduit automatiquement de 16 px jusqu'à 11 px minimum (lisibilité à 1-2 m) pour faire tenir le nom ; au-delà, fin coupée par « … » (nom complet en infobulle). Décision PO après essai de la V1.
  - *Évolution V1.3* : taille maximale portée à 20 px (noms courts plus lisibles) ; minimum inchangé.
- Symboles : 1 marque `/`, 2 marques `✕`, 3 marques `⊗`. Au-delà, le symbole reste `⊗` et le score augmente.
- **Saisie libre** : toucher n'importe quelle case ajoute une marque à ce joueur sur ce numéro. Pas de joueur actif.
- **Retour immédiat** à chaque marque : clignotement de la case + vibration courte (`navigator.vibrate`).
  - *Évolution du 30/12/2026 (demande PO)* : dans toute l'application, chaque bouton et chaque case à cocher vibre légèrement (20 ms, contre 30 pour une marque), une seule fois par toucher ; de même pour l'appui long sur un joueur récent et le déplacement d'un joueur. Une touche de jeu refusée ne vibre toujours pas.
  - *Évolution du 29/12/2026 (choix du PO sur maquette)* : la marque est dessinée trait par trait ; la 3ᵉ s'abat comme un cachet, avec des éclats à la couleur du joueur ; les points s'envolent de la case vers le total, qui défile ; un numéro fermé par tous s'éteint case par case. Rien de tout cela si l'appareil demande de réduire les animations.
- **Corriger** (nommé « Annuler » en V1 ; renommé en *évolution V1.1*, comportement inchangé) : retire la dernière marque ajoutée, quel que soit le joueur ; illimité jusqu'au début de la partie.
  - *Évolution V1.2* : quand une marque est effectivement retirée, même retour qu'une marque (vibration courte + clignotement de la case du joueur/numéro concerné). Journal vide : le bouton est désactivé (grisé).
- **Rétablir** *(évolution V1.2)*, bouton entre « Corriger » et « Quitter » : chaque correction empile la marque retirée ; « Rétablir » la remet au journal (dernière corrigée d'abord, comme un annuler/rétablir classique), sauvegarde, met la grille à jour, vibre et fait clignoter la case. Rétablir la marque gagnante redéclenche la victoire.
  - Toute nouvelle marque saisie vide la pile ; bouton désactivé (grisé) quand la pile est vide.
  - Pile en mémoire seulement, non sauvegardée : relancer l'application ou rouvrir l'écran de partie repart d'une pile vide.
  - Une correction faite depuis l'écran de victoire est aussi empilée : « Rétablir » est ensuite disponible sur l'écran de partie.
- **Pictos** *(évolution V1.2)* : « Corriger » et « Rétablir » portent un picto ↶ / ↷ (SVG décoratif, couleur du texte, ~20 px) à gauche du texte, qui reste le nom accessible. « Corriger », « Rétablir » et « Quitter » tiennent sur une seule ligne à 360 px de large.
- Zones tactiles ≥ 48 × 48 px, en portrait.
  - *Évolution V1.3* : cases de marque agrandies (hauteur 52 → 58 px) et symboles plus grands : « / » 1,9 → 2,2 rem ; ✕ et ⊗, dessinés plus petits par la police de secours, à 2,9 rem pour paraître de la même taille.
- **Écran maintenu allumé** pendant la partie (Wake Lock API), relâché en dehors ; ré-acquis automatiquement au retour de l'application au premier plan (`visibilitychange`). Si l'API est indisponible ou refusée, la partie continue sans avertissement *(choix assistant)*.
- Moyen de quitter la partie (menu ou bouton discret) avec confirmation ; la partie reste sauvegardée pour être reprise.
- **Fenêtre « Quitter »** *(évolution V1.1, remplace la boîte native du navigateur)* : fenêtre au style de l'application, titre « Quitter la partie ? », texte « Elle est sauvegardée : vous pourrez la reprendre depuis l'accueil. », trois boutons pleine largeur empilés :
  - **Continuer à jouer** (bouton principal, focus à l'ouverture) : ferme la fenêtre ; Échap et un toucher sur le fond font de même ;
  - **Quitter et reprendre plus tard** : retour à l'accueil, partie conservée (bouton « Reprendre ») ;
  - **Abandonner la partie** (rouge, en bas) : 1er toucher → le libellé devient « Confirmer l'abandon ? » ; 2e toucher → la sauvegarde est effacée et l'accueil ne propose plus de reprise.

### 5.4 Victoire
- Annonce du gagnant et des scores finaux, en surimpression du tableau.
- **Confettis** *(évolution V1.3)* : à l'apparition de l'écran de victoire, deux canons tirent des confettis depuis les coins bas (rouge, blanc, jaune, vert, bleu), qui retombent en tournoyant puis s'effacent (~3,5 s). Seulement quand la victoire vient d'être obtenue (marque ou « Rétablir »), pas en rouvrant une partie déjà gagnée. Aucun confetti si le système demande de réduire les animations. Les boutons restent utilisables pendant l'animation. Animation maison sur canvas, sans bibliothèque.
- **Corriger** (si la dernière marque était une erreur → retour à la partie ; nommé « Annuler » en V1, renommé en *évolution V1.1*). *Évolution V1.2* : picto ↶, vibration + clignotement de la case corrigée, et la marque peut être rétablie depuis l'écran de partie (« Rétablir » rouvre alors l'écran de victoire).
- **Rejouer avec les mêmes joueurs**.
  - *Évolution V1.4* : sur les mêmes numéros que la partie terminée (Classique, Au choix) ; en Aléatoire, nouveau tirage avec la même règle pour le Bull.
  - *Évolution V1.5* : dans la même variante (Standard ou Cut Throat) que la partie terminée (voir `2026-12-03-cricket-cut-throat-design.md`).
  - *Évolution V1.6* : en 301 / 501, avec les mêmes réglages (départ, entrée et sortie double) ; nouveau tirage de l'ordre si « Ordre aléatoire » est coché, comme au Cricket (voir `2026-12-04-x01-design.md` § 6).
- **Nouvelle partie** (retour à la préparation).
- *Évolution V1.6* : en 301 / 501, même fenêtre, avec sous « Scores restants » le score restant et la moyenne par volée de chaque joueur, sous un en-tête « Reste » / « Moy. » *(décision PO, après essai)* ; « Corriger » retire la saisie gagnante sans reposer « Fini sur un double ? » (voir `2026-12-04-x01-design.md` § 6).
- Une partie terminée n'est pas conservée (pas d'historique).

## 6. Persistance

- **Partie en cours** : stockée sous forme de **journal des marques** (joueur, numéro, dans l'ordre) d'où l'on recalcule marques, points et victoire ; « Corriger » retire la dernière entrée *(choix assistant)*. Sauvegardée automatiquement après chaque marque ou annulation ; restaurée au relancement (bouton « Reprendre »).
- **Fin de partie** : la sauvegarde est conservée tant que l'écran de victoire est affiché (« Reprendre » rouvre cet écran, d'où « Corriger » reste possible) ; elle est effacée après « Rejouer » ou « Nouvelle partie » *(choix assistant)*.
- **Version du format** : les données stockées portent un numéro de version. Une partie sauvegardée dans un format incompatible après une mise à jour est abandonnée avec un message, sans migration en V1 *(choix assistant)*.
- *Évolution V1.4* : la partie sauvegardée contient aussi ses numéros (mode, Bull inclus ou non, 7 cases) ; format v2. Une partie v1 en cours est reprise en Classique au lieu d'être abandonnée.
- *Évolution V1.5* : la partie sauvegardée contient aussi sa variante ; format v3. Une partie v1 ou v2 en cours est reprise en Standard. Le réglage « Variante » de la préparation est mémorisé sur l'appareil (voir `2026-12-03-cricket-cut-throat-design.md`).
- *Évolution V1.6* : la partie sauvegardée porte son jeu (`cricket` / `x01`) ; pour 301 / 501, ses réglages (départ, entrée double, sortie double) et son journal (une entrée par volée ou par fléchette, plus « fin de volée », les deux pouvant se mêler) ; format v4. Une seule partie en cours, tous jeux confondus ; une sauvegarde v1, v2 ou v3 est reprise comme une partie de Cricket (voir `2026-12-04-x01-design.md` § 7).
- **Joueurs récents** : liste de prénoms.
- **Réglage « Numéros »** *(évolution V1.4)* : mode, sélection « Au choix » et case « Inclure le Bull ».
- **Réglages « Jeu » et 301 / 501** *(évolution V1.6)* : jeu choisi, départ (et valeur libre), entrée double, sortie double, dernier mode de saisie utilisé en partie ; valeurs invalides ou absentes → Cricket ; 501, entrée simple, sortie double, saisie par volée.
- Rien d'autre n'est stocké.

## 6 bis. Mises à jour de l'application

Exigence PO : quand une nouvelle version est publiée, l'utilisateur doit pouvoir l'obtenir sans réinstaller l'application.

- À chaque ouverture avec du réseau, l'application vérifie en arrière-plan si une nouvelle version existe et la télécharge (sans bloquer l'usage, sans effet hors ligne).
- **Hors partie** (accueil, préparation) : la nouvelle version s'applique automatiquement au prochain lancement ; un bandeau « Nouvelle version disponible — Mettre à jour » permet aussi de l'appliquer tout de suite.
- **Pendant une partie** : jamais de rechargement automatique ; seul le bandeau discret est affiché. Si l'utilisateur l'accepte, la partie en cours est sauvegardée puis reprise après rechargement.
- Le numéro de version de l'application est affiché sur l'accueil (petit, en bas), pour savoir quelle version on utilise.
  - *Évolution V1.3* : numéro calculé automatiquement au build à partir du dernier commit : date (AAAA.MM.JJ) et identifiant court, par exemple `2026.12.01-4481bd2` (suffixe `-dev` en développement). Le champ `version` de `package.json` n'est plus utilisé.
- Compatibilité des données : voir « Version du format » (§ 6).

## 7. Exigences de performance (critères de recette)

Mesurées sur un Android d'entrée de gamme, ou Chrome DevTools en émulation (CPU ralenti ×4, réseau « 4G lente »).

| Critère | Cible |
|---|---|
| Réaction au toucher (affichage de la marque) | < 50 ms |
| Démarrage de l'application installée | < 1 s |
| Premier chargement en 4G lente (page utilisable) | < 2 s |
| Poids total compressé (hors icônes) | < 50 Ko |
| Lighthouse Performance / Accessibilité / Bonnes pratiques | ≥ 95 |
| Animations | 60 i/s, sans saccade |

- *Évolution V1.9* : deux budgets. L'application sans la télé reste sous 50 Ko ; ce qui ne sert qu'à la télé reste sous 40 Ko (voir `2026-12-26-ecran-tele-design.md` § 6).

## 8. Apparence

- Thème sombre, marques rouges très contrastées (cf. modèle).
- Pas de police web téléchargée (polices système) pour le poids et le hors-ligne.
- Icône et écran de démarrage de l'application installée.

## 9. Approches techniques étudiées

1. **HTML/CSS/JS sans outillage, service worker écrit à la main** — très léger, mais gestion du cache et des mises à jour manuelle, source fréquente de bugs (« l'appli ne se met pas à jour »). Écartée.
2. **Vite + TypeScript, sans framework d'interface, vite-plugin-pwa (Workbox), tests Vitest, déploiement GitHub Actions → Pages** — léger, mises à jour gérées proprement, moteur de règles testé. **Retenue** (choix proposé par l'assistant, confirmé par l'exigence de performance du PO).
3. **Vite + React ou Vue** — surdimensionné pour un tableau de score, pénalise le poids et le démarrage. Écartée.

## 10. Laissé au développeur

- Structure du code, découpage en modules (hors exigence : moteur de règles isolé et testé).
- Choix `localStorage` vs IndexedDB.
- Détails visuels (animations, espacements, icône), dans le respect du thème et des critères de performance.
