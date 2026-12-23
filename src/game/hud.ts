// Панели вокруг холста и короткие подписи внутри мастерской.
import Phaser from 'phaser';
import {
  LATE_WORKSHOP_AT_MS, PHASE_2_AT_SCORE, PHASE_3_AT_SCORE, SESSION_GOAL_MS, SHAPES,
  isInWorkshop, isSpawnAreaCrowded, rotateAround, shapeOf, type Cell,
} from './logic';
import { GAME_WIDTH, PALETTE, WS_HINT_Y, WS_RIGHT, WS_TITLE_Y, WS_X, workshopAlpha } from './draw';
import { addText, DEPTH } from './ui';
import { isMuted } from './sound';
import { theme } from './theme';
import type { Round } from './round';

type Text = Phaser.GameObjects.Text;
const CENTER_X = GAME_WIDTH / 2;
const NOTICE_MS = 1800;
const RULE_FIGURE = SHAPES.L;

export class Hud {
  private readonly root = document.querySelector<HTMLElement>('#game')!;
  private readonly field = this.root.querySelector<HTMLElement>('#playfield')!;
  private readonly score = this.root.querySelector<HTMLElement>('#game-score')!;
  private readonly best = this.root.querySelector<HTMLElement>('#game-best')!;
  private readonly lines = this.root.querySelector<HTMLElement>('#game-lines')!;
  private readonly level = this.root.querySelector<HTMLElement>('#game-level')!;
  private readonly next = this.root.querySelector<SVGSVGElement>('#game-next')!;
  private readonly phaseTitle = this.root.querySelector<HTMLElement>('#game-phase-title')!;
  private readonly phaseDetail = this.root.querySelector<HTMLElement>('#game-phase-detail')!;
  private readonly phase = this.root.querySelector<HTMLElement>('.game-phase')!;
  private readonly progress = this.root.querySelector<HTMLProgressElement>('#game-phase-progress')!;
  private readonly pauseButton = this.root.querySelector<HTMLButtonElement>('#game-pause')!;
  private readonly soundButton = this.root.querySelector<HTMLButtonElement>('#game-sound')!;
  private readonly workshopTexts: Text[];
  private readonly seconds: Text;
  private readonly hint: Text;
  private readonly warning: Text;
  private notice = '';
  private noticeUntil = 0;

  constructor(private readonly scene: Phaser.Scene, onPause: () => void, onSound: () => void) {
    const listeners = new AbortController();
    bindButton(this.pauseButton, onPause, listeners.signal);
    bindButton(this.soundButton, onSound, listeners.signal);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => listeners.abort());
    this.setPaused(false);
    this.updateSound();

    const rotated = rotateAround(RULE_FIGURE, { col: 0, row: 0 });
    const mirrored = RULE_FIGURE.map(({ col, row }) => ({ col: -col, row }));
    drawRule(this.root.querySelector('#game-rule-rotation')!, rotated, 'Поворот');
    drawRule(this.root.querySelector('#game-rule-mirror')!, mirrored, 'Отражение');

