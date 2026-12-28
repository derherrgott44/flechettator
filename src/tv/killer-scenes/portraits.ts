import { fitText } from '../../ui/fit';
import { DECOR_LEFT, DECOR_TOP, paintedCanvas, windowArea } from './brawl';
import { child, drawing, el, flash, mix, random, strokeLine, type Area, type SceneStage } from './stage';

/** Couleurs d'un rival : tenue, peau, cheveux et sourcils, chacun avec son ombre et son reflet. */
interface Hero {
  robe: string;
  robeShade: string;
  robeLight: string;
  skin: string;
  skinShade: string;
  skinLight: string;
  hair: string;
  hairShade: string;
  hairLight: string;
  brow: string;
  eye: string;
  /** Longue chevelure ; sinon cheveux en bataille et bandeau à la couleur du joueur. */
  longHair: boolean;
}

/** Rival de gauche, brun en kimono blanc, puis de droite, blond en kimono rouge. */
const HEROES: readonly Hero[] = [
  {
    robe: '#f4efe3',
    robeShade: '#b9b2a8',
    robeLight: '#fff',
    skin: '#e6a878',
    skinShade: '#b06f4c',
    skinLight: '#ffd2a4',
    hair: '#33201b',
    hairShade: '#1a0f0e',
    hairLight: '#6b4635',
    brow: '#1a0f0e',
    eye: '#6b3f22',
    longHair: false,
  },
  {
    robe: '#d3202c',
    robeShade: '#86101f',
    robeLight: '#ff5a55',
    skin: '#f2bd92',
    skinShade: '#c17f58',
    skinLight: '#ffe0bf',
    hair: '#f6c42f',
    hairShade: '#c4851a',
    hairLight: '#fff0a0',
    brow: '#b07a18',
    eye: '#2a72c8',
    longHair: true,
  },
];

const LINE = '#1a0f1c';
/** Trait des portraits (px). */
const LINE_WIDTH = 6;

/** Durée des portraits à l'écran, puis de leur sortie (ms). */
const EXIT_MS = 1440;
const LEAVE_MS = 260;
/** L'éclair qui les sépare tombe à cet instant (ms). */
const BOLT_MS = 400;
/** Côté d'un gros pixel du fond (px). */
const PIXEL = 6;
/** Nom d'un rival : au plus large, il s'arrête avant l'éclair (px). */
const NAME_WIDTH = 284;
const NAME_SIZE = 60;

/** Forme peinte en `color` ; `outline` : épaisseur du contour, par rapport au trait habituel. */
const fill = (d: string, color: string, outline = 0): string =>
  `<path d="${d}" fill="${color}"` +
  (outline ? ` stroke="${LINE}" stroke-width="${LINE_WIDTH * outline}" stroke-linejoin="round"/>` : '/>');
/** Trait d'épaisseur `width`, par rapport au trait habituel. */
const line = (d: string, width = 1, color = LINE): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${LINE_WIDTH * width}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** Contour du visage, de trois quarts. */
const FACE =
  'M84 118C78 160 80 200 90 228C94 252 104 270 122 286C142 304 164 322 186 324C202 324 211 316 215 302C221 284 229 264 234 242C239 224 237 208 231 197C229 186 234 172 235 156C236 130 231 104 222 84L100 84Z';

