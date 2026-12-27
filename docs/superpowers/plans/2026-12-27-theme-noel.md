# Fléchettator V1.11 (thème de Noël) — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un décor de Noël sur le téléphone et la télé, du 1er décembre au 6 janvier, que l'on peut couper.

**Architecture:** `src/noel.ts` décide si le thème est actif et pose la classe `noel` sur `<html>` ; les feuilles de style en dépendent. Le téléphone transmet son choix dans l'état envoyé à la télé (champ facultatif). Les dessins sont des SVG construits par le code ; ceux de la télé restent dans `src/tv/`.

**Tech Stack:** TypeScript 7, Vitest 5 + jsdom, DOM natif, SVG et CSS ; aucune dépendance.

**Spec:** `docs/superpowers/specs/2026-12-27-theme-noel-design.md` (à lire en entier). Modèle visuel : `.superpowers/sdd/2026-12-27-theme-noel/maquette/index.html`, dont les tracés SVG sont à reprendre.

## Global Constraints

- JSDoc en français pour les fonctions importantes ; textes visibles ou lus dans `src/i18n/fr.ts`.
- Budgets gzip : application < 50 Ko, télé < 40 Ko.
- Hors thème, aucun changement visible ni d'élément ajouté au document.
- `TV_PROTOCOL` reste à 1 : un appareil d'une version antérieure continue de fonctionner.
- Neige : `transform` animé en CSS seulement ; ampoules : changement par paliers (`steps`) ; ni canvas ni `requestAnimationFrame` pour le décor.
- Décor : `aria-hidden="true"` et `pointer-events: none`.
- Aucun commit sans accord de l'utilisateur.

## Review Focus

- Bornes de la période, à la date locale : 30 novembre, 1er décembre, 6 janvier 23 h 59, 7 janvier.
- Téléphone ancien et télé neuve, et l'inverse : aucun message rejeté.
- Thème coupé sur l'accueil alors que la télé est reliée : elle change aussitôt, et reste ainsi à la partie suivante.
- Bull en 3e fléchette, bull gagnant, bull suivi aussitôt d'une autre saisie ou de « Corriger » : pas de « Ho ho ho ! » qui reste.
- Cible, scores et finishes au même endroit avec et sans thème, de 1 à 4 joueurs, noms longs, écrans 960 × 540 et 960 × 480.

---

### Task 1: Période, réglage et téléphone

**Files:**
- Create: `src/noel.ts`, `src/ui/noel-decor.ts`
- Modify: `src/storage.ts`, `src/tv/protocol.ts`, `src/tv/publish.ts`, `src/main.ts`, `src/ui/home.ts`, `src/ui/game.ts`, `src/ui/x01-game.ts`, `src/styles.css`, `src/i18n/fr.ts`
- Test: `tests/noel.test.ts`, `tests/ui/home.test.ts`, `tests/storage.test.ts`, `tests/tv/protocol.test.ts`, `tests/tv/publish.test.ts`

**Interfaces — Produces:**

```ts
// src/noel.ts
/** Vrai du 1er décembre au 6 janvier inclus, à la date locale. */
export function isNoelSeason(date?: Date): boolean;
/** Thème actif sur ce téléphone : période, et pas coupé par l'utilisateur. */
export function isNoelOn(): boolean;
/** Pose ou retire la classe `noel` sur <html> et la couleur de la barre du navigateur (`theme-color`). */
export function applyNoel(on: boolean): void;
// src/storage.ts — absent ou invalide → vrai ; clé `flechettator.noel`
export function loadNoel(): boolean;
export function saveNoel(on: boolean): void;
// src/tv/protocol.ts — StateMessage : absent ou non booléen → propriété absente, message accepté
noel?: boolean;
// src/ui/noel-decor.ts — partagé avec la télé
/** Guirlande de `width` px, en deux groupes d'ampoules qui s'allument tour à tour. */
export function garland(width: number, swags: number, dip: number): SVGSVGElement;
/** Calques de neige qui tombent en boucle sans raccord visible. */
export function snow(): HTMLElement;
```

- [ ] **Step 1: Tests** : bornes de la période ; réglage absent, invalide, coupé, stockage bloqué ; message d'état avec `noel` vrai, faux, absent, invalide ; `currentState` transmet `isNoelOn()` ; accueil en période (décor, bouton avec `aria-pressed` et nom accessible), hors période (ni l'un ni l'autre), appui (décor, classe et réglage changent, `publishGame(false)` appelée, le focus reste sur le bouton) ; partie : liseré seulement avec le thème.
- [ ] **Step 2:** échec constaté, puis implémentation. Le thème est réévalué à chaque changement d'écran. Le bouton fait 44 px au moins.
- [ ] **Step 3:** `npm test`, `npx tsc --noEmit`, `npm run build && npm run check-size` → tout passe.
- [ ] **Step 4: Contrôle visuel** dans Chrome sur le build réel, en 360 × 640, 360 × 780 et 640 × 360, avec et sans thème : accueil, préparation, partie, victoire.

### Task 2: Télé

**Files:**
- Create: `src/tv/noel.ts`
- Modify: `src/tv/screens.ts`, `src/tv/celebrations.ts`, `src/tv/effects.ts`, `src/tv/tv.css`, `src/i18n/fr.ts`
- Test: `tests/tv/noel.test.ts`, `tests/tv/screens.test.ts`, `tests/tv/celebrations.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `Celebration` gagne `'sleigh'` ; `pickCelebration(random?, noel?: boolean)` ne le propose qu'avec le thème.

- [ ] **Step 1: Tests** : décor selon `noel` vrai, faux, absent (date de la télé) et sans téléphone ; décor gardé d'un affichage à l'autre, sans relancer la neige ; neige arrêtée puis reprise autour de chaque effet, message, tirage et victoire, même interrompus ; « Ho ho ho ! » dans chaque cas du cahier § 3 et du Review Focus ; traîneau proposé seulement avec le thème, jamais deux fois de suite, arrêt immédiat sans reste, animations réduites.
- [ ] **Step 2:** échec constaté, puis implémentation. Le décor est un calque à part dans `view`, derrière le contenu ; `replaceChildren` ne doit pas l'enlever. Cadeaux dessinés sur le canvas de l'animation, traîneau en SVG déplacé par `transform`.
- [ ] **Step 3:** `npm test`, `npx tsc --noEmit`, `npm run build && npm run check-size` → tout passe.
- [ ] **Step 4: Contrôle visuel** dans Chrome sur le build réel, en 960 × 540 et 960 × 480 : positions de la cible, des scores et des finishes identiques avec et sans thème, de 1 à 4 joueurs.
- [ ] **Step 5: Essai du PO** sur téléphone et Fire Stick, avec mesure des images par seconde, puis commit après accord.
