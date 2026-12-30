import { USUAL_CLOSE } from '../cricket/marks';
import {
  ALL_TARGETS,
  TARGET_COUNT,
  classicNumbers,
  drawTargets,
  sortTargets,
  type GameNumbers,
  type NumbersMode,
} from '../cricket/numbers';
import { BULL, type Target, type Variant } from '../cricket/types';
import { fr } from '../i18n/fr';
import { isNoelOn } from '../noel';
import type { ClockSettings } from '../clock/types';
import type { KillerLives, KillerSettings } from '../killer/types';
import { TAP_VIBRATION_MS, vibrate } from '../platform';
import {
  forgetPlayer,
  loadGameKind,
  loadHandicaps,
  loadClockSettings,
  loadKillerSettings,
  loadNumbersSettings,
  loadRandomOrder,
  loadRecentPlayers,
  loadVariant,
  loadX01Preferences,
  rememberPlayers,
  saveGame,
  saveGameKind,
  saveHandicaps,
  saveClockGame,
  saveClockSettings,
  saveKillerGame,
  saveKillerSettings,
  saveNumbersSettings,
  saveRandomOrder,
  saveVariant,
  saveX01Game,
  saveX01Preferences,
  startFromPreferences,
  MAX_PLAYERS,
  MIN_KILLER_PLAYERS,
  X01_PRESETS,
  type GameKind,
  type NumbersSettings,
  type X01Preferences,
} from '../storage';
import type { X01Settings } from '../x01/types';
import { publishDraw, publishSetup } from '../tv/publish';
import { onBack } from './back';
import { boardPreview } from './board';
import { openDialog } from './dialog';
import { drawOrder, drawPlayers } from './draw';
import { handicapSummary, openHandicap, startValues } from './handicap';
import { announceNumbers } from './killer-numbers';
import { MAX_NAME_LENGTH, duplicateIndices, moveItem, nameKey, normalizeNames } from './players';
import { loadClock, navigate } from './router';
import { type RulesGame, rulesButton } from './rules';
import { snowEdge } from './noel-decor';

const DEFAULT_PLAYER_COUNT = 2;
/** Durée d'appui sur une puce de joueur récent avant de proposer sa suppression. */
const LONG_PRESS_MS = 500;
/** Déplacement du doigt (en px) au-delà duquel l'appui n'est plus un appui long. */
const LONG_PRESS_TOLERANCE = 10;

/**
 * Lance une partie sur les numéros `numbers`, dans la variante `variant`, à
 * partir des noms tels que saisis (nettoyés par {@link normalizeNames}) et les
 * mémorise parmi les joueurs récents. Ne fait rien si un nom est vide ou porté
 * par deux joueurs ({@link duplicateIndices}). `closes` : handicaps, dans l'ordre
 * des joueurs.
 */
export function startGame(
  players: string[],
  numbers: GameNumbers,
  variant: Variant = 'standard',
  closes?: number[],
): void {
  const names = normalizeNames(players);
  if (names.some((name) => name === '') || duplicateIndices(names).size > 0) return;
  rememberPlayers(names);
  saveGame({ players: names, log: [], numbers, variant, closes });
  navigate('game');
}

/**
 * Lance une partie 301 / 501 (X01) avec les réglages `settings`, à partir des
 * noms tels que saisis (nettoyés par {@link normalizeNames}) et les mémorise
 * parmi les joueurs récents. Mêmes contrôles que {@link startGame} : ne fait
 * rien si un nom est vide ou porté par deux joueurs.
 */
export function startX01Game(players: string[], settings: X01Settings): void {
  const names = normalizeNames(players);
  if (names.some((name) => name === '') || duplicateIndices(names).size > 0) return;
  rememberPlayers(names);
  saveX01Game({ players: names, settings, log: [] });
  navigate('game');
}

/**
 * Lance une partie de Killer avec les réglages `settings` ; `numbers[i]` est le
 * numéro tiré au sort pour `players[i]` ({@link announceNumbers}). Noms nettoyés,
 * contrôlés et mémorisés comme dans {@link startGame}.
 */
export function startKillerGame(
  players: string[],
  numbers: number[],
  settings: KillerSettings,
): void {
  const names = normalizeNames(players);
  if (names.some((name) => name === '') || duplicateIndices(names).size > 0) return;
  rememberPlayers(names);
  saveKillerGame({ players: names, numbers, settings, log: [] });
  navigate('game');
}

/**
 * Lance un Tour de l'horloge avec les réglages `settings`. Noms nettoyés,
 * contrôlés et mémorisés comme dans {@link startGame}.
 */
export function startClockGame(players: string[], settings: ClockSettings): void {
  const names = normalizeNames(players);
  if (names.some((name) => name === '') || duplicateIndices(names).size > 0) return;
  rememberPlayers(names);
  saveClockGame({ players: names, settings, log: [] });
  navigate('game');
}

/** Libellés du sélecteur « Jeu », dans l'ordre d'affichage. */
const GAME_KIND_LABELS: Record<GameKind, string> = {
  x01: fr.gameX01,
  cricket: fr.gameCricket,
  killer: fr.gameKiller,
  clock: fr.gameClock,
};

