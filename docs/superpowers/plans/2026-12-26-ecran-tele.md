# Fléchettator V1.9 (écran télé) — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Une page `/tv/`, ouverte dans le navigateur de la télé, affiche en grand la partie saisie sur le téléphone.

**Architecture:** Le téléphone envoie la partie sauvegardée entière (`SavedGame`) à chaque changement ; la télé la rejoue avec les mêmes moteurs et en déduit l'affichage. PeerJS transporte les messages derrière une petite interface, remplacée par un simulacre dans les tests. La page télé est une seconde entrée du build, avec son propre budget.

**Tech Stack:** Vite 8, TypeScript 7, Vitest 5 + jsdom, DOM natif, `peerjs` 1.5.5.

**Spec:** `docs/superpowers/specs/2026-12-26-ecran-tele-design.md` (à lire en entier).

## Global Constraints

- Lancer `source ~/.nvm/nvm.sh && nvm use` avant toute commande npm.
- `peerjs` 1.5.5 en version exacte, seule dépendance ajoutée. Installer avec `--registry https://registry.npmjs.org` ; aucune adresse de registre privé dans `package-lock.json`.
- Application sans la télé **< 50 Ko** gzip ; partie télé (page, styles, vidéo, PeerJS) **< 40 Ko** gzip.
- PeerJS chargé sur le téléphone **seulement** si une télé est enregistrée ou demandée.
- `iceServers: []` : ni STUN ni TURN.
- Une télé absente ou perdue ne change **rien** à l'écran de partie du téléphone. Règles du jeu et format de sauvegarde inchangés.
- Page conçue pour 960 × 540 px CSS, utilisable à 960 × 480, sans défilement.
- Textes dans `src/i18n/fr.ts` ; JSDoc en français ; DOM à la main, noms insérés par `textContent` ; pas de refactoring hors périmètre ; pas de CHANGELOG à créer.
- Commits : Conventional Commits en français, identité `derherrgott44`, sans attribution à Claude. **Accord de l'utilisateur avant chaque commit et chaque push** ; un sous-agent ne commite jamais.

## Review Focus

1. **Deux téléphones reliés à la même télé** → le dernier prend la main et l'autre **cesse** ses tentatives ; sans cela, ils se coupent la liaison en boucle (vu pendant l'essai). Tâche 3.
2. **Téléphone mis en veille** → PeerJS ne signale pas la coupure ; la télé doit afficher « Téléphone déconnecté » en 8 secondes environ, puis se remettre à jour au retour. Tâche 3.
3. **Télé rechargée** → le service croit encore le code occupé ; la télé garde le même code, sinon le téléphone ne la retrouve plus. Tâche 3.
4. **Application installée, déjà en cache** → `/tv/` ouvert sur cet appareil montre la page télé et non l'accueil ; l'application marche toujours hors ligne. Tâche 2.
5. **« Corriger » ou reconnexion juste après une volée** → aucun message de volée rejoué sur la télé. Tâches 1 et 2.

---

### Préalable : PeerJS et vidéo légère sur le Fire Stick

Page jetable hors du dépôt, essayée par le PO. Critères : liaison établie dans Silk, même code après rechargement, page encore affichée après 10 minutes sans télécommande. **Si la liaison échoue, arrêter et revenir vers le PO.**

---

### Task 1: Messages et envoi de la partie

**Files:**
- Create: `src/tv/protocol.ts`, `src/tv/publish.ts`
- Modify: `src/ui/x01-game.ts` (`addEntry`, `undoLast`), `src/ui/game.ts` (`addMark`, `undoLast`)
- Test: `tests/tv/protocol.test.ts`, `tests/tv/publish.test.ts`

**Interfaces — Produces:**

