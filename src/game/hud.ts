// Верхняя панель: очки, заказанная фигура, рекорд, следующий заказ, линии, уровень и кнопка паузы;
// надписи карточки мастерской (заголовок, секунды, подсказка); строка фазы под стаканом.

import Phaser from 'phaser';
import { LATE_WORKSHOP_AT_MS, PHASE_2_AT_SCORE, PHASE_3_AT_SCORE, SESSION_GOAL_MS, SHAPES, isInWorkshop, isSpawnAreaCrowded } from './logic';
import {
  CARD_HINT_Y,
  CARD_LEFT,
  CARD_RIGHT,
  CARD_RULE_GAP,
  CARD_RULE_X,
  CARD_RULE_Y,
  CARD_TITLE_Y,
  FIELD_W,
  FIELD_X,
  GAME_WIDTH,
  ORDER_COLOR,
  drawShape,
  workshopAlpha,
} from './draw';
import { ACCENT_COLOR, DANGER_TEXT_COLOR, DEPTH, MUTED_COLOR, TEXT_COLOR, addText } from './ui';
import { bump } from './effects';
import type { Round } from './round';

const HUD_LABEL_Y = 12;
const HUD_VALUE_Y = 48;
const HUD_ROW2_Y = 84;
const WELL_HINT_Y = 113; // строка над стаканом и за пределами карточки мастерской
const ORDER_CELL = 20; // заказ в панели
const ORDER_Y = HUD_VALUE_Y + 4;
const NEXT_CELL = 8;
const NEXT_COLOR = 0x64748b;
const HUD_EMPTY_COLOR = 0x1e293b;
const HUD_PANEL_COLOR = 0x0f172a;
const HUD_BORDER_COLOR = 0x334155;
const HUD_SUCCESS_COLOR = 0x4ade80;
const HUD_SUCCESS_TEXT = '#86efac';
const PAUSE_BUTTON_SIZE = 40; // кнопка паузы в правом верхнем углу — для телефона и мыши
const PAUSE_HIT_W = 64; // зона нажатия больше самой кнопки, чтобы попадать пальцем
const PAUSE_HIT_H = 72;
const PAUSE_ICON_COLOR = 0xcbd5e1;
const HUD_RIGHT = FIELD_X + FIELD_W - PAUSE_BUTTON_SIZE - 14; // рекорд стоит левее кнопки паузы
const STATUS_Y = 947;
const STATUS_TRACK_X = 126;
const STATUS_TRACK_W = 144;
const WELL_BAR_H = 26;
const LOW_TIME_MS = 2000; // меньше стольких мс — секунды жёлтые

type Text = Phaser.GameObjects.Text;
type Rectangle = Phaser.GameObjects.Rectangle;

export class Hud {
  private readonly scene: Phaser.Scene;
  private readonly scoreText: Text;
  private readonly bestText: Text;
  private readonly linesText: Text;
  private readonly levelText: Text;
  private readonly statusTitle: Text;
  private readonly statusDetail: Text;
  private readonly statusTag: Rectangle;
  private readonly statusFill: Rectangle;
  private readonly wellControls: Phaser.GameObjects.Container;
  private readonly wellWarning: Phaser.GameObjects.Container;
  private readonly orderPreview: Phaser.GameObjects.Graphics;
  private readonly nextPreview: Phaser.GameObjects.Graphics;
  private readonly workshopTexts: Text[]; // заголовок, секунды и подсказка карточки мастерской — тают вместе с ней
  private readonly secondsText: Text;
  private readonly cardHint: Text;
  private readonly drawHint: string; // подсказка без камней
  private shownScore = 0;

