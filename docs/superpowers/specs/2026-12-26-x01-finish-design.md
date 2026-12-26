# Le Fléchettator — Évolution V1.7 : suggestions de finish en 301 / 501

*Rédigé le 2026-12-26, à partir de l'atelier avec le product owner. Complète `2026-12-04-x01-design.md`, qui l'annonçait comme « prochaine évolution probable ». Validé par le PO le 2026-12-26 ; règles du § 5 précisées pendant le développement.*

## 1. Intention

Quand un joueur peut finir dans sa volée, lui montrer comment : jusqu'à **3 choix**, pour qu'il prenne celui qui mène à son double préféré, sans réglage par joueur.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Jusqu'à 3 finishes empilés sur la ligne du joueur actif *(décision PO)*.
- Choix adaptés après la 1ʳᵉ et la 2ᵉ fléchette *(décision PO)*.
- Respect du réglage « Sortie double ».

**Non-objectifs** (pour plus tard)
- Double préféré par joueur.
- Conseils quand le finish est impossible dans la volée (« laisser 40 »).
- Réglage pour masquer les suggestions.

**Anti-objectifs**
- Une suggestion fausse.
- Un défilement à 4 joueurs sur un écran de 360 × 640 px.
- Une saisie ralentie, ou un poids total de 50 Ko gzip ou plus (hors icônes).

## 3. Règles

- Les suggestions concernent le **joueur actif** seulement, avec les fléchettes qui restent dans sa volée (3, 2 ou 1).
- **Sortie double** : la dernière fléchette est un double ou le bull central. **Sortie simple** : n'importe quelle fléchette peut finir.
- Rien n'est affiché si aucun finish n'est possible, si le joueur n'a pas encore ouvert (entrée double) ou si la partie est gagnée.
- **Saisie par fléchette** : recalcul après chaque fléchette, ainsi qu'après « Corriger » et « Rétablir ».
- **Saisie par volée** : l'application ne connaît que le total final ; elle affiche les choix du début de volée, sans les faire évoluer *(accepté par le PO)*.

Exemple en sortie double :

| Moment | Reste | Choix affichés |
|---|---|---|
| Début de volée | 81 | T19 D12, T15 D18, T17 D15 |
| 1ʳᵉ fléchette : simple 19 | 62 | T10 D16, T14 D10, T18 D4 |
| 2ᵉ fléchette : T10 | 32 | D16 |
| *ou* 2ᵉ fléchette : simple 10 | 52 | rien |

## 4. Affichage

```
┌──────────────────────────────────┐
│ ▶ Léa              T19 D12       │
│   – · – · –    81  T15 D18       │
│   moy. 60,0        T17 D15       │
├──────────────────────────────────┤
│   Tom         401      moy. 33,3 │
```

- Les choix sont empilés **à droite du score**, le meilleur en haut et mis en évidence. La moyenne du joueur actif passe alors sous son nom.
- En saisie par fléchette, le score qu'il resterait (« → 62 ») reste affiché, avec la moyenne.
- La ligne ne s'agrandit que s'il y a un finish. Le texte et la ligne sont plus grands quand l'écran est assez haut, compacts sur 360 × 640 px.
- Notation du reste de l'écran (« T20 », « D16 », « 25 », « 50 »), sauf le bull central qui finit ou prépare, écrit **« Bull »** *(choix assistant)*.
- Nom accessible en toutes lettres, par exemple « Finish possibles : triple 19, double 12 ; … » *(choix assistant)*.

## 5. Calcul des choix

