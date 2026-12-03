# Fléchettator V1.5 (variante Cut Throat) — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter la variante Cut Throat du Cricket (points donnés aux adversaires, le plus bas gagne), choisie dans un bloc « Variante » de la préparation.

**Architecture:** Un type `Variant` est passé à `computeState` ; `scoring.ts` reste l'unique endroit des règles de points (à qui vont les points d'une marque en trop, qui mène). La sauvegarde passe en v3 avec la variante de la partie (v1/v2 relues en Standard) et la préparation mémorise le réglage. L'écran de partie affiche une mention en Cut Throat et fait clignoter les scores qui changent ; « Rejouer » garde la variante.

**Tech Stack:** Vite 8, TypeScript 7, Vitest 5 + jsdom, sans framework (DOM natif).

**Spec:** `docs/superpowers/specs/2026-12-03-cricket-cut-throat-design.md` (à lire en entier), dans le prolongement de `2026-11-30-cricket-v1-design.md` et `2026-12-01-cricket-numeros-design.md`.

## Global Constraints

- Lancer `source ~/.nvm/nvm.sh && nvm use` avant toute commande npm (Node fixé par `.nvmrc`).
- `Variant = 'standard' | 'cutthroat'` ; défaut **`'standard'`** partout (réglage absent/invalide, sauvegarde v1/v2, partie solo).
- Cut Throat : marque au-delà de la 3ᵉ → **valeur du numéro** (Bull = 25) ajoutée au score de **chaque adversaire < 3 marques** sur ce numéro ; score du marqueur inchangé. Victoire : 7 cases fermées **et** score **≤** celui de chaque autre joueur.
- Standard : comportement actuel strictement inchangé.
- Textes visibles dans `src/i18n/fr.ts` : `variant: 'Variante'`, `variantStandard: 'Standard'`, `variantCutThroat: 'Cut Throat'`, `cutThroatBanner: 'Cut Throat · le plus bas gagne'`.
- Aucune dépendance ajoutée ; `npm run check-size` doit passer. Zones tactiles ≥ 48 px.
- JSDoc **en français** sur les fonctions importantes, comme le code existant. Respecter les normes du projet (DOM à la main, helper `button()`, `aria-pressed` comme `.numbers-mode`). Pas de refactoring hors périmètre.
- Pas de CHANGELOG dans le projet : ne pas en créer. Le cahier V1 reçoit des entrées *Évolution V1.5* (Task 4).
- Commits : Conventional Commits en français, identité git `derherrgott44` (vérifier `git config user.name` / `user.email` avant), **sans** ligne Co-Authored-By ni mention de Claude. **Demander l'accord de l'utilisateur avant chaque commit** ; ne jamais pousser sans accord explicite.

## Review Focus

1. **Joueur déjà tout fermé qui gagne pendant le tour d'un autre** (Cut Throat : l'autre donne des points qui le font passer sous tout le monde) → victoire déclarée pour lui. Test : Task 1 « victoire d'un joueur fermé quand un autre le fait passer devant ».
2. **Partie v2 en cours à la mise à jour** → reprise en Standard, journal et numéros intacts. Test : Task 2 « v2 relue en Standard ».
3. **Réglage Cut Throat mémorisé puis passage à 1 joueur** → bouton désactivé, Standard affiché sélectionné, partie lancée en Standard, réglage conservé au retour à 2 joueurs. Test : Task 3 « solo : Cut Throat désactivé, réglage conservé ».
4. **Corriger une marque qui avait donné des points** → les scores adverses redescendent et clignotent. Test : Task 4 « corriger fait clignoter les scores qui baissent ».
5. **Rejouer / Reprendre une partie Cut Throat alors que le réglage est Standard** → la partie garde Cut Throat. Test : Task 4 « reprise et Rejouer gardent la variante de la partie ».

---

### Task 1: Moteur — règles de points selon la variante

**Files:**
- Modify: `src/cricket/types.ts`, `src/cricket/scoring.ts`, `src/cricket/engine.ts`
- Test: `tests/cricket/engine.test.ts`

**Interfaces:**
- Produces:
  - `types.ts` : `export type Variant = 'standard' | 'cutthroat';` et `export const VARIANTS: readonly Variant[] = ['standard', 'cutthroat'];`
  - `GameState` gagne `variant: Variant`.
  - `scoring.ts` : `applyExtraMark(state: GameState, player: number, target: Target): void` (remplace `scoreForExtraMark` : ajoute les points au marqueur en Standard — règle actuelle, aucun point en solo —, à chaque adversaire < 3 marques en Cut Throat) et `leads(state: GameState, player: number): boolean` (Standard : score ≥ celui de chaque joueur ; Cut Throat : score ≤ celui de chaque joueur).
  - `engine.ts` : `computeState(playerCount: number, log: readonly Mark[], targets: readonly Target[], variant: Variant = 'standard'): GameState`.

