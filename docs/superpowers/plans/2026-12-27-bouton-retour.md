# Fléchettator V1.10 (bouton Retour) — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Le bouton Retour d'Android ne ferme plus l'application en dehors de l'accueil.

**Architecture:** Un module tient la pile de ce que Retour doit faire ; la dernière action ajoutée passe en premier. Un seul `CloseWatcher` existe tant que la pile n'est pas vide, recréé après chaque appui. Chaque changement d'écran vide la pile.

**Tech Stack:** TypeScript 7, Vitest 5 + jsdom, DOM natif ; aucune dépendance.

**Spec:** `docs/superpowers/specs/2026-12-27-bouton-retour-design.md` (à lire en entier).

## Global Constraints

- JSDoc en français pour les fonctions importantes ; textes visibles dans `src/i18n/fr.ts`.
- Budgets gzip : application < 50 Ko, télé < 40 Ko.
- Jamais deux `CloseWatcher` actifs : créés sans toucher de l'utilisateur, ils sont regroupés et un seul appui les fermerait ensemble.
- Aucun commit sans accord de l'utilisateur.

## Review Focus

- Appuis répétés sans toucher : jamais de fermeture pendant une partie.
- Échap sur ordinateur : une fenêtre fermée par Échap ne doit pas en rouvrir une autre (un seul effet par appui).
- Fenêtre ou message fermé autrement (bouton, fond, délai) : l'appui suivant ne doit pas être perdu.
- Retour pendant le tirage au sort : aucune partie lancée, et la télé reliée ne reste pas sur le tirage.
- Navigateur sans `CloseWatcher` : aucun changement, aucune erreur.

---

### Task 1: Retour selon l'écran

**Files:**
- Create: `src/ui/back.ts`
- Modify: `src/ui/router.ts`, `src/ui/dialog.ts`, `src/ui/volley-message.ts`, `src/ui/game.ts`, `src/ui/x01-game.ts`, `src/ui/victory.ts`, `src/ui/setup.ts`, `src/styles.css`
- Test: `tests/ui/back.test.ts`, et les tests des écrans modifiés

**Interfaces — Produces:**

```ts
/** Ajoute ce que Retour doit faire maintenant ; renvoie de quoi le retirer (appelable plusieurs fois). L'action reste en place après un appui. */
export function onBack(action: () => void): () => void;
/** Oublie toutes les actions : appelée par `navigate` avant d'afficher un écran. */
export function clearBack(): void;
```

- [ ] **Step 1: Tests de `back.ts`**, avec un faux `CloseWatcher` : dernière action ajoutée d'abord ; retrait au milieu de la pile ; un seul observateur actif à tout moment ; recréé après chaque appui tant que la pile n'est pas vide ; détruit quand elle se vide ; action qui change d'écran ou ouvre une fenêtre pendant l'appel ; `CloseWatcher` absent → aucune erreur.
- [ ] **Step 2: Tests des écrans** : chaque ligne du tableau du § 2, Cricket et 301 / 501 ; dix appuis de suite en partie ; fenêtre fermée par bouton, fond ou Échap, puis Retour ; message de volée fermé par le délai, puis Retour ; tirage au sort de la préparation et de « Rejouer » ; « Corriger » depuis la victoire, puis Retour ouvre « Quitter ».
- [ ] **Step 3:** échec constaté, puis implémentation. Échap traité par une fenêtre ou un message ne doit pas atteindre aussi le `CloseWatcher`. Feuille de style : `overscroll-behavior-y: none`.
- [ ] **Step 4:** `npm test`, `npx tsc --noEmit`, `npm run build && npm run check-size` → tout passe. Contrôle dans Chrome sur le build réel, avec de vraies touches Échap.
- [ ] **Step 5: Essai du PO sur son téléphone**, puis commit après accord.