1. **Chercher** toutes les combinaisons de 1 à 3 fléchettes qui amènent exactement à zéro. L'ordre des fléchettes de préparation ne crée pas un choix de plus : la plus forte est montrée en premier. En sortie simple, les mêmes fléchettes dans un autre ordre ne font qu'un choix : on garde l'ordre le mieux noté (« 18 D20 » pour 58) et, à note égale, la plus forte d'abord (« T20 1 » pour 61). En sortie double, « D20 D16 » et « D16 D20 » restent deux chemins : le double final change.
2. **Noter** chaque chemin (plus la note est basse, mieux c'est) : chaque fléchette de plus coûte ; D20 et D16 sont favorisés, puis D18, D12, D10 et D8 ; en préparation, un simple, T20 ou T19 passent avant les petits triples ; doubles et bull de préparation, et finish au bull, coûtent cher. À note égale, le chemin dont la dernière fléchette vaut le plus passe devant (« 10 D20 » avant « 18 D16 »).
3. **Garder 3 choix au plus** : le meilleur, puis les suivants avec une dernière fléchette différente et, à défaut, une première fléchette différente. Un choix nettement moins bon que le mieux noté par le calcul (même si un autre premier choix est imposé) est écarté, même s'il en reste moins de 3.
4. **Corriger** : pour les scores ci-dessous, le premier choix est imposé, les autres restent calculés.

Premiers choix imposés, en sortie double et avec assez de fléchettes *(choix assistant, à relire par le PO)* :

| Reste | Premier choix | | Reste | Premier choix |
|---|---|---|---|---|
| 7 | 3 D2 | | 130 | T20 T20 D5 |
| 61 | 25 D18 | | 132 | Bull T14 D20 |
| 82 | Bull D16 | | 134 | T20 T14 D16 |
| 121 | T20 T11 D14 | | 135 | Bull T15 D20 |
| 124 | T20 T14 D11 | | 142 | T20 T14 D20 |
| 126 | T19 T19 D6 | | 145 | T20 T15 D20 |
| | | | 148 | T20 T16 D20 |

### Essai réalisé

Un prototype jetable des étapes 1 à 3 (sans les corrections) a été comparé à la [table standard de DartCounter](https://dartcounter.net/darts-manual/darts-checkout-guide), de 41 à 170 :

- 122 lignes comparables : même premier choix dans 68 cas, présent parmi nos 3 choix dans 34 autres, absent dans 20. Les notes ont été réglées sur cette même table : ce n'est pas une mesure indépendante. Beaucoup d'écarts sont des alternatives valables (108 : « T20 8 D20 » au lieu de « T19 19 D16 »).
- La ligne 111 de cette table, « T19 19 D16 », totalise 108 : une table écrite à la main peut contenir une erreur.
- Les 1 647 suggestions du prototype (2 à 180 ; 1, 2 ou 3 fléchettes ; sortie simple et double) tombent toutes juste ; un test automatique vérifie de même celles de l'application.
- Seuls scores jusqu'à 170 sans finish en sortie double : 159, 162, 163, 165, 166, 168, 169.
- Version livrée : au pire 1,2 ms par calcul en sortie double et 2,6 ms en sortie simple, sur un ordinateur de bureau ; à vérifier sur téléphone.

## 6. Approches étudiées

**Calcul des choix**
1. **Calcul, notes et courte liste de corrections** : couvre tous les cas et se vérifie automatiquement ; l'ordre demande un réglage. **Retenue** *(décision PO)*.
2. **Table écrite à la main** : contrôle total, mais des centaines de cas (score × fléchettes × sortie) et un risque d'erreur. Écartée.

**Affichage**
1. **3 choix empilés** : comparables d'un coup d'œil. **Retenue** *(décision PO)*.
2. **Choix sur une seule ligne** : moins haut, mais plus petit et moins lisible. Écartée.
3. **Un choix, les autres au toucher** : oblige à revenir au téléphone. Écartée.
4. **Double préféré par joueur** : personnalisé, mais ajoute un réglage à la préparation. Reporté.

## 7. Vérifications attendues

- Tests automatiques : chaque suggestion totalise le score, tient dans les fléchettes restantes et respecte la sortie ; scores impossibles ; corrections ; exemples du § 3.
- Tests d'écran : recalcul après fléchette, « Corriger » et « Rétablir » ; saisie par volée ; joueur pas encore ouvert ; victoire.
- Contrôle visuel à 4 joueurs en 360 × 640 px, dans les deux modes de saisie, avec un nom long et un finish à 3 fléchettes.

## 8. Laissé au développeur

- Valeurs exactes des notes, noms et découpage : le calcul reste sans dépendance à l'écran, dans `src/x01/`.
- Mise en page exacte, dans les contraintes du § 4. Rien ne change dans la sauvegarde.
- Textes dans `src/i18n/fr.ts` ; entrées *Évolution V1.7* dans les cahiers V1 et 301 / 501.