/** Libellés du sélecteur « Variante », dans l'ordre d'affichage. */
const VARIANT_LABELS: Record<Variant, string> = {
  standard: fr.variantStandard,
  cutthroat: fr.variantCutThroat,
};

/**
 * Variante de la partie à lancer : le Cut Throat n'a pas de sens en solo
 * (personne à pénaliser), la partie se joue alors en Standard, sans toucher
 * au réglage mémorisé.
 */
export function variantForStart(variant: Variant, playerCount: number): Variant {
  return playerCount < 2 ? 'standard' : variant;
}

/** Réglage « Numéros », en toutes lettres pour la télé. */
const TV_NUMBERS_LABELS: Record<NumbersMode, string> = {
  classic: fr.tvNumbersClassic,
  custom: fr.tvNumbersCustom,
  random: fr.tvNumbersRandom,
};

/** Nombres de vies proposés au Killer. */
const KILLER_LIVES: readonly KillerLives[] = [3, 5];

/** Nombre minimal de joueurs du jeu `kind` : le Killer ne se joue pas seul. */
function minPlayers(kind: GameKind): number {
  return kind === 'killer' ? MIN_KILLER_PLAYERS : 1;
}

/** Libellés du sélecteur « Numéros », dans l'ordre d'affichage. */
const NUMBERS_MODE_LABELS: Record<NumbersMode, string> = {
  classic: fr.numbersClassic,
  custom: fr.numbersCustom,
  random: fr.numbersRandom,
};

/**
 * Numéros de la partie à lancer selon le réglage de la préparation :
 * cases classiques, sélection « Au choix » triée, ou tirage au sort (fait à
 * chaque appel, donc au moment de lancer la partie).
 */
export function numbersForStart(
  settings: NumbersSettings,
  random: () => number = Math.random,
): GameNumbers {
  const { mode, includeBull } = settings;
  if (mode === 'custom') return { mode, includeBull, targets: sortTargets(settings.custom) };
  if (mode === 'random') return { mode, includeBull, targets: drawTargets(includeBull, random) };
  return classicNumbers();
}

/**
 * Ce qui empêche de lancer la partie, à afficher sous « Commencer », par
 * priorité : un nom manquant (un nom fait d'espaces ne compte pas), un nom en
 * double, puis, selon le jeu, une sélection « Au choix » qui n'a pas 7 cases
 * (Cricket) ou un départ libre vide ou hors de 2 à 9999 (X01) ; `null` si tout
 * est valide. Le Killer et le Tour de l'horloge n'ajoutent aucun contrôle : leurs
 * réglages ont toujours une valeur valide, et ceux des autres jeux, mémorisés, ne le bloquent pas.
 */
function startProblem(
  players: string[],
  kind: GameKind,
  numbers: NumbersSettings,
  x01: X01Preferences,
): string | null {
  if (players.some((name) => name.trim() === '')) return fr.nameRequired;
  if (duplicateIndices(players).size > 0) return fr.duplicateName;
  if (kind === 'x01') return startFromPreferences(x01) === null ? fr.startScoreRequired : null;
  if (kind === 'cricket' && numbers.mode === 'custom' && numbers.custom.length !== TARGET_COUNT) {
    return fr.numbersRequired;
  }
  return null;
}

