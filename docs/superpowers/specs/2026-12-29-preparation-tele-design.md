# Préparation en direct sur la télé

*Rédigé le 2026-12-29. Version « L'affiche » choisie par le PO parmi six maquettes animées. Complète le cahier de l'écran télé.*

## But
Pendant qu'on prépare une partie sur le téléphone, tout le monde voit sur la télé à quoi on va jouer, avec quels réglages et avec qui. La télé montre seulement : on choisit toujours sur le téléphone.

## Ce que montre la télé
- **Prochaine partie** : les trois jeux, dans l'ordre du téléphone. Une surbrillance jaune glisse sur celui choisi.
- **Réglages**, en toutes lettres : départ et doubles ; variante et numéros ; vies et touches ; « Ordre au sort » à partir de 2 joueurs. Seul celui qui change s'anime.
- **Joueurs** : une carte chacun, dans l'ordre et à la couleur de sa place. Le nom suit la frappe ; vide, « Joueur 3 » en gris. Quand l'ordre change, chaque carte glisse à sa nouvelle place.
- **Thème de Noël** : neige, guirlande et sol habituels, neige posée sur les trois jeux, bonnet du Père Noël sur le jeu choisi.

L'affiche apparaît à l'ouverture de la préparation. Elle laisse la place au tirage au sort, aux numéros du Killer ou à la partie, et au message d'attente si on revient à l'accueil. Liaison perdue : le code, puis l'affiche au retour du téléphone.

## Ce qui ne s'affiche pas
Les joueurs récents, les messages d'erreur et les numéros choisis un à un au Cricket restent sur le téléphone.

## Technique
Le téléphone envoie un message `setup` à chaque changement. Une télé qui n'est pas encore à jour l'ignore : la version des échanges ne change pas. Seuls `transform` et `opacity` sont animés ; rien ne bouge si l'appareil réduit les animations.

## Approches écartées
Copier l'écran du téléphone (illisible à 3 mètres) ; n'afficher que le nom du jeu (ni joueurs ni réglages) ; les cinq autres maquettes (cible, couleurs, ardoise, aéroport, comptoir).
