import { fr } from '../../i18n/fr';
import { fitText } from '../../ui/fit';
import type { SceneInfo } from '../killer-show';
import { child, drawing, el, fade, flash, random, removeAfter, say, shake, star, svg, type SceneStage } from './stage';

const SCENE_MS = 4100;
/** Les regards quittent l'écran, puis « DUEL » claque. */
const EYES_OUT_MS = 2900;
const SHOT_MS = 3020;
/** Le décor s'efface, à temps pour rendre l'écran de partie. */
const END_MS = 3750;

/** Encre des ombres chinoises ; peau et cheveux des gros plans. */
const NIGHT = '#150a10';
const TOWN = '#26101a';
const LID = '#7d4325';
const BROW = '#1c0d08';
/** Peau du joueur de gauche, puis de celui de droite. */
const SKINS = ['#b8734a', '#c98a5c'];

/** Largeur des gros plans et des bandes noires, et ce qui en dépasse de chaque côté de l'écran (px). */
const WIDE = 1440;
const MARGIN = 240;
/** Largeur maximale du nom d'un cow-boy et de celui d'un regard (px). */
const COWBOY_NAME = 440;
const EYES_NAME = 700;

/** Rue déserte au couchant ; ciel, bâtiments et sol débordent de l'écran. */
const STREET =
  '<defs><linearGradient id="dusk" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="540"><stop stop-color="#5a1230"/>' +
  '<stop offset=".4" stop-color="#d8432a"/><stop offset=".72" stop-color="#ffae3d"/></linearGradient>' +
  '<radialGradient id="sun"><stop stop-color="#fffbe0"/><stop offset=".5" stop-color="#ffe27a"/>' +
  '<stop offset=".56" stop-color="#ffc64a66"/><stop offset="1" stop-color="#ffc64a00"/></radialGradient>' +
  '<linearGradient id="dust" gradientUnits="userSpaceOnUse" x1="0" y1="372" x2="0" y2="540"><stop stop-color="#c4632a"/>' +
  '<stop offset="1" stop-color="#3e160f"/></linearGradient></defs>' +
  '<rect x="-240" y="-150" width="1440" height="840" fill="url(#dusk)"/><circle cx="480" cy="300" r="240" fill="url(#sun)"/>' +
  '<path d="M-240 380V352H0L70 300L92 236H196L214 290L300 336H660L720 286L738 214H800L812 252H880L900 310L960 340H1200V380Z" fill="#8a2c28"/>' +
  '<path d="M-240 372H1200V690H-240Z" fill="url(#dust)"/>' +
  // Bâtiments, puis châteaux d'eau et fenêtres éclairées.
  `<path d="M-240 160H112V200H130V372H-240ZM-240 160V120H88V160ZM830 200H848V140H1200V372H830Z" fill="${TOWN}"/>` +
  `<path d="M130 236H214V252H204V372H194V252H140ZM746 252H830V268H816V372H806V268H746Z" fill="${TOWN}"/>` +
  '<path d="M18 226H52V270H18ZM70 226H104V270H70ZM872 176H906V216H872ZM918 176H950V216H918ZM872 262H906V306H872Z" fill="#ffc64a"/>' +
  `<text x="44" y="150" text-anchor="middle" font-weight="900" font-size="25" fill="#ffc64a">${fr.saloon}</text>` +
  // Cactus, puis ombres des deux tireurs.
  `<path d="M640 372V318Q640 308 648 308T656 318V372ZM626 346Q616 346 616 336V326H624V336H642V346ZM656 340H670V322H678V340Q678 350 668 350H656Z" fill="${TOWN}"/>` +
  '<path d="M400 372L120 540H260L446 372ZM560 372L840 540H700L514 372Z" fill="#fff" opacity=".07"/>';

/** Cow-boy en ombre chinoise, 248 × 416 : ruban du chapeau et foulard à la couleur du joueur. */
const cowboy = (color: string): string =>
  `<g stroke="#ff9d45" stroke-width="2.5" stroke-linejoin="round" fill="${NIGHT}">` +
  '<path d="M88 236L70 392L52 404V412H100L112 268L132 268L150 412H198V404L178 392L160 236Z"/>' +
  '<path d="M78 118Q62 190 44 330L92 318L104 236H146L160 318L206 330Q188 190 170 118Q124 98 78 118Z"/>' +
  '<path d="M80 120Q52 130 42 176L26 238Q22 252 34 256L44 252L66 196Z"/>' +
  '<path d="M168 120Q200 132 210 178L222 234Q226 250 214 254L202 250L184 196Z"/>' +
  '<path d="M96 98V62Q124 44 152 62V98Q124 118 96 98Z"/>' +
  '<path d="M34 60Q58 74 88 58Q92 14 108 12Q124 22 140 12Q156 14 160 58Q190 74 214 60Q190 88 124 86Q58 88 34 60Z"/></g>' +
  `<path d="M88 57Q124 68 160 57L161 47Q124 58 87 47Z" fill="${color}"/>` +
  `<path d="M90 100Q124 124 160 100L154 126L124 158L96 126Z" fill="${color}" stroke="${NIGHT}" stroke-width="3"/>` +
  '<path d="M80 238H168V254H80Z" fill="#6b3d1c"/><rect x="113" y="235" width="22" height="22" rx="3" fill="#ffd23f"/>' +
  '<path d="M36 262L52 244L60 262L54 300L40 298Z" fill="#6b3d1c" stroke="#ff9d45" stroke-width="2"/>' +
  '<path d="M34 252L44 240L58 252L52 262Z" fill="#c9ccd4"/>' +
  `<polygon points="${star(5, 21, 9)}" transform="translate(146 178) rotate(-18)" fill="#ffd23f"/>`;