  /** isTouch — телефон (подсказки про свайпы); onPause — нажали кнопку паузы. */
  constructor(scene: Phaser.Scene, isTouch: boolean, onPause: () => void) {
    this.scene = scene;
    const center = GAME_WIDTH / 2;
    const right = FIELD_X + FIELD_W;
    const label = (x: number, y: number, text: string): Text =>
      addText(scene, x, y, text, 13, MUTED_COLOR, true).setLetterSpacing(2);

    label(FIELD_X, HUD_LABEL_Y, 'ОЧКИ');
    label(center, HUD_LABEL_Y, 'ЗАКАЗ').setOrigin(0.5, 0);
    label(HUD_RIGHT, HUD_LABEL_Y, 'РЕКОРД').setOrigin(1, 0);
    this.scoreText = addText(scene, FIELD_X, HUD_VALUE_Y, '', 34, TEXT_COLOR, true).setOrigin(0, 0.5);
    this.bestText = addText(scene, HUD_RIGHT, HUD_VALUE_Y, '', 34, TEXT_COLOR, true).setOrigin(1, 0.5);
    this.linesText = addText(scene, FIELD_X, HUD_ROW2_Y, '', 15, MUTED_COLOR).setOrigin(0, 0.5);
    this.levelText = addText(scene, center, HUD_ROW2_Y, '', 15, MUTED_COLOR).setOrigin(0.5);
    label(right - 4 * NEXT_CELL - 8, HUD_ROW2_Y, 'ДАЛЕЕ').setOrigin(1, 0.5);

    const statusPlate = scene.add.rectangle(FIELD_W / 2, 0, FIELD_W, 22, HUD_PANEL_COLOR)
      .setRounded(7).setStrokeStyle(1, HUD_BORDER_COLOR);
    this.statusTag = scene.add.rectangle(58, 0, 108, 16, HUD_EMPTY_COLOR).setRounded(4);
    this.statusTitle = addText(scene, 58, 0, '', 12, TEXT_COLOR, true).setOrigin(0.5).setLetterSpacing(0.75);
    this.statusDetail = addText(scene, FIELD_W - 9, 0, '', 14, TEXT_COLOR).setOrigin(1, 0.5);
    const trackMiddle = STATUS_TRACK_X + STATUS_TRACK_W / 2;
    const track = scene.add.rectangle(trackMiddle, 0, STATUS_TRACK_W, 5, HUD_EMPTY_COLOR).setRounded(2);
    this.statusFill = scene.add.rectangle(STATUS_TRACK_X, 0, STATUS_TRACK_W, 5, ORDER_COLOR)
      .setOrigin(0, 0.5).setScale(0, 1);
    const marks = scene.add.graphics().fillStyle(HUD_PANEL_COLOR);
    for (let part = 1; part < 6; part++) {
      marks.fillRect(STATUS_TRACK_X + STATUS_TRACK_W * part / 6 - 1, -3, 2, 6);
    }
    scene.add.container(FIELD_X, STATUS_Y, [
      statusPlate, this.statusTag, track, this.statusFill, marks, this.statusTitle, this.statusDetail,
    ]).setDepth(DEPTH.hint);
    this.wellControls = createWellControls(scene, isTouch);
    this.wellWarning = createWellWarning(scene);

    this.orderPreview = scene.add.graphics().setPosition(center, ORDER_Y);
    this.nextPreview = scene.add.graphics();
    const title = label(CARD_LEFT, CARD_TITLE_Y, 'СОБЕРИ ЗАКАЗ').setOrigin(0, 0.5).setFontSize(15);
    const rotationIcon = addText(scene, CARD_RULE_X, CARD_RULE_Y, '↻', 20, HUD_SUCCESS_TEXT, true).setOrigin(0.5);
    const rotationRule = addText(scene, CARD_RULE_X + 21, CARD_RULE_Y, 'Фигуру можно собрать\nв любом повороте', 14, TEXT_COLOR, true)
      .setOrigin(0, 0.5);
    const mirrorY = CARD_RULE_Y + CARD_RULE_GAP;
    const mirrorIcon = addText(scene, CARD_RULE_X, mirrorY, '×', 20, DANGER_TEXT_COLOR, true).setOrigin(0.5);
    const mirrorRule = addText(scene, CARD_RULE_X + 21, mirrorY, 'Отражение — нет', 16, MUTED_COLOR).setOrigin(0, 0.5);
    this.secondsText = addText(scene, CARD_RIGHT, CARD_TITLE_Y, '', 22, TEXT_COLOR, true).setOrigin(1, 0.5);
    this.drawHint = isTouch
      ? 'Свайпы — рисуй змейкой\nТап — бросок в стакане'
      : '← ↑ → ↓ — рисуй змейкой\nПробел — бросок в стакане';
    this.cardHint = addText(scene, center, CARD_HINT_Y, this.drawHint, 17, MUTED_COLOR).setOrigin(0.5).setAlign('center');
    this.workshopTexts = [title, rotationIcon, rotationRule, mirrorIcon, mirrorRule, this.secondsText, this.cardHint];
    createPauseButton(scene, onPause);
  }