/** Peau et kimono, sans ce que le bandeau du nom cache en bas. */
const bust = (hero: Hero): string =>
  fill('M-120 640C-124 500-90 420-20 388C20 372 60 366 84 344L204 344C230 364 280 372 318 400C356 428 366 520 366 640Z', hero.skin, 1.2) +
  fill('M84 344L204 344L216 366L176 520L70 372Z', hero.skin) +
  fill('M92 346C104 392 134 440 172 486L176 520L64 374Z', hero.skinShade) +
  line('M112 384C128 398 142 402 152 400M206 374C196 390 186 398 176 400M158 420L168 470', 0.6, hero.skinShade) +
  fill('M-106 640C-112 540-94 446-34 400C10 376 50 372 78 346C96 420 150 500 190 560L200 640Z', hero.robe, 1.3) +
  fill('M-106 640C-112 540-94 446-34 400C-6 386 14 380 34 374C0 430-14 520-10 640Z', hero.robeShade) +
  fill('M214 348C250 368 290 376 318 402C350 430 356 520 356 640L190 640L170 520C196 460 210 400 214 348Z', hero.robe, 1.3) +
  fill('M180 540C206 480 224 420 232 366L254 372C246 450 226 540 210 640L190 640Z', hero.robeShade) +
  fill('M62 356L84 340C100 420 150 500 204 566L204 612C130 540 76 450 62 356Z', hero.robeLight, 1.1) +
  fill('M202 346L224 352C216 430 194 500 168 540L152 516C184 460 200 400 202 346Z', hero.robeLight, 1.1);

/** Ce qui flotte derrière la tête : longue chevelure, ou pans du bandeau. */
const streamers = (hero: Hero, color: string): string =>
  hero.longHair
    ? fill('M130 24C60 26 22 78 14 146C6 206-14 244-46 270L-4 268C-10 304-30 330-58 346L4 334C6 356-2 380-16 398L42 362L56 392L100 300L110 120Z', hero.hair, 1.3) +
      fill('M60 110C48 190 36 250 6 310L40 296L36 346L84 286L88 180Z', hero.hairShade) +
      line('M36 130C28 190 14 234-14 262M62 250C54 290 44 312 26 330', 0.8, hero.hairLight)
    : fill('M78 128C40 120 0 132-44 112C-84 96-112 104-140 92C-126 116-96 126-72 134C-104 140-128 138-150 150C-108 162-60 152-20 152C20 152 50 156 80 152Z', color, 1.2) +
      fill('M78 144C40 148-10 148-60 146C-20 152 30 156 80 152Z', '#0004');

/** Visage, puis cheveux de devant. */
const head = (hero: Hero, color: string): string =>
  fill('M96 60C60 80 56 130 62 176L84 236L104 200Z', hero.hairShade, 1) +
  fill('M96 236C100 280 96 320 80 352L206 356C196 340 190 326 190 316Z', hero.skinShade) +
  line('M96 236C100 280 96 320 80 352M206 356C196 340 190 326 190 316') +
  fill('M86 164C70 150 58 162 62 184C66 206 78 222 94 222Z', hero.skin, 1) +
  line('M82 176C72 172 70 186 80 200', 0.6, hero.skinShade) +
  fill(FACE, hero.skin, 1.3) +
  fill('M84 118C78 160 80 200 90 228C94 252 104 270 122 286C142 304 164 322 186 324C176 312 160 300 148 284C128 268 118 246 118 222C104 200 104 160 112 120Z', hero.skinShade) +
  fill('M112 140C140 128 200 126 234 134L235 156C200 146 150 150 116 166Z', hero.skinShade) +
  fill('M198 214C206 220 214 226 216 232C213 241 203 243 192 240C186 236 188 224 198 214Z', hero.skinShade) +
  fill('M205 190C210 206 217 218 219 226C214 222 206 212 202 196Z', hero.skinLight) +
  fill('M150 218C166 210 178 212 184 218C176 230 160 236 146 234Z', hero.skinLight) +
  line('M201 184C204 204 215 220 217 231C214 240 204 243 193 240', 0.75) +
  fill('M110 186C126 176 148 178 166 196C156 206 130 207 114 197Z', '#fff') +
  fill('M192 196C200 182 214 177 228 184L226 196C216 203 202 203 192 196Z', '#fff') +
  `<ellipse cx="146" cy="191" rx="10" ry="11" fill="${hero.eye}"/><ellipse cx="147" cy="191" rx="5" ry="6" fill="#0c0608"/><circle cx="151" cy="186" r="3" fill="#fff"/><ellipse cx="211" cy="191" rx="8" ry="10" fill="${hero.eye}"/><ellipse cx="212" cy="191" rx="4" ry="5.5" fill="#0c0608"/><circle cx="215" cy="186" r="2.6" fill="#fff"/>` +
  fill('M104 186C122 166 150 170 170 197C152 184 126 180 104 186Z', LINE) +
  fill('M188 197C196 178 214 170 231 180C216 180 202 184 188 197Z', LINE) +
  line('M118 202C134 211 152 210 162 203M198 203C208 207 218 205 225 199', 0.5, hero.skinShade) +
  fill('M96 166C120 144 152 154 178 184L170 189C148 172 122 166 100 176Z', hero.brow, 0.5) +
  fill('M186 184C196 160 216 150 236 156L235 168C218 164 202 172 191 189Z', hero.brow, 0.5) +
  line('M181 176L183 190', 0.6, hero.skinShade) +
  fill('M160 268C178 261 200 261 212 266C212 279 200 288 184 287C170 286 162 280 160 268Z', '#fff', 0.8) +
  line('M162 275C180 278 198 277 211 272M174 266L175 285M186 264L187 287M199 264L199 284', 0.4, '#8a7f86') +
  line('M172 299C182 303 192 302 199 297', 0.6, hero.skinShade) +
  line('M126 232C130 248 138 260 150 268M228 238C224 250 220 258 218 262', 0.6, hero.skinShade) +
  (hero.longHair ? longFringe(hero) : tousledHair(hero, color));

