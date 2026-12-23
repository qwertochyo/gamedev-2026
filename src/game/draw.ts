// Стакан, мастерская и анимация превращения. Правила партии живут в round.ts.
import type Phaser from 'phaser';
import {
  COLS, DROP_STEP_MS, EMPTY, MORPH_MS, ROWS, SHAPES, WORKSHOP_ENTRY_COL, WORKSHOP_SIZE,
  isSpawnAreaCrowded, type Cell, type Dir, type Grid,
} from './logic';
import type { Round } from './round';
import {
  drawSegment, drawSnake, lerpColor, pieceColors, segmentSize, PIECE_TINT, SEGMENT_RADIUS_RATIO,
  SNAKE_BODY, SNAKE_HEAD, type Point, type SnakeLook, type SnakePaint,
} from './snake-art';
import { colorInt, theme } from './theme';

export const GAME_WIDTH = 480;
export const GAME_HEIGHT = 856;
export const RENDER_SCALE = 2;
const CENTER_X = GAME_WIDTH / 2;

export const CELL = 44;
export const FIELD_X = 20;
export const FIELD_Y = 36;
export const FIELD_W = COLS * CELL;
export const FIELD_H = ROWS * CELL;
const WS_CELL = 70;
const WS_PX = WORKSHOP_SIZE * WS_CELL;
export const WS_X = CENTER_X - WS_PX / 2;
export const WS_RIGHT = WS_X + WS_PX;
export const WS_Y = 254;
export const WS_TITLE_Y = 89;
export const WS_HINT_Y = WS_Y + WS_PX + 30;
const ORDER_Y = 161;
const ORDER_CELL = 46;
const ORDER_FILL_ALPHA = 0.12;
const TIMER_Y = 226;
const TIMER_H = 5;
const TIMER_ORANGE_AT = 0.4;
const TIMER_GREEN_AT = 0.8;
const WORKSHOP_FADE_MS = 200;
const ENTRY_SHOW_FROM = -0.35;
const WALL_FLASH_MS = 240;

const MORPH_CHANGE_PART = 0.4;
const MORPH_POP = 0.08;
const MORPH_FLASH = 0.5;
const SLIDE_MS = 90;
const DANGER_PULSE_MS = 140;
const DANGER_ROWS = 3;
const DANGER_ALPHA = 0.35;

export const PALETTE = [0xf97316, 0xeab308, 0x06b6d4, 0x3b82f6, 0xa855f7, 0xec4899, 0xef4444];
export const ORDER_COLOR = 0xfde047; // пунктир в главном меню и контур падения
const ORANGE = colorInt(theme.orange);
const DANGER_COLOR = colorInt(theme.danger);
const FRAME_COLOR = colorInt(theme.line);
const PANEL_COLOR = colorInt(theme.panel);
const BACKGROUND_COLOR = colorInt(theme.background);
const FIELD_COLOR = 0x0e1a1b;
const GRID_COLOR = 0xa2c9b9;
const ROCK_COLOR = 0x536762;
const ROCK_SHADE = 0x344946;

type Graphics = Phaser.GameObjects.Graphics;

export function drawBackground(g: Graphics): void {
  drawGrid(g, FIELD_X, FIELD_Y, COLS, ROWS, CELL, 1);
}

function drawGrid(g: Graphics, x: number, y: number, cols: number, rows: number, cell: number, alpha: number): void {
  const width = cols * cell;
  const height = rows * cell;
  g.fillStyle(FIELD_COLOR, alpha);
  g.fillRoundedRect(x - 1, y - 1, width + 2, height + 2, 14);
  g.lineStyle(1, GRID_COLOR, 0.13 * alpha);
  for (let col = 1; col < cols; col++) {
    g.lineBetween(x + col * cell, y, x + col * cell, y + height);
  }
  for (let row = 1; row < rows; row++) {
    g.lineBetween(x, y + row * cell, x + width, y + row * cell);
  }
  g.lineStyle(1, FRAME_COLOR, alpha);
  g.strokeRoundedRect(x - 1, y - 1, width + 2, height + 2, 14);
}

