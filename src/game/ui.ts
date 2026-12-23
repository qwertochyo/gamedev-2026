// Тексты, кнопки и экраны поверх игры: пауза, конец, подсказка, всплывающие надписи.

import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE } from './draw';
import { EXTRA_ORDER_TIME_MS } from './logic';
import { isMuted } from './sound';
import { hasExtraOrderTime, isShakeEnabled, toggleExtraOrderTime, toggleShake } from './storage';
import { colorInt, theme } from './theme';

// слои: что рисуется поверх чего
export const DEPTH = { hint: 1, fx: 2, overlay: 10 };

const OVERLAY_COLOR = colorInt(theme.background);
const CARD_COLOR = colorInt(theme.panel);
const CARD_BORDER = colorInt(theme.line);
const BUTTON_COLOR = colorInt(theme.green);
const BUTTON_TEXT = '#15220e';
const BUTTON_W = 260;
const BUTTON_H = 55;

const CENTER_X = GAME_WIDTH / 2;
const CENTER_Y = GAME_HEIGHT / 2;

type Scene = Phaser.Scene;
type Text = Phaser.GameObjects.Text;
type Button = [background: Phaser.GameObjects.Rectangle, label: Text];

export function addText(scene: Scene, x: number, y: number, text: string, size: number, color = theme.text, bold = false): Text {
  return scene.add.text(x, y, text, {
    fontFamily: theme.font,
    fontSize: `${size}px`,
    fontStyle: bold ? 'bold' : 'normal',
    color,
    resolution: RENDER_SCALE, // текст чёткий при увеличенном canvas
  });
}

/** Кнопка на холсте с нажатием при отпускании указателя. */
function addButton(scene: Scene, y: number, label: string, onClick: () => void): Button {
  const bg = scene.add.rectangle(CENTER_X, y, BUTTON_W, BUTTON_H, BUTTON_COLOR).setRounded(13);
  const text = addText(scene, CENTER_X, y, label, 24, BUTTON_TEXT, true).setOrigin(0.5);

  const press = (isDown: boolean): void => {
    bg.setY(isDown ? y + 2 : y);
    text.setY(isDown ? y + 2 : y);
  };
  bg.setInteractive({ useHandCursor: true })
    .on('pointerover', () => bg.setFillStyle(0xccff9c))
    .on('pointerout', () => {
      bg.setFillStyle(BUTTON_COLOR);
      press(false);
    })
    .on('pointerdown', () => press(true))
    .on('pointerup', () => {
      press(false);
      onClick();
    });
  return [bg, text];
}

/** Надпись, которая выскакивает, поднимается и исчезает. */
export function floatText(scene: Scene, x: number, y: number, text: string, size: number, color: string, delay = 0): void {
  const label = addText(scene, x, y, text, size, color, true)
    .setOrigin(0.5)
    .setStroke(theme.background, 5)
    .setDepth(DEPTH.fx)
    .setScale(0.5)
    .setAlpha(0);

  scene.tweens.add({ targets: label, scale: 1, alpha: 1, delay, duration: 180, ease: 'Back.easeOut' });
  scene.tweens.add({
    targets: label,
    y: y - 70,
    alpha: 0,
    delay: delay + 450,
    duration: 600,
    ease: 'Cubic.easeIn',
    onComplete: () => label.destroy(),
  });
}

function addOverlay(scene: Scene, alpha: number): Phaser.GameObjects.Rectangle {
  return scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, OVERLAY_COLOR, alpha).setOrigin(0);
}

function addCard(scene: Scene, y: number, width: number, height: number): Phaser.GameObjects.Rectangle {
  return scene.add
    .rectangle(CENTER_X, y, width, height, CARD_COLOR)
    .setRounded(24)
    .setStrokeStyle(1, CARD_BORDER);
}