const longFringe = (hero: Hero): string =>
  fill('M60 178C44 92 84 20 158 16C206 12 254 44 256 104C258 130 250 148 240 164C242 146 240 130 234 118C232 134 226 146 216 154C218 138 216 124 210 112C202 132 188 148 168 158C174 144 176 132 174 120C154 146 130 158 106 164C112 152 116 144 116 134C100 160 94 186 94 220L80 244C66 222 62 200 60 178Z', hero.hair, 1.3) +
  fill('M66 176C64 120 86 70 130 50C100 86 92 120 94 160L84 226C74 210 68 196 66 176Z', hero.hairShade) +
  fill('M176 118C156 144 134 156 110 162C134 142 150 118 156 92C166 100 172 108 176 118ZM236 116C234 130 228 142 219 150C222 128 218 108 208 88C222 94 232 104 236 116Z', hero.hairShade) +
  line('M112 88C122 60 144 42 172 38M136 104C142 78 160 60 184 54M208 60C224 68 234 80 238 94', 1, hero.hairLight);

/** Cheveux en bataille, retenus par le bandeau. */
const tousledHair = (hero: Hero, color: string): string =>
  fill('M66 150L46 134L62 124L30 100L60 92L38 56L78 62L72 20L110 44L124 0L150 38L182 4L192 44L230 24L226 64L262 68L242 98L256 118L236 122L74 136Z', hero.hair, 1.3) +
  fill('M66 150L46 134L62 124L30 100L60 92L38 56L78 62C84 90 92 108 110 120L76 136Z', hero.hairShade) +
  line('M112 82L108 58M146 72L150 48M186 72L190 54M222 84L236 78', 1.1, hero.hairLight) +
  fill('M74 150L92 146L100 208L90 232L80 206Z', hero.hair, 0.8) +
  fill('M72 126C118 100 190 94 238 110L239 140C190 126 118 132 76 158Z', color, 1.2) +
  fill('M72 126C90 116 110 110 128 106L126 136C106 140 90 148 76 158Z', '#0004') +
  line('M150 108C176 105 204 106 226 112', 0.8, '#fff9') +
  fill('M112 138L120 166L134 134ZM150 131L164 158L172 130Z', hero.hair, 0.7);

/** Partie de l'écran d'un portrait, coupée en biais au milieu : place du bloc (px) et découpe. */
const HALVES = {
  left: { left: DECOR_LEFT, center: 264, shape: '0 0,821px 0,612px 100%,0 100%' },
  right: { left: 378, center: 696, shape: '210px 0,100% 0,100% 100%,1px 100%' },
};
const HALF_WIDTH = 822;
const HALF_HEIGHT = 840;

const clampTo = (max: number, value: number): number => Math.max(0, Math.min(max, Math.round(value)));