- [ ] **Step 1: Écrire les tests qui échouent** (dans un nouveau `describe('Cut Throat', …)`, avec les helpers `marks` / `closeAll` existants, `CLASSIC_TARGETS`)

```ts
it('une 4e marque donne la valeur du numéro à chaque adversaire ouvert', () => {
  const s = computeState(3, [...marks(2, 20, 3), ...marks(0, 20, 4)], CLASSIC_TARGETS, 'cutthroat');
  expect(s.players.map((p) => p.score)).toEqual([0, 20, 0]);
});
it('le Bull donne 25 points par marque en trop', () => {
  const s = computeState(2, marks(0, 25, 5), CLASSIC_TARGETS, 'cutthroat');
  expect(s.players[1].score).toBe(50);
});
it('numéro mort : marque ignorée', () => {
  const s = computeState(2, [...marks(0, 20, 3), ...marks(1, 20, 3), ...marks(0, 20, 1)], CLASSIC_TARGETS, 'cutthroat');
  expect(s.players.map((p) => p.score)).toEqual([0, 0]);
});
it('gagne en fermant tout avec le score le plus bas (égalité comprise)', () => {
  const s = computeState(2, closeAll(0), CLASSIC_TARGETS, 'cutthroat');
  expect(s.winner).toBe(0);
});
it('ne gagne pas en fermant tout avec un score plus haut', () => {
  // J1 ferme le 20 et donne 40 points à J0, puis J0 ferme tout.
  const log = [...marks(1, 20, 5), ...closeAll(0)];
  const s = computeState(2, log, CLASSIC_TARGETS, 'cutthroat');
  expect(s.players[0].score).toBe(40);
  expect(s.winner).toBeNull();
});
it("victoire d'un joueur fermé quand un autre le fait passer devant", () => {
  // J1 ferme le 20 et donne 2×20 à J0 et J2 ; J0 ferme tout (40, ne gagne pas : J1 a 0) ;
  // J2 ferme le 20 (mort) puis le 19 et donne 3×19 à J1, seul ouvert sur le 19 :
  // J1 = 57 > 40 = J0 = J2 → J0 gagne pendant le tour de J2.
  const log = [
    ...marks(1, 20, 5),
    ...closeAll(0),
    ...marks(2, 20, 3),
    ...marks(2, 19, 6),
  ];
  const s = computeState(3, log, CLASSIC_TARGETS, 'cutthroat');
  expect(s.players.map((p) => p.score)).toEqual([40, 57, 40]);
  expect(s.winner).toBe(0);
});
it('solo : aucun point', () => {
  const s = computeState(1, marks(0, 20, 5), CLASSIC_TARGETS, 'cutthroat');
  expect(s.players[0].score).toBe(0);
});
it('sans variante, computeState joue en Standard', () => {
  expect(computeState(2, marks(0, 20, 4), CLASSIC_TARGETS).players[0].score).toBe(20);
});
```

- [ ] **Step 2: Lancer `npx vitest run tests/cricket/engine.test.ts`** — attendu : échec (paramètre `variant` ignoré, points au marqueur).

- [ ] **Step 3: Implémenter** les signatures des Interfaces. Dans `computeState`, remplacer le calcul de points par `applyExtraMark`, stocker `variant` dans l'état, et après chaque marque vérifier la victoire **pour chaque joueur, dans l'ordre du tour à partir du marqueur** (`(player + k) % playerCount`, premier qui remplit la condition), `hasWon` utilisant `leads`. Mettre à jour la JSDoc de `scoring.ts` (« seul endroit des règles de points ») et de `computeState`.

- [ ] **Step 4: Lancer `npx vitest run`** — attendu : tout passe (les tests Standard existants inchangés).

