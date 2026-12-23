import { move, type Dir } from './logic';
import { colorInt, theme } from './theme';

const BASE_CELL = 44;
const BLOCK_GAP = 2;
const EYE_FORWARD = 7;
const EYE_SPREAD = 9;
const EYE_RADIUS = 6;
const PUPIL_RADIUS = 3;
const PUPIL_COLOR = 0x11221c;
const WHITE = 0xffffff;
const SHINE_ALPHA = 0.25;
const TAIL_DARKEN = 0.3;

export const SNAKE_HEAD = colorInt(theme.green);
export const SNAKE_BODY = 0x6ad973;
export const PIECE_TINT = 0.8;
export const SEGMENT_RADIUS_RATIO = 8 / (BASE_CELL - 2 * BLOCK_GAP);

export interface Point { x: number; y: number }

// Одна геометрия для Phaser Graphics и SVG-иллюстрации главного меню.
export interface SnakePaint {
  roundedRect(x: number, y: number, w: number, h: number, radius: number, color: number, alpha?: number): void;
  line(from: Point, to: Point, width: number, color: number): void;
  circle(x: number, y: number, radius: number, color: number): void;
}

export interface SnakeLook {
  body: number;
  head: number;
  dir?: Dir; // без направления фигура уже застыла
  dead?: boolean;
}

export function segmentSize(cell: number): number {
  return cell * (BASE_CELL - 2 * BLOCK_GAP) / BASE_CELL;
}

export function segmentColor(look: SnakeLook, index: number, count: number): number {
  if (!look.dir) return look.body;
  return index === 0 ? look.head : lerpColor(look.body, 0x000000, TAIL_DARKEN * index / count);
}

export function drawSegment(paint: SnakePaint, center: Point, cell: number, color: number): void {
  const scale = cell / BASE_CELL;
  const size = segmentSize(cell);
  const x = center.x - size / 2;
  const y = center.y - size / 2;
  paint.roundedRect(x, y, size, size, size * SEGMENT_RADIUS_RATIO, color);
  paint.roundedRect(x + 6 * scale, y + 4 * scale, size - 12 * scale, 5 * scale, 2.5 * scale, WHITE, SHINE_ALPHA);
}

export function drawEyes(paint: SnakePaint, center: Point, cell: number, dir: Dir, dead = false): void {
  const forward = move({ col: 0, row: 0 }, dir);
  const scale = cell / BASE_CELL;
  for (const side of [-1, 1]) {
    const x = center.x + (forward.col * EYE_FORWARD + forward.row * EYE_SPREAD * side) * scale;
    const y = center.y + (forward.row * EYE_FORWARD + forward.col * EYE_SPREAD * side) * scale;
    if (dead) {
      const r = 4 * scale;
      paint.line({ x: x - r, y: y - r }, { x: x + r, y: y + r }, 3 * scale, PUPIL_COLOR);
      paint.line({ x: x - r, y: y + r }, { x: x + r, y: y - r }, 3 * scale, PUPIL_COLOR);
    } else {
      paint.circle(x, y, EYE_RADIUS * scale, WHITE);
      paint.circle(x + forward.col * 2 * scale, y + forward.row * 2 * scale, PUPIL_RADIUS * scale, PUPIL_COLOR);
    }
  }
}

export function drawSnake(
  paint: SnakePaint, centers: Point[], cell: number, look: SnakeLook, isVisible: (i: number) => boolean = () => true,
): void {
  if (centers.length === 0) return;
  for (let i = centers.length - 1; i > 0; i--) {
    if (isVisible(i) && isVisible(i - 1)) {
      paint.line(centers[i], centers[i - 1], segmentSize(cell), segmentColor(look, i, centers.length));
    }
  }
  for (let i = centers.length - 1; i >= 0; i--) {
    if (isVisible(i)) drawSegment(paint, centers[i], cell, segmentColor(look, i, centers.length));
  }
  if (look.dir && isVisible(0)) drawEyes(paint, centers[0], cell, look.dir, look.dead);
}

export function pieceColors(target: number, hardness: number, dir: Dir): SnakeLook {
  return {
    body: lerpColor(SNAKE_BODY, target, hardness),
    head: lerpColor(SNAKE_HEAD, lerpColor(target, WHITE, 0.2), hardness),
    dir,
  };
}

export function lerpColor(from: number, to: number, t: number): number {
  const channel = (shift: number): number => {
    const a = (from >> shift) & 0xff;
    const b = (to >> shift) & 0xff;
    return Math.round(a + (b - a) * t) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}