  /** Обновляет панель после событий партии. Счёт подпрыгивает, только если очки изменились. */
  update(round: Round, bestScore: number): void {
    this.scoreText.setText(String(round.score));
    this.bestText.setText(String(Math.max(bestScore, round.score)));
    this.bestText.setColor(round.score > bestScore ? ACCENT_COLOR : TEXT_COLOR); // рекорд бьётся прямо сейчас
    this.linesText.setText(`Линии: ${round.lines}`);
    this.levelText.setText(`Уровень ${round.level}`);
    this.drawOrders(round);
    if (round.score !== this.shownScore) bump(this.scene, this.scoreText);
    this.shownScore = round.score;
  }

  /** Каждый кадр: надписи карточки видны вместе с ней; секунды тикают. */
  updateWorkshop(round: Round): void {
    const alpha = workshopAlpha(round);
    for (const text of this.workshopTexts) text.setVisible(alpha > 0).setAlpha(alpha);
    if (alpha === 0) return;
    this.secondsText.setText(`${Math.ceil(round.drawMsLeft / 1000)} с`);
    // Совпавший заказ сразу уходит в стакан. Если вся змейка в мастерской и партия идёт, форму ещё нужно менять.
    const needsFix = round.stage === 'draw' && !round.isOver && round.snake.every(isInWorkshop);
    const defaultHint = round.rocks.length > 0 ? 'Через камни не проползти — обползай' : this.drawHint;
    this.cardHint.setText(needsFix ? 'Форма не совпала с заказом\nПродолжай двигаться, чтобы изменить её' : defaultHint);
    setTextColor(this.cardHint, needsFix ? ACCENT_COLOR : MUTED_COLOR);
    setTextColor(this.secondsText, round.drawMsLeft < LOW_TIME_MS ? ACCENT_COLOR : TEXT_COLOR);
  }

  updatePlayHints(round: Round): void {
    const showWarning = !round.isOver && round.stage === 'draw' && isSpawnAreaCrowded(round.grid);
    const showPlacementHelp = !round.isOver && round.stage === 'place';
    this.wellWarning.setVisible(showWarning);
    this.wellControls.setVisible(showPlacementHelp);
    this.updateStatus(round);
  }

  /** Номер уровня на миг подпрыгивает — при переходе на новый уровень. */
  bumpLevel(): void {
    bump(this.scene, this.levelText);
  }

  /** Под стаканом: текущая фаза, затем время до цели позднего испытания. */
  private updateStatus(round: Round): void {
    if (round.elapsedMs >= SESSION_GOAL_MS) {
      this.setStatus('ЦЕЛЬ ВЗЯТА', 'Играй на рекорд', 1, HUD_SUCCESS_COLOR, HUD_SUCCESS_TEXT);
      return;
    }
    if (round.lateWorkshop) {
      const timeLeft = formatTime(SESSION_GOAL_MS - round.elapsedMs);
      const progress = (round.elapsedMs - LATE_WORKSHOP_AT_MS) / (SESSION_GOAL_MS - LATE_WORKSHOP_AT_MS);
      this.setStatus('ИСПЫТАНИЕ', `До цели ${timeLeft}`, progress, ORDER_COLOR, ACCENT_COLOR);
      return;
    }
    if (round.phase === 3) {
      const detail = `Испытание с ${formatTime(LATE_WORKSHOP_AT_MS)}`;
      this.setStatus('ФАЗА 3', detail, round.elapsedMs / LATE_WORKSHOP_AT_MS, ORDER_COLOR, ACCENT_COLOR);
      return;
    }
    const phaseStart = round.phase === 1 ? 0 : PHASE_2_AT_SCORE;
    const nextThreshold = round.phase === 1 ? PHASE_2_AT_SCORE : PHASE_3_AT_SCORE;
    const progress = (round.score - phaseStart) / (nextThreshold - phaseStart);
    const detail = `До фазы ${round.phase + 1}: ${nextThreshold - round.score} очк.`;
    this.setStatus(`ФАЗА ${round.phase}`, detail, progress, ORDER_COLOR, ACCENT_COLOR);
  }

  private setStatus(title: string, detail: string, progress: number, color: number, textColor: string): void {
    this.statusTitle.setText(title);
    setTextColor(this.statusTitle, textColor);
    this.statusDetail.setText(detail);
    this.statusTag.setFillStyle(color, 0.13);
    this.statusFill.setFillStyle(color).setScale(Math.max(0, Math.min(1, progress)), 1);
  }