- [ ] **Step 5: Commit (après accord de l'utilisateur)** — `feat(cricket): règles de points Cut Throat dans le moteur`

---

### Task 2: Sauvegarde v3 et réglage « Variante »

**Files:**
- Modify: `src/storage.ts`
- Test: `tests/storage.test.ts` (et attentes `{ v: 2, … }` de `tests/ui/setup.test.ts`, `tests/ui/victory.test.ts` → `{ v: 3, …, variant: 'standard' }`)

**Interfaces:**
- Consumes: `Variant`, `VARIANTS` (Task 1).
- Produces:
  - `SCHEMA_VERSION = 3` ; `SavedGame` gagne `variant: Variant`.
  - `saveGame(game: Omit<SavedGame, 'v' | 'variant'> & { variant?: Variant }): void` — `variant` absent → `'standard'` (évite de toucher tous les appels existants).
  - `loadGame()` : accepte v1, v2, v3 ; v1/v2 → `variant: 'standard'` ; v3 avec `variant` hors `VARIANTS` → `none` sans effacer ; partie à 1 joueur → `'standard'` quel que soit le stocké ; renvoie toujours `v: 3`.
  - `loadVariant(): Variant` (clé `flechettator.variant`, absent/invalide → `'standard'`) et `saveVariant(variant: Variant): void`.

- [ ] **Step 1: Écrire les tests qui échouent**

```ts
it('enregistre et relit la variante de la partie', () => {
  saveGame({ players: ['Léa', 'Tom'], log: [], numbers: classicNumbers(), variant: 'cutthroat' });
  expect(loadGame()).toEqual({ status: 'ok', game: { v: 3, players: ['Léa', 'Tom'], log: [], numbers: classicNumbers(), variant: 'cutthroat' } });
});
it('sans variante, saveGame enregistre Standard', () => {
  saveGame({ players: ['Léa'], log: [], numbers: classicNumbers() });
  expect(JSON.parse(localStorage.getItem('flechettator.game')!).variant).toBe('standard');
});
it('v2 relue en Standard', () => {
  const numbers = classicNumbers();
  localStorage.setItem('flechettator.game', JSON.stringify({ v: 2, players: ['A', 'B'], log: [{ player: 0, target: 20 }], numbers }));
  expect(loadGame()).toEqual({ status: 'ok', game: { v: 3, players: ['A', 'B'], log: [{ player: 0, target: 20 }], numbers, variant: 'standard' } });
});
it('v3 avec une variante invalide → none, sauvegarde conservée', () => {
  const raw = JSON.stringify({ v: 3, players: ['A', 'B'], log: [], numbers: classicNumbers(), variant: 'nope' });
  localStorage.setItem('flechettator.game', raw);
  expect(loadGame()).toEqual({ status: 'none' });
  expect(localStorage.getItem('flechettator.game')).toBe(raw);
});
it('partie solo relue en Standard', () => {
  localStorage.setItem('flechettator.game', JSON.stringify({ v: 3, players: ['A'], log: [], numbers: classicNumbers(), variant: 'cutthroat' }));
  expect(loadGame()).toMatchObject({ status: 'ok', game: { variant: 'standard' } });
});
it('réglage Variante : Standard par défaut, mémorisé, invalide → Standard', () => {
  expect(loadVariant()).toBe('standard');
  saveVariant('cutthroat');
  expect(loadVariant()).toBe('cutthroat');
  localStorage.setItem('flechettator.variant', '"x"');
  expect(loadVariant()).toBe('standard');
});
```

Mettre aussi à jour les tests existants qui attendent `v: 2` (ajouter `variant: 'standard'`).

- [ ] **Step 2: Lancer `npx vitest run tests/storage.test.ts`** — attendu : échec.
- [ ] **Step 3: Implémenter** selon les Interfaces ; JSDoc de `loadGame` complétée (cas v2 et solo).
- [ ] **Step 4: Lancer `npx vitest run`** — attendu : tout passe.
- [ ] **Step 5: Commit (après accord de l'utilisateur)** — `feat(stockage): variante de la partie et réglage, format v3`

---

### Task 3: Préparation — bloc « Variante »

**Files:**
- Modify: `src/ui/setup.ts`, `src/i18n/fr.ts`, `src/styles.css` (seulement si le style `.numbers-mode` ne suffit pas)
- Test: `tests/ui/setup.test.ts`

**Interfaces:**
- Consumes: `loadVariant`, `saveVariant`, `saveGame({ …, variant })` (Task 2) ; `Variant` (Task 1).
- Produces:
  - `startGame(players: string[], numbers: GameNumbers, variant: Variant = 'standard'): void`.
  - `variantForStart(variant: Variant, playerCount: number): Variant` exportée : `'standard'` si `playerCount < 2`, sinon `variant`.
  - DOM : `fieldset.variant` avec `legend` = `fr.variant`, boutons `button.variant-option[data-variant="standard|cutthroat"]` avec `aria-pressed`.

- [ ] **Step 1: Écrire les tests qui échouent**

```ts
it('affiche le bloc Variante avant Numéros, Standard par défaut', () => {
  // ouvrir la préparation ; legend « Variante » ; le fieldset.variant précède fieldset.numbers ;
  // [data-variant="standard"] aria-pressed="true"
});
it('mémorise Cut Throat et lance la partie dans cette variante', () => {
  // clic [data-variant="cutthroat"] → loadVariant() === 'cutthroat' ; saisir 2 noms ; Commencer
  // → loadGame().game.variant === 'cutthroat'
});
it('solo : Cut Throat désactivé, réglage conservé', () => {
  // saveVariant('cutthroat') ; préparation ; choisir 1 joueur
  // → [data-variant="cutthroat"].disabled === true, [data-variant="standard"] aria-pressed="true"
  // → Commencer lance en 'standard' ; loadVariant() reste 'cutthroat'
  // → repasser à 2 joueurs : [data-variant="cutthroat"] aria-pressed="true"
});
it('variantForStart force Standard sous 2 joueurs', () => {
  expect(variantForStart('cutthroat', 1)).toBe('standard');
  expect(variantForStart('cutthroat', 2)).toBe('cutthroat');
});
```

- [ ] **Step 2: Lancer `npx vitest run tests/ui/setup.test.ts`** — attendu : échec.
- [ ] **Step 3: Implémenter** : `let variant = loadVariant()` dans `render`, `variantBlock()` construit comme `numbersBlock()` (même classes de boutons à bascule) et inséré juste avant `numbersBlock()` ; les deux appels `startGame(…)` de `begin` passent `variantForStart(variant, count)`. Textes dans `fr.ts`. Compléter la JSDoc de `render` (évolution V1.5).
- [ ] **Step 4: Lancer `npx vitest run`** — attendu : tout passe.
- [ ] **Step 5: Commit (après accord de l'utilisateur)** — `feat(préparation): choix de la variante Standard ou Cut Throat`

---

### Task 4: Partie, victoire et documentation

**Files:**
- Modify: `src/ui/game.ts`, `src/ui/victory.ts`, `src/styles.css`, `docs/superpowers/specs/2026-11-30-cricket-v1-design.md`, `README.md` (si la liste des modes y figure)
- Test: `tests/ui/game.test.ts`, `tests/ui/victory.test.ts`

**Interfaces:**
- Consumes: `computeState(…, variant)` (Task 1), `SavedGame.variant` et `saveGame({ …, variant })` (Task 2).
- Produces: `VictoryContext` gagne `variant: Variant` ; `replay` sauvegarde la nouvelle partie avec cette variante.

- [ ] **Step 1: Écrire les tests qui échouent** (helper : `saveGame({ players: ['Léa', 'Tom', 'Max'], log: [], numbers: classicNumbers(), variant: 'cutthroat' }); navigate('game');`)

```ts
it('affiche « Cut Throat · le plus bas gagne » en Cut Throat, rien en Standard', () => {
  // .variant-banner textContent === fr.cutThroatBanner ; partie Standard → pas de .variant-banner
});
it('une marque en trop crédite les adversaires ouverts et fait clignoter leur score', () => {
  // J2 ferme le 20 (3 touchers), J0 touche 4× le 20
  // → scores affichés ['0', '20', '0'] ; td.score[data-player="1"] a la classe flash-a ou flash-b,
  //   td.score[data-player="0"] et [data-player="2"] non (après la dernière marque)
});
it('corriger fait clignoter les scores qui baissent', () => {
  // suite du précédent : Corriger → score J1 '0' et td.score[data-player="1"] clignote
});
it('reprise et Rejouer gardent la variante de la partie', () => {
  // saveVariant('standard') ; partie Cut Throat gagnée (J0 closeAll) → victoire ; Rejouer
  // → loadGame().game.variant === 'cutthroat'
});
```

- [ ] **Step 2: Lancer `npx vitest run tests/ui`** — attendu : échec.
- [ ] **Step 3: Implémenter**
  - `game.ts` : lire `variant` de la sauvegarde ; tous les `computeState(players.length, log, targets)` passent `variant` ; tous les `saveGame({ players, log, numbers })` ajoutent `variant` ; en Cut Throat, `p.variant-banner` (texte `fr.cutThroatBanner`) inséré avant la grille ; dans `addMark` et `undoLast`, en Cut Throat, faire clignoter (`flash`) chaque `td.score` dont la valeur a changé (comparer les scores avant / après). `context` inclut `variant`.
  - `victory.ts` : `replay` reçoit `variant` et le passe à `saveGame`.
  - `styles.css` : `.score.flash-a` / `.score.flash-b` réutilisent les animations `flash-a` / `flash-b` ; `.variant-banner` sur une ligne, taille ~0.85rem, centrée, couleur des aides (`.hint`).
  - Cahier V1 : entrées *Évolution V1.5* en § 4 (règles), § 5.2 (bloc Variante), § 5.3 (mention, clignotement des scores), § 5.4 (Rejouer garde la variante), § 6 (format v3, v1/v2 en Standard), renvoyant vers `2026-12-03-cricket-cut-throat-design.md`. README : citer le Cut Throat seulement s'il liste déjà les modes.
- [ ] **Step 4: Vérifier** : `npx vitest run` (tout passe), `npm run build` (sans erreur), `npm run check-size` (OK).
- [ ] **Step 5: Commit (après accord de l'utilisateur)** — `feat(partie): variante Cut Throat à l'écran et pour Rejouer`