export function drawRound(g: Graphics, round: Round, timeMs: number): void {
  g.clear();
  const paint = graphicsPaint(g);
  drawDanger(g, round, timeMs);
  drawBlocks(paint, round.grid);
  if (round.stage === 'place') {
    if (!round.isOver) drawGhost(g, round.landingCells());
    drawSnake(paint, snakeVisualCells(round).map(cellCenter), CELL, pieceLook(round));
  }
  const hatch = hatchAlpha(round);
  if (hatch > 0) drawHatch(g, round.spawnCells, hatch);
  const workshop = workshopAlpha(round);
  if (workshop > 0) drawWorkshop(g, paint, round, workshop);
  if (round.stage === 'morph') drawMorph(paint, round);
}

export function workshopAlpha(round: Round): number {
  if (round.stage === 'draw') return clamp01((round.drawMs - round.drawMsLeft) / WORKSHOP_FADE_MS);
  if (round.stage === 'morph') return 1 - morphFlight(round);
  return 0;
}

function drawWorkshop(g: Graphics, paint: SnakePaint, round: Round, alpha: number): void {
  g.fillStyle(BACKGROUND_COLOR, 0.62 * alpha);
  g.fillRoundedRect(FIELD_X, FIELD_Y, FIELD_W, FIELD_H, 14);
  g.fillStyle(PANEL_COLOR, alpha);
  g.fillRoundedRect(36, 52, GAME_WIDTH - 72, WS_HINT_Y - 22, 22);

  drawOrder(g, SHAPES[round.order()], alpha);
  drawTimer(g, round.drawMsLeft / round.drawMs, alpha);
  drawGrid(g, WS_X, WS_Y, WORKSHOP_SIZE, WORKSHOP_SIZE, WS_CELL, alpha);
  g.fillStyle(BACKGROUND_COLOR, alpha);
  g.fillRoundedRect(WS_X + (WORKSHOP_ENTRY_COL + 0.21) * WS_CELL, WS_Y - 6, WS_CELL * 0.58, 12, 4);
  for (const rock of round.rocks) drawRock(g, workshopCenter(rock), alpha);

  if (round.stage !== 'draw') return;
  const cells = snakeVisualCells(round);
  drawSnake(paint, cells.map(workshopCenter), WS_CELL, workshopLook(round), (i) => cells[i].row > ENTRY_SHOW_FROM);
  const hit = round.workshopWallHit;
  if (hit && !round.isOver) {
    const fade = 1 - (round.elapsedMs - hit.atMs) / WALL_FLASH_MS;
    if (fade > 0) drawWorkshopWallFlash(g, hit.from, hit.to, alpha * fade);
  }
}

function drawTimer(g: Graphics, remaining: number, alpha: number): void {
  g.fillStyle(FRAME_COLOR, alpha);
  g.fillRoundedRect(WS_X, TIMER_Y, WS_PX, TIMER_H, TIMER_H / 2);
  if (remaining <= 0) return;
  const color = remaining < TIMER_ORANGE_AT
    ? lerpColor(DANGER_COLOR, ORANGE, remaining / TIMER_ORANGE_AT)
    : lerpColor(ORANGE, SNAKE_HEAD, clamp01((remaining - TIMER_ORANGE_AT) / (TIMER_GREEN_AT - TIMER_ORANGE_AT)));
  const width = remaining * WS_PX;
  g.fillStyle(color, alpha);
  g.fillRoundedRect(WS_X, TIMER_Y, width, TIMER_H, Math.min(width, TIMER_H) / 2);
}

function drawOrder(g: Graphics, shape: Cell[], alpha: number): void {
  const cols = Math.max(...shape.map((cell) => cell.col)) + 1;
  const rows = Math.max(...shape.map((cell) => cell.row)) + 1;
  const left = CENTER_X - cols * ORDER_CELL / 2;
  const top = ORDER_Y - rows * ORDER_CELL / 2;
  const inset = 3;
  const size = ORDER_CELL - 2 * inset;
  g.fillStyle(ORANGE, ORDER_FILL_ALPHA * alpha);
  g.lineStyle(2.5, ORANGE, alpha);
  for (const { col, row } of shape) {
    const x = left + col * ORDER_CELL + inset;
    const y = top + row * ORDER_CELL + inset;
    g.fillRoundedRect(x, y, size, size, 7);
    g.strokeRoundedRect(x, y, size, size, 7);
  }
}

