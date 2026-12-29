# Le Fléchettator — Évolution V1.8 : message de fin de volée et dernière volée en 301 / 501

*Rédigé le 2026-12-26, à partir de l'atelier avec le product owner. Complète `2026-12-04-x01-design.md`. Validé par le PO le 2026-12-26, avec l'ajout de la dernière volée (§ 6).*

## 1. Intention

À la fin de chaque volée, montrer en très gros ce que le joueur vient de marquer, pour qu'il le lise **depuis la cible**, sans chercher sa ligne. Puis garder ce score sur sa ligne jusqu'à son prochain tour.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Message en **plein écran** pendant **2 secondes** *(décision PO ; 1 seconde, demandée d'abord, était trop furtive à l'essai)*.
- Même message dans les deux modes de saisie.
- Dernière volée de chaque joueur affichée tant que ce n'est pas son tour *(décision PO)*.

**Non-objectifs** (pour plus tard)
- Annonce vocale (reportée par le PO).
- Message au Cricket, qui n'a pas de volées.
- Réglage de la durée, ou option pour désactiver le message.

**Anti-objectifs**
- Enregistrer une fléchette à l'aveugle en touchant le message.
- Obliger à attendre la fin du message pour jouer.
- Un message resté affiché, ou un score faux après une correction.

## 3. Contenu

```
┌────────────────────┐
│                    │
│        Léa         │
│                    │
│       100          │   ← le plus gros possible
│                    │
│     reste 401      │
│                    │
└────────────────────┘
```

| Situation | Message |
|---|---|
| Volée normale | Léa, **100**, reste 401 |
| 180 | Léa, **180 !**, reste 321 |
| Volée à zéro | Léa, **0**, reste 401 |
| Bust | Léa, **Bust !**, reste 81 (score du début de volée) |
| Victoire | aucun message : la fenêtre de victoire s'ouvre, comme aujourd'hui |

- Le score est celui des **points retenus** : en entrée double, les fléchettes lancées avant le double d'ouverture ne comptent pas.
- « Bust ! » en plein écran **remplace** la petite étiquette actuelle sur la ligne du joueur. La vibration longue est conservée.
- Le message est affiché aussi en solo.

## 4. Comportement

- Il apparaît quand la volée se termine : « Valider », 3ᵉ fléchette, « Fin de volée » ou bust, y compris après la réponse « Non » à « Fini sur un double ? ».
- Il disparaît seul au bout de 2 secondes. Tant qu'un doigt est posé dessus, il reste jusqu'au relâchement : retiré sous le doigt, il laisserait activer la touche cachée *(choix assistant)*.
- **Toucher l'écran** (ou Échap) le ferme plus tôt *(décision PO)*, **sans rien saisir** : la touche cachée dessous n'est pas activée.
- Le tableau est déjà à jour dessous : à la fermeture, le joueur suivant et ses suggestions de finish sont affichés.
- **« Corriger »** n'affiche pas de message. **« Rétablir »** l'affiche si la saisie remise termine une volée, comme « Bust ! » aujourd'hui.
- Reprendre une partie n'affiche pas de message.
- Quitter l'écran de partie retire le message.

## 5. Présentation

- Fond opaque sombre de l'application. Pas d'animation.
  - *Évolution du 29/12/2026 (choix du PO sur maquette)* : les points s'abattent comme un tampon, puis « reste » descend ; un 180 tombe en trois coups (60, 120, 180) puis explose, et reste 3 secondes ; « Bust ! » se décroche et pend de travers. Une volée qui ne rapporte rien (0, 0, 0, « Fin de volée » ou 0 au pavé) reste 2,6 secondes : une boule de foin traverse l'écran ; pas avant l'ouverture en entrée double, où ces volées sont normales. À partir de 100 points, la volée est félicitée en or, avec des éclats : « Bravo ! », « Magnifique ! » dès 140, « Incroyable ! » pour 180 ; le mot est aussi annoncé aux lecteurs d'écran. Tout est identique sur la télé. Rien de tout cela si l'appareil demande de réduire les animations.
  - *Évolution V1.9* : le score, « 180 ! » et « Bust ! » sont à la couleur du joueur, avec une bande de cette couleur sur le côté, comme sur l'écran télé (`2026-12-26-ecran-tele-design.md` § 4.2). « 180 ! » n'a plus de fond rouge *(décision PO : un fond vif fatigue les yeux)*.
- Le nom tient sur une ligne, jusqu'à 15 caractères ; le nombre occupe la plus grande place possible sans être coupé, à 360 px de large.
- Le message est annoncé par les lecteurs d'écran et ne prend pas le focus *(choix assistant)*.

## 6. Dernière volée sur la ligne du joueur

```
▶ Tom         401      moy. 33,3
  Léa         401      moy. 100,0
  dern. volée 100
```

- Affichée sous le nom, avec le libellé « dern. volée » *(« volée » seul n'était pas clair à l'essai)*, sur la ligne de chaque joueur dont ce n'est **pas** le tour ; retirée quand son tour arrive.
- Même score que le message : points retenus, « 0 », ou « Bust » *(choix assistant : le total, pas le détail des fléchettes, inconnu en saisie par volée)*.
- Rien avant la première volée du joueur, ni tant qu'il n'a pas ouvert en entrée double : « pas encore ouvert » occupe la place, et aucun point n'a compté. En solo, elle n'apparaît donc jamais.
- Recalculée depuis le journal : exacte après « Corriger », « Rétablir » et la reprise d'une partie.
- La hauteur des lignes ne change pas.

## 7. Approches étudiées

1. **Message propre à l'écran 301 / 501, posé par-dessus** : simple, sans effet sur le reste. **Proposée.**
2. **Réutiliser la fenêtre de confirmation** : elle prend le focus et attend une réponse, ce qui ne convient pas à un message aussi bref. Écartée.
3. **Message sur le seul tableau, touches accessibles** : saisie jamais masquée, mais nombre plus petit. Écartée *(décision PO : plein écran)*.

## 8. Vérifications attendues

- Tests : chaque ligne du tableau du § 3, dans les deux modes ; durée ; fermeture au toucher sans saisie ; deux volées rapprochées ; Corriger, Rétablir, reprise, solo, entrée double ; dernière volée dans les mêmes cas.
- Contrôle visuel à 360 × 640 et 360 × 780 px : nom de 15 caractères, « 180 ! », « Bust ! ».

## 9. Laissé au développeur

- Nom et découpage du module, tailles exactes, textes dans `src/i18n/fr.ts`.
- Le moteur expose la dernière volée de chaque joueur, sans changer les règles ni la sauvegarde ; total < 50 Ko gzip.
- Entrées *Évolution V1.8* dans le cahier V1 et le cahier 301 / 501 (§ 5.1, mention de « Bust ! »).