/**
 * Écran de préparation : choix du jeu (301 / 501, Cricket, Killer ou Horloge ;
 * évolutions V1.6 et V1.12), nombre de joueurs (1 à 6, 2 à 6 au Killer), un
 * champ par joueur, puces des joueurs récents (appui long pour en supprimer un),
 * réordonnancement (glisser-déposer, ↑/↓), case « Ordre aléatoire », choix
 * de la variante (Standard, Cut Throat ; évolution V1.5), choix des numéros
 * (Classique, Au choix, Aléatoire ; évolution V1.4) ou, en 301 / 501 et au
 * Killer, les réglages du jeu, et lancement de la partie.
 *
 * Le jeu est mémorisé à chaque changement ; les joueurs (nombre, noms, ordre,
 * « Ordre aléatoire ») sont communs aux jeux et restent en place quand on
 * en change. En Cricket s'affichent les blocs « Variante » et « Numéros » ; en
 * 301 / 501, à leur place, « Départ » (301, 501, 701 ou Autre, avec alors un
 * champ numérique) et les cases « Entrée double » et « Sortie double », tous
 * mémorisés à chaque changement (le mode de saisie se choisit en partie).
 * Avec « Autre », « Commencer » reste désactivé tant que le départ n'est pas un
 * entier de 2 à 9999 ; la frappe dans ce champ ne redessine pas l'écran.
 *
 * Au Killer s'affichent à la place « Vies » (3 ou 5) et « Touches » (Tout
 * compte, Doubles seulement), mémorisés à chaque changement. « 1 » joueur est
 * désactivé ; s'il était choisi, on passe à 2, et on y reste en revenant à un
 * autre jeu. « Commencer » tire et annonce les numéros
 * ({@link announceNumbers}), après l'ordre s'il est tiré au sort.
 *
 * Au Tour de l'horloge s'affichent deux cases, « Doubles et triples avancent plus
 * vite » et « Finir par la bulle », mémorisées à chaque changement.
 *
 * « Commencer » reste désactivé tant qu'un joueur n'a pas de nom ou que deux
 * joueurs ont le même nom (champs concernés signalés, puce d'un joueur récent
 * déjà saisi désactivée). Si la case
 * « Ordre aléatoire » est cochée (choix mémorisé), « Commencer » tire l'ordre
 * au sort en plein écran ({@link drawPlayers}), puis lance la partie dans cet
 * ordre ; l'écran caché dessous ne réagit plus aux touchers.
 *
 * Le réglage « Numéros » est mémorisé à chaque changement. En « Au choix »,
 * une fois 7 cases cochées les autres sont bloquées, et « Commencer » reste
 * désactivé tant qu'il n'y en a pas 7. En « Aléatoire », les numéros sont
 * tirés au clic sur « Commencer », après le tirage de l'ordre s'il est demandé.
 *
 * Le réglage « Variante » est mémorisé à chaque changement. Avec un seul
 * joueur, « Cut Throat » est désactivé, « Standard » apparaît sélectionné et
 * la partie se lance en Standard ; le réglage mémorisé n'est pas modifié et
 * réapparaît dès qu'on repasse à 2 joueurs ou plus ({@link variantForStart}).
 *
 * À 2 joueurs ou plus, « Handicap » ouvre une fenêtre
 * où chacun reçoit son propre départ ({@link openHandicap}) ; l'écart est
 * mémorisé par nom et par jeu, et suit le joueur dans l'ordre tiré au sort.
 *
 * Les 6 champs sont conservés en mémoire : réduire puis augmenter le nombre de
 * joueurs ne perd pas les noms déjà saisis.
 *
 * Retour (Android) revient à l'accueil, y compris pendant un tirage au sort :
 * aucune partie n'est alors lancée.
 */
