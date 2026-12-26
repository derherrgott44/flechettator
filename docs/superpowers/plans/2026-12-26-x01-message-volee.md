# Fléchettator V1.8 (message de fin de volée) — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En 301 / 501, afficher le score de la volée en plein écran pendant 1 seconde, puis le garder sur la ligne du joueur jusqu'à son prochain tour.

**Architecture:** `computeX01` expose la dernière volée de chaque joueur. Un petit module d'écran affiche le message ; `x01-game.ts` le déclenche dans `addEntry` et affiche la dernière volée dans `update`. Sauvegarde inchangée.

**Tech Stack:** Vite 8, TypeScript 7, Vitest 5 + jsdom, DOM natif.

**Spec:** `docs/superpowers/specs/2026-12-26-x01-message-volee-design.md` (à lire en entier).

## Global Constraints

- Lancer `source ~/.nvm/nvm.sh && nvm use` avant toute commande npm.
- Message : plein écran, **1 seconde**, fermé par un toucher ou Échap **sans rien saisir**, sans prendre le focus.
- 4 joueurs sans défilement à 360 × 640 px dans les deux modes (1 à 2 px de marge aujourd'hui : aucune ligne ne doit grandir) ; total gzip < 50 Ko ; aucune dépendance ajoutée.
- Textes dans `src/i18n/fr.ts` ; JSDoc en français ; DOM à la main ; pas de refactoring hors périmètre ; pas de CHANGELOG à créer.
- Commits : Conventional Commits en français, identité `derherrgott44`, sans attribution à Claude. **Accord de l'utilisateur avant chaque commit et chaque push** ; un sous-agent ne commite jamais.

## Review Focus

1. **Double toucher sur « Valider »** → le 2ᵉ toucher ferme le message et ne saisit rien. Test « fermeture au toucher ».
2. **Deux volées en moins d'une seconde** → le 2ᵉ message dure sa seconde entière, la minuterie du premier ne le ferme pas. Test « volées rapprochées ».
3. **Quitter l'écran pendant le message** → plus de message ni d'écoute clavier, aucune erreur ensuite. Test « navigation ».
4. **« Corriger » après un tour complet** → la dernière volée affichée redevient la précédente. Test « corriger ».
5. **Volée de 1 ou 2 fléchettes puis « Fin de volée »** → score des fléchettes lancées, une seule fois. Test « fin de volée ».

---

### Task 1: Dernière volée et message plein écran

**Files:**
- Create: `src/ui/volley-message.ts`
- Modify: `src/x01/types.ts`, `src/x01/engine.ts`, `src/ui/x01-game.ts`, `src/i18n/fr.ts`, `src/styles.css`
- Modify (entrées *Évolution V1.8*): `docs/superpowers/specs/2026-11-30-cricket-v1-design.md` (§ 5.3), `docs/superpowers/specs/2026-12-04-x01-design.md` (§ 5.1, dont la mention de « Bust ! »)
- Test: `tests/x01/engine.test.ts`, `tests/ui/volley-message.test.ts` (nouveau), `tests/ui/x01-game.test.ts`

**Interfaces:**
- `X01PlayerState.lastVolley: { points: number; bust: boolean } | null` : dernière volée **terminée** (`null` avant la première ; bust → `points: 0`).
- `export const VOLLEY_MESSAGE_MS = 1000;`
- `showVolleyMessage(parent: HTMLElement, message: { name: string; points: number; bust: boolean; remaining: number }): () => void` : ajoute le message à `parent` et renvoie sa fermeture, appelable plusieurs fois.
- DOM : `.volley-message` (`role="status"`), avec `.volley-message-name`, `.volley-message-score`, `.volley-message-remaining` ; classe `max` pour 180. Ligne du joueur : `.x01-last-volley`, dans `.x01-average-box`.
- Textes : « 180 ! », `fr.bust` (« Bust ! »), « reste 401 », « volée 100 », « volée Bust ».

- [ ] **Step 1: Tests du moteur**

| Journal (départ 501, 2 joueurs sauf mention) | `lastVolley` attendu |
|---|---|
| vide | `null` pour tous |
| volée 100 | J1 `{ points: 100, bust: false }`, J2 `null` |
| T20, 5, 20 | J1 85 |
| T20, fin de volée | J1 60 |
| T20 seul | J1 `null` (volée en cours) |
| départ 81 : T20, T20 | J1 `{ points: 0, bust: true }` |
| entrée double : 20, 20, D10 | J1 20 |
| départ 40 : D20 | J1 40 |

- [ ] **Step 2: Tests du message** (`vi.useFakeTimers()`) : contenu des 4 cas du § 3 ; `max` pour 180 seulement ; retiré à 1000 ms et pas à 999 ; fermé au clic ; fermé par Échap ; fermeture appelée deux fois sans erreur ; le focus ne change pas.

- [ ] **Step 3: Tests de l'écran**

| Test | Attendu |
|---|---|
| volée validée (100) | message « Léa », « 100 », « reste 401 » ; ligne de Léa « volée 100 » ; rien sur celle de Tom |
| par fléchette | aucun message après 1 ou 2 fléchettes ; message après la 3ᵉ |
| fin de volée | T20 puis « Fin de volée » → « 60 » ; « Fin de volée » seule → « 0 » |
| bust | « Bust ! », « reste » au score de début de volée ; ligne « volée Bust » ; plus d'élément `.x01-bust` ; vibration de 200 ms conservée |
| « Non » à « Fini sur un double ? » | message « Bust ! » |
| victoire | aucun message |
| fermeture au toucher | message retiré, journal inchangé |
| volées rapprochées | 2ᵉ volée à 600 ms : un seul message ; encore là à 1500 ms, retiré à 1600 |
| corriger | message fermé, aucun nouveau ; `volée` du joueur revenue à la précédente |
| rétablir | message affiché si la saisie termine une volée |
| reprise | aucun message, dernières volées affichées |
| son tour revient | dernière volée retirée de sa ligne |
| solo | message affiché, jamais de « volée » sur la ligne |
| navigation | `navigate('home')` pendant le message : il disparaît ; Échap et la fin de la minuterie ne lèvent rien |

  Adapter les tests existants qui cherchent `.x01-bust` ou comparent l'état complet d'un joueur, sans affaiblir ce qu'ils vérifient.

- [ ] **Step 4: Vérifier l'échec** : `npx vitest run tests/x01 tests/ui/volley-message.test.ts tests/ui/x01-game.test.ts` → les nouveaux tests échouent.

- [ ] **Step 5: Implémenter**
  - Moteur : renseigner `lastVolley` dans `endVolley`.
  - `addEntry` : volée terminée si `volleys` du joueur a augmenté ; message si, en plus, il n'y a pas de gagnant. Le parent est `screen`.
  - `undoLast` ferme le message en cours ; un nouveau message ferme le précédent.
  - Retirer l'étiquette `.x01-bust`, ses minuteries (`showBust`, `hideBusts`) et ses styles, devenus inutiles. `updateFinishes` se sert de cette étiquette pour replacer la moyenne : la remettre à la fin de la ligne.
  - Styles : `position: fixed; inset: 0`, fond opaque `var(--bg)`, `var(--mark)` pour `max` ; score aussi grand que possible sans être coupé à 360 px (« Bust ! » et « 180 ! » compris) ; nom de 15 caractères sur une ligne. Pas d'animation.
  - Mettre à jour la JSDoc de `render`.

- [ ] **Step 6: Vérifier** : `npm test`, puis `npm run build && npm run check-size` → tout passe, total < 50 Ko.

- [ ] **Step 7: Contrôle visuel** à 360 × 640 et 360 × 780, nom de 15 caractères : messages 100, 180, 0 et Bust ; tableau à 4 joueurs avec dernières volées, moyennes à 3 chiffres et finish chez le joueur actif, dans les deux modes. Aucun texte coupé, aucun défilement, lignes des joueurs inactifs aussi hautes qu'avant.

- [ ] **Step 8: Documentation**, puis **commit après accord** : `feat(partie): message de fin de volée et dernière volée en 301 / 501`