/** Œil gauche d'un regard, autour de son centre ; la paupière (`.lid`) est animée. */
const eye = (color: string): string =>
  `<path d="M-128 4Q-20 -52 116 22Q-10 56 -128 4Z" fill="#f3e6d2" stroke="${BROW}" stroke-width="8"/>` +
  `<circle cx="8" cy="4" r="31" fill="${color}"/><circle cx="8" cy="4" r="15" fill="#0b0608"/><circle cx="17" cy="-6" r="6" fill="#fff"/>` +
  `<path d="M-136 -4Q-20 -70 122 16L120 -10Q-10 -92 -140 -34Z" fill="${LID}"/>` +
  `<path class="lid" d="M-142 -40Q-10 -98 122 -16L124 24Q-14 -32 -136 0Z" fill="${LID}"/>` +
  `<path d="M-146 -52Q-30 -96 118 -26L112 -2Q-30 -66 -142 -30Z" fill="${BROW}"/>` +
  '<path d="M-120 40Q-20 82 96 48M-150 22L-196 4M-150 34L-204 36M-148 46L-190 66" stroke="#4d2412" stroke-width="5" fill="none"/>';

/** Regard en gros plan, sous le bord du chapeau, 960 × 230 ; la peau déborde sur les côtés. */
const look = (color: string, skin: string, id: string): string =>
  `<defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="#2a130b"/><stop offset=".34" stop-color="${skin}"/>` +
  `<stop offset="1" stop-color="#6a351d"/></linearGradient></defs><rect x="-240" width="1440" height="230" fill="url(#${id})"/>` +
  `<path d="M-240 0H1200V26H960Q480 78 0 26H-240Z" fill="${NIGHT}"/>` +
  // Assez haut pour que le nom, en bas de la bande, ne les touche pas, même en fin d'agrandissement.
  `<g transform="translate(270 104) scale(.88)">${eye(color)}</g>` +
  `<g transform="translate(690 104) scale(-.88 .88)">${eye(color)}</g>`;

/** Cow-boy d'un joueur, face à l'autre, sous son nom et son numéro ; il entre par son côté et respire. */
function shooter(stage: SceneStage, player: number, left: boolean): HTMLElement {
  const { name, number, color } = stage.who(player);
  const box = el(stage, `left:${left ? 50 : 674}px;top:118px;width:236px;height:396px`);
  child(box, 'left:20px;top:382px;width:200px;height:24px;border-radius:50%;background:#1a0709aa');
  const markup = left ? cowboy(color) : `<g transform="translate(248) scale(-1 1)">${cowboy(color)}</g>`;
  const figure = drawing('0 0 248 416', 236, 396, markup);
  figure.style.position = 'absolute';
  box.append(figure);
  // Centré sur le cow-boy ; trop long, il s'étend vers le milieu de l'écran.
  const label = child(
    box,
    `${left ? 'left' : 'right'}:-26px;bottom:408px;width:max-content;min-width:288px;max-width:${COWBOY_NAME}px;` +
      `text-align:center;font-weight:900;line-height:1;white-space:nowrap;text-shadow:0 4px 0 ${TOWN}`,
    `${name} · ${number}`,
  );
  fitText(label, 44, 14);
  stage.animate(box, [{ transform: `translateX(${left ? -320 : 320}px)` }, { transform: 'none' }], 620, { delay: 150 });
  stage.at(800, () => {
    stage.animate(
      figure,
      [{ transform: 'none' }, { transform: 'translateY(3px)' }, { transform: 'none' }],
      900,
      { iterations: 4, easing: 'ease-in-out' },
    );
  });
  return box;
}

/** Virevoltant qui traverse la rue en rebondissant. */
function tumbleweed(stage: SceneStage): void {
  const twigs = Array.from(
    { length: 9 },
    (_, i) => `<ellipse rx="${44 - (i % 3) * 7}" ry="${16 + i * 3}" transform="rotate(${i * 41})"/>`,
  );
  const markup = `<g fill="none" stroke="#4d2412" stroke-width="4">${twigs.join('')}</g>`;
  const box = el(stage, 'left:0;top:428px;width:84px;height:84px', drawing('-50 -50 100 100', 84, 84, markup));
  const path = Array.from({ length: 21 }, (_, i) => {
    const t = i / 20;
    const [x, y] = [-100 + t * 1120, -Math.abs(Math.sin(t * 13)) * 58];
    return { transform: `translate(${x}px, ${y}px) rotate(${t * 1300}deg)` };
  });
  removeAfter(stage.animate(box, path, 1900, { delay: 350, easing: 'linear' }), box);
}