```ts
// protocol.ts
export const TV_PROTOCOL = 1;
/** Partie affichée, ou null hors de l'écran de partie. `live` : saisie qui vient d'être faite. */
export interface StateMessage { t: 'state'; v: number; game: SavedGame | null; live: boolean }
export type PhoneMessage = StateMessage | { t: 'ping' };
export type TvMessage = { t: 'hello'; v: number } | { t: 'pong' } | { t: 'replaced' };
export function parsePhoneMessage(data: unknown): PhoneMessage | null; // null si invalide
export function parseTvMessage(data: unknown): TvMessage | null;
export function isTvCode(code: string): boolean; // exactement 6 chiffres

// publish.ts
/** Enregistre le destinataire des états ; null pour le retirer. */
export function onPublish(send: ((message: StateMessage) => void) | null): void;
/** Envoie la partie sauvegardée si l'écran de partie est affiché, sinon null. */
export function publishGame(live: boolean): void;
export function currentState(live: boolean): StateMessage;
```

- [ ] **Step 1: Tests**

| Action sur le téléphone | Message attendu |
|---|---|
| volée validée, fléchette, « Fin de volée », marque de Cricket, « Rétablir » | `live: true`, journal avec la saisie |
| « Corriger » (en partie et depuis la victoire) | `live: false`, journal sans la saisie |
| ouverture ou reprise d'une partie, « Rejouer » | `live: false` |
| accueil, préparation, abandon | `game: null`, même si une partie est à reprendre |
| aucun destinataire | aucune erreur, aucune lecture de la sauvegarde |

`parsePhoneMessage` : refuse un non-objet, un type inconnu, une partie sans joueurs ou avec plus de 4, un journal qui n'est pas un tableau. `isTvCode` : `482715` oui ; `48271`, `4827156`, `48 715` et `abcdef` non.

- [ ] **Step 2:** `npx vitest run tests/tv` → échec (modules absents).
- [ ] **Step 3: Implémentation.** `publishGame` est appelé juste après la sauvegarde dans les quatre fonctions citées ; les changements d'écran passent par `onNavigate`. Un message d'une autre version (`v`) reste lisible par `parsePhoneMessage`, pour que la télé puisse réagir (tâche 3).
- [ ] **Step 4:** `npm test` et `npx tsc --noEmit` → tout passe.
- [ ] **Step 5: Commit** (après accord) : `feat(tele): envoi de la partie en cours`

---

### Task 2: Page télé, sans réseau

**Files:**
- Create: `tv/index.html`, `src/tv/main.ts`, `src/tv/screens.ts`, `src/tv/target.ts`, `src/tv/awake.ts`, `src/tv/tv.css`, `src/tv/awake.mp4`
- Modify: `vite.config.ts`, `scripts/check-size.mjs`, `src/i18n/fr.ts`
- Test: `tests/tv/screens.test.ts`, `tests/tv/target.test.ts`

**Interfaces:**
- Consumes: `StateMessage` ; `computeX01`, `computeState`, `isDeadTarget`, `suggestFinishes`, `finishLabel`, `dartLabel`, `formatAverage`, `symbolFor`, `launchConfetti`, `BOARD_ORDER`.
- Produces:

```ts
// screens.ts
export type LinkState = 'waiting' | 'connected' | 'lost' | 'offline' | 'outdated';
export interface TvScreen { setCode(code: string): void; setLink(link: LinkState): void; show(message: StateMessage): void }
export function createTvScreen(root: HTMLElement): TvScreen;
// target.ts : cible complète (doubles, triples, 25, bull)
export function targetSvg(options: { thrown: readonly Dart[]; aim: readonly Dart[]; color: string }): SVGSVGElement;
// awake.ts : verrou d'écran du navigateur et vidéo muette en boucle
export function keepTvAwake(root: HTMLElement): void;
```

- Attributs pour les tests : `data-zone="T20"` (`20`, `D20`, `T20`, `25`, `Bull`) ; classes `aim`, `thrown`, `thrown-twice` ; `data-order="1 2"` sur les zones à viser.

- [ ] **Step 1: Tests de la cible**

| Lancées | À viser | Attendu |
|---|---|---|
| — | — | aucune zone marquée, cible non assombrie |
| T20 | T19, D12 | T20 `thrown` ; T19 `aim`, ordre 1 ; D12 `aim`, ordre 2 ; cible assombrie |
| T19, T19 | — | T19 `thrown-twice` |
| T20 | T20, Bull | T20 seulement `aim`, ordre 1 |
| — | T20, T20, D20 | T20 ordre « 1 2 », D20 ordre « 3 » |
| 25, bull | — | les deux zones distinctes, bull visible |
| raté | — | aucune zone marquée |