function drawRock(g: Graphics, p: Point, alpha: number): void {
  const size = WS_CELL * 0.78;
  g.fillStyle(ROCK_SHADE, alpha);
  g.fillRoundedRect(p.x - size / 2, p.y - size / 2 + 3, size, size, 14);
  g.fillStyle(ROCK_COLOR, alpha);
  g.fillRoundedRect(p.x - size / 2, p.y - size / 2, size, size - 3, 14);
  g.lineStyle(2, ROCK_SHADE, alpha);
  g.lineBetween(p.x - 6, p.y + 4, p.x + 5, p.y - 5);
}

function drawWorkshopWallFlash(g: Graphics, from: Cell, to: Cell, alpha: number): void {
  const head = workshopCenter(from);
  const outside = workshopCenter(to);
  const x = (head.x + outside.x) / 2;
  const y = (head.y + outside.y) / 2;
  const halfWidth = from.col === to.col ? WS_CELL / 3 : 0;
  const halfHeight = from.row === to.row ? WS_CELL / 3 : 0;
  g.lineStyle(4, DANGER_COLOR, alpha);
  g.lineBetween(x - halfWidth, y - halfHeight, x + halfWidth, y + halfHeight);
}

function graphicsPaint(g: Graphics): SnakePaint {
  return {
    roundedRect(x, y, w, h, radius, color, alpha = 1) {
      g.fillStyle(color, alpha);
      g.fillRoundedRect(x, y, w, h, radius);
    },
    line(from, to, width, color) {
      g.lineStyle(width, color);
      g.lineBetween(from.x, from.y, to.x, to.y);
    },
    circle(x, y, radius, color) {
      g.fillStyle(color);
      g.fillCircle(x, y, radius);
    },
  };
}

function drawBlocks(paint: SnakePaint, grid: Grid): void {
  const size = segmentSize(CELL);
  // Перемычки только между клетками одной застывшей фигуры, даже если у соседней тот же цвет.
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const id = grid[row][col];
      if (id === EMPTY) continue;
      const from = cellCenter({ col, row });
      const color = pieceColor(id);
      if (col + 1 < COLS && grid[row][col + 1] === id) paint.line(from, cellCenter({ col: col + 1, row }), size, color);
      if (row + 1 < ROWS && grid[row + 1][col] === id) paint.line(from, cellCenter({ col, row: row + 1 }), size, color);
    }
  }
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const id = grid[row][col];
      if (id !== EMPTY) drawSegment(paint, cellCenter({ col, row }), CELL, pieceColor(id));
    }
  }
}

function drawGhost(g: Graphics, cells: Cell[]): void {
  const half = (CELL - 3) / 2 - 2;
  const dash = 5;
  const stride = 9;
  g.lineStyle(1.8, ORDER_COLOR, 0.85);
  for (const cell of cells) {
    const { x, y } = cellCenter(cell);
    for (let n = -half + 1; n < half; n += stride) {
      const end = Math.min(half, n + dash);
      g.lineBetween(x + n, y - half, x + end, y - half);
      g.lineBetween(x + n, y + half, x + end, y + half);
      g.lineBetween(x - half, y + n, x - half, y + end);
      g.lineBetween(x + half, y + n, x + half, y + end);
    }
  }
}

export function drawCellsFlash(g: Graphics, cells: Cell[]): void {
  const paint = graphicsPaint(g);
  for (const cell of cells) drawSegment(paint, cellCenter(cell), CELL, SNAKE_HEAD);
}

function drawMorph(paint: SnakePaint, round: Round): void {
  const change = clamp01(round.morphMs / (MORPH_MS * MORPH_CHANGE_PART));
  const t = morphFlight(round);
  const flight = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
  const from = snakeVisualCells(round).map(workshopCenter);
  const to = round.spawnCells.map(cellCenter);
  const centers = from.map((p, i) => ({ x: lerp(p.x, to[i].x, flight), y: lerp(p.y, to[i].y, flight) }));
  const pulse = Math.sin(Math.PI * change);
  const cell = lerp(WS_CELL, CELL, flight) * (1 + MORPH_POP * pulse);
  drawSnake(paint, centers, cell, pieceColors(pieceColor(round.pieceCount), PIECE_TINT * change, round.dir));
  if (pulse <= 0) return;
  const size = segmentSize(cell);
  for (const { x, y } of centers) {
    paint.roundedRect(x - size / 2, y - size / 2, size, size, size * SEGMENT_RADIUS_RATIO, 0xffffff, MORPH_FLASH * pulse);
  }
}

