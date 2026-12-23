// Обратная связь: вспышки, всплывающие очки, баннеры, тряска, вибрация и звук.
// Только показывает — правила игры отсюда не меняются.

import Phaser from 'phaser';
import { SESSION_GOAL_MS, fallMsForLevel, type Cell } from './logic';
import { BLUEPRINT_X, BLUEPRINT_Y, CELL, FIELD_H, FIELD_W, FIELD_X, FIELD_Y, GAME_WIDTH, drawCellsFlash } from './draw';
import { ACCENT_COLOR, DEPTH, TEXT_COLOR, addText, floatText, showBanner } from './ui';
import { playGameOver, playLand, playLevelUp, playLines, playOrderDone } from './sound';
import { isShakeEnabled } from './storage';

const BIG_CLEAR_LINES = 3; // со стольких линий сразу трясём экран
const VIBRATE_LINE_MS = 30;
const VIBRATE_BIG_MS = 80;
const VIBRATE_GAME_OVER_MS = 150;
const POPUP_BOTTOM_MARGIN = 60; // «+200» не вылезает за дно стакана
const ORDER_DONE_COLOR = '#4ade80';
// Баннеры — в нижней части стакана, где их не закрывает карточка мастерской, и не друг на друге
const LEVEL_BANNER_Y = FIELD_Y + FIELD_H * 0.8;
const PHASE_BANNER_Y = FIELD_Y + FIELD_H * 0.6;
const SESSION_GOAL_BANNER_Y = FIELD_Y + FIELD_H * 0.91; // ниже карточки мастерской

type Scene = Phaser.Scene;

/** Заказ собран — ключевое действие игры: «+20» от чертежа, три ноты, вибрация (превращение рисует draw.ts). */
export function celebrateOrder(scene: Scene, points: number): void {
  playOrderDone();
  floatText(scene, BLUEPRINT_X, BLUEPRINT_Y, `+${points}`, 44, ORDER_DONE_COLOR);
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
      .rectangle(FIELD_X + FIELD_W / 2, FIELD_Y + (row + 0.5) * CELL, FIELD_W, CELL, 0xffffff)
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
  floatText(scene, x, y, `+${points}`, 52, ACCENT_COLOR);
}

/** Баннер «Уровень 2 — Фигуры падают быстрее». */
export function showLevelUpBanner(scene: Scene, oldLevel: number, newLevel: number): void {
  playLevelUp();
  const faster = fallMsForLevel(newLevel) < fallMsForLevel(oldLevel);
  showBanner(scene, `Уровень ${newLevel}`, faster ? 'Фигуры падают быстрее' : 'Так держать!', LEVEL_BANNER_Y);
}

// Что нового в фазе — строка под заголовком баннера
const PHASE_NEWS: Record<number, string> = {
  2: 'Меньше времени на заказ\nФигуры застывают быстрее',
  3: 'В мастерской камни —\nобползай их змейкой',
};

/** Баннер «Фаза 2», «Фаза 3» — выше баннера уровня, чтобы они не наложились. */
export function showPhaseBanner(scene: Scene, phase: number): void {
  showBanner(scene, `Фаза ${phase}`, PHASE_NEWS[phase] ?? '', PHASE_BANNER_Y);
}

/** Карточка цели внизу стакана: показывает результат, не закрывая мастерскую. */
export function showSessionGoalBanner(scene: Scene): void {
  const width = FIELD_W - 24;
  const left = -width / 2;
  const plate = scene.add.rectangle(0, 0, width, 74, 0x0b1c20)
    .setRounded(14).setStrokeStyle(2, 0x296448);
  const timeBadge = scene.add.rectangle(left + 66, 0, 110, 52, 0x153b30).setRounded(10);
  const time = addText(scene, timeBadge.x, 0, `${SESSION_GOAL_MS / 60_000}:00`, 27, ORDER_DONE_COLOR, true).setOrigin(0.5);
  const title = addText(scene, left + 140, -13, 'ИСПЫТАНИЕ ПРОЙДЕНО', 14, ORDER_DONE_COLOR, true).setOrigin(0, 0.5).setLetterSpacing(1);
  const subtitle = addText(scene, left + 140, 11, 'Дальше — на рекорд', 22, TEXT_COLOR, true).setOrigin(0, 0.5);
  const toast = scene.add.container(GAME_WIDTH / 2, SESSION_GOAL_BANNER_Y, [plate, timeBadge, time, title, subtitle])
    .setDepth(DEPTH.banner).setAlpha(0).setScale(0.96);

  scene.tweens.add({
    targets: toast,
    alpha: 1,
    scale: 1,
    duration: 200,
    ease: 'Quad.easeOut',
    hold: 1500,
    yoyo: true,
    onComplete: () => toast.destroy(),
  });
}

/** Конец игры: экран трясётся, телефон вибрирует, звук идёт вниз. */
export function gameOverFeedback(scene: Scene): void {
  playGameOver();
  if (isShakeEnabled()) scene.cameras.main.shake(300, 0.008);
  vibrate(VIBRATE_GAME_OVER_MS);
}

/** Число на миг увеличивается — видно, что оно изменилось. */
export function bump(scene: Scene, target: Phaser.GameObjects.Text): void {
  scene.tweens.add({ targets: target, scale: { from: 1.3, to: 1 }, duration: 300, ease: 'Back.easeOut' });
}

function vibrate(ms: number): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // вибрации нет — не страшно
  }
}
