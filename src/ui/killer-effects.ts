import { vibrate } from '../platform';

/**
 * Réactions du téléphone à une saisie du Killer, et tirage des numéros. Elles ne font qu'habiller un
 * écran déjà à jour : rien ne les attend, et une nouvelle saisie peut les
 * recouvrir. Seuls `transform`, `opacity` et `filter` bougent, pour rester
 * fluides ; aucune ne se joue si l'appareil demande de réduire les animations.
 */

/** Éléments d'une ligne sur lesquels se jouent les réactions. */
export interface EffectRow {
  li: HTMLElement;
  /** Numéro et signe « Killer ». */
  badge: HTMLElement;
  hearts: readonly Element[];
  ko: HTMLElement;
}

/**
 * Tirage des numéros : arrêt du premier rouleau, puis écart entre deux arrêts
 * (ms). Mêmes valeurs que la machine à sous de la télé
 * (`src/tv/killer-scenes/moments.ts`), pour que les deux écrans s'arrêtent
 * ensemble ; à 6 joueurs, le dernier s'arrête à 3,2 s.
 */
const FIRST_REEL_MS = 1100;
const REEL_STEP_MS = 420;

/** Rebond d'une arrivée : dépasse sa taille avant de s'y poser. */
const BOUNCE = 'cubic-bezier(0.3, 1.7, 0.5, 1)';

function animate(el: Element, frames: Keyframe[], duration: number, options: KeyframeAnimationOptions = {}): Animation | null {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
  // Absente des très vieux navigateurs et des tests.
  return el.animate?.(frames, { duration, easing: 'ease-out', ...options }) ?? null;
}

/** Touche appuyée : elle s'enfonce et s'allume, puis rebondit. */
export function press(button: HTMLElement): void {
  animate(
    button,
    [
      { transform: 'scale(0.86)', filter: 'brightness(2)' },
      { transform: 'scale(1.08)', filter: 'brightness(1.5)', offset: 0.55 },
      { transform: 'none', filter: 'none' },
    ],
    320,
  );
}

/** Le joueur devient Killer : son numéro jaillit, puis les touches de tous arrivent de haut en bas. */
export function becomeKiller({ li, badge }: EffectRow, keys: readonly (readonly HTMLElement[])[]): void {
  animate(badge, [{ transform: 'scale(1.7) rotate(-10deg)', filter: 'brightness(1.8)' }, { transform: 'none', filter: 'none' }], 450, {
    easing: BOUNCE,
  });
  animate(li, [{ filter: 'brightness(1.7)' }, { filter: 'none' }], 500);
  keys.forEach((buttons, row) =>
    buttons.forEach((el, i) =>
      animate(el, [{ transform: 'scale(0.4)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, {
        // Toutes en place avant la fin du délai où elles sont ignorées, ou presque.
        delay: 25 * (row + i),
        fill: 'backwards',
        easing: BOUNCE,
      }),
    ),
  );
}

/**
 * `lost` vies perdues : la ligne tremble, les cœurs perdus éclatent et
 * « −N » s'envole ; `out` : le tampon « K.O. » s'abat en plus. `left` : vies
 * restantes.
 */
export function loseLives({ li, hearts, ko }: EffectRow, lost: number, left: number, out: boolean): void {
  const shake = out ? 9 : 3 + 2 * lost;
  animate(
    li,
    [0, -1, 1, -0.7, 0.5, 0].map((k) => ({ transform: `translateX(${k * shake}px)` })),
    out ? 450 : 320,
  );
  for (const heart of hearts.slice(left, left + lost)) {
    animate(heart, [{ transform: 'scale(2)', opacity: 1, fill: 'var(--color)' }, { transform: 'scale(0.5)', opacity: 0, offset: 0.6 }, { transform: 'none' }], 500);
  }
  const label = document.createElement('span');
  label.className = 'killer-loss';
  label.setAttribute('aria-hidden', 'true');
  label.textContent = `−${lost}`;
  const flight = animate(
    label,
    [
      { transform: 'scale(0.4)', opacity: 0 },
      { transform: 'scale(1.25)', opacity: 1, offset: 0.2 },
      { transform: 'none', opacity: 1, offset: 0.6 },
      { transform: 'translateY(-22px)', opacity: 0 },
    ],
    850,
  );
  if (flight) {
    li.append(label);
    flight.onfinish = flight.oncancel = () => label.remove();
  }
  if (out) {
    animate(ko, [{ transform: 'scale(3.2) rotate(-14deg)', opacity: 0 }, { transform: 'scale(0.9)', opacity: 1, offset: 0.6 }, { transform: 'none' }], 420);
  }
}

/** La main passe : le nom du joueur glisse en place et sa ligne s'avance. */
export function passTurn(turn: HTMLElement, { li }: EffectRow): void {
  animate(turn, [{ transform: 'translateX(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 280);
  animate(li, [{ transform: 'scale(0.95)', filter: 'brightness(1.5)' }, { transform: 'none', filter: 'none' }], 380, { easing: BOUNCE });
}

/**
 * Machine à sous : devant chaque numéro de `numbers`, déjà affiché, un rouleau
 * défile et s'arrête dessus, un joueur après l'autre, avec une vibration.
 *
 * Renvoie une fonction qui arrête d'un coup les rouleaux encore en marche ;
 * elle rend `false` s'il n'y en avait plus (ou si rien n'est animé).
 */
export function rollNumbers(numbers: readonly HTMLElement[]): () => boolean {
  const rolling = new Map<Animation, () => void>();
  numbers.forEach((number, player) => {
    const values = Array.from({ length: 12 + player * 4 }, () => 1 + Math.floor(Math.random() * 20));
    const strip = document.createElement('span');
    strip.textContent = [...values, number.textContent].join('\n');
    const reel = document.createElement('span');
    reel.className = 'number-reel';
    reel.setAttribute('aria-hidden', 'true');
    reel.append(strip);

    const line = 100 / (values.length + 1);
    const end = -values.length * line;
    const roll = animate(
      strip,
      [
        { transform: 'none' },
        // Dépasse un peu le numéro, puis revient s'y caler.
        { transform: `translateY(${end - line * 0.13}%)`, offset: 0.93 },
        { transform: `translateY(${end}%)` },
      ],
      FIRST_REEL_MS + player * REEL_STEP_MS,
      { easing: 'cubic-bezier(.2,.3,.3,1)', fill: 'forwards' },
    );
    if (!roll) return;
    number.classList.add('rolling');
    number.append(reel);
    const stop = (): void => {
      rolling.delete(roll);
      reel.remove();
      number.classList.remove('rolling');
      animate(number, [{ transform: 'scale(1.6)', filter: 'brightness(1.8)' }, { transform: 'none', filter: 'none' }], 350, {
        easing: BOUNCE,
      });
    };
    rolling.set(roll, stop);
    roll.onfinish = () => {
      if (!rolling.has(roll)) return;
      stop();
      // Annonce fermée ou écran quitté avant la fin : pas de vibration en pleine partie.
      if (number.isConnected) vibrate();
    };
  });
  return () => {
    if (rolling.size === 0) return false;
    for (const stop of [...rolling.values()]) stop();
    vibrate();
    return true;
  };
}