export function render(root: HTMLElement): void {
  let count = DEFAULT_PLAYER_COUNT;
  let names: string[] = Array(MAX_PLAYERS).fill('');
  let recent = loadRecentPlayers();
  let randomOrder = loadRandomOrder();
  let numbers = loadNumbersSettings();
  let variant = loadVariant();
  let gameKind = loadGameKind();
  let x01 = loadX01Preferences();
  let killer = loadKillerSettings();
  let clock = loadClockSettings();
  let handicaps = loadHandicaps();
  /**
   * Éléments mis à jour à chaque saisie sans redessiner l'écran (le champ en
   * cours de saisie garderait sinon mal le focus) : « Commencer » et son aide,
   * champs des noms, puces des joueurs récents. Sert aussi à la saisie du
   * départ libre en 301 / 501.
   */
  let start: HTMLButtonElement | null = null;
  let startHint: HTMLElement | null = null;
  let inputs: HTMLInputElement[] = [];
  let chipButtons: HTMLButtonElement[] = [];
  /** Bouton « Handicap » et son résumé ; absent en solo. */
  let handicapButton: { el: HTMLButtonElement; summary: HTMLElement } | null = null;

  /** Départ commun du jeu choisi : score (`null` si le départ libre n'est pas valable), touches pour fermer, vies ou premier numéro. */
  const commonStart = (): number | null => {
    if (gameKind === 'x01') return startFromPreferences(x01);
    if (gameKind === 'clock') return 1;
    return gameKind === 'cricket' ? USUAL_CLOSE : killer.lives;
  };

  /** Handicaps des joueurs, en toutes lettres (« Léa −100 ») ; vide si aucun. */
  const handicapText = (): string => {
    const base = commonStart();
    return base === null ? '' : handicapSummary(gameKind, base, names.slice(0, count), handicaps[gameKind]);
  };

  /** Réglages du jeu choisi, en toutes lettres pour la télé. */
  const optionLabels = (): string[] => {
    const order = [
      ...(handicapText() ? [fr.handicap] : []),
      ...(randomOrder && count > 1 ? [fr.tvRandomOrder] : []),
    ];
    if (gameKind === 'killer') {
      return [fr.livesLeft(killer.lives), killer.doublesOnly ? fr.killerDoublesOnly : fr.killerAllHits, ...order];
    }
    if (gameKind === 'clock') {
      const rules = [...(clock.fast ? [fr.tvClockFast] : []), ...(clock.bull ? [fr.tvClockBull] : [])];
      return [...(rules.length > 0 ? rules : [fr.tvClockPlain]), ...order];
    }
    if (gameKind === 'cricket') {
      return [VARIANT_LABELS[variantForStart(variant, count)], TV_NUMBERS_LABELS[numbers.mode], ...order];
    }
    const score = startFromPreferences(x01);
    const doubles = [...(x01.doubleIn ? [fr.doubleIn] : []), ...(x01.doubleOut ? [fr.doubleOut] : [])];
    return [
      score === null ? fr.tvStartUnset : fr.tvStartAt(score),
      ...(doubles.length > 0 ? doubles : [fr.tvNoDouble]),
      ...order,
    ];
  };

  /** Montre la préparation sur l'écran relié. */
  const showOnTv = (): void =>
    publishSetup({ kind: gameKind, options: optionLabels(), players: normalizeNames(names.slice(0, count)) });

  const updateValidity = (): void => {
    showOnTv();
    const players = names.slice(0, count);
    const problem = startProblem(players, gameKind, numbers, x01);
    if (start) start.disabled = problem !== null;
    if (startHint) {
      startHint.hidden = problem === null;
      startHint.textContent = problem ?? '';
    }
    if (handicapButton) {
      // Les handicaps suivent les noms ; les numéros du Cricket, eux, n'y changent rien.
      const unnamed = players.some((name) => name.trim() === '') || duplicateIndices(players).size > 0;
      const missing = unnamed ? fr.handicapNames : commonStart() === null ? fr.handicapStart : null;
      handicapButton.el.disabled = missing !== null;
      handicapButton.summary.textContent = handicapText() || (missing ?? fr.handicapNone);
    }
    const duplicates = duplicateIndices(players);
    inputs.forEach((input, i) => {
      if (duplicates.has(i)) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    });
    const used = new Set(players.map(nameKey));
    for (const chip of chipButtons) chip.disabled = used.has(nameKey(chip.dataset.name ?? ''));
  };

  /**
   * Masque la poignée et les boutons ↑/↓ de chaque joueur quand l'ordre est
   * tiré au sort : l'ordre affiché ne sert alors à rien. Les noms passent
   * alors à deux par ligne.
   */
  const updateOrderControls = (list: HTMLElement): void => {
    list.classList.toggle('unordered', randomOrder);
    for (const el of list.querySelectorAll<HTMLElement>('.drag-handle, .move')) el.hidden = randomOrder;
  };

  /** Réordonne les joueurs visibles puis redessine l'écran. */
  const move = (from: number, to: number): void => {
    names = [...moveItem(names.slice(0, count), from, to), ...names.slice(count)];
    draw();
  };

  /**
   * « Commencer » : lance la partie dans l'ordre affiché, ou, avec la case
   * « Ordre aléatoire » (et au moins 2 joueurs), après le tirage animé, montré
   * en même temps sur l'écran relié ({@link publishDraw}). Si
   * l'écran est quitté pendant le tirage, aucune partie n'est lancée. Le jeu
   * lancé est celui choisi dans le sélecteur « Jeu ». L'écran est inerte dès le
   * départ : un second toucher ne lance pas un second tirage.
   */
  const begin = async (screen: HTMLElement): Promise<void> => {
    const players = names.slice(0, count);
    if (startProblem(players, gameKind, numbers, x01) !== null) return;
    screen.setAttribute('inert', '');
    if (!randomOrder || count < 2) {
      await launch(players);
      return;
    }
    const order = drawOrder(count);
    const labels = normalizeNames(players);
    publishDraw({ players: labels, order, phase: 'shuffle' });
    // Le panneau va dans `root`, hors de l'écran inerte, pour rester touchable.
    const shown = await drawPlayers(root, labels, order, () => publishDraw({ players: labels, order, phase: 'reveal' }));
    if (shown) await launch(order.map((i) => players[i]));
  };

  /**
   * Lance la partie du jeu choisi avec `players` dans cet ordre. À n'appeler
   * qu'une fois les réglages validés ({@link startProblem}) : le départ X01
   * est alors forcément défini.
   *
   * Au Killer, les numéros sont d'abord tirés et annoncés ; rien n'est lancé si
   * l'écran est quitté pendant l'annonce.
   */
  const launch = async (players: string[]): Promise<void> => {
    if (gameKind === 'killer') {
      // Dans `root`, comme l'annonce de l'ordre : hors de l'écran inerte.
      const startLives = startValues('killer', killer.lives, players, handicaps.killer);
      const settings = startLives ? { ...killer, startLives } : killer;
      const drawn = await announceNumbers(root, normalizeNames(players), settings);
      if (drawn !== null) startKillerGame(players, drawn, settings);
      return;
    }
    if (gameKind === 'x01') {
      const { doubleIn, doubleOut } = x01;
      const startScore = startFromPreferences(x01);
      if (startScore === null) return;
      const starts = startValues('x01', startScore, players, handicaps.x01);
      startX01Game(players, { start: startScore, doubleIn, doubleOut, ...(starts && { starts }) });
      return;
    }
    if (gameKind === 'clock') {
      const starts = startValues('clock', 1, players, handicaps.clock);
      startClockGame(players, { ...clock, ...(starts && { starts }) });
      return;
    }
    const closes = startValues('cricket', USUAL_CLOSE, players, handicaps.cricket);
    startGame(players, numbersForStart(numbers), variantForStart(variant, count), closes);
  };

  /**
   * Demande confirmation avant de retirer `name` des joueurs récents. Les
   * champs déjà remplis (même avec ce nom) et la partie sauvegardée ne sont
   * pas touchés.
   */
  const confirmForget = (name: string): void => {
    const close = openDialog({
      title: fr.forgetPlayerTitle(name),
      actions: [
        { label: fr.keepPlayer, kind: 'primary', id: 'keep-player', onSelect: () => close() },
        {
          label: fr.forgetPlayer,
          kind: 'danger',
          id: 'forget-player',
          onSelect: () => {
            close();
            forgetPlayer(name);
            recent = loadRecentPlayers();
            draw();
          },
        },
      ],
    });
  };

  /** Mémorise le réglage « Numéros » modifié puis redessine l'écran. */
  const changeNumbers = (next: NumbersSettings): void => {
    numbers = next;
    saveNumbersSettings(numbers);
    draw();
  };

  /**
   * Bloc « Jeu » : sélecteur 301 / 501, Cricket, Killer ou Horloge, mémorisé à chaque
   * changement. Les joueurs saisis ne bougent pas ; leur nombre augmente s'il
   * ne suffit pas au jeu choisi ({@link minPlayers}).
   */
  const gameKindBlock = (): HTMLFieldSetElement => {
    const group = document.createElement('fieldset');
    group.className = 'game-kind';
    const legend = document.createElement('legend');
    legend.textContent = fr.gameKind;
    const options = document.createElement('div');
    options.className = 'game-kind-options';
    for (const kind of Object.keys(GAME_KIND_LABELS) as GameKind[]) {
      const el = button(GAME_KIND_LABELS[kind], 'button game-kind-option');
      el.dataset.kind = kind;
      el.setAttribute('aria-pressed', String(kind === gameKind));
      el.addEventListener('click', () => {
        gameKind = kind;
        count = Math.max(count, minPlayers(kind));
        saveGameKind(gameKind);
        draw();
      });
      options.append(el);
    }
    options.append(rulesButton(currentRules));
    group.append(legend, options);
    return group;
  };

  /** Jeu choisi et ses réglages, pour ses règles ; 501 si le départ libre n'est pas valable. */
  const currentRules = (): RulesGame => {
    if (gameKind === 'killer') return { game: 'killer', settings: killer };
    if (gameKind === 'clock') return { game: 'clock', settings: clock };
    if (gameKind === 'cricket') return { game: 'cricket', variant: variantForStart(variant, count), solo: count === 1, handicap: handicapText() !== '' };
    const { doubleIn, doubleOut } = x01;
    return { game: 'x01', settings: { start: startFromPreferences(x01) ?? 501, doubleIn, doubleOut } };
  };

  /** Mémorise les réglages X01 modifiés puis redessine l'écran. */
  const changeX01 = (next: X01Preferences): void => {
    x01 = next;
    saveX01Preferences(x01);
    draw();
  };

  /** Case à cocher d'un réglage du jeu (entrée ou sortie double au 301, réglages de l'horloge). */
  const optionCheckbox = (
    className: string,
    label: string,
    checked: boolean,
    onChange: (checked: boolean) => void,
  ): HTMLLabelElement => {
    const el = document.createElement('label');
    el.className = 'checkbox';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = className;
    box.checked = checked;
    box.addEventListener('change', () => onChange(box.checked));
    el.append(box, label);
    return el;
  };

  /**
   * Réglages 301 / 501, à la place des blocs « Variante » et « Numéros » :
   * « Départ » (301 / 501 / 701 / Autre, avec le champ du départ libre en
   * « Autre »), cases « Entrée double » et « Sortie double » côte à côte. Chaque
   * changement est mémorisé. Le mode de saisie se choisit sur l'écran de
   * partie.
   */
  const x01Block = (): HTMLElement[] => {
    const startGroup = document.createElement('fieldset');
    startGroup.className = 'x01-start';
    const startLegend = document.createElement('legend');
    startLegend.textContent = fr.x01Start;
    const presets = document.createElement('div');
    presets.className = 'x01-presets';
    for (const preset of X01_PRESETS) {
      const el = button(preset === 'custom' ? fr.x01Custom : String(preset), 'button x01-preset');
      el.dataset.preset = String(preset);
      el.setAttribute('aria-pressed', String(preset === x01.preset));
      el.addEventListener('click', () => changeX01({ ...x01, preset }));
      presets.append(el);
    }
    startGroup.append(startLegend, presets);
    if (x01.preset === 'custom') {
      const custom = document.createElement('input');
      custom.className = 'x01-custom';
      custom.type = 'text';
      custom.inputMode = 'numeric';
      custom.value = x01.custom;
      custom.setAttribute('aria-label', fr.x01Start);
      // Pas de redessin pendant la frappe, pour garder le focus (comme les noms).
      custom.addEventListener('input', () => {
        x01 = { ...x01, custom: custom.value };
        saveX01Preferences(x01);
        updateValidity();
      });
      startGroup.append(custom);
    }

    const doubleIn = optionCheckbox('double-in', fr.doubleIn, x01.doubleIn, (checked) =>
      changeX01({ ...x01, doubleIn: checked }),
    );
    const doubleOut = optionCheckbox('double-out', fr.doubleOut, x01.doubleOut, (checked) =>
      changeX01({ ...x01, doubleOut: checked }),
    );

    // Entrée et sortie double côte à côte, sur une ligne (décision PO).
    const doubles = document.createElement('div');
    doubles.className = 'x01-doubles';
    doubles.append(doubleIn, doubleOut);

    return [startGroup, doubles, ...handicapBlock()];
  };

  /**
   * Bouton « Handicap », avec le résumé des écarts, qui ouvre la fenêtre de
   * réglage ({@link openHandicap}) ; rien en solo. Bloqué tant que les noms ou
   * le départ ne sont pas valables : les handicaps suivent les noms.
   */
  const handicapBlock = (): HTMLElement[] => {
    if (count < 2) return [];
    const el = button('', 'button handicap');
    const text = document.createElement('span');
    const summary = document.createElement('small');
    text.append(fr.handicap, summary);
    const arrow = document.createElement('span');
    arrow.textContent = '›';
    arrow.setAttribute('aria-hidden', 'true');
    el.append(text, arrow);
    el.addEventListener('click', () => {
      const base = commonStart();
      const game = gameKind;
      if (base === null) return;
      openHandicap(game, base, names.slice(0, count), handicaps[game], (gaps) => {
        handicaps = { ...handicaps, [game]: gaps };
        saveHandicaps(handicaps);
        updateValidity();
      });
    });
    handicapButton = { el, summary };
    return [el];
  };

  /** Réglages du Tour de l'horloge : deux cases, mémorisées à chaque changement. L'écran de jeu est chargé d'avance. */
  const clockBlock = (): HTMLElement[] => {
    loadClock().catch(() => {});
    const option = (name: 'fast' | 'bull', label: string): HTMLElement =>
      optionCheckbox(`clock-${name}`, label, clock[name], (checked) => {
        clock = { ...clock, [name]: checked };
        saveClockSettings(clock);
        draw();
      });
    return [option('fast', fr.clockFast), option('bull', fr.clockBull), ...handicapBlock()];
  };

  /** Mémorise les réglages du Killer modifiés puis redessine l'écran. */
  const changeKiller = (next: KillerSettings): void => {
    killer = next;
    saveKillerSettings(killer);
    draw();
  };

  /** Réglage du Killer : un titre et des boutons côte à côte, un seul enfoncé. */
  const killerGroup = (
    className: string,
    title: string,
    options: HTMLButtonElement[],
  ): HTMLFieldSetElement => {
    const group = document.createElement('fieldset');
    group.className = className;
    const legend = document.createElement('legend');
    legend.textContent = title;
    const row = document.createElement('div');
    row.className = 'killer-options';
    row.append(...options);
    group.append(legend, row);
    return group;
  };

  /** Bouton d'un réglage du Killer, qui applique `change` au toucher. */
  const killerOption = (label: string, change: Partial<KillerSettings>): HTMLButtonElement => {
    const next = { ...killer, ...change };
    const el = button(label, 'button killer-option');
    const selected = next.lives === killer.lives && next.doublesOnly === killer.doublesOnly;
    el.setAttribute('aria-pressed', String(selected));
    el.addEventListener('click', () => changeKiller(next));
    return el;
  };

  /**
   * Réglages du Killer, à la place des blocs « Variante » et « Numéros » (les
   * numéros sont toujours tirés au sort) : « Vies » et « Touches ».
   */
  const killerBlock = (): HTMLElement[] => {
    const lives = KILLER_LIVES.map((value) => {
      const el = killerOption(String(value), { lives: value });
      el.dataset.lives = String(value);
      return el;
    });
    const all = killerOption(fr.killerAllHits, { doublesOnly: false });
    all.dataset.hits = 'all';
    const doubles = killerOption(fr.killerDoublesOnly, { doublesOnly: true });
    doubles.dataset.hits = 'doubles';
    return [
      killerGroup('killer-lives', fr.killerLives, lives),
      killerGroup('killer-hits', fr.killerHits, [all, doubles]),
      ...handicapBlock(),
    ];
  };

  /**
   * Bloc « Variante » : sélecteur Standard / Cut Throat, mémorisé à chaque
   * changement. Avec un seul joueur, c'est la variante effective
   * ({@link variantForStart}) qui est affichée et « Cut Throat » est désactivé.
   */
  const variantBlock = (): HTMLFieldSetElement => {
    const group = document.createElement('fieldset');
    group.className = 'variant';
    const legend = document.createElement('legend');
    legend.textContent = fr.variant;
    const options = document.createElement('div');
    options.className = 'variant-options';
    const shown = variantForStart(variant, count);
    for (const option of Object.keys(VARIANT_LABELS) as Variant[]) {
      const el = button(VARIANT_LABELS[option], 'button variant-option');
      el.dataset.variant = option;
      el.setAttribute('aria-pressed', String(option === shown));
      el.disabled = variantForStart(option, count) !== option;
      el.addEventListener('click', () => {
        variant = option;
        saveVariant(variant);
        draw();
      });
      options.append(el);
    }
    group.append(legend, options);
    return group;
  };

  /**
   * Bloc « Numéros » : sélecteur Classique / Au choix / Aléatoire, puis les
   * 21 puces (1 à 20 et B) avec le compteur et l'aperçu des cases cochées sur
   * une cible en « Au choix », ou la case « Inclure le Bull » en « Aléatoire ».
   */
  const numbersBlock = (): HTMLFieldSetElement => {
    const group = document.createElement('fieldset');
    group.className = 'numbers';
    const legend = document.createElement('legend');
    legend.textContent = fr.numbers;
    const modes = document.createElement('div');
    modes.className = 'numbers-modes';
    for (const mode of Object.keys(NUMBERS_MODE_LABELS) as NumbersMode[]) {
      const option = button(NUMBERS_MODE_LABELS[mode], 'button numbers-mode');
      option.dataset.mode = mode;
      option.setAttribute('aria-pressed', String(mode === numbers.mode));
      option.addEventListener('click', () => changeNumbers({ ...numbers, mode }));
      modes.append(option);
    }
    group.append(legend, modes);

    if (numbers.mode === 'custom') {
      const selected = new Set<Target>(numbers.custom);
      const full = selected.size >= TARGET_COUNT;
      const chips = document.createElement('div');
      chips.className = 'target-chips';
      for (const target of ALL_TARGETS) {
        const on = selected.has(target);
        const chip = button(target === BULL ? fr.bull : String(target), 'target-chip');
        chip.dataset.target = String(target);
        chip.setAttribute('aria-pressed', String(on));
        chip.disabled = full && !on;
        chip.addEventListener('click', () => {
          const custom = on
            ? numbers.custom.filter((t) => t !== target)
            : sortTargets([...numbers.custom, target]);
          changeNumbers({ ...numbers, custom });
        });
        chips.append(chip);
      }
      const counter = document.createElement('p');
      counter.className = 'hint numbers-count';
      counter.textContent = fr.numbersCount(selected.size);
      group.append(chips, counter, boardPreview(numbers.custom));
    } else if (numbers.mode === 'random') {
      const label = document.createElement('label');
      label.className = 'checkbox';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.className = 'include-bull';
      box.checked = numbers.includeBull;
      box.addEventListener('change', () => changeNumbers({ ...numbers, includeBull: box.checked }));
      label.append(box, fr.includeBull);
      group.append(label);
    }
    return group;
  };

  const draw = (): void => {
    inputs = [];
    chipButtons = [];
    handicapButton = null;
    const screen = document.createElement('section');
    screen.className = 'screen setup';

    const header = document.createElement('header');
    header.className = 'setup-header';
    const back = button(fr.back, 'button back');
    back.addEventListener('click', () => navigate('home'));
    const title = document.createElement('h1');
    title.textContent = fr.setupTitle;
    header.append(back, title);
    screen.append(header, gameKindBlock());

    const countGroup = document.createElement('fieldset');
    countGroup.className = 'player-count';
    const legend = document.createElement('legend');
    legend.textContent = fr.playerCount;
    countGroup.append(legend);
    for (let n = 1; n <= MAX_PLAYERS; n++) {
      const option = button(String(n), 'button count-option');
      option.dataset.count = String(n);
      option.setAttribute('aria-pressed', String(n === count));
      option.disabled = n < minPlayers(gameKind);
      option.addEventListener('click', () => {
        count = n;
        draw();
      });
      countGroup.append(option);
    }
    screen.append(countGroup);

    const list = document.createElement('ol');
    list.className = 'player-list';
    for (let i = 0; i < count; i++) {
      list.append(playerRow(i));
    }
    updateOrderControls(list);
    screen.append(list);

    const randomLabel = document.createElement('label');
    randomLabel.className = 'checkbox';
    const randomBox = document.createElement('input');
    randomBox.type = 'checkbox';
    randomBox.className = 'random-order';
    randomBox.checked = randomOrder;
    randomBox.disabled = count < 2;
    randomBox.addEventListener('change', () => {
      randomOrder = randomBox.checked;
      saveRandomOrder(randomOrder);
      updateOrderControls(list);
      showOnTv();
    });
    randomLabel.append(randomBox, fr.randomOrder);
    screen.append(randomLabel);

    if (recent.length > 0) {
      const title = document.createElement('h2');
      title.textContent = fr.recentPlayers;
      const chips = document.createElement('div');
      chips.className = 'chips';
      for (const name of recent) {
        const chip = button(name, 'recent-player');
        chip.dataset.name = name;
        const wasLongPress = onLongPress(chip, () => confirmForget(name));
        chip.addEventListener('click', (event) => {
          if (wasLongPress()) {
            event.preventDefault();
            return;
          }
          const empty = names.slice(0, count).findIndex((n) => n.trim() === '');
          if (empty === -1) return;
          names[empty] = name.slice(0, MAX_NAME_LENGTH);
          draw();
        });
        chips.append(chip);
        chipButtons.push(chip);
      }
      const hint = document.createElement('p');
      hint.className = 'hint';
      hint.textContent = fr.forgetPlayerHint;
      screen.append(title, chips, hint);
    }

    if (gameKind === 'x01') screen.append(...x01Block());
    else if (gameKind === 'killer') screen.append(...killerBlock());
    else if (gameKind === 'clock') screen.append(...clockBlock());
    else screen.append(variantBlock(), numbersBlock(), ...handicapBlock());

    const startButton = button(fr.start, 'button start-game');
    startButton.addEventListener('click', () => void begin(screen));
    const hint = document.createElement('p');
    hint.className = 'hint start-hint';
    start = startButton;
    startHint = hint;
    updateValidity();
    screen.append(startButton, hint);
    if (isNoelOn()) screen.append(snowEdge());

    root.replaceChildren(screen);
  };

  /** Ligne d'un joueur : poignée de glisser-déposer, champ du nom, boutons ↑/↓. */
  const playerRow = (i: number): HTMLLIElement => {
    const row = document.createElement('li');
    row.className = 'player-row';

    const handle = document.createElement('span');
    handle.className = 'drag-handle';
    handle.textContent = '≡';
    handle.setAttribute('aria-hidden', 'true');
    handle.addEventListener('pointerdown', (event) => startDrag(event, row, i));

    const input = document.createElement('input');
    inputs.push(input);
    input.className = 'player-name';
    input.type = 'text';
    input.maxLength = MAX_NAME_LENGTH;
    input.value = names[i];
    input.placeholder = `J${i + 1}`;
    input.setAttribute('aria-label', `${fr.playerName} ${i + 1}`);
    input.addEventListener('input', () => {
      names[i] = input.value;
      updateValidity();
    });

    const up = button('↑', 'button move');
    up.dataset.move = 'up';
    up.dataset.index = String(i);
    up.setAttribute('aria-label', fr.moveUp);
    up.disabled = i === 0;
    up.addEventListener('click', () => move(i, i - 1));

    const down = button('↓', 'button move');
    down.dataset.move = 'down';
    down.dataset.index = String(i);
    down.setAttribute('aria-label', fr.moveDown);
    down.disabled = i === count - 1;
    down.addEventListener('click', () => move(i, i + 1));

    row.append(handle, input, up, down);
    return row;
  };

  /**
   * Glisser-déposer d'une ligne (Pointer Events). Pendant le geste, ce sont
   * les lignes voisines qui sont déplacées autour de la ligne saisie : celle-ci
   * reste dans le DOM et garde la capture du pointeur. L'ordre est appliqué
   * au relâchement.
   */
  const startDrag = (event: PointerEvent, row: HTMLLIElement, from: number): void => {
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    row.classList.add('dragging');
    vibrate(TAP_VIBRATION_MS);
    let to = from;

    const onMove = (e: PointerEvent): void => {
      const before = to;
      let prev = row.previousElementSibling;
      while (prev && e.clientY < middle(prev)) {
        row.after(prev);
        to--;
        prev = row.previousElementSibling;
      }
      let next = row.nextElementSibling;
      while (next && e.clientY > middle(next)) {
        row.before(next);
        to++;
        next = row.nextElementSibling;
      }
      if (to !== before) vibrate(TAP_VIBRATION_MS);
    };
    const stop = (): void => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onCancel);
    };
    const onUp = (): void => {
      stop();
      move(from, to);
    };
    // Geste interrompu par le système : on revient à l'ordre d'avant.
    const onCancel = (): void => {
      stop();
      draw();
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onCancel);
  };

  draw();
  onBack(() => navigate('home'));
}