/** Yeux d'un joueur en gros plan, qui se plissent ; ils traversent l'écran, chacun dans un sens. */
function glare(stage: SceneStage, player: number, left: boolean, start: number): void {
  stage.at(start, () => {
    const { name, color } = stage.who(player);
    const side = left ? 'left' : 'right';
    const eyes = drawing('0 0 960 230', 960, 230, look(color, SKINS[left ? 0 : 1], `skin-${side}`));
    eyes.style.marginLeft = `${MARGIN}px`;
    const box = el(
      stage,
      `left:-${MARGIN}px;top:${left ? 57 : 271}px;width:${WIDE}px;height:212px;overflow:hidden;` +
        'border:solid #000;border-width:7px 0',
      eyes,
    );
    const label = child(
      box,
      `${side}:${MARGIN + 24}px;bottom:4px;width:${EYES_NAME}px;text-align:${side};font-weight:900;` +
        `line-height:1;white-space:nowrap;text-shadow:0 4px 0 ${NIGHT}`,
      name,
    );
    fitText(label, 48, 14);
    const away = left ? -WIDE : WIDE;
    stage.animate(box, [{ transform: `translateX(${away}px)` }, { transform: 'none' }], 230);
    stage.animate(eyes, [{ transform: 'none' }, { transform: 'scale(1.13)' }], 1500, { easing: 'linear' });
    for (const lid of eyes.querySelectorAll('.lid')) {
      stage.animate(
        lid,
        [
          { transform: 'none' },
          { transform: 'none', offset: 0.4 },
          { transform: 'translateY(21px)', offset: 0.62 },
          { transform: 'translateY(17px)' },
        ],
        1200,
      );
    }
    stage.at(EYES_OUT_MS - start, () => {
      const leave = [{ transform: 'none' }, { transform: `translateX(${-away}px)` }];
      removeAfter(stage.animate(box, leave, 170, { easing: 'ease-in' }), box);
    });
  });
}

/** Impact de balle dans l'écran, centré sur (`x`, `y`). */
function bulletHole(stage: SceneStage, x: number, y: number): void {
  const cracks = Array.from({ length: 9 }, (_, i) => {
    const angle = i * 0.7;
    return `M0 0L${Math.cos(angle) * random(20, 38)} ${Math.sin(angle) * random(20, 38)}`;
  });
  const markup =
    `<path d="${cracks.join('')}" stroke="#fff" stroke-width="2.5"/>` +
    '<circle r="10" fill="#0b0608" stroke="#c9ccd4" stroke-width="3"/>';
  const box = el(stage, `left:${x - 45}px;top:${y - 45}px;z-index:5`, drawing('-40 -40 80 80', 90, 90, markup));
  fade(stage, box, 620, 200);
}

/**
 * Western : dans la rue déserte, les deux survivants se font face, se toisent en
 * gros plan, puis « DUEL » claque. Personne ne tombe : la partie continue.
 */
export const western: SceneInfo = {
  moment: 'duel',
  ms: SCENE_MS,
  fullscreen: true,
  play(stage, { player, target }) {
    const street = svg(stage, STREET);
    stage.animate(street, [{ opacity: 0 }, { opacity: 1 }], 220);
    stage.animate(street.firstElementChild!, [{ transform: 'none' }, { transform: 'scale(1.1)' }], SCENE_MS, {
      easing: 'linear',
    });
    const shooters = [shooter(stage, player, true), shooter(stage, target, false)];
    tumbleweed(stage);
    // Bandes noires du cinéma, devant tout sauf « DUEL » et les impacts.
    const bars = [-150, 486].map((top) => {
      const bar = el(stage, `left:-${MARGIN}px;top:${top}px;width:${WIDE}px;height:204px;background:#000;z-index:3`);
      stage.animate(bar, [{ transform: `translateY(${top < 0 ? -60 : 60}px)` }, { transform: 'none' }], 350);
      return bar;
    });
    glare(stage, player, true, 1450);
    glare(stage, target, false, 1950);
    stage.at(SHOT_MS, () => {
      flash(stage, 1, 240);
      shake(stage, street, 280, 10);
      const title = say(stage, fr.duel, 230, 150, '#fff', 620);
      title.style.textShadow = `0 10px 0 #b3141f, 0 18px 0 ${NIGHT}`;
      title.style.zIndex = '4';
      bulletHole(stage, 250, 190);
      bulletHole(stage, 690, 330);
      bulletHole(stage, 560, 120);
    });
    for (const box of [street, ...shooters, ...bars]) fade(stage, box, END_MS);
  },
};
