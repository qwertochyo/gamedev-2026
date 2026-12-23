import { ORDER_COLOR, PALETTE } from './game/draw';
import { SHAPES, stepSnake, type Cell } from './game/logic';
import {
  drawEyes, drawSegment, pieceColors, segmentColor, segmentSize, PIECE_TINT,
  SNAKE_BODY, SNAKE_HEAD, type Point, type SnakeLook, type SnakePaint,
} from './game/snake-art';
import { isMuted, toggleMuted, unlockSound } from './game/sound';
import { loadBestScore } from './game/storage';

const START_TRANSITION_MS = 180;
const DEMO_CELL = 60;
const DEMO_LINK_WIDTH = segmentSize(DEMO_CELL) * 0.8;
const DEMO_SECONDS = 4.8;
const DEMO_STILL_SECONDS = 0.24;
const DEMO_STEP_TIMES = [0, 0.08, 0.17, 0.26, 0.35, 1];
const DEMO_RECOLOR_FROM = 0.37;
const DEMO_FLIGHT_FROM = 0.46;
const DEMO_LANDED = 0.72;
const DEMO_FROZEN = 0.78;

type Frame = [time: number, value: string | number];

export function setupMenu(onStart: () => void): void {
  const menu = document.querySelector<HTMLElement>('#main-menu')!;
  const play = menu.querySelector<HTMLButtonElement>('#menu-play')!;
  const help = menu.querySelector<HTMLButtonElement>('#menu-help')!;
  const sound = menu.querySelector<HTMLButtonElement>('#menu-sound')!;
  const rules = menu.querySelector<HTMLDialogElement>('#menu-rules')!;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const score = loadBestScore().toLocaleString('ru-RU');
  menu.querySelector('#menu-best')!.textContent = score;
  const art = menu.querySelector<HTMLElement>('#menu-art')!;
  art.innerHTML = buildArtwork();
  const svg = art.querySelector('svg')!;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const updateMotion = (): void => {
    if (reducedMotion.matches) {
      svg.pauseAnimations();
      svg.setCurrentTime(DEMO_STILL_SECONDS);
    } else {
      svg.unpauseAnimations();
    }
  };
  updateMotion();
  reducedMotion.addEventListener('change', updateMotion, options);

  const updateSound = (): void => {
    sound.setAttribute('aria-pressed', String(!isMuted()));
    sound.title = isMuted() ? 'Включить звук' : 'Выключить звук';
  };
  const changeSound = (): void => {
    toggleMuted();
    updateSound();
  };
  updateSound();

  const start = (): void => {
    if (menu.inert) return;
    unlockSound(); // пока браузер ещё считает вызов частью нажатия
    menu.inert = true;
    listeners.abort();
    const showGame = (): void => {
      svg.pauseAnimations();
      menu.hidden = true;
      onStart();
    };
    if (reducedMotion.matches) {
      showGame();
    } else {
      const fade = menu.animate({ opacity: [1, 0] }, { duration: START_TRANSITION_MS, easing: 'ease-out', fill: 'forwards' });
      void fade.finished.then(showGame, showGame);
    }
  };

  play.addEventListener('click', start, options);
  help.addEventListener('click', () => rules.showModal(), options);
  sound.addEventListener('click', changeSound, options);
  rules.addEventListener('click', (event) => {
    if (event.target === rules) rules.close();
  }, options);
  menu.addEventListener('click', (event) => {
    if (event.target instanceof Element && !event.target.closest('button, dialog')) start();
  }, options);
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === 'KeyM') {
      changeSound();
      return;
    }
    if (rules.open) return;
    const activatesButton = event.code === 'Enter' || event.code === 'Space';
    if (activatesButton && event.target instanceof HTMLButtonElement) return;
    if (event.key.length === 1 || activatesButton || event.key.startsWith('Arrow')) {
      event.preventDefault();
      start();
    }
  }, options);
}