function fillRun(ctx: CanvasRenderingContext2D, from: number, to: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(from, y, to - from, 1);
}

/**
 * Fond en gros pixels d'un portrait : cercles à la couleur du joueur, de plus en
 * plus sombres et tramés autour de (`centerX`, 228), et traits de vitesse.
 */
function backdrop(color: string, left: number, centerX: number, visible: Area): HTMLCanvasElement {
  const [columns, rows] = [HALF_WIDTH / PIXEL, HALF_HEIGHT / PIXEL];
  // Centre, en pixels du dessin.
  const [cx, cy] = [(centerX - left) / PIXEL, (228 - DECOR_TOP) / PIXEL];
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const shades = Array.from({ length: 8 }, (_, level) => {
    const night = Math.min(0.92, level / 7);
    return `rgb(${rgb.map((v, i) => Math.round(mix(v, [26, 17, 69][i], night)))})`;
  });
  const canvas = paintedCanvas(columns, rows, (ctx) => {
    // Seulement ce que montre la fenêtre : sur une télé, moins de la moitié.
    const [firstX, lastX] = [visible.left, visible.left + visible.width].map((x) => clampTo(columns, (x - left) / PIXEL));
    const [firstY, lastY] = [visible.top, visible.top + visible.height].map((y) => clampTo(rows, (y - DECOR_TOP) / PIXEL));
    for (let y = firstY; y < lastY; y++) {
      // Deux trames croisées, chacune par segments d'une seule teinte : la seconde un pixel sur deux.
      let start = firstX;
      let previous = -1;
      const dots: [x: number, level: number][] = [];
      for (let x = firstX; x < lastX; x++) {
        const distance = (Math.hypot(x - cx, (y - cy) * 1.15) / 92) * 7;
        const level = Math.max(0, Math.min(7, Math.floor(distance - 0.28)));
        const dithered = Math.min(7, Math.floor(distance + 0.28));
        if ((x + y) % 2 && dithered !== level) dots.push([x, dithered]);
        if (level === previous) continue;
        if (x > start) fillRun(ctx, start, x, y, shades[previous]);
        [start, previous] = [x, level];
      }
      fillRun(ctx, start, lastX, y, shades[previous]);
      for (const [x, level] of dots) fillRun(ctx, x, x + 1, y, shades[level]);
    }
    for (let i = 0; i < 34; i++) {
      const angle = i * 0.1848;
      const start = 42 + ((i * 17) % 26);
      ctx.fillStyle = i % 3 ? '#ffffff40' : '#ffffff80';
      for (let d = start; d < start + 16 + ((i * 7) % 18); d++) {
        ctx.fillRect(Math.round(cx + Math.cos(angle) * d), Math.round(cy + Math.sin(angle) * d), i % 3 ? 1 : 2, 1);
      }
    }
  });
  canvas.style.cssText = `position:absolute;left:0;top:0;width:${HALF_WIDTH}px;height:${HALF_HEIGHT}px;image-rendering:pixelated`;
  return canvas;
}

