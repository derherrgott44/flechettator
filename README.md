# Le Fléchettator

Application web de fléchettes installable (PWA), jouable hors ligne.

Jeux : **Cricket** (Standard, Cut Throat) et **301 / 501**.

## Application

https://derherrgott44.github.io/flechettator/

## Installation sur Android

1. Ouvrir l'adresse ci-dessus dans Chrome.
2. Menu ⋮ → **Installer l'application** (ou **Ajouter à l'écran d'accueil**).
3. Lancer Le Fléchettator depuis l'icône créée : l'application s'ouvre en plein écran et fonctionne ensuite sans connexion.

Lorsqu'une nouvelle version est publiée, l'application propose de la charger.

## Développement

Prérequis : [nvm](https://github.com/nvm-sh/nvm) (la version de Node est fixée dans `.nvmrc`).

```sh
nvm use          # Node de la version du projet
npm install      # dépendances de développement
npm test         # tests unitaires (Vitest)
npm run dev      # serveur de développement
```

Autres commandes :

```sh
npm run build        # build de production dans dist/
npm run preview      # sert le build sur http://localhost:4173/flechettator/
npm run check-size   # budget de poids : total gzip de dist/ (hors icônes) < 50 Ko
```

## Déploiement

Chaque push sur `main` lance le workflow `.github/workflows/deploy.yml` : tests, build, contrôle du budget de poids, puis publication sur GitHub Pages.
