# Tour de l'horloge

Quatrième jeu, demandé par le PO le 30/12/2026 ; règles et affichages choisis sur une maquette jouable.

## But

Un jeu très simple, pour jouer avec des débutants : toucher les numéros de 1 à 20 dans l'ordre. De 1 à 6 joueurs.

## Règles

- 3 fléchettes par tour, ratées comprises ; le tour passe tout seul après la troisième.
- Toute la zone du numéro compte, et une touche avance d'un seul numéro : c'est la règle la plus répandue.
- Le premier qui finit gagne aussitôt, sans attendre la fin du tour de table.
- Deux réglages, décochés au départ et mémorisés :
  - **Doubles et triples avancent plus vite** : un double avance de 2 numéros, un triple de 3. Dépasser le 20 suffit pour finir.
  - **Finir par la bulle** : après le 20, il faut toucher le centre (25 ou 50). On s'y arrête toujours, même avec un triple.
- **Handicap** : premier numéro de chaque joueur, de 1 à 15, dans la même fenêtre que les autres jeux.

## Téléphone

- Le numéro visé en très grand, à la couleur du joueur, les fléchettes du tour, puis « Raté » et « Touché » ; avec « plus vite », « Raté », « Simple », « Double » et « Triple ». Les touches réussies sont vertes, « Raté » est rouge *(demande du PO)*.
- Une ligne par joueur : nom, avancement (une graduation par numéro), numéro visé.
- « Corriger », « Rétablir », « Quitter », « ? » et Retour comme dans les autres jeux.
- L'écran est chargé à part, dès que le jeu est choisi à la préparation, et reste disponible hors ligne.

## Télé *(présentation A, « La cible »)*

- La cible à gauche : le numéro visé par chaque joueur s'allume à sa couleur, là où il est vraiment. À plusieurs sur un même numéro, ils se partagent le secteur ; celui du joueur actif est cerné de blanc.
- Les joueurs à droite, comme au 301 / 501.
- La fléchette vole vers le numéro visé, comme au 301 / 501. Une fois plantée, le numéro touché clignote près d'une seconde avant que la couleur passe au suivant *(demande du PO)*.

## Fin *(choix du PO : « Midi pile », parmi trois)*

La cible devient une horloge : les aiguilles s'emballent, s'arrêtent sur le 20, tout en haut, et la cible se balance comme une cloche dans des ondes et des confettis, pendant que le nom du gagnant tombe. Sur la télé, elle remplace l'animation de victoire des autres jeux ; sur le téléphone, elle se joue en haut de la fenêtre de victoire. Avec les animations réduites, les aiguilles sont simplement posées sur midi.

Fenêtre de victoire et écran final : numéro où chacun s'est arrêté, tours joués par le gagnant et plus longue série de touches.

## Technique

- `src/clock/` (règles), `src/ui/clock-game.ts`, `clock-victory.ts`, `clock-finale.ts` (« Midi pile », commun aux deux écrans), `src/tv/clock.ts`.
- Journal de fléchettes, comme au 301 / 501. Format de sauvegarde inchangé (v5) ; échanges avec la télé en version 4, pour qu'une ancienne télé se recharge.
- Poids : application < 50 Ko, écran du jeu < 10 Ko, vérifiés par `npm run check-size`.