- [ ] **Step 2: Tests des écrans**

| Cas | Attendu |
|---|---|
| 501, sortie double ; entrée et sortie ; aucune option | « 501 » avec les étiquettes correspondantes ; aucune étiquette |
| Cricket Standard ; Cut Throat | « Standard » ; « Cut Throat » et « le plus bas gagne » |
| 1 à 4 joueurs | autant de lignes, couleurs dans l'ordre rouge, bleu, orange, vert |
| fléchettes T20 puis 5 à 501 | grand score 436, « T20 · 5 » sous le nom |
| joueur pas en jeu ; pas encore ouvert | « dern. volée 100 » et moyenne ; « pas encore ouvert » |
| 141 puis T20 | finishes de 81 avec 2 fléchettes |
| `live: true` qui termine une volée | message 2 secondes : 100, « 180 ! », « Bust ! », « reste … » |
| même journal avec `live: false` | aucun message ; message déjà affiché retiré |
| nouvelle saisie pendant le message | message fermé aussitôt |
| victoire `live` ; reprise d'une partie gagnée | gagnant, scores finaux et confettis ; pareil sans confettis |
| Cricket | marques, numéro estompé si `isDeadTarget`, numéros au choix ; aucun joueur mis en avant |
| `game: null` ; `waiting` ; `lost` ; `offline` ; `outdated` | textes du § 4.4 et du § 5 ; `lost` garde les scores |
| nom `<b>x</b>` | affiché tel quel |

- [ ] **Step 3:** `npx vitest run tests/tv` → échec.
- [ ] **Step 4: Implémentation.** Une volée est terminée si le nombre de volées du joueur augmente entre le journal sans sa dernière entrée et le journal complet. La mise à l'échelle suit la plus petite des deux dimensions de la fenêtre. Valeurs de départ (couleurs, tailles) : maquettes validées par le PO, fichier fourni avec la tâche. Adresse de l'application affichée sur l'écran d'attente.
- [ ] **Step 5: Build.** Entrées `index.html` et `tv/index.html` ; fichiers propres à la télé et à PeerJS nommés `tv-*` et `peer-*`. Workbox : ces fichiers et `tv/` exclus du précache, `/flechettator/tv/` exclu de `navigateFallback`. Les morceaux **partagés** avec l'application restent dans le précache.
- [ ] **Step 6: Budget.** `check-size.mjs` additionne séparément l'application (< 50 Ko) et la télé (< 40 Ko), et échoue si l'un des deux est dépassé ou si `sw.js` cite un fichier de la télé.
- [ ] **Step 7:** `npm test`, `npm run build && npm run check-size` → tout passe. Contrôle dans Chrome sur `npm run preview` : application rechargée hors ligne ; `/flechettator/tv/` ouvert avec le service worker actif ; captures à 960 × 540 et 960 × 480 (4 joueurs, noms de 15 caractères, départ à 9999), rien de coupé.
- [ ] **Step 8: Commit** (après accord) : `feat(tele): page d'affichage pour la télé`

---

### Task 3: Liaison entre le téléphone et la télé

**Files:**
- Create: `src/tv/transport.ts` (seul fichier qui importe `peerjs`, par `import()`), `src/tv/host.ts` (télé), `src/tv/link.ts` (téléphone), `src/ui/tv-button.ts`
- Modify: `src/tv/main.ts`, `src/main.ts`, `src/ui/home.ts`, `src/ui/dialog.ts` (contenu libre facultatif), `src/storage.ts` (code de la télé), `src/i18n/fr.ts`, `src/styles.css`, `package.json`
- Test: `tests/tv/host.test.ts`, `tests/tv/link.test.ts`, `tests/ui/tv-button.test.ts`

**Interfaces — Produces:**