/** Иллюстрация использует те же клетки фигур, ход змейки и цвета, что и поле. */
function buildArtwork(): string {
  const orange = toHex(PALETTE[0]);
  const start = '96 104';
  const landing = '252 298';

  return `<svg viewBox="0 0 520 500" focusable="false" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <pattern id="menu-grid" width="30" height="30" patternUnits="userSpaceOnUse">
        <path d="M30 0H0V30" fill="none" stroke="#a2c9b9" stroke-opacity=".1"/>
      </pattern>
    </defs>
    <rect x="20" y="20" width="480" height="460" rx="22" fill="url(#menu-grid)"/>
    <path d="M47 93V47h46m334 406h46v-46" fill="none" stroke="#97c9b3" stroke-opacity=".4" stroke-width="2" stroke-linecap="round"/>
    <g class="menu-art-drift">
      ${blocks(SHAPES.O, 368, 64, 32, 'fill="#789a94" opacity=".23"')}
      ${blocks(SHAPES.S, 62, 341, 29, 'fill="#789a94" opacity=".17"')}
    </g>
    <path d="M179 310C199 379 265 280 350 286" fill="none" stroke="#8bd8a7" stroke-opacity=".31" stroke-width="2" stroke-dasharray="3 9" stroke-linecap="round"/>
    ${blocks(SHAPES.L, 252, 298, DEMO_CELL, `fill="${orange}" fill-opacity=".08" stroke="${toHex(ORDER_COLOR)}" stroke-opacity=".49" stroke-dasharray="4 5"`)}
    <g class="menu-art-stack">
      ${blocks(SHAPES.I, 192, 418, DEMO_CELL, 'fill="#447871" opacity=".45"')}
      ${blocks(SHAPES.J, 72, 388, 30, 'fill="#5d9c8b" opacity=".25"')}
      <path class="menu-art-landing" d="M198 418h227" stroke="${orange}" stroke-width="2.5" stroke-linecap="round" opacity="0">
        ${artAnimation('opacity', [[0, 0], [DEMO_LANDED, 0], [0.75, 0.85], [0.88, 0], [1, 0]])}
      </path>
    </g>
    <g class="menu-art-piece" transform="translate(${start})">
      ${artAnimation('transform', [[0, start], [DEMO_FLIGHT_FROM, start], [DEMO_LANDED, landing], [1, landing]], 'translate')}
      ${artAnimation('opacity', [[0, 0], [0.04, 1], [0.89, 1], [0.98, 0], [1, 0]])}
      ${demoSnake()}
    </g>
  </svg>`;
}