    const title = addText(scene, WS_X, WS_TITLE_Y, 'Собери заказ', 26, theme.text, true).setOrigin(0, 0.5);
    this.seconds = addText(scene, WS_RIGHT, WS_TITLE_Y, '', 27, theme.text, true).setOrigin(1, 0.5);
    this.hint = addText(scene, CENTER_X, WS_HINT_Y, '', 22, theme.green, true).setOrigin(0.5);
    this.workshopTexts = [title, this.seconds, this.hint];
    this.warning = addText(scene, CENTER_X, 17, 'Стакан почти полон!', 17, theme.danger, true)
      .setOrigin(0.5).setDepth(DEPTH.hint).setVisible(false);
  }

  update(round: Round, bestScore: number): void {
    if (Number(this.score.textContent) < round.score) bump(this.score);
    this.score.textContent = String(round.score);
    this.best.textContent = String(Math.max(bestScore, round.score));
    this.lines.textContent = String(round.lines);
    this.level.textContent = String(round.level);
    this.pauseButton.disabled = round.isOver;

    const next = round.nextOrder();
    const nextColor = PALETTE[(round.pieceCount + 1) % PALETTE.length];
    this.next.setAttribute('aria-label', `Следующая фигура: ${next}`);
    this.next.innerHTML = `<g fill="#${nextColor.toString(16).padStart(6, '0')}">${previewCells(SHAPES[next], 54, 28, 25)}</g>`;
  }

  updateFrame(round: Round): void {
    const stage = round.isOver ? 'over' : round.stage;
    if (this.root.dataset.stage !== stage) {
      this.root.dataset.stage = stage;
      this.field.setAttribute('aria-label', stage === 'draw'
        ? `Мастерская. Текущий заказ: ${round.order()}`
        : stage === 'place' ? 'Стакан' : 'Игровое поле');
    }
    this.warning.setVisible(!round.isOver && isSpawnAreaCrowded(round.grid));

    const alpha = workshopAlpha(round);
    for (const text of this.workshopTexts) text.setVisible(alpha > 0).setAlpha(alpha);
    if (alpha > 0) {
      this.seconds.setText(`${Math.ceil(round.drawMsLeft / 1000)} с`);
      // Совпавший заказ сразу покидает мастерскую.
      const needsFix = stage === 'draw' && round.snake.every(isInWorkshop);
      this.hint.setText(needsFix ? 'Продолжай движение' : round.rocks.length > 0 ? 'Обойди камни' : '');
    }
    this.updatePhase(round);
  }

  updateSound(): void {
    this.soundButton.setAttribute('aria-pressed', String(!isMuted()));
    this.soundButton.title = isMuted() ? 'Включить звук' : 'Выключить звук';
  }

  setPaused(paused: boolean): void {
    this.pauseButton.disabled = paused;
    this.soundButton.disabled = paused;
  }

  bumpLevel(): void {
    bump(this.level);
  }

  announce(text: string): void {
    this.notice = text;
    this.noticeUntil = this.scene.time.now + NOTICE_MS;
  }

  private updatePhase(round: Round): void {
    if (round.elapsedMs >= SESSION_GOAL_MS) {
      this.setPhase('Цель взята', 'Играй на рекорд', 1);
    } else if (round.lateWorkshop) {
      const progress = (round.elapsedMs - LATE_WORKSHOP_AT_MS) / (SESSION_GOAL_MS - LATE_WORKSHOP_AT_MS);
      this.setPhase('Испытание', `До цели ${formatTime(SESSION_GOAL_MS - round.elapsedMs)}`, progress, 'challenge');
    } else if (round.phase === 3) {
      this.setPhase('Фаза 3', `Испытание с ${formatTime(LATE_WORKSHOP_AT_MS)}`, round.elapsedMs / LATE_WORKSHOP_AT_MS);
    } else {
      const start = round.phase === 1 ? 0 : PHASE_2_AT_SCORE;
      const next = round.phase === 1 ? PHASE_2_AT_SCORE : PHASE_3_AT_SCORE;
      this.setPhase(`Фаза ${round.phase}`, `До фазы ${round.phase + 1} · ${next - round.score} очк.`, (round.score - start) / (next - start));
    }
  }

  private setPhase(title: string, detail: string, progress: number, kind = 'phase'): void {
    const description = this.scene.time.now < this.noticeUntil ? this.notice : detail;
    if (this.phaseTitle.textContent !== title) this.phaseTitle.textContent = title;
    if (this.phaseDetail.textContent !== description) this.phaseDetail.textContent = description;
    if (this.phase.dataset.kind !== kind) this.phase.dataset.kind = kind;
    const value = Math.max(0, Math.min(1, progress));
    if (this.progress.value !== value) this.progress.value = value;
  }
}

function bindButton(button: HTMLButtonElement, action: () => void, signal: AbortSignal): void {
  const stopGameKey = (event: KeyboardEvent): void => {
    // У кнопки остаётся нативная активация; пробел не попадает одновременно в игровой ввод.
    if (event.code === 'Space' || event.code === 'Enter') event.stopPropagation();
  };
  button.addEventListener('keydown', stopGameKey, { signal });
  button.addEventListener('keyup', stopGameKey, { signal });
  button.addEventListener('click', (event) => {
    if (event.detail > 0) button.blur();
    action();
  }, { signal });
}

function previewCells(cells: Cell[], centerX: number, centerY: number, size: number): string {
  const cols = cells.map((cell) => cell.col);
  const rows = cells.map((cell) => cell.row);
  const left = centerX - (Math.min(...cols) + Math.max(...cols) + 1) * size / 2;
  const top = centerY - (Math.min(...rows) + Math.max(...rows) + 1) * size / 2;
  return cells.map(({ col, row }) =>
    `<rect x="${left + col * size + 1}" y="${top + row * size + 1}" width="${size - 2}" height="${size - 2}" rx="${size * 0.16}"/>`,
  ).join('');
}

function drawRule(svg: SVGSVGElement, transformed: Cell[], label: string): void {
  const allowed = shapeOf(transformed) === shapeOf(RULE_FIGURE);
  const color = allowed ? theme.green : theme.danger;
  const mark = allowed ? 'm80 14 3 3 6-7' : 'm81 11 7 6m0-6-7 6';
  svg.setAttribute('aria-label', `${label}: ${allowed ? 'допустим' : 'меняет фигуру'}`);
  svg.innerHTML = `<g fill="currentColor" opacity=".65">${previewCells(RULE_FIGURE, 14, 14, 9)}</g>
    <path d="M32 14h12m-4-4 4 4-4 4" fill="none" stroke="currentColor" stroke-opacity=".7" stroke-width="1.5"/>
    <g fill="${color}" opacity=".72">${previewCells(transformed, 61, 14, 9)}</g>
    <path d="${mark}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function bump(element: HTMLElement): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  element.getAnimations().forEach((animation) => animation.cancel());
  element.animate(
    [{ transform: 'translateY(0)' }, { transform: 'translateY(-3px)', color: theme.green }, { transform: 'translateY(0)' }],
    { duration: 230, easing: 'ease-out' },
  );
}

function formatTime(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
