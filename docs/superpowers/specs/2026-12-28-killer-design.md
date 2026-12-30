# Le Fléchettator — Évolution V1.12 : Killer, et 6 joueurs partout

*Rédigé le 2026-12-28, à partir de l'atelier avec le product owner. Complète les cahiers V1, Cricket, 301 / 501 et écran télé. Validé par le PO le 2026-12-28 ; animations choisies par lui sur maquettes le même jour (§ 6.1).*

## 1. Intention

Ajouter un jeu d'ambiance pour les soirées à plusieurs : le **Killer**, où chacun attaque le numéro des autres. L'écran télé en fait un spectacle. Et accepter **jusqu'à 6 joueurs dans tous les jeux** *(décision PO)*.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Le Killer jouable de 2 à 6, saisi au téléphone, avec ou sans télé.
- Des animations soignées sur la télé à chaque moment fort *(demande PO)*.
- Le Cricket et le 301 / 501 de 1 à 6 joueurs, téléphone et télé.

**Non-objectifs** (pour plus tard)
- Variantes « Killer le temps d'une volée », vies à gagner, protection des joueurs pas encore Killer.
- Choix manuel des numéros, équipes, sons, annonce vocale.
- Cible dessinée sur l'écran télé du Killer.

**Anti-objectifs**
- Une animation qui retarde la saisie : le téléphone n'attend jamais la télé.
- Un écran de partie qui défile à 6 joueurs sur un téléphone de 360 × 640 px.
- Une partie en cours perdue à la mise à jour.
- Changer l'affichage du Cricket et du 301 / 501 de 1 à 4 joueurs.

## 3. Règles du Killer

- Chaque joueur reçoit un **numéro différent**, de 1 à 20, **tiré au sort**, et **3 ou 5 vies**.
- On joue chacun son tour, 3 fléchettes par volée, dans l'ordre de jeu. Un joueur éliminé est sauté.
- **Devenir Killer** : toucher son propre numéro. Le joueur le reste jusqu'à la fin. L'effet vaut dès la fléchette suivante.
- **Attaquer** : un Killer qui touche le numéro d'un adversaire lui retire des vies, que cet adversaire soit Killer ou non.
- **Se toucher soi-même** : un Killer qui touche son propre numéro perd lui-même des vies.
- Il peut y avoir **plusieurs Killers à la fois**. Un joueur pas encore Killer qui touche un adversaire ne fait rien.
- À 0 vie (jamais moins), le joueur est **éliminé** ; son numéro ne compte plus. S'il s'élimine lui-même, sa volée s'arrête.
- **Victoire** : le dernier en vie.

| Réglage « Touches » | Ce qui compte | Vies retirées |
|---|---|---|
| **Tout compte** *(par défaut)* | simple, double, triple | 1, 2, 3 |
| **Doubles seulement** | double | 1 |

La touche qui rend Killer ne coûte rien, même un double ou un triple.

Exemple en « Tout compte », 5 vies, Tom a le 8 et Léa le 15 : Tom touche le simple 8 (il devient Killer), le double 15 (Léa passe à 3), puis le simple 8 (Tom passe à 4).

## 4. Approches envisagées

| Approche | Pour | Contre |
|---|---|---|
| **A. Jeu à part, avec suivi des tours et journal des fléchettes** *(retenue)* | Même principe que le 301 / 501 : correction, reprise et télé suivent sans exception | Un moteur et un écran de plus |
| B. Sans suivi des tours, comme au Cricket | Moins de touches | On ne sait plus qui attaque : ni « devient Killer » automatique, ni animation de l'attaquant |
| C. Variante du Cricket | Réutilise la grille | Règles sans rapport ; complique un jeu qui marche |

Pour les 6 joueurs, l'alternative (6 au Killer seulement) a été écartée par le PO.

## 5. Téléphone

### 5.1 Préparation
- Sélecteur « Jeu » : 301 / 501, Cricket, **Killer**.
- Nombre de joueurs : **1 à 6**. Avec Killer, « 1 » est désactivé ; si 1 était choisi, on passe à 2.
- Réglages du Killer, mémorisés sur l'appareil : **Vies** (3 ou 5, 5 par défaut *(choix assistant : en « Tout compte », un triple élimine d'un coup à 3 vies)*) et **Touches** (Tout compte, Doubles seulement).
- **Handicap** *(évolution du 30/12/2026, demande PO)* : de 1 à 5 vies par joueur, voir `2026-12-04-x01-design.md` § 4.3.
- « Ordre aléatoire » marche comme aujourd'hui ; son tirage passe avant celui des numéros.

