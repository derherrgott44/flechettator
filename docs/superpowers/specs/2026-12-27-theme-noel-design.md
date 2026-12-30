# Fléchettator V1.11 — Thème de Noël

Décor de fêtes sur le téléphone et la télé, validé par le PO sur maquettes animées le 27/12/2026. Rien ne change dans les règles, la saisie et la lecture des scores.

## 1. Quand

- Du 1er décembre au 6 janvier inclus, à la date locale du téléphone, le thème est mis d'office.
- Pendant cette période, un bouton rond « sapin », en haut à droite de l'accueil, le coupe ou le remet ; le choix est mémorisé sur le téléphone. Hors période : ni thème, ni bouton.
- La télé suit le téléphone relié. Sans téléphone, ou avec un téléphone d'une version antérieure, elle se fie à sa propre date.

## 2. Téléphone

| Écran | Décor |
|---|---|
| Tous | fond bleu nuit dégradé, à la place du gris ; cases et boutons inchangés |
| Accueil | guirlande en haut, bonnet sur le logo, neige qui tombe derrière le contenu, sol enneigé en bas ; logo sans son carré gris |
| Partie | mince liseré de neige immobile tout en haut ; rien ne bouge |
| Préparation | liseré de neige, comme en partie |
| Fenêtres (code de l'écran, quitter, joueurs, double, règles du jeu, handicap) | fond de nuit, neige sur le bord haut |
| Annonces (ordre de jeu, numéros) | guirlande, neige et sol, comme l'accueil |
| Message de volée, bandeau de mise à jour | fond de nuit ; liseré de neige sur le message |
| Victoire | guirlande, neige et sol autour de la fenêtre, coiffée d'un bonnet ; gagnant en or, confettis aux couleurs de Noël *(demande PO, 29/12)* |

## 3. Télé

- **Partout** : fond de nuit, guirlande tout en haut, neige lente derrière les scores, sol enneigé.
- **Guirlande** : ampoules aux couleurs des joueurs, qui ne recouvrent aucun texte.
- **301 et assimilés** : couronne de sapin et boules autour de la cible, dont la taille, la place et les couleurs ne changent pas. Les suggestions de finish restent lisibles.
- **Cricket** : neige immobile sur le bord haut de la grille, sans toucher les numéros.
- **Killer** : neige immobile sur le bord haut de chaque carte.
- **Tour de l'horloge** *(30/12/2026)* : fond de nuit et guirlande, comme les autres jeux ; la neige s'arrête pendant « Midi pile ». Sur le téléphone, neige sur le bord de l'écran, bonnet et décor complet à la victoire.
- **Bull (50)** : à l'impact d'une fléchette dans le bull, en 301 et assimilés, « Ho ho ho ! » en grand pendant 1,2 s au plus. Il cède la place au message de volée, et n'apparaît pas sur la fléchette gagnante, un bust ou une correction.
- **Victoire** : une quatrième animation, le traîneau, rejoint les trois autres dans le tirage au hasard. Il passe devant la lune, lâche des cadeaux qui restent au sol, le nom du gagnant surgit, puis l'écran final s'affiche.

## 4. Fluidité et accessibilité

- Fire Stick : pas de neige pendant le tirage au sort et l'animation de victoire. Elle continue de tomber pendant les effets de fléchette et de marque et le message de volée ; jamais de flocons figés à l'écran (retours d'essai du 27/12). Neige et guirlande ne font rien redessiner en continu : seuls des calques sont déplacés ; les ampoules changent d'état d'un coup.
- La vidéo anti-veille continue d'être lue.
- Animations réduites : décor immobile, pas de traîneau ni de « Ho ho ho ! ».
- Aucun élément du décor n'est lu par un lecteur d'écran ni ne capte un toucher.
- Dessins en SVG dans le code : pas d'image, de police ni de dépendance ajoutée. Budgets inchangés (application < 50 Ko, télé < 40 Ko).

## 5. Hors périmètre

Tirage au sort dans un paquet cadeau, musique, autres thèmes.

## Approches

- **Neige** : canvas redessiné à chaque image (comme la maquette) ou calques déplacés en CSS. Retenu : calques, car le Fire Stick descend déjà à 34 images par seconde au Cricket.
- **Télé** : date propre à chaque appareil, ou choix du téléphone transmis. Retenu : transmis avec l'état, en champ facultatif, sans changer la version des messages.
