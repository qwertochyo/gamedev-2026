// Обратная связь: вспышки, всплывающие очки, баннеры, тряска, вибрация и звук.
// Только показывает — правила игры отсюда не меняются.

import Phaser from 'phaser';
import type { Cell } from './logic';
import { CELL, FIELD_H, FIELD_W, FIELD_X, FIELD_Y, GAME_WIDTH, WS_Y, drawCellsFlash } from './draw';
import { DEPTH, floatText } from './ui';
import { playGameOver, playLand, playLevelUp, playLines, playOrderDone } from './sound';
import { isShakeEnabled } from './storage';
import { colorInt, theme } from './theme';

const BIG_CLEAR_LINES = 3; // со стольких линий сразу трясём экран
const VIBRATE_LINE_MS = 30;
const VIBRATE_BIG_MS = 80;
const VIBRATE_GAME_OVER_MS = 150;
const POPUP_BOTTOM_MARGIN = 60; // «+200» не вылезает за дно стакана

type Scene = Phaser.Scene;

/** Заказ собран — «+20» над мастерской, три ноты, вибрация. */
export function celebrateOrder(scene: Scene, points: number): void {
  playOrderDone();
  floatText(scene, GAME_WIDTH / 2, WS_Y - 10, `+${points}`, 38, theme.green);
  vibrate(VIBRATE_LINE_MS);
}

/** Фигура застыла: белая вспышка на её клетках и глухой стук. */
export function flashCells(scene: Scene, cells: Cell[]): void {
  playLand();
  const flash = scene.add.graphics().setDepth(DEPTH.fx).setAlpha(0.7);
  drawCellsFlash(flash, cells);
  scene.tweens.add({ targets: flash, alpha: 0, duration: 250, onComplete: () => flash.destroy() });
}

/** Очистка линий: вспышка строк, «+200», тряска за 3+ линии, вибрация, звук. */
export function celebrateLines(scene: Scene, rows: number[], points: number): void {
  playLines(rows.length);
  flashRows(scene, rows);
  showLinePoints(scene, rows, points);
  const isBigClear = rows.length >= BIG_CLEAR_LINES;
  if (isBigClear && isShakeEnabled()) scene.cameras.main.shake(250, 0.006);
  vibrate(isBigClear ? VIBRATE_BIG_MS : VIBRATE_LINE_MS);
}

/** Вспышка на месте исчезнувших строк. */
function flashRows(scene: Scene, rows: number[]): void {
  for (const row of rows) {
    const flash = scene.add
      .rectangle(FIELD_X + FIELD_W / 2, FIELD_Y + (row + 0.5) * CELL, FIELD_W, CELL, colorInt(theme.green))
      .setDepth(DEPTH.fx);
    scene.tweens.add({
      targets: flash,
      alpha: 0,
      scaleY: 0.2,
      duration: 400,
      ease: 'Cubic.easeOut',
      onComplete: () => flash.destroy(),
    });
  }
}

/** «+200» на высоте исчезнувших строк. */
function showLinePoints(scene: Scene, rows: number[], points: number): void {
  const middleRow = rows.reduce((sum, row) => sum + row, 0) / rows.length;
  const x = FIELD_X + FIELD_W / 2;
  const y = Math.min(FIELD_Y + (middleRow + 0.5) * CELL, FIELD_Y + FIELD_H - POPUP_BOTTOM_MARGIN);
  floatText(scene, x, y, `+${points}`, 46, theme.orange);
}

export function levelUpFeedback(): void {
  playLevelUp();
}

/** Конец игры: экран трясётся, телефон вибрирует, звук идёт вниз. */
export function gameOverFeedback(scene: Scene): void {
  playGameOver();
  if (isShakeEnabled()) scene.cameras.main.shake(300, 0.008);
  vibrate(VIBRATE_GAME_OVER_MS);
}

function vibrate(ms: number): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // вибрации нет — не страшно
  }
}