### 5.2 Tirage des numéros
Après « Commencer » (et le tirage de l'ordre s'il y en a un), un panneau plein écran annonce le numéro de chacun (« Tom → 8 »). Les numéros défilent comme sur une machine à sous et s'arrêtent un par un, avec une vibration, au même rythme que sur la télé *(demande PO, 29/12)*. Un toucher pendant le défilement les montre tous ; le suivant ferme le panneau, qui se ferme sinon seul après 4 secondes, puis la partie s'ouvre. Animations réduites : numéros affichés d'emblée, un toucher ferme. Il n'apparaît pas quand on reprend une partie. Retour pendant le panneau revient à l'accueil sans lancer de partie, comme pendant le tirage de l'ordre.

### 5.3 Écran de partie

```
Au tour de Léa
 8  Tom     ♥♥♥♡♡   [Simple][Double][Triple]
KILLER
15  Léa     ♥♥♥♥♥   [Simple][Double][Triple]
 3  Max     K.O.
[        Joueur suivant        ]
[Corriger] [Rétablir] [Quitter]
```

- Une ligne par joueur, dans l'ordre de jeu, à sa couleur : numéro, nom, signe Killer (numéro sur fond plein à sa couleur, « KILLER » dessous), vies, touches. Le joueur actif est mis en évidence. Un éliminé est grisé, marqué « K.O. », sans touches.
- « Doubles seulement » : une seule touche par ligne, « Double ».
- Tant que le joueur actif n'est pas Killer, une seule grande touche, **« Devenir Killer »**, sur sa ligne ; les autres lignes n'ont pas de touches *(décision PO, 29/12)*. En « Doubles seulement », elle dit « Double : devenir Killer ». Des touches qui viennent d'apparaître sont ignorées 300 ms, contre les doubles appuis. La grande touche est à la couleur du joueur ; une fois Killer, les touches de sa propre ligne, qui lui coûtent des vies, sont en simple contour.
- Chaque touche vaut une fléchette. Après la 3ᵉ, la main passe seule. **« Joueur suivant »** termine la volée avant (fléchettes ratées, ou hors des numéros en jeu) ; il n'y a pas de touche pour une fléchette ratée, contrairement au 301 / 501.
- Corriger, Rétablir, Quitter, vibration, clignotement et Retour : comme au 301 / 501. Vibration longue pour une élimination.
- Touches d'au moins 48 × 48 px ; à 6 joueurs, rien ne défile en 360 × 640.

### 5.4 Victoire
Fenêtre commune aux jeux. Sous le gagnant, le **classement** : le gagnant, puis les autres du dernier au premier éliminé. Puis *(décision PO, 29/12/2026)* « Vies prises », le joueur qui en a pris le plus aux autres, et « Contre son camp », celui qui s'en est retiré le plus à lui-même ; une ligne à 0 est omise. « Rejouer » garde joueurs et réglages, et tire de **nouveaux numéros** (et un nouvel ordre si « Ordre aléatoire » est coché).

## 6. Écran télé

En haut : « Killer », puis le nombre de vies et « Doubles seulement » s'il y a lieu. Dessous, une **carte par joueur** à sa couleur : numéro en très grand, nom, vies en cœurs, signe Killer. Le joueur actif est mis en avant, sans compter ses fléchettes : les ratées ne se saisissent pas *(décision PO, 29/12)*. Un éliminé reste en place, grisé, numéro barré, avec un tampon rouge **« K.O. »** à la place de ses cœurs *(décision PO)*.

Cartes : une rangée pour 2 ou 3 joueurs, 2 × 2 pour 4, 3 × 2 pour 5 et 6.

### 6.1 Animations

Vingt et une animations, choisies par le PO sur maquettes jouables, qui font foi pour le dessin et le rythme.

| Moment | Animations (durée) |
|---|---|
| Tirage des numéros | Machine à sous (4 s) |
| Devient Killer | Tampon (1,5 s) |
| Attaque | Fléchette (1,5 s), Coup de lame (1,4 s), Cible verrouillée (1,7 s), Éclair (1,4 s), Laser (1,5 s), Étoiles de ninja (1,5 s), Missile (1,9 s) |
| Se touche lui-même | Sonné (1,9 s), Court-circuit (1,7 s), Hara-kiri (4,5 s), Sabordage (4,9 s) |
| Élimination, « K.O. » compris | Carte brisée (4,1 s), Coup de sabre (4 s) |
| Duel final | Choc VS (2,5 s), Western (4,1 s), Bras de fer (2,9 s), Béliers (2,7 s), Jeu de combat avec portraits (6,9 s), Chevaliers (5,5 s) |
| Victoire | Animations actuelles, puis l'écran final avec le classement |