```ts
// transport.ts
export interface Channel { send(data: unknown): void; close(): void; onData(cb: (data: unknown) => void): void; onClose(cb: () => void): void }
export type TransportError = 'code-taken' | 'not-found' | 'network';
export interface Transport {
  host(code: string, on: { ready(): void; channel(c: Channel): void; error(e: TransportError): void }): () => void;
  connect(code: string, on: { open(c: Channel): void; error(e: TransportError): void }): () => void;
}
// link.ts
export type TvStatus = 'none' | 'connecting' | 'connected' | 'not-found' | 'replaced';
export function initTvLink(transport?: Transport): void;
export function setTv(code: string | null): void; // null : oublier la télé
export function tvStatus(): TvStatus;
export function onTvStatus(cb: (s: TvStatus) => void): () => void;
```

- Constantes : identifiant PeerJS `flechettator-tv-<code>` ; ping toutes les 3 s, liaison perdue après 8 s de silence des deux côtés ; tentatives du téléphone à 2, 5, 10 puis 30 s, et aussitôt au retour au premier plan ou du réseau ; code occupé : même code redemandé toutes les 3 s pendant 90 s, puis nouveau code.

- [ ] **Step 1: Tests de la télé** (minuteries et transport simulés) : code créé une fois puis relu ; code occupé 60 s → même code ; 90 s → nouveau code affiché ; `hello` envoyé à la connexion ; second téléphone → `replaced` au premier, puis canal fermé ; 8 s de silence → `lost` ; retour → `connected` et état à jour ; réseau absent → `offline` puis nouvelle tentative ; version différente → un seul rechargement, puis `outdated`.
- [ ] **Step 2: Tests du téléphone** : aucune télé enregistrée → transport jamais chargé ; liaison ouverte → état complet envoyé avec `live: false` ; délais entre les tentatives ; retour au premier plan → tentative immédiate ; `replaced` → plus aucune tentative avant un geste ou un redémarrage ; chargement de PeerJS impossible (hors ligne, ancienne version en cache) → aucun message, nouvelle tentative ; oublier la télé → canal fermé, code effacé.
- [ ] **Step 3: Tests du bouton** : les trois libellés du § 3 ; code incomplet refusé ; « Écran introuvable. Vérifiez le code, et que les deux appareils sont sur le même Wi-Fi. » ; changer de code ; oublier ; rien sur l'écran de partie, dans aucun état.
- [ ] **Step 4:** `npx vitest run tests/tv tests/ui/tv-button.test.ts` → échec, puis implémentation jusqu'au succès.
- [ ] **Step 5:** `npm test`, `npx tsc --noEmit`, `npm run build && npm run check-size` → tout passe.
- [ ] **Step 6: Essai réel entre deux onglets de Chrome** avec le vrai service : liaison, partie de 501 et de Cricket, « Corriger », rechargement de chaque côté, deux téléphones.
- [ ] **Step 7: Commit** (après accord) : `feat(tele): liaison entre le téléphone et la télé`

---

### Task 4: Animations de victoire

**Files:**
- Create: `src/tv/celebrations.ts`
- Modify: `src/tv/screens.ts`, `src/tv/tv.css`
- Test: `tests/tv/celebrations.test.ts`, `tests/tv/screens.test.ts`

**Interfaces — Produces:**

```ts
export type Celebration = 'bullseye' | 'fireworks' | 'gold';
/** Tire une animation au hasard, différente de la dernière (mémorisée sur la télé). */
export function pickCelebration(random?: () => number): Celebration;
/** Lance l'animation dans `container` ; `onEnd` une seule fois, à la fin naturelle. Renvoie l'arrêt immédiat. */
export function celebrate(container: HTMLElement, options: { kind: Celebration; name: string; color: string; onEnd: () => void }): () => void;
```