  /** Заказ — жёлтым чертежом в центре панели, следующий заказ — мелко справа внизу. */
  private drawOrders(round: Round): void {
    this.orderPreview.clear();
    drawShape(this.orderPreview, SHAPES[round.order()], 0, 0, ORDER_CELL, ORDER_COLOR, 'blueprint');
    const right = FIELD_X + FIELD_W;
    this.nextPreview.clear();
    drawShape(this.nextPreview, SHAPES[round.nextOrder()], right - 2 * NEXT_CELL, HUD_ROW2_Y, NEXT_CELL, NEXT_COLOR);
  }
}

/** Клавиши и жесты на кромке стакана; панель не занимает клетки поля. */
function createWellControls(scene: Phaser.Scene, isTouch: boolean): Phaser.GameObjects.Container {
  const plate = scene.add.rectangle(0, 0, FIELD_W, WELL_BAR_H, HUD_PANEL_COLOR)
    .setRounded(8).setStrokeStyle(1, HUD_BORDER_COLOR);
  const controls = scene.add.container(GAME_WIDTH / 2, WELL_HINT_Y, [plate]).setDepth(DEPTH.hint).setVisible(false);
  const hints = [
    ['← → ↓', 'Сдвиг'],
    [isTouch ? 'Свайп ↑' : '↑ / W', 'Поворот'],
    [isTouch ? 'Тап' : 'Пробел', 'Бросок'],
  ];
  const slotWidth = FIELD_W / hints.length;
  hints.forEach(([key, action], index) => {
    const center = -FIELD_W / 2 + slotWidth * (index + 0.5);
    const keyText = addText(scene, 0, 0, key, 14, ACCENT_COLOR, true).setOrigin(0.5);
    const actionText = addText(scene, 0, 0, action, 16, TEXT_COLOR).setOrigin(0, 0.5);
    const keyWidth = keyText.width + 14;
    const left = center - (keyWidth + 6 + actionText.width) / 2;
    const keycap = scene.add.rectangle(left + keyWidth / 2, 0, keyWidth, 19, HUD_EMPTY_COLOR)
      .setRounded(5).setStrokeStyle(1, HUD_BORDER_COLOR);
    keyText.setX(keycap.x);
    actionText.setX(left + keyWidth + 6);
    controls.add([keycap, keyText, actionText]);
  });
  return controls;
}

function createWellWarning(scene: Phaser.Scene): Phaser.GameObjects.Container {
  const plate = scene.add.rectangle(0, 0, FIELD_W, WELL_BAR_H, 0x351923)
    .setRounded(8).setStrokeStyle(1, 0x9f414a);
  const label = addText(scene, 13, 0, 'Стакан почти полон!', 17, DANGER_TEXT_COLOR, true).setOrigin(0.5);
  const iconX = label.x - label.width / 2 - 16;
  const badge = scene.add.circle(iconX, 0, 8, 0xf87171);
  const mark = addText(scene, iconX, 0, '!', 13, '#351923', true).setOrigin(0.5);
  return scene.add.container(GAME_WIDTH / 2, WELL_HINT_Y, [plate, badge, mark, label]).setDepth(DEPTH.hint).setVisible(false);
}

/** Phaser перерисовывает текстуру при setColor(), даже если цвет тот же. */
function setTextColor(text: Text, color: string): void {
  if (text.style.color !== color) text.setColor(color);
}

function formatTime(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Кнопка паузы в правом верхнем углу: на телефоне нет Esc. Срабатывает, когда палец отпущен над ней. */
function createPauseButton(scene: Phaser.Scene, onPause: () => void): void {
  const size = PAUSE_BUTTON_SIZE;
  const x = FIELD_X + FIELD_W - size / 2;
  const y = HUD_LABEL_Y + size / 2 + 4;

  const g = scene.add.graphics();
  g.fillStyle(HUD_EMPTY_COLOR);
  g.fillRoundedRect(x - size / 2, y - size / 2, size, size, 10);
  g.lineStyle(2, HUD_BORDER_COLOR);
  g.strokeRoundedRect(x - size / 2, y - size / 2, size, size, 10);
  g.fillStyle(PAUSE_ICON_COLOR); // две полоски «II»
  g.fillRoundedRect(x - 8, y - 9, 5, 18, 2);
  g.fillRoundedRect(x + 3, y - 9, 5, 18, 2);

  scene.add
    .zone(x, y, PAUSE_HIT_W, PAUSE_HIT_H)
    .setInteractive({ useHandCursor: true })
    .on('pointerup', onPause);
}