- **Tirage au hasard** quand un moment a plusieurs animations, sans jouer deux fois de suite la même *(décision PO)*.
- **« K.O. »** : toute élimination finit par un écran sombre, le nom à la couleur du joueur et un grand tampon rouge « K.O. » *(décision PO : mot neutre, ni « éliminé » ni « hors jeu »)*.
- Un cœur se brise par vie perdue, en cascade, quelle que soit l'animation.
- **Enchaînement** : attaque (ou « se touche lui-même »), puis élimination, puis duel ou victoire ; jusqu'à 16 secondes au plus long, qu'une nouvelle touche abrège. Le duel ne vient que si la partie a commencé à 3 joueurs ou plus.
- Une nouvelle **touche** arrête l'animation et joue la sienne. **« Joueur suivant » ne la coupe pas** : la main passe sur les cartes, et le spectacle va au bout *(choix assistant : il suit souvent de près la dernière touche, et couperait l'élimination ou le duel)*. « Corriger » arrête tout. L'écran final d'une animation est toujours celui de l'état reçu sans animation.
- Pas d'animation après « Corriger », « Rétablir », ni à la reprise ou à la reconnexion. Seule la fête de victoire se rejoue quand on rétablit la touche gagnante, comme aux autres jeux.
- Animations réduites : aucune, l'état s'affiche directement.
- **Au plus 3 flashs par seconde** en plein écran ou sur une carte, pour les personnes photosensibles *(choix assistant)* : Court-circuit et Chevaliers clignotent moins que sur la maquette.
- Écarts avec la maquette, qui n'avait que des noms courts et 6 cartes *(choix assistant)* : trajets adaptés de 2 à 6 joueurs, yeux du Western remontés, poussée du Bras de fer moins ample, éclats des Béliers calés sur les chocs, cœur du Sabordage brisé un peu plus tôt.
- Fluidité sur Fire Stick : déplacements, agrandissements et opacités, ou dessin image par image comme pour la victoire. La neige disparaît pendant ce qui occupe tout l'écran (tirage, « KILLER », Hara-kiri, Sabordage, élimination, duel), pas pendant les autres animations.
- Les animations sont téléchargées à part par la télé, dès qu'un téléphone est relié. Si elles manquent, l'état s'affiche directement. Elles sont redemandées à la touche suivante ; si une nouvelle version a été mise en ligne entre-temps, la télé se recharge une fois, jamais pendant une partie.

### 6.2 Liaison
- La partie de Killer est transmise comme les autres ; le tirage des numéros a son propre message.
- La version des échanges augmente, une seule fois : une télé restée sur l'ancienne page refuserait sans rien dire le Killer et les parties à 5 ou 6. Avec la nouvelle version, elle se recharge, ou demande la mise à jour.

## 7. Six joueurs dans les autres jeux

Mesuré le 2026-12-28 sur les écrans actuels, limite portée à 6 dans une copie jetable :

| Écran | Constat à 6 | À faire |
|---|---|---|
| Cricket, téléphone | Tient en 360 × 640, cases de 48 × 58 px | Rien ; les noms longs sont coupés (« Bern… ») |
| 301 / 501, téléphone | Dépasse de 62 px (volée) et 106 px (fléchettes) | À 5 et 6, sur les écrans peu hauts, lignes des joueurs en attente réduites à une ligne : nom, score, moyenne |
| Cricket, télé | Scores coupés en bas | Score plus petit |
| 301 / 501, télé | Scores à ras de la ligne | Score et nom plus petits |

- Deux couleurs de plus pour les 5ᵉ et 6ᵉ joueurs : violet et rose, bien distinctes des quatre autres de loin.
- À adapter aussi : préparation, tirage de l'ordre et victoire (téléphone et télé), message de fin de volée.
- Une partie de 1 à 4 joueurs garde exactement son affichage.

## 8. Contraintes

- Aucune nouvelle dépendance ; tout fonctionne hors ligne.
- Une partie de Cricket ou de 301 / 501 en cours survit à la mise à jour.
- Poids gzip : application toujours **sous 50 Ko** (34,5 aujourd'hui) ; budget de la télé porté de 40 à **50 Ko** (39,0 aujourd'hui), plus **40 Ko** pour les animations du Killer, téléchargées à part *(choix assistant : la sélection pèse environ 35 Ko)*.

## 9. Vérifications

- Tests du moteur : chaque règle du § 3, joueurs sautés, élimination de soi-même, plusieurs Killers, victoire, journal invalide ignoré.
- Tests des écrans : 2 à 6 joueurs, deux réglages, correction, reprise, tirage, chaque animation arrêtée par une saisie.
- Contrôle visuel à 6 joueurs, noms de 15 caractères : téléphone en 360 × 640, télé en 960 × 540 et 960 × 480.
- Fluidité mesurée sur le Fire Stick, chez le PO : à faire avant de déclarer les animations terminées.

## 10. Livraison

1. Six joueurs dans les jeux actuels.
2. Le Killer, téléphone et télé, sans animation.
3. Les animations de la télé.

Les trois étapes se font sur une branche et sont mises en ligne **ensemble**, après essai par le PO sur une version servie depuis l'ordinateur, Fire Stick compris *(choix assistant : chaque envoi sur `main` publie l'application)*.

## 11. Laissé au développeur

Dessin exact des cartes, adaptation des animations de la maquette aux dispositions de 2 à 6 cartes ; tons exacts des deux couleurs ; organisation des fichiers, en suivant celle du 301 / 501.