function hatchAlpha(round: Round): number {
  if (round.isOver) return 0;
  if (round.stage === 'morph') return clamp01(morphFlight(round) * 3);
  if (round.stage === 'place') return Math.min(...round.snake.map((cell) => cell.row)) === 0 ? 1 : 0;
  return 0;
}

function drawHatch(g: Graphics, cells: Cell[], alpha: number): void {
  const x = FIELD_X + Math.min(...cells.map((cell) => cell.col)) * CELL;
  const width = (Math.max(...cells.map((cell) => cell.col)) + 1) * CELL - (x - FIELD_X);
  g.fillStyle(FIELD_COLOR, alpha);
  g.fillRect(x, FIELD_Y - 2, width, 5);
  g.lineStyle(2, ORANGE, alpha);
  g.lineBetween(x + 3, FIELD_Y - 5, x + width - 3, FIELD_Y - 5);
}

function drawDanger(g: Graphics, round: Round, timeMs: number): void {
  if (!isSpawnAreaCrowded(round.grid)) return;
  const a = DANGER_ALPHA * (0.5 + 0.5 * Math.sin(timeMs / DANGER_PULSE_MS));
  g.fillGradientStyle(DANGER_COLOR, DANGER_COLOR, DANGER_COLOR, DANGER_COLOR, a, a, 0, 0);
  g.fillRect(FIELD_X, FIELD_Y, FIELD_W, DANGER_ROWS * CELL);
}

function snakeVisualCells(round: Round): Cell[] {
  const progress = Math.min(1, round.moveAge / (round.isDropping ? DROP_STEP_MS : SLIDE_MS));
  const t = 1 - (1 - progress) ** 2;
  return round.snake.map((cell, i) => {
    const from = round.prevSnake[i] ?? cell;
    return { col: lerp(from.col, cell.col, t), row: lerp(from.row, cell.row, t) };
  });
}

function workshopLook(round: Round): SnakeLook {
  if (round.isOver) return { body: DANGER_COLOR, head: 0xffb3a7, dir: round.dir, dead: true };
  return { body: SNAKE_BODY, head: SNAKE_HEAD, dir: round.dir };
}

function pieceLook(round: Round): SnakeLook {
  if (round.isOver) return workshopLook(round);
  const rest = round.isResting ? round.restMs / round.params().lockDelayMs : 0;
  return pieceColors(pieceColor(round.pieceCount), Math.max(PIECE_TINT, lerp(PIECE_TINT, 1, rest)), pieceDirection(round));
}

function pieceDirection(round: Round): Dir {
  const col = round.snake[0].col - round.prevSnake[0].col;
  const row = round.snake[0].row - round.prevSnake[0].row;
  // При повороте клетки смещаются по-разному: взгляд поворачивается вместе с фигурой.
  if (!round.snake.every((cell, i) => cell.col - round.prevSnake[i].col === col && cell.row - round.prevSnake[i].row === row)) {
    return round.dir;
  }
  if (col !== 0) return col < 0 ? 'left' : 'right';
  return row > 0 ? 'down' : round.dir;
}

function pieceColor(id: number): number {
  return PALETTE[id % PALETTE.length];
}

function cellCenter(cell: Cell): Point {
  return { x: FIELD_X + (cell.col + 0.5) * CELL, y: FIELD_Y + (cell.row + 0.5) * CELL };
}

function workshopCenter(cell: Cell): Point {
  return { x: WS_X + (cell.col + 0.5) * WS_CELL, y: WS_Y + (cell.row + 0.5) * WS_CELL };
}

function morphFlight(round: Round): number {
  return clamp01((round.morphMs - MORPH_MS * MORPH_CHANGE_PART) / (MORPH_MS * (1 - MORPH_CHANGE_PART)));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(t: number): number {
  return Math.min(1, Math.max(0, t));
}