- [ ] **Step 1: Tests** : les trois sont tirables ; jamais deux fois de suite, stockage indisponible compris ; victoire `live` → animation puis scores finaux ; reprise et animations réduites → écran final direct ; « Corriger » et « Rejouer » pendant l'animation → arrêt, plus aucune image demandée, `onEnd` non appelé ; `lost` puis `connected` → ni arrêt ni relance ; canvas indisponible → écran final ; nom affiché tel quel ; Cricket aussi.
- [ ] **Step 2:** échec constaté, puis implémentation d'après la page d'essai validée par le PO (fournie avec la tâche), avec `targetSvg` pour la cible. `launchConfetti` n'est plus utilisé par la télé.
- [ ] **Step 3:** `npm test`, `npx tsc --noEmit`, `npm run build && npm run check-size` → tout passe ; captures de chaque animation à 960 × 540 et 960 × 480, noms de 15 caractères ; au moins 50 images par seconde.
- [ ] **Step 4: Commit** (après accord) : `feat(tele): animations de victoire`

---

### Task 5: Documentation et essai sur la télé

**Files:** `README.md`, `docs/superpowers/specs/2026-11-30-cricket-v1-design.md` (réseau, budget), cahier de l'écran télé (résultats d'essai)

- [ ] **Step 1:** README : utilisation de l'écran télé, les deux budgets, PeerJS. Entrées *Évolution V1.9*.
- [ ] **Step 2: Essai du PO sur le Fire Stick**, sur le Wi-Fi local avant toute mise en ligne : liaison par code, partie complète, téléphone éteint puis rallumé, 20 minutes sans télécommande. Le verrou d'écran du navigateur exige HTTPS : il ne sera vérifiable qu'une fois en ligne ; la vidéo couvre l'essai local.
- [ ] **Step 3: Commit** (après accord) : `docs: écran télé`. Le push met en production : le rappeler et demander l'accord.

---

### Task 6: Tirage au sort et grille du Cricket sur la télé

**Files:**
- Create: `src/tv/draw.ts`
- Modify: `src/tv/protocol.ts`, `src/tv/publish.ts`, `src/tv/link.ts`, `src/tv/host.ts`, `src/tv/screens.ts`, `src/tv/tv.css`, `src/ui/setup.ts`, `src/ui/victory.ts`
- Test: `tests/tv/draw.test.ts`, `tests/tv/{protocol,publish,link,host,screens}.test.ts`, `tests/ui/{setup,victory}.test.ts`

**Interfaces — Produces:**

```ts
/** Tirage en cours sur le téléphone. `order[k]` : indice dans `players` du joueur qui jouera en position k. */
export interface DrawMessage { t: 'draw'; players: string[]; order: number[]; phase: 'shuffle' | 'reveal' }
/** Annonce le tirage à la télé ; sans destinataire, ne fait rien ; ne lève jamais. */
export function publishDraw(message: Omit<DrawMessage, 't'>): void; // src/tv/publish.ts
```

- [ ] **Step 1: Tests** : message valide, puis refusé (2 à 4 joueurs, noms en chaînes, `order` permutation exacte, phase connue) ; `shuffle` envoyé au début du mélange et `reveal` à l'annonce, depuis « Commencer » et « Rejouer », pas sans ordre aléatoire ni à 1 joueur ; téléphone en animations réduites → seulement `reveal` ; erreur d'envoi sans effet sur le téléphone ; télé : mélange puis arrêt sur l'ordre tiré, numéros et couleurs par position, `reveal` reçu avant la fin du mélange ou seul → ordre affiché, état reçu à tout moment → tirage arrêté et retiré, minuteries comprises ; coupure pendant le tirage → bandeau, puis l'état reçu prend la place ; animations réduites sur la télé ; noms affichés tels quels ; grille : une case par numéro et par joueur, colonne fermée par tous assombrie.
- [ ] **Step 2:** échec constaté, puis implémentation d'après la maquette validée (fournie avec la tâche). `TV_PROTOCOL` reste à 1 : rien n'est encore en ligne.
- [ ] **Step 3:** `npm test`, `npx tsc --noEmit`, `npm run build && npm run check-size` → tout passe ; captures à 960 × 540 et 960 × 480, 1 à 4 joueurs, noms de 15 caractères, scores de 3 et 4 chiffres.
- [ ] **Step 4: Commit** (après accord), avec le reste de l'évolution.

---

### Task 7: Fonds sombres pour le message de volée et la victoire

