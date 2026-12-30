# Le Fléchettator

Application web de fléchettes installable (PWA), jouable hors ligne.

Jeux, jusqu'à 6 joueurs : **Cricket** (Standard, Cut Throat), **301 / 501**, **Killer** (à partir de 2 joueurs) et **Tour de l'horloge**.

## Application

https://derherrgott44.github.io/flechettator/

## Installation sur Android

1. Ouvrir l'adresse ci-dessus dans Chrome.
2. Menu ⋮ → **Installer l'application** (ou **Ajouter à l'écran d'accueil**).
3. Lancer Le Fléchettator depuis l'icône créée : l'application s'ouvre en plein écran et fonctionne ensuite sans connexion.

Lorsqu'une nouvelle version est publiée, l'application propose de la charger.

## Écran télé

La partie saisie sur le téléphone s'affiche en grand sur une télé, ou sur tout autre écran équipé d'un navigateur (ordinateur, tablette…).

1. Sur la télé, ouvrir https://derherrgott44.github.io/flechettator/tv/ dans son navigateur (par exemple Silk sur un Fire Stick) et le garder en favori.
2. Sur le téléphone, à l'accueil, toucher **« Connecter un écran »**.
3. Saisir le code affiché sur la télé.

Ensuite, la liaison se refait seule. Les deux appareils doivent être sur le même Wi-Fi. La saisie se fait toujours sur le téléphone.

La liaison utilise [PeerJS](https://peerjs.com/), seule dépendance d'exécution : son service gratuit met les deux appareils en relation, puis les noms et les scores passent directement de l'un à l'autre.

## Développement

Prérequis : [nvm](https://github.com/nvm-sh/nvm) (la version de Node est fixée dans `.nvmrc`).

```sh
nvm use          # Node de la version du projet
npm install      # dépendances
npm test         # tests unitaires (Vitest)
npm run dev      # serveur de développement
```

Autres commandes :

```sh
npm run build        # build de production dans dist/
npm run preview      # sert le build sur http://localhost:4173/flechettator/
npm run check-size   # budgets de poids gzip (hors icônes) : application < 50 Ko, Tour de l'horloge < 10 Ko, partie télé < 50 Ko, animations du Killer < 40 Ko
```

## Déploiement

Chaque push sur `main` lance le workflow `.github/workflows/deploy.yml` : tests, build, contrôle des budgets de poids, puis publication sur GitHub Pages.
