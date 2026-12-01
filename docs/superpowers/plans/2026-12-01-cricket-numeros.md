# Fléchettator V1.4 (choix des numéros du Cricket) — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jouer au Cricket sur 7 cases choisies (Classique, Au choix, Aléatoire) au lieu des seules 15-20 + Bull.

**Architecture:** Un nouveau module pur `src/cricket/numbers.ts` porte les listes de cases, la validation et le tirage. Le moteur lit les cases de la partie dans `GameState.targets` au lieu de la constante `TARGETS`. La sauvegarde passe en v2 (cases + mode de la partie, v1 relue en Classique) et mémorise les réglages de la préparation. L'écran de partie et « Rejouer » lisent les cases de la partie ; la préparation gagne un bloc « Numéros ».

**Tech Stack:** Vite 8, TypeScript 7, Vitest 5 + jsdom, sans framework (DOM natif).

**Spec:** `docs/superpowers/specs/2026-12-01-cricket-numeros-design.md` (à lire en entier), dans le prolongement de `docs/superpowers/specs/2026-11-30-cricket-v1-design.md`.

## Global Constraints

- Lancer `source ~/.nvm/nvm.sh && nvm use` avant toute commande npm (Node fixé par `.nvmrc`).
- Toujours **7 cases** par partie (`TARGET_COUNT = 7`), parmi 1 à 20 et le Bull (valeur `25`, libellé `fr.bull` = « B »).
- Cases affichées et stockées triées : du plus grand au plus petit numéro, **Bull en dernier**.
- Classique = `[20, 19, 18, 17, 16, 15, 25]`, mode par défaut.
- Règles de score, de fermeture, de victoire inchangées ; Bull = 25 points.
- Aucune dépendance ajoutée ; poids gzip du build (hors icônes) < 50 Ko (`npm run check-size`).
- Textes visibles dans `src/i18n/fr.ts` uniquement. Zones tactiles ≥ 48 px.
- JSDoc **en français** sur les fonctions importantes (rôle, règles métier, cas limites), comme le code existant.
- Respecter les normes du projet (construction du DOM à la main, `button()` helpers, `aria-pressed` comme `.count-option`, classes CSS existantes `.chips`, `.checkbox`, `.hint`). Pas de refactoring hors périmètre.
- Pas de CHANGELOG dans le projet : ne pas en créer. Le cahier V1 reçoit des entrées *Évolution V1.4* (Task 4).
- Commits : Conventional Commits en français, identité git `derherrgott44` (vérifier `git config user.name` / `user.email` avant), **sans** ligne Co-Authored-By ni mention de Claude. **Demander l'accord de l'utilisateur avant chaque commit** ; ne jamais pousser sans accord explicite.

## Review Focus

1. **Partie reprise alors que le réglage de la préparation a changé** → la grille et « Rejouer » utilisent les cases de la partie, pas le réglage. Test : Task 3 « reprise avec ses propres numéros » et « Rejouer en Au choix garde les cases de la partie ».
2. **Partie v1 en cours au moment de la mise à jour** → reprise en Classique, journal intact. Test : Task 2 « v1 relue en Classique ».
3. **Réglages stockés corrompus** (doublons, 8 valeurs, 0, 21, `"20"`) → sélection Au choix nettoyée, jamais plus de 7, mode inconnu → Classique. Test : Task 2 « réglages corrompus ».
4. **Aléatoire sans Bull** → jamais de 25, 7 valeurs distinctes ; même avec un `random` qui renvoie toujours 0. Test : Task 1 « tirage déterministe ».
5. **Passage de Au choix (5/7) à Classique** → « Commencer » redevient actif et l'aide disparaît. Test : Task 4 « retour en Classique débloque Commencer ».

---

### Task 1: Cases de la partie dans le moteur

**Files:**
- Create: `src/cricket/numbers.ts`
- Modify: `src/cricket/types.ts`, `src/cricket/engine.ts`, `src/cricket/scoring.ts` (commentaire seulement si besoin)
- Test: `tests/cricket/numbers.test.ts` (nouveau), `tests/cricket/engine.test.ts`

**Interfaces:**
- Produces (`src/cricket/types.ts`):
  - `type Target = number` (1 à 20, ou 25 pour le Bull) ; `BULL = 25`.
  - `PlayerState.marks: Record<number, number>` (clés = cases de la partie).
  - `GameState` gagne `targets: Target[]`.
  - La constante `TARGETS` est **supprimée** (le compilateur signale chaque usage à migrer).