/**
 * Détecte un appui long (Pointer Events) sur `el` : `onLong` est appelée
 * après {@link LONG_PRESS_MS} ms d'appui sans relâcher, sans quitter l'élément
 * et sans bouger de plus de {@link LONG_PRESS_TOLERANCE} px. Le menu
 * contextuel natif de l'appui long est bloqué.
 *
 * Renvoie une fonction à appeler au début du gestionnaire `click` : elle
 * indique si ce clic termine un appui long (il doit alors être ignoré) et
 * consomme l'information. Elle est aussi remise à zéro à chaque nouvel appui,
 * au cas où le navigateur n'émettrait pas de clic après un appui long.
 */
function onLongPress(el: HTMLElement, onLong: () => void): () => boolean {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let startX = 0;
  let startY = 0;
  let fired = false;

  const cancel = (): void => {
    clearTimeout(timer);
    timer = undefined;
  };
  el.addEventListener('pointerdown', (event) => {
    cancel();
    fired = false;
    startX = event.clientX;
    startY = event.clientY;
    timer = setTimeout(() => {
      timer = undefined;
      // L'écran a pu être remplacé pendant l'appui : aucun pointerleave n'est
      // alors émis, on n'ouvre pas de confirmation sur un autre écran.
      if (!el.isConnected) return;
      fired = true;
      vibrate();
      onLong();
    }, LONG_PRESS_MS);
  });
  el.addEventListener('pointermove', (event) => {
    if (timer === undefined) return;
    const distance = Math.hypot(event.clientX - startX, event.clientY - startY);
    if (distance > LONG_PRESS_TOLERANCE) cancel();
  });
  el.addEventListener('pointerup', cancel);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('pointerleave', cancel);
  el.addEventListener('contextmenu', (event) => event.preventDefault());

  return () => {
    const wasLong = fired;
    fired = false;
    return wasLong;
  };
}

function middle(el: Element): number {
  const rect = el.getBoundingClientRect();
  return rect.top + rect.height / 2;
}

function button(label: string, className: string): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = className;
  el.textContent = label;
  return el;
}