function demoSnake(): string {
  const start = [{ col: 0, row: 1 }, { col: 0, row: 2 }, { col: 1, row: 2 }, { col: 2, row: 2 }];
  const first = stepSnake(start, 'right');
  const second = stepSnake(first, 'right');
  const order = stepSnake(second, 'up');
  const poses = [start, start, first, second, order, order].map((cells) => cells.map(demoCenter));
  const look: SnakeLook = { body: SNAKE_BODY, head: SNAKE_HEAD, dir: 'up' };
  const flying = pieceColors(PALETTE[0], PIECE_TINT, 'up');
  const center = { x: 0, y: 0 };
  const initial = poses[0];
  const paintColors = initial.map((_, i) => {
    const green = toHex(segmentColor(look, i, start.length));
    const orange = toHex(segmentColor(flying, i, start.length));
    return {
      green,
      animation: artAnimation('color', [
        [0, green], [DEMO_RECOLOR_FROM, green], [DEMO_FLIGHT_FROM, orange],
        [DEMO_LANDED, orange], [DEMO_FROZEN, toHex(PALETTE[0])], [1, toHex(PALETTE[0])],
      ]),
    };
  });
  const links = initial.slice(1).map((point, index) => {
    const previous = initial[index];
    const { green, animation } = paintColors[index + 1];
    // Координаты обоих концов меняются в те же моменты, что и позиции сегментов.
    return `<line class="menu-art-link" color="${green}" x1="${point.x}" y1="${point.y}" x2="${previous.x}" y2="${previous.y}"
      stroke="currentColor" stroke-width="${DEMO_LINK_WIDTH}" stroke-linecap="round">
      ${animation}
      ${artAnimation('x1', poses.map((pose, i) => [DEMO_STEP_TIMES[i], pose[index + 1].x]))}
      ${artAnimation('y1', poses.map((pose, i) => [DEMO_STEP_TIMES[i], pose[index + 1].y]))}
      ${artAnimation('x2', poses.map((pose, i) => [DEMO_STEP_TIMES[i], pose[index].x]))}
      ${artAnimation('y2', poses.map((pose, i) => [DEMO_STEP_TIMES[i], pose[index].y]))}
    </line>`;
  }).reverse().join('');
  const segments = initial.map((point, index) => {
    const color = segmentColor(look, index, start.length);
    const { green, animation } = paintColors[index];
    return `<g class="menu-art-segment" color="${green}" transform="translate(${point.x} ${point.y})">
      ${animation}
      ${artAnimation('transform', poses.map((pose, i) => [DEMO_STEP_TIMES[i], `${pose[index].x} ${pose[index].y}`]), 'translate')}
      ${svgSnake((paint) => drawSegment(paint, center, DEMO_CELL, color), color)}
      ${index === 0 ? demoEyes(center) : ''}
    </g>`;
  }).reverse().join('');
  return links + segments;
}

function demoEyes(center: Point): string {
  const [, ready, first, second, third] = DEMO_STEP_TIMES;
  return `<g class="menu-art-look">
    ${artAnimation('transform', [[0, 0], [ready, 0], [first, 90], [second, 90], [third, 0], [DEMO_FLIGHT_FROM, 0], [0.59, 180], [1, 180]], 'rotate')}
    ${artAnimation('opacity', [[0, 1], [DEMO_LANDED, 1], [DEMO_FROZEN, 0], [1, 0]])}
    ${svgSnake((paint) => drawEyes(paint, center, DEMO_CELL, 'up'))}
  </g>`;
}

function artAnimation(attribute: string, frames: Frame[], transform?: 'translate' | 'rotate'): string {
  const times = frames.map(([time]) => time).join(';');
  const values = frames.map(([, value]) => value).join(';');
  const splines = frames.slice(1).map(() => '0.42 0 0.42 1').join(';');
  const tag = transform ? `animateTransform type="${transform}"` : 'animate';
  return `<${tag} attributeName="${attribute}" keyTimes="${times}" values="${values}" calcMode="spline" keySplines="${splines}"
    dur="${DEMO_SECONDS}s" repeatCount="indefinite"/>`;
}

function svgSnake(draw: (paint: SnakePaint) => void, segment?: number): string {
  const elements: string[] = [];
  draw({
    roundedRect(x, y, w, h, radius, color, alpha = 1) {
      const fill = color === segment ? 'currentColor' : toHex(color);
      elements.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}" fill-opacity="${alpha}"/>`);
    },
    line(from, to, width, color) {
      elements.push(`<line x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" stroke="${toHex(color)}" stroke-width="${width}"/>`);
    },
    circle(x, y, radius, color) {
      elements.push(`<circle cx="${x}" cy="${y}" r="${radius}" fill="${toHex(color)}"/>`);
    },
  });
  return elements.join('');
}

function demoCenter(cell: Cell): Point {
  return { x: (cell.col + 0.5) * DEMO_CELL, y: (cell.row + 0.5) * DEMO_CELL };
}

function blocks(cells: Cell[], x: number, y: number, size: number, paint: string): string {
  const inset = size * 0.042;
  return cells.map(({ col, row }) =>
    `<rect x="${x + col * size + inset}" y="${y + row * size + inset}" width="${size - 2 * inset}" height="${size - 2 * inset}" rx="${size * 0.2}" ${paint}/>`,
  ).join('');
}

function toHex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}