/** Пульсация, чтобы кнопка звала нажать. */
function pulse(scene: Scene, targets: Phaser.GameObjects.GameObject[]): void {
  scene.tweens.add({ targets, scale: 1.05, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
}

/** Нативное окно удерживает фокус и не пропускает касания на игровое поле. */
export function showPauseScreen(scene: Scene, onResume: () => void, onToggleSound: () => void) {
  const dialog = document.querySelector<HTMLDialogElement>('#pause-dialog')!;
  const sound = dialog.querySelector<HTMLInputElement>('#pause-sound')!;
  const shake = dialog.querySelector<HTMLInputElement>('#pause-shake')!;
  const normal = dialog.querySelector<HTMLInputElement>('#pause-time-normal')!;
  const extra = dialog.querySelector<HTMLInputElement>('#pause-time-extra')!;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const shutdown = Phaser.Scenes.Events.SHUTDOWN;
  const close = (): void => {
    listeners.abort();
    scene.events.off(shutdown, close);
    dialog.close();
  };
  scene.events.once(shutdown, close);

  const updateSound = (): void => {
    sound.checked = !isMuted();
  };
  updateSound();
  shake.checked = isShakeEnabled();
  extra.checked = hasExtraOrderTime();
  normal.checked = !extra.checked;
  dialog.querySelector('#pause-time-extra-label')!.textContent = `+${EXTRA_ORDER_TIME_MS / 1000} с`;

  sound.addEventListener('change', onToggleSound, options);
  shake.addEventListener('change', () => {
    if (shake.checked !== isShakeEnabled()) toggleShake();
    if (!isShakeEnabled()) scene.cameras.main.shakeEffect.reset();
  }, options);
  dialog.querySelector('.pause-options')!.addEventListener('change', () => {
    if (extra.checked !== hasExtraOrderTime()) toggleExtraOrderTime();
  }, options);

  dialog.querySelector('#pause-resume')!.addEventListener('click', onResume, options);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    onResume();
  }, options);
  dialog.addEventListener('keydown', (event) => {
    event.stopPropagation(); // стрелки и пробел работают с переключателями, а не с Phaser
    if (event.code === 'Escape' && event.repeat) event.preventDefault();
    if (event.code === 'KeyM' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) onToggleSound();
  }, options);
  dialog.addEventListener('keyup', (event) => event.stopPropagation(), options);
  dialog.showModal();
  return { close, updateSound };
}

export interface GameOverInfo {
  title: string; // «Время вышло!» или «Стакан полон!»
  reason: string;
  score: number;
  lines: number;
  level: number;
  bestScore: number;
  isNewBest: boolean;
}

/** Карточка конца игры: причина, счёт, рекорд и кнопка «Ещё раз». */
export function showGameOverCard(scene: Scene, info: GameOverInfo, isTouch: boolean, onRestart: () => void): void {
  const overlay = addOverlay(scene, 0.75).setDepth(DEPTH.overlay).setAlpha(0);
  scene.tweens.add({ targets: overlay, alpha: 1, duration: 250 });

  const cardY = CENTER_Y;
  const card = scene.add.container(0, 0).setDepth(DEPTH.overlay + 1);
  card.add(addCard(scene, cardY, 408, 432));
  card.add(addText(scene, CENTER_X, cardY - 163, info.title, 38, theme.orange, true).setOrigin(0.5));
  card.add(addText(scene, CENTER_X, cardY - 118, info.reason, 20, theme.muted).setOrigin(0.5));

  const score = addText(scene, CENTER_X, cardY - 52, '0', 68, theme.green, true).setOrigin(0.5);
  card.add([score, addText(scene, CENTER_X, cardY - 4, 'очков', 18, theme.muted).setOrigin(0.5)]);
  card.add(addText(scene, CENTER_X, cardY + 31, `Линии: ${info.lines}   ·   Уровень: ${info.level}`, 20).setOrigin(0.5));

  const record = info.isNewBest
    ? addText(scene, CENTER_X, cardY + 71, 'Новый рекорд!', 23, theme.orange, true)
    : addText(scene, CENTER_X, cardY + 71, `Рекорд: ${info.bestScore}`, 20, theme.muted);
  card.add(record.setOrigin(0.5));
  if (info.isNewBest) pulse(scene, [record]);

  card.add(addButton(scene, cardY + 139, 'Ещё раз', onRestart));
  if (!isTouch) {
    card.add(addText(scene, CENTER_X, cardY + 185, 'или R, Enter, пробел', 16, theme.muted).setOrigin(0.5));
  }

  card.setAlpha(0).setY(40);
  scene.tweens.add({ targets: card, alpha: 1, y: 0, duration: 350, ease: 'Back.easeOut' });
  // Счёт «набегает» от нуля
  scene.tweens.addCounter({
    from: 0,
    to: info.score,
    delay: 200,
    duration: 700,
    ease: 'Cubic.easeOut',
    onUpdate: (tween) => score.setText(String(Math.round(tween.getValue() ?? 0))),
  });
}