/** Portrait d'un rival, tourné vers l'autre, au-dessus de son numéro et de son nom ; il entre et sort par son côté. */
function portrait(stage: SceneStage, player: number, isLeft: boolean): HTMLElement {
  const { name, number, color } = stage.who(player);
  const side = isLeft ? 'left' : 'right';
  const away = isLeft ? -1 : 1;
  const hero = HEROES[isLeft ? 0 : 1];
  const half = HALVES[side];
  const box = el(
    stage,
    `left:${half.left}px;top:${DECOR_TOP}px;width:${HALF_WIDTH}px;height:${HALF_HEIGHT}px;clip-path:polygon(${half.shape})`,
    backdrop(color, half.left, half.center, windowArea(stage)),
  );
  // Repère de l'écran, dans ce bloc qui en déborde.
  const screen = child(box, `left:${-half.left}px;top:${-DECOR_TOP}px;width:960px;height:540px`);

  // Trois dessins superposés : seuls des déplacements sont animés, aucun n'est redessiné.
  const mover = child(screen, 'left:0;top:0');
  const figure = child(mover, isLeft ? 'left:112px;top:24px' : 'left:848px;top:24px;transform:scaleX(-1)');
  const [body, hair, face] = [bust(hero), streamers(hero, color), head(hero, color)].map((markup) => {
    const layer = drawing('0 0 270 400', 270, 400, markup);
    layer.style.position = 'absolute';
    return layer;
  });
  figure.append(body, hair, face);
  stage.animate(
    mover,
    [{ transform: `translateX(${away * 28}px)` }, { transform: `translateX(${-away * 14}px)` }],
    1700,
    { easing: 'linear' },
  );
  // Tenue par le côté de la tête.
  hair.style.transformOrigin = hero.longHair ? '130px 211px' : '80px 124px';
  stage.animate(
    hair,
    [{ transform: 'rotate(-4deg) skewY(-3deg)' }, { transform: 'rotate(5deg) skewY(4deg)' }],
    230,
    { iterations: 8, direction: 'alternate', easing: 'ease-in-out' },
  );

  child(screen, `left:${DECOR_LEFT}px;top:446px;width:1440px;height:244px;background:#120c1c;border-top:6px solid #fff`);
  child(
    screen,
    `${side}:0;top:446px;width:94px;height:94px;box-sizing:border-box;background:${color};border:6px solid #fff;` +
      `text-align:center;font-weight:900;font-size:${number > 9 ? 56 : 66}px;line-height:82px;color:#15161a`,
    String(number),
  );
  const label = child(
    screen,
    `${side}:116px;top:464px;width:${NAME_WIDTH}px;text-align:${side};font-weight:900;line-height:60px;white-space:nowrap`,
    name,
  );
  fitText(label, NAME_SIZE, 14);

  const enter = [{ transform: `translateX(${away * 620}px)` }, { transform: 'none' }];
  stage.animate(box, enter, 300, { delay: isLeft ? 0 : 140, easing: 'cubic-bezier(.2,.9,.3,1)' });
  stage.at(EXIT_MS, () => {
    const leave = [{ transform: 'none' }, { transform: `translateX(${away * 680}px)` }];
    stage.animate(box, leave, LEAVE_MS, { easing: 'ease-in' }).onfinish = () => box.remove();
  });
  return box;
}

/** Éclair en gros pixels, le long de la séparation des portraits. */
function splitBolt(stage: SceneStage): HTMLElement {
  const box = el(stage, 'left:0;top:0;width:960px;height:540px;image-rendering:pixelated');
  /** Point de la séparation, toutes les 112 px de haut. */
  const cut = (i: number): [number, number] => [575 - i * 27, -122 + i * 112];
  stage.paint(
    (EXIT_MS - BOLT_MS) / 1000,
    (ctx) => {
      for (const [width, color] of [[18, '#ffb14a'], [8, '#fff']] as const) {
        const points: [number, number][] = [cut(0)];
        for (let i = 0; i < 7; i++) {
          const [[x, y], [nextX, nextY]] = [cut(i), cut(i + 1)];
          for (let j = 1; j < 6; j++) {
            points.push([mix(x, nextX, j / 6) + random(-13, 13), mix(y, nextY, j / 6) + random(-13, 13)]);
          }
          points.push([nextX, nextY]);
        }
        strokeLine(ctx, points, width, color);
      }
    },
    1 / 3,
    box,
    { left: 348, top: DECOR_TOP, width: 264, height: HALF_HEIGHT },
  );
  return box;
}

/**
 * Les deux rivaux face à face, le premier à gauche ; ils sortent à 1,4 s, sur ce
 * que `reveal` a posé dessous à `revealMs`.
 */
export function faceOff(stage: SceneStage, player: number, target: number, revealMs: number, reveal: () => void): void {
  const boxes = [portrait(stage, player, true), portrait(stage, target, false)];
  stage.at(BOLT_MS, () => {
    boxes.push(splitBolt(stage));
    flash(stage, 0.8, 180);
  });
  stage.at(revealMs, () => {
    for (const box of boxes) box.style.zIndex = '1';
    reveal();
  });
}