- Produces (`src/cricket/numbers.ts`):
  - `TARGET_COUNT = 7`
  - `CLASSIC_TARGETS: readonly Target[] = [20, 19, 18, 17, 16, 15, 25]`
  - `ALL_TARGETS: readonly Target[]` = 1…20 puis 25 (ordre d'affichage des puces)
  - `type NumbersMode = 'classic' | 'custom' | 'random'`
  - `interface GameNumbers { mode: NumbersMode; includeBull: boolean; targets: Target[] }` (configuration d'une partie ; `includeBull` ne sert qu'en `random`)
  - `sortTargets(targets: readonly Target[]): Target[]` (décroissant, 25 en dernier, nouvelle liste)
  - `isTarget(value: unknown): value is Target`
  - `isValidTargets(value: unknown): value is Target[]` (tableau de exactement 7 cases valides et distinctes)
  - `drawTargets(includeBull: boolean, random: () => number = Math.random): Target[]` (triées)
- Produces (`src/cricket/engine.ts`): `computeState(playerCount: number, log: readonly Mark[], targets: readonly Target[]): GameState` ; `isMarkAllowed` et `isDeadTarget` gardent leur signature et lisent `state.targets`.

- [ ] **Step 1: Write the failing tests**

`tests/cricket/numbers.test.ts` :
```ts
it('sortTargets : décroissant, Bull en dernier', () => {
  expect(sortTargets([25, 3, 20, 14])).toEqual([20, 14, 3, 25]);
});
it('isValidTargets', () => {
  expect(isValidTargets([...CLASSIC_TARGETS])).toBe(true);
  expect(isValidTargets([20, 19, 18, 17, 16, 15])).toBe(false);       // 6
  expect(isValidTargets([20, 20, 18, 17, 16, 15, 25])).toBe(false);   // doublon
  expect(isValidTargets([21, 19, 18, 17, 16, 15, 25])).toBe(false);   // hors plage
  expect(isValidTargets([0, 19, 18, 17, 16, 15, 25])).toBe(false);
  expect(isValidTargets(['20', 19, 18, 17, 16, 15, 25])).toBe(false);
  expect(isValidTargets(null)).toBe(false);
});
it('ALL_TARGETS : 1 à 20 puis Bull', () => {
  expect(ALL_TARGETS).toEqual([...Array.from({ length: 20 }, (_, i) => i + 1), 25]);
});
it('drawTargets avec Bull : 6 numéros de 1 à 20 + 25, triés', () => {
  for (let k = 0; k < 50; k++) {
    const t = drawTargets(true);
    expect(isValidTargets(t)).toBe(true);
    expect(t.at(-1)).toBe(25);
    expect(t).toEqual(sortTargets(t));
  }
});
it('drawTargets sans Bull : 7 numéros de 1 à 20', () => {
  for (let k = 0; k < 50; k++) {
    const t = drawTargets(false);
    expect(isValidTargets(t)).toBe(true);
    expect(t).not.toContain(25);
  }
});
it('tirage déterministe (random toujours 0) : valide et sans Bull', () => {
  const t = drawTargets(false, () => 0);
  expect(isValidTargets(t)).toBe(true);
  expect(t).not.toContain(25);
});
```

`tests/cricket/engine.test.ts` : remplacer `TARGETS` par `CLASSIC_TARGETS`, passer `CLASSIC_TARGETS` en 3ᵉ argument de chaque `computeState`, et ajouter :
```ts
const CUSTOM = [14, 9, 6, 5, 3, 2, 1];
it('partie sur cases choisies : marques et points à la valeur du numéro', () => {
  const s = computeState(2, marks(0, 3, 5), CUSTOM);
  expect(s.targets).toEqual(CUSTOM);
  expect(s.players[0].marks[3]).toBe(5);
  expect(s.players[0].score).toBe(6);
});
it('marque sur une case hors de la partie : ignorée', () => {
  const s = computeState(2, marks(0, 20, 4), CUSTOM);
  expect(s.players[0].marks[20]).toBeUndefined();
  expect(s.players[0].score).toBe(0);
});
it('victoire en fermant les 7 cases choisies', () => {
  const log = CUSTOM.flatMap((t) => marks(0, t, 3));
  expect(computeState(2, log, CUSTOM).winner).toBe(0);
  expect(computeState(2, log, CLASSIC_TARGETS).winner).toBeNull();
});
```
(`closeAll` du fichier de test prend la liste de cases en paramètre.)

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/cricket`
Expected: FAIL (`numbers.ts` introuvable, `computeState` sans 3ᵉ argument).

- [ ] **Step 3: Implement `src/cricket/numbers.ts`, adapt `types.ts` and `engine.ts`**

`drawTargets` : mélanger 1…20 avec `shuffle(list, random)` de `src/ui/players.ts` (Fisher-Yates pur, sans DOM, déjà utilisé pour l'ordre des joueurs), prendre 6 (Bull inclus, + 25) ou 7, puis `sortTargets`. `computeState` initialise `marks` sur `targets` et rejette les entrées dont `target` n'est pas dans `targets` (remplace `TARGETS.includes`). `hasWon` itère sur `state.targets`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/cricket`
Expected: PASS. (`tsc` échoue encore dans `src/ui` et `src/storage.ts` : traité en Tasks 2-3.)

- [ ] **Step 5: Commit (après accord de l'utilisateur)**

```bash
git add src/cricket tests/cricket
git commit -m "feat(cricket): moteur sur les cases de la partie"
```

---

### Task 2: Sauvegarde v2 et réglages des numéros

**Files:**
- Modify: `src/storage.ts`
- Test: `tests/storage.test.ts`

**Interfaces:**
- Consumes: Task 1 (`GameNumbers`, `NumbersMode`, `CLASSIC_TARGETS`, `isTarget`, `isValidTargets`, `sortTargets`, `TARGET_COUNT`).
- Produces:
  - `SCHEMA_VERSION = 2`
  - `interface SavedGame { v: number; players: string[]; log: Mark[]; numbers: GameNumbers }`
  - `saveGame(game: Omit<SavedGame, 'v'>): void` (même rôle)
  - `interface NumbersSettings { mode: NumbersMode; custom: Target[]; includeBull: boolean }`
  - `loadNumbersSettings(): NumbersSettings` ; `saveNumbersSettings(settings: NumbersSettings): void` (clé `flechettator.numbers`)

- [ ] **Step 1: Write the failing tests**

```ts
it('sauvegarde et relit les numéros de la partie', () => {
  const numbers = { mode: 'random', includeBull: false, targets: [19, 12, 8, 7, 5, 2, 1] };
  saveGame({ players: ['Léa'], log: [], numbers });
  expect(loadGame()).toEqual({ status: 'ok', game: { v: 2, players: ['Léa'], log: [], numbers } });
});
it('v1 relue en Classique, journal intact', () => {
  localStorage.setItem('flechettator.game',
    JSON.stringify({ v: 1, players: ['A', 'B'], log: [{ player: 0, target: 20 }] }));
  const r = loadGame();
  expect(r.status).toBe('ok');
  if (r.status === 'ok') {
    expect(r.game.numbers).toEqual({ mode: 'classic', includeBull: true, targets: [...CLASSIC_TARGETS] });
    expect(r.game.log).toEqual([{ player: 0, target: 20 }]);
  }
});
it('v2 aux cases ou au mode invalides → none, sauvegarde conservée', () => { /* targets à 6 valeurs ; mode 'foo' */ });
```
Le test existant `incompatible` prend la version d'exemple `99`.

Réglages :
```ts
it('réglages absents → Classique, Bull inclus, sélection Classique', () => {
  expect(loadNumbersSettings()).toEqual({ mode: 'classic', custom: [...CLASSIC_TARGETS], includeBull: true });
});
it('réglages mémorisés tels quels, sélection incomplète comprise', () => {
  const s = { mode: 'custom', custom: [20, 3], includeBull: false };
  saveNumbersSettings(s);
  expect(loadNumbersSettings()).toEqual(s);
});
it('réglages corrompus : nettoyés', () => {
  localStorage.setItem('flechettator.numbers', JSON.stringify(
    { mode: 'foo', custom: [20, 20, 0, 21, '5', 3, 4, 6, 7, 8, 9, 10], includeBull: 'oui' }));
  expect(loadNumbersSettings()).toEqual({ mode: 'classic', custom: [20, 10, 9, 8, 7, 6, 4], includeBull: true });
});
```
(Nettoyage : garder les cases valides, sans doublon, triées, au plus 7 ; `custom` absent ou non tableau → Classique ; `includeBull` non booléen → `true`.)

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/storage.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement in `src/storage.ts`**

`loadGame` : `v === 1` → `numbers` Classique ; `v === 2` → `numbers` doit avoir un `mode` connu, un `includeBull` booléen et `isValidTargets(targets)`, sinon `none` (sans effacer) ; autre version → `incompatible` (comportement actuel). Mettre à jour le JSDoc de `loadGame`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/storage.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit (après accord de l'utilisateur)**

```bash
git add src/storage.ts tests/storage.test.ts
git commit -m "feat(stockage): numéros de la partie et réglages, format v2"
```

---

### Task 3: Écran de partie et « Rejouer » sur les cases de la partie

**Files:**
- Modify: `src/ui/game.ts`, `src/ui/victory.ts`, `src/ui/setup.ts` (seulement la signature de `startGame`, appelée avec Classique en attendant la Task 4)
- Test: `tests/ui/game.test.ts`, `tests/ui/victory.test.ts`, autres tests qui appellent `saveGame`/`startGame`

**Interfaces:**
- Consumes: Tasks 1-2 (`computeState(…, targets)`, `SavedGame.numbers`, `drawTargets`, `GameNumbers`).
- Produces:
  - `VictoryContext` gagne `numbers: GameNumbers`.
  - `startGame(players: string[], numbers: GameNumbers): void` dans `src/ui/setup.ts`.
  - `nextNumbers(numbers: GameNumbers, random?: () => number): GameNumbers` dans `src/ui/victory.ts` : `random` → `{ ...numbers, targets: drawTargets(numbers.includeBull, random) }`, sinon `numbers` inchangé.

- [ ] **Step 1: Write the failing tests**

`tests/ui/game.test.ts` :
```ts
it('affiche les cases de la partie, Bull en bas', () => {
  saveGame({ players: ['A', 'B'], log: [], numbers: { mode: 'custom', includeBull: true, targets: [14, 9, 6, 5, 3, 2, 25] } });
  navigate('game');
  const labels = [...app.querySelectorAll('tbody th')].map((th) => th.textContent);
  expect(labels).toEqual(['14', '9', '6', '5', '3', '2', 'B']);
});
it('reprise avec ses propres numéros, quel que soit le réglage', () => {
  saveNumbersSettings({ mode: 'classic', custom: [...CLASSIC_TARGETS], includeBull: true });
  saveGame({ players: ['A'], log: [], numbers: { mode: 'random', includeBull: false, targets: [19, 12, 8, 7, 5, 2, 1] } });
  navigate('game');
  expect(app.querySelector('tbody th')!.textContent).toBe('19');
});
it('une marque sauvegarde aussi les numéros de la partie', () => { /* clic case 3 → loadGame().game.numbers inchangé */ });
```
`tests/ui/victory.test.ts` :
```ts
it('Rejouer en Au choix garde les cases de la partie', () => { /* réglage mémorisé différent ; après Rejouer, loadGame().game.numbers.targets === cases de la partie */ });
it('Rejouer en Aléatoire refait un tirage avec la même règle de Bull', () => {
  const n = { mode: 'random', includeBull: false, targets: [19, 12, 8, 7, 5, 2, 1] } as const;
  const next = nextNumbers(n, () => 0.5);
  expect(next.mode).toBe('random');
  expect(next.includeBull).toBe(false);
  expect(isValidTargets(next.targets)).toBe(true);
  expect(next.targets).not.toContain(25);
});
```
Les tests existants passent `numbers` Classique à `saveGame` / `startGame`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/ui`
Expected: FAIL.

- [ ] **Step 3: Implement**

`game.ts` : lire `numbers` dans la sauvegarde, construire les lignes sur `numbers.targets`, passer `numbers.targets` à chaque `computeState`, `numbers` à chaque `saveGame` et au `VictoryContext`. Mettre à jour le JSDoc de `render` (« grille des 7 cases de la partie »). `victory.ts` : `replay(panel, players, numbers)` sauvegarde `nextNumbers(numbers)` ; JSDoc de `showVictory` complété. `setup.ts` : `startGame` reçoit `numbers` et le sauvegarde ; les appels passent provisoirement `{ mode: 'classic', includeBull: true, targets: [...CLASSIC_TARGETS] }`.

- [ ] **Step 4: Verify**

Run: `npm test && npx tsc --noEmit`
Expected: tous les tests PASS, aucune erreur de type.

- [ ] **Step 5: Commit (après accord de l'utilisateur)**

```bash
git add src/ui tests/ui
git commit -m "feat(partie): grille et Rejouer sur les numéros de la partie"
```

---

### Task 4: Bloc « Numéros » de la préparation

**Files:**
- Modify: `src/ui/setup.ts`, `src/i18n/fr.ts`, `src/styles.css`, `docs/superpowers/specs/2026-11-30-cricket-v1-design.md`
- Test: `tests/ui/setup.test.ts`

**Interfaces:**
- Consumes: Tasks 1-3 (`ALL_TARGETS`, `CLASSIC_TARGETS`, `TARGET_COUNT`, `drawTargets`, `sortTargets`, `loadNumbersSettings`, `saveNumbersSettings`, `startGame(players, numbers)`).
- Produces (DOM, utilisé par les tests) :
  - `fieldset.numbers` avec `legend` = `fr.numbers` ;
  - 3 boutons `.numbers-mode[data-mode="classic|custom|random"]` avec `aria-pressed` ;
  - en `custom` : boutons `.target-chip[data-target="1…20|25"]` avec `aria-pressed` (libellé « B » pour 25) et `.numbers-count` = `n/7` ;
  - en `random` : case `input.include-bull` dans un `label.checkbox`.
- Textes (`fr.ts`) : `numbers: 'Numéros'`, `numbersClassic: 'Classique'`, `numbersCustom: 'Au choix'`, `numbersRandom: 'Aléatoire'`, `includeBull: 'Inclure le Bull'`, `numbersRequired: 'Choisissez 7 numéros'`, `numbersCount: (n: number) => \`${n}/7\``.

- [ ] **Step 1: Write the failing tests**

```ts
it('Classique par défaut : lance la partie sur 15-20 + B', () => { /* noms saisis, .start-game → loadGame().game.numbers = { mode: 'classic', includeBull: true, targets: CLASSIC_TARGETS } */ });
it('Au choix : 7 cases cochées, les autres bloquées, partie lancée sur ces cases triées', () => {
  /* clic [data-mode="custom"] → 7 puces Classique pressées, compteur "7/7", puce 3 disabled ;
     clic puce 20 (décoche) → "6/7", .start-game disabled, aide = fr.numbersRequired, puce 3 enabled ;
     clic puce 3 → "7/7" ; Commencer → targets [19, 18, 17, 16, 15, 3, 25] */
});
it('le nom manquant passe avant « Choisissez 7 numéros »', () => { /* custom 6/7 + nom vide → aide = fr.nameRequired */ });
it('retour en Classique débloque Commencer', () => { /* custom 6/7 puis [data-mode="classic"] → start enabled, aide masquée */ });
it('Aléatoire sans Bull : 7 numéros tirés, pas de 25', () => { /* décocher .include-bull, Commencer → mode 'random', includeBull false, isValidTargets, pas de 25 */ });
it('réglages mémorisés et relus à la réouverture', () => { /* custom + décoche 20 ; revenir sur l'écran → mode custom, puce 20 non pressée, "6/7" */ });
it('avec Ordre aléatoire : numéros tirés après l\'ordre, partie lancée', () => { /* mock animations comme les tests existants ; vérifier numbers.mode 'random' */ });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/ui/setup.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

Dans `render` de `setup.ts` : état `numbers = loadNumbersSettings()`, bloc placé entre la case « Ordre aléatoire » et « Commencer », chaque changement appelle `saveNumbersSettings` puis `draw()` (ou une mise à jour ciblée comme `updateValidity`). `startProblem` devient `startProblem(players, numbers)` : nom manquant, puis nom en double, puis `mode === 'custom' && custom.length !== 7` → `fr.numbersRequired`. `begin` calcule la configuration au moment de lancer : `classic` → Classique, `custom` → `sortTargets(custom)`, `random` → `drawTargets(includeBull)` (après le tirage de l'ordre). Mettre à jour le JSDoc de `render`. CSS : sélecteur sur le modèle de `.count-option`, puces sur le modèle de `.chips` en grille de 7 colonnes, hauteur ≥ 48 px, tenant en 360 px de large.

Cahier V1 : ajouter des entrées *Évolution V1.4* (préparation § 5.2, partie § 5.3, victoire § 5.4, persistance § 6) qui renvoient à `2026-12-01-cricket-numeros-design.md` ; § 4 « Numéros en jeu » : préciser « en Classique ».

- [ ] **Step 4: Verify**

Run: `npm test && npm run build && npm run check-size`
Expected: tous les tests PASS, build OK, budget < 50 Ko.
Puis vérification manuelle (`npm run dev`, Chrome en émulation mobile 360 px) : les trois modes, la grille 7 colonnes de puces, une partie Aléatoire jusqu'à la victoire et « Rejouer ».

- [ ] **Step 5: Commit (après accord de l'utilisateur)**

```bash
git add src tests docs
git commit -m "feat(préparation): choix des numéros du Cricket"
```