**Files:**
- Create: `src/ui/player-colors.ts`
- Modify: `src/tv/screens.ts`, `src/tv/draw.ts` (import), `src/tv/tv.css`, `src/ui/volley-message.ts`, `src/ui/x01-game.ts`, `src/styles.css`
- Test: `tests/tv/screens.test.ts`, `tests/ui/volley-message.test.ts`, `tests/ui/x01-game.test.ts`

**Interfaces — Produces:**

```ts
/** Couleur de chaque joueur, selon sa place dans l'ordre de jeu ; la même sur le téléphone et la télé. */
export const PLAYER_COLORS: readonly string[]; // src/ui/player-colors.ts, déplacée de src/tv/screens.ts
// showVolleyMessage : `message` reçoit en plus `color: string`.
```

- [ ] **Step 1: Tests** : télé et téléphone : score à la couleur du bon joueur, 1 à 4, y compris après un changement de joueur ; « 180 ! » et « Bust ! » dans le même style, plus de classe ni de fond propre à 180 ; écran de victoire de la télé : nom à la couleur du gagnant, au 301 / 501 et au Cricket.
- [ ] **Step 2:** échec constaté, puis implémentation d'après la maquette A validée (fournie avec la tâche). Les trois animations et la ligne du joueur en cours ne changent pas ; le passage de l'animation à l'écran final reste sans à-coup.
- [ ] **Step 3:** `npm test`, `npx tsc --noEmit`, `npm run build && npm run check-size` → tout passe ; captures télé à 960 × 540 et 960 × 480, téléphone à 360 × 640 et en paysage, quatre couleurs, noms de 15 caractères. Contraste du score d'au moins 3:1 sur le fond.
- [ ] **Step 4: Commit** (après accord), avec le reste de l'évolution.

---

### Task 8: Animation de chaque saisie sur la télé

**Files:**
- Create: `src/tv/effects.ts`
- Modify: `src/tv/screens.ts`, `src/tv/target.ts`, `src/tv/tv.css`
- Test: `tests/tv/effects.test.ts`, `tests/tv/screens.test.ts`, `tests/tv/target.test.ts`

**Interfaces — Produces:**

```ts
/** Point d'arrivée d'une fléchette dans le repère de la cible (centre de la zone ; bord noir pour un raté). */
export function landingPoint(dart: Dart): [number, number]; // src/tv/target.ts
```

`src/tv/effects.ts` : effets du § 4.8, chacun arrêtable immédiatement. La saisie à animer se déduit du journal avec et sans sa dernière entrée, comme pour le message de volée.

- [ ] **Step 1: Tests** : un effet seulement si `live`, et selon la dernière entrée (fléchette, volée, fin de volée, marque) ; message de volée et animation de victoire retardés après une fléchette, immédiats après une volée ou une fin de volée ; nouvel état pendant un effet → effet retiré, minuteries et images comprises, état affiché exact (score final écrit, pas une valeur intermédiaire) ; nouvel état pendant l'attente du message → ce message n'est pas montré ; `lost` puis `connected` avec le même état → rien n'est rejoué, et un message ou une victoire en attente arrive quand même ; bust ; raté ; Cricket : trait ajouté, fermeture, points au joueur (Standard) ou aux adversaires (Cut Throat), colonne fermée par tous, marque au-delà de 3 ; animations réduites ou `Element.animate` indisponible → état affiché sans attente ; `landingPoint` pour simple, double, triple, 25, bull et raté.
- [ ] **Step 2:** échec constaté, puis implémentation d'après la maquette validée (fournie avec la tâche : scènes 1 et 2).
- [ ] **Step 3:** `npm test`, `npx tsc --noEmit`, `npm run build && npm run check-size` → tout passe ; captures à plusieurs instants à 960 × 540 et 960 × 480 ; saisies rapides sur le build réel.
- [ ] **Step 4: Retours PO après essai** : troisième teinte pour une zone touchée trois fois ; au Cricket, le score ne défile qu'à l'arrivée du « +20 » (ancien total pendant le vol, total exact en cas d'interruption).
- [ ] **Step 5: Commit** (après accord), avec le reste de l'évolution.
