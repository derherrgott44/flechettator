# Le Fléchettator — Évolution V1.9 : écran télé

*Rédigé le 2026-12-26, à partir de l'atelier avec le product owner. Complète les cahiers V1, Cricket et 301 / 501. Validé par le PO le 2026-12-26, avec PeerJS et le budget séparé.*

## 1. Intention

Le PO joue avec l'écran du téléphone recopié sur sa télé (Fire Stick, mode miroir). En portrait, une grande partie de la télé reste vide. On veut un **vrai écran de télé** : les scores en très grand, lisibles depuis la cible, pendant que le téléphone garde le pavé de saisie.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Une page « télé » ouverte dans le navigateur de la télé (Silk sur Fire Stick), qui suit la partie jouée sur le téléphone.
- Rien à installer sur le téléphone ; première liaison par un code, automatique ensuite.
- 301 / 501 et Cricket, avec le **nom du jeu et sa variante** toujours visibles *(décision PO)*.
- Une présentation décorée, avec la cible qui montre les zones à viser *(style validé par le PO sur maquettes)*.

**Non-objectifs** (pour plus tard)
- Saisie depuis la télé, plusieurs téléphones ou plusieurs télés sur une même partie.
- QR code *(choix assistant : le code ne se saisit qu'une fois)*.
- Couleurs des joueurs sur le téléphone (sauf le message de fin de volée, *décision PO*), choix des couleurs, sons, annonce vocale.
- Affichage paysage du téléphone.

**Anti-objectifs**
- Rendre le jeu dépendant du réseau : sans télé, ou si la liaison coupe, **rien ne change sur le téléphone**.
- Un score faux ou périmé présenté comme à jour sur la télé.
- Alourdir le chargement de l'application pour ceux qui n'ont pas de télé.

## 3. Utilisation

**Première fois**
1. Sur la télé, ouvrir `https://derherrgott44.github.io/flechettator/tv/` et l'ajouter aux favoris. Un **code à 6 chiffres** s'affiche en grand.
2. Sur le téléphone, à l'accueil, toucher **« Connecter un écran »** et saisir le code.

**Ensuite** : ouvrir le favori sur la télé et l'application sur le téléphone. La liaison se refait seule : la télé garde son code, le téléphone garde le code de sa télé.

- À l'accueil, le bouton indique l'état : « Connecter un écran », « Écran : connexion… », « Écran connecté ». Une fois une télé enregistrée, le toucher permet de **changer de code** ou d'**oublier cet écran**.
- Code inconnu, télé éteinte ou téléphone sur un autre réseau : message « Écran introuvable. Vérifiez le code et que les deux appareils sont sur le même Wi-Fi, ou relancez le navigateur de l’écran. » *(complété après la mise en ligne, accord PO)* L'application reste utilisable.
- Les textes parlent d'« écran » *(décision PO)* : la page s'ouvre aussi sur un ordinateur, une tablette ou un vidéoprojecteur, en largeur de préférence.
- Le bouton n'est pas sur l'écran de partie *(choix assistant : pas de place à prendre au pavé)*. Quitter vers l'accueil puis « Reprendre » permet de relier une télé en cours de partie.
- Pendant une partie, une télé injoignable ne provoque **aucun message** sur le téléphone ; les nouvelles tentatives sont silencieuses.

## 4. Écrans de la télé

Format 16:9, conçu pour 960 × 540 px CSS (mesuré sur le Fire Stick du PO), et utilisable quand la barre de Silk réduit la hauteur à 480 px. Aucun défilement, aucune commande à la télécommande.

### 4.1 Règles communes
- En haut à gauche : le **jeu** en grand et sa **variante** à côté ; logo à droite.
  - 301 / 501 : « 501 », puis « Entrée double » et / ou « Sortie double » selon les réglages ; rien si aucune option.
  - Cricket : « Cricket », puis « Standard », ou « Cut Throat » et « le plus bas gagne ».
- Une **couleur par joueur**, attribuée selon l'ordre de jeu et gardée toute la partie : rouge, bleu, orange, vert.
- Les lignes se partagent la hauteur : moins il y a de joueurs, plus les scores sont gros.

### 4.2 301 / 501

```
 501  (Sortie double)                                  logo
┌──────────────────────────────┐
│ Léa                       81 │        ┌ cible ┐
│ moy. 60,0                    │        │ T19 ① │
├──────────────────────────────┤        │ D12 ② │
│ Tom                      221 │        └───────┘
│ dern. volée 100 · moy. 40,0  │
└──────────────────────────────┘   T19 D12  T15 D18  T17 D15
```

- La ligne du joueur en cours est plus haute et entièrement à sa couleur. Les autres n'ont qu'une bande de couleur, avec leur dernière volée et leur moyenne.
- **Cible** : quand un finish est possible, la cible s'assombrit et les zones du **premier** finish proposé s'allument, numérotées dans l'ordre des fléchettes ; les autres choix sont écrits dessous. Deux fléchettes sur la même zone portent les deux numéros. Sans finish, la cible garde ses couleurs normales.
- **Fléchettes lancées** *(ajout après essai du PO sur sa télé)* : en saisie par fléchette, la zone de chaque fléchette de la volée en cours prend la couleur du joueur, sans point d'impact : l'application ne connaît pas l'endroit exact *(décision PO)*. Ces zones restent visibles avec les zones jaunes du finish, qui passent devant si c'est la même, et s'effacent à la fin de la volée. Une zone touchée **deux fois** prend une teinte nettement plus claire de la même couleur, et **trois fois** une troisième teinte *(décisions PO)*, le blanc pour tous les joueurs *(choix assistant : une teinte seulement plus claire se confondait avec la deuxième sur un triple)* ; celle-ci se voit à l'impact de la troisième fléchette, juste avant le message. Un raté n'est pas dessiné. En saisie par volée, rien n'est montré : l'application ne connaît que le total.
- **Saisie par fléchette** : le grand score est le reste **fléchettes lancées déduites**, et ces fléchettes (« T20 · 5 ») remplacent la moyenne sous le nom *(choix assistant : le téléphone garde en grand le score de début de volée, mais depuis la cible on veut savoir ce qu'il reste)*. Les finishes suivent chaque fléchette, comme sur le téléphone.
- **Saisie par volée** : la télé change à la validation ; les chiffres en cours de frappe ne sont pas montrés.
- « pas encore ouvert » est affiché comme sur le téléphone en entrée double.
- **Fin de volée** : le message du téléphone (« Tom, **100**, reste 221 ») en plein écran pendant 2 secondes, sur **fond sombre** : le score à la couleur du joueur, le reste en blanc, une bande de sa couleur sur le côté *(décision PO après essai : un fond de couleur vive fatigue les yeux)* ; « 180 ! » et « Bust ! » compris. Il se ferme plus tôt si une nouvelle saisie est enregistrée ; le fermer sur le téléphone ne le ferme pas sur la télé *(choix assistant)*. *Évolution du 29/12/2026 (demande PO)* : mêmes effets, félicitations et durées que sur le téléphone (`2026-12-26-x01-message-volee-design.md` § 5).

### 4.3 Cricket

```
 Cricket  (Cut Throat) (le plus bas gagne)             logo
               20   19   18   17   16   15   B       points
┃ Léa          ⊗    ⊗    /    ✕              /           40
┃ Tom          ⊗    ✕    ⊗         /                     57
```

- Une ligne par joueur, une colonne par numéro de la partie, y compris au choix ou aléatoires.
- Un numéro fermé par tous les joueurs est estompé.
- **Aucun joueur n'est mis en avant** : l'application ne suit pas les tours au Cricket. (La maquette présentée au PO colorait la ligne de Léa par erreur.)

### 4.4 Autres états

| Situation | Écran |
|---|---|
| Aucun téléphone relié | logo, code en grand, adresse de l'application |
| Relié, téléphone hors de l'écran de partie (accueil, préparation), même si une partie est à reprendre *(choix assistant)* | logo, « Téléphone connecté. Lancez une partie. » |
| Victoire | animation (§ 4.5), puis, sur fond sombre, nom du gagnant en très grand à sa couleur, bande de sa couleur sur le côté et scores finaux |
| Liaison perdue pendant une partie | les scores restent affichés, avec un bandeau « Téléphone déconnecté » |
| Service de mise en relation injoignable | « Pas de connexion internet », nouvelle tentative automatique |

### 4.5 Animations de victoire *(ajout PO, essayé sur sa télé)*

Trois animations, d'environ 7 à 8 secondes, **tirées au hasard** à chaque victoire *(décision PO)* :

1. **Dans le mille** : une fléchette géante se plante dans le bull, la cible explose, une onde de choc part du centre, le nom surgit, puis quelques fusées.
2. **Feu d'artifice** : des fusées éclatent autour du nom sur fond noir, avec un bouquet final.
3. **Pluie d'or** : des rayons tournent derrière le nom, sur la couleur du gagnant, sous des confettis dorés.

- Jamais deux fois de suite la même *(choix assistant)*, y compris après un rechargement de la télé.
- Les scores finaux et, dessous, au 301 / 501 et au Killer, les temps forts de la partie *(29/12/2026)* apparaissent à la fin de l'animation ; l'écran de victoire reste ensuite affiché, sans mouvement.
- Un nouvel état de partie (« Corriger », « Rejouer », accueil) arrête l'animation aussitôt. Une coupure de liaison ne l'arrête pas et ne la relance pas.
- Seulement pour une victoire qui vient d'être obtenue, dans les deux jeux. Reprise, reconnexion ou animations réduites : directement l'écran final, sans animation.
- Pas de clignotement rapide (moins de 3 éclairs plein écran par seconde). Visée : 50 images par seconde au moins sur le Fire Stick.
- Le téléphone garde ses confettis actuels.

### 4.6 Tirage au sort de l'ordre *(ajout PO, maquette validée)*

Quand l'ordre des joueurs est tiré au sort sur le téléphone (« Commencer » ou « Rejouer »), la télé le montre en même temps :

1. « Tirage au sort… » : les noms, sur fond neutre, s'échangent de plus en plus lentement jusqu'à l'ordre tiré.
2. « Ordre de jeu » : chaque joueur reçoit son numéro et sa couleur pour la partie, l'un après l'autre ; une barre se vide en 3 secondes.
3. La partie s'affiche. Toucher le téléphone pour passer fait passer la télé aussi ; quitter l'écran pendant le tirage ramène la télé à l'attente.

- C'est le téléphone qui donne le rythme et le résultat ; la télé ne tire rien elle-même.
- Animations réduites sur la télé : l'ordre s'affiche directement, sans mouvement.
- Les numéros aléatoires du Cricket ne sont pas animés, comme sur le téléphone.

### 4.7 Grille du Cricket *(ajout PO, maquette validée)*

Le tableau du Cricket est une grille : un trait entre toutes les cases, les joueurs, les numéros et les points, et un contour arrondi. Un joueur par ligne, à sa couleur. La colonne d'un numéro fermé par tous est assombrie et ses marques estompées. Une disposition en ardoise (un joueur par colonne, numéros au centre) a été écartée : marques plus petites de loin.

### 4.8 Animation de chaque saisie *(ajout PO, maquette validée)*

**301 / 501, saisie par fléchette**
- Une fléchette aux couleurs du joueur arrive en vol (un tiers de seconde), se plante dans la zone notée et vibre un instant. La zone s'allume, le score descend en défilant, puis la fléchette s'efface : pas de marque durable, l'application ne connaît pas l'endroit exact.
- Raté : la fléchette tape le bord noir, rebondit et tombe.
- Dernière fléchette d'une volée, bust compris : on la voit se planter une demi-seconde, puis vient le message de volée. Fléchette gagnante : puis l'animation de victoire.
- Saisie par volée : pas de fléchette, seul le total est connu.

**Cricket**
- La case s'allume à la couleur du joueur et la nouvelle marque se trace. Pas de fléchette *(décision PO)* : un triple se note en trois touches.
- Numéro fermé par le joueur : le cercle se dessine et une onde part de la case.
- Points marqués : « +20 » s'envole vers le score qui les reçoit ; ce score ne défile qu'à l'arrivée du nombre *(décision PO après essai)* ; en Cut Throat, vers chacun des adversaires concernés.
- Numéro fermé par tous : la colonne s'éteint case par case.

**Règles communes**
- Seulement pour une saisie qui vient d'être faite : ni « Corriger », ni « Rétablir », ni reprise, ni reconnexion.
- Une nouvelle saisie termine aussitôt l'animation en cours : la télé n'accumule jamais de retard, et l'état affiché à la fin est toujours exact.
- Animations réduites : rien ne bouge, l'état s'affiche directement.
- Visée : 50 images par seconde sur le Fire Stick. Mesuré à l'essai : 41 à 48 au 301, 34 à 43 au Cricket ; résultat validé par le PO à l'écran. Le téléphone ne change pas.

## 5. Liaison

- Les deux appareils sont mis en relation par le **service gratuit de PeerJS**, puis se parlent **directement**, sur le même Wi-Fi. Les noms et les scores ne passent pas par ce service ; il voit le code et les adresses réseau des appareils.
- Aucun serveur relais ni service d'adresses (TURN, STUN) n'est utilisé *(choix assistant ; liaison ainsi établie à l'essai entre le téléphone du PO et Silk)* : la liaison est prévue pour le même réseau. C'est le code qui protège la télé : quelqu'un qui le connaîtrait pourrait, au pire, afficher une autre partie, sans lire celle en cours.
- Le téléphone envoie l'**état complet** de la partie à chaque changement et à chaque reconnexion, jamais une simple différence : après une coupure, la télé est exacte dès le premier message.
- Corriger, Rétablir, Rejouer, reprise et retour à l'accueil sont suivis. « Corriger » n'affiche pas de message de volée, comme sur le téléphone.
- Écran du téléphone éteint, application en arrière-plan ou Wi-Fi coupé : la liaison se refait seule au retour.
- Un seul téléphone à la fois : le dernier relié prend la main.
- Après un rechargement, la télé redemande **le même code** pendant un moment avant d'en créer un autre, car le service peut le croire encore occupé.
- Si les versions sont incompatibles, la télé se recharge une fois. Si cela ne suffit pas, elle affiche « Mettez à jour l'application sur le téléphone ».

**Mise en veille** : à l'essai, la télé a quitté la page après 5 minutes environ sans télécommande. La page demande à garder l'écran allumé (fonction du navigateur, puis vidéo muette en secours). **Sur le Fire Stick, la page tient plus de 14 minutes avec la vidéo (§ 11) ; 20 minutes restent à essayer** ; à défaut, l'écran d'attente conseille d'allonger le délai dans les réglages du Fire Stick.

## 6. Contraintes

- **Nouvelle dépendance** : `peerjs` 1.5.5 (licence MIT), 22,1 Ko gzip. Validée par le PO : c'est la première bibliothèque embarquée dans l'application.
- **Poids** : l'application fait 28,5 Ko sur un budget de 50 Ko. Le budget est séparé en deux *(décision PO)* : l'application sans la télé reste **sous 50 Ko** ; ce qui ne sert qu'à la télé (bibliothèque, page télé) reste **sous 40 Ko**. Le téléphone ne charge la bibliothèque que si une télé est enregistrée ou demandée. Mesuré après réalisation : application 32,2 Ko, télé 33,2 Ko (gzip).
- Le hors ligne et l'installation de l'application ne changent pas. La page `/tv/` et la bibliothèque sont exclues du téléchargement hors ligne d'office, et `/tv/` ne doit pas être remplacée par l'application.
- Règles du jeu et format de sauvegarde inchangés.

## 7. Approches étudiées

1. **Page télé reliée au téléphone** : grand affichage dédié, rien à installer, mais internet nécessaire pour relier. **Retenue par le PO**, après un essai réussi sur son Fire Stick.
2. **Application Android qui affiche autre chose sur la télé par le miroir** : sans internet, mais une deuxième application à installer et à maintenir. Écartée.
3. **Affichage paysage sur le téléphone** : simple et hors ligne, mais le pavé occupe une partie de la télé. Écartée pour l'instant.

Pour la mise en relation : **ntfy.sh** refuse les messages envoyés depuis une page web tierce (vérifié) ; un **serveur à nous** serait à héberger et à surveiller ; écrire **notre propre client** du service PeerJS éviterait 22 Ko, contre du code réseau à maintenir. PeerJS est proposé : liaison établie en 0,2 s entre deux navigateurs sur ordinateur, **pas encore essayé dans Silk** *(essayé depuis avec succès, § 11)*. C'est la première étape de la réalisation : en cas d'échec, on revient vers le PO avant d'aller plus loin.

## 8. Vérifications attendues

- Tests : contenu de chaque écran du § 4, 1 à 4 joueurs, les deux jeux et leurs variantes ; zones à viser et fléchettes lancées pour simple, double, triple, 25, bull et raté, y compris sur la même zone ; état envoyé après chaque type d'action ; reconnexion ; code faux ; téléphone sans réseau ; liaison remplacée par un simulacre.
- Contrôle visuel à 960 × 540 et 960 × 480 : 4 joueurs, noms de 15 caractères, scores à 3 chiffres et plus.
- **Essai réel** sur le Fire Stick : liaison par PeerJS dans Silk, reconnexion après extinction du téléphone, 20 minutes sans télécommande.

## 9. Laissé au développeur

- Découpage des modules, forme des messages, délais entre les tentatives, tailles exactes, teintes (contraste suffisant pour le texte).
- Textes dans `src/i18n/fr.ts`. Réutiliser les moteurs, `finish.ts` et les confettis.
- Entrées *Évolution V1.9* dans les cahiers V1 (§ dépendance au réseau, budget) et README.

## 10. Risques

- Le service PeerJS est gratuit et sans garantie. S'il ferme ou sature, seule la télé est touchée ; il est remplaçable par un autre serveur PeerJS.
- Certaines box isolent les appareils Wi-Fi entre eux (réseau « invité ») : la liaison directe y échoue.

## 11. Résultats d'essai

Obtenus sur le Fire Stick du PO (AFTKM, Silk 156, 960 × 480 px visibles), avec des pages d'essai.

| Essai | Résultat |
|---|---|
| Liaison directe par PeerJS | réussie : service joint en 317 ms, relié en 373 ms |
| Page sans télécommande, avec la vidéo de 2,4 Ko | encore affichée après plus de 14 minutes |
| Page sans télécommande, sans la vidéo | quittée après 5 minutes environ |
| Confettis | 60 images/s |
| Animation d'essai « Dans le mille » | 58 à 59 images/s |
| Animation d'essai « Pluie d'or » | 60 images/s |
| Animation d'essai « Feu d'artifice » | 45 à 52 images/s ; allégée depuis |
| Version complète : victoires « Feu d'artifice » et « Dans le mille » | 59 images/s |

Sur ordinateur, la mise à jour depuis la version en ligne a été essayée : la partie en cours est gardée, l'application marche toujours hors ligne, et `/tv/` affiche la page télé après une mise à jour automatique.

**Reste à essayer**
- La version finale (grille, tirage au sort, fonds sombres), sur le téléphone et la télé.
- Le téléphone mis en veille puis réveillé.
- Le verrou d'écran du navigateur, qui exige HTTPS.
