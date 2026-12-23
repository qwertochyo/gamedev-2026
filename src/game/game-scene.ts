import Phaser from 'phaser';
import { fallMsForLevel, type Dir } from './logic';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE, drawBackground, drawRound } from './draw';
import { celebrateLines, celebrateOrder, flashCells, gameOverFeedback, levelUpFeedback } from './effects';
import { Hud } from './hud';
import { IS_TOUCH, setupInput, type KeyIntent } from './input';
import { Round, type GameOverReason, type RoundEvents } from './round';
import { hasExtraOrderTime, loadBestScore, saveBestScore } from './storage';
import { showGameOverCard, showPauseScreen } from './ui';
import { toggleMuted, unlockSound } from './sound';

const MAX_FRAME_DELTA_MS = 100; // защита от рывка после переключения вкладки
const GAME_OVER_DELAY_MS = 800; // пауза перед карточкой конца: видно, что произошло
const PHASE_NEWS: Record<number, string> = {
  2: 'Меньше времени на заказ',
  3: 'Обходи камни в мастерской',
};

/**
 * Змейтрис. Сцена связывает части игры: партия ⇄ пауза → конец → «Ещё раз».
 *
 * Партия и правила — round.ts (+ формулы и настройки в logic.ts), ввод — input.ts,
 * панель — hud.ts, эффекты — effects.ts, рисование — draw.ts, экраны — ui.ts, рекорд — storage.ts.
 */
export class GameScene extends Phaser.Scene {
  private round!: Round;
  private board!: Phaser.GameObjects.Graphics;
  private hud!: Hud;

  // Состояние сцены. Phaser не пересоздаёт сцену при restart(), поэтому оно сбрасывается в create(),
  // а партия просто создаётся заново — new Round().
  private bestScore = 0;
  private isPaused = false;
  private canRestart = false;
  private pauseScreen: ReturnType<typeof showPauseScreen> | null = null;

  constructor() {
    super('GameScene');
  }

  create(): void {
    this.round = new Round(this.roundEvents(), hasExtraOrderTime());
    this.bestScore = loadBestScore();
    this.isPaused = false;
    this.canRestart = false;
    this.pauseScreen = null;

    // Камера растягивает игровое поле на увеличенный холст.
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    drawBackground(this.add.graphics());
    this.board = this.add.graphics();
    this.hud = new Hud(this, () => this.pause(), () => this.toggleSound());
    this.hud.update(this.round, this.bestScore);
    setupInput(this, {
      onKey: (intent) => this.handleKey(intent),
      onSwipe: (dir) => this.handleDir(dir),
      onTap: () => this.handleTap(),
      onHidden: () => this.pause(), // свернули вкладку — игра ждёт на паузе
    });
  }

  update(_time: number, delta: number): void {
    // На паузе правила стоят: змейка, фигура и таймеры не двигаются
    if (!this.isPaused && !this.round.isOver) {
      this.round.tick(Math.min(delta, MAX_FRAME_DELTA_MS));
    }
    drawRound(this.board, this.round, this.time.now);
    this.hud.updateFrame(this.round);
  }

  /** Как сцена откликается на события партии. */
  private roundEvents(): RoundEvents {
    return {
      onOrderDone: (points) => celebrateOrder(this, points),
      onFreeze: (cells) => flashCells(this, cells),
      onLinesCleared: (rows, points) => celebrateLines(this, rows, points),
      onLevelUp: (oldLevel, newLevel) => {
        levelUpFeedback();
        this.hud.bumpLevel();
        this.hud.announce(fallMsForLevel(newLevel) < fallMsForLevel(oldLevel) ? 'Фигуры падают быстрее' : 'Новый уровень');
      },
      onPhaseChange: (phase) => this.hud.announce(PHASE_NEWS[phase] ?? ''),
      onSessionGoal: () => this.hud.announce('10:00 · Испытание пройдено'),
      onScoreChange: () => this.hud.update(this.round, this.bestScore),
      onGameOver: (reason) => this.gameOver(reason),
    };
  }

  // ---------- поток игры ----------

  /** Переключение звука из панели, паузы или с клавиатуры. */
  private toggleSound(): void {
    toggleMuted();
    this.hud.updateSound();
    this.pauseScreen?.updateSound();
  }

  /** Esc: поставить на паузу или продолжить. После конца игры не действует. */
  private togglePause(): void {
    if (this.isPaused) this.resume();
    else this.pause();
  }

  private pause(): void {
    if (this.round.isOver || this.isPaused) return;
    this.isPaused = true;
    this.hud.setPaused(true);
    this.pauseScreen = showPauseScreen(this, () => this.resume(), () => this.toggleSound());
  }

  private resume(): void {
    if (!this.isPaused) return;
    this.isPaused = false;
    this.hud.setPaused(false);
    this.pauseScreen?.close();
    this.pauseScreen = null;
  }

  private gameOver(reason: GameOverReason): void {
    const { score, lines, level } = this.round;
    const isNewBest = score > this.bestScore;
    if (isNewBest) {
      this.bestScore = score;
      saveBestScore(score);
    }
    this.hud.update(this.round, this.bestScore);
    gameOverFeedback(this);

    const info = { title: reason.title, reason: reason.text, score, lines, level, bestScore: this.bestScore, isNewBest };
    // Небольшая пауза: игрок успевает увидеть, что произошло
    this.time.delayedCall(GAME_OVER_DELAY_MS, () => {
      showGameOverCard(this, info, IS_TOUCH, () => this.restart());
      this.canRestart = true;
    });
  }

  private restart(): void {
    if (!this.canRestart) return;
    this.canRestart = false;
    this.scene.restart();
  }

  // ---------- ввод ----------

  /** Esc — пауза, M — звук; стрелки рисуют и двигают, пробел роняет; после конца — R, Enter, пробел. */
  private handleKey(intent: KeyIntent): void {
    unlockSound(); // браузер включает звук только после действия игрока
    if (intent.type === 'pause') {
      this.togglePause();
      return;
    }
    if (intent.type === 'mute') {
      this.toggleSound();
      return;
    }
    if (this.round.isOver) {
      if (intent.type === 'restart' || intent.type === 'drop') this.restart();
      return;
    }
    if (intent.type === 'dir') this.handleDir(intent.dir);
    if (intent.type === 'drop') this.handleDrop();
  }

  /** Касание без свайпа: уронить фигуру. */
  private handleTap(): void {
    unlockSound();
    this.handleDrop();
  }

  /** Стрелка или свайп: в мастерской шагает голова змейки, в стакане двигается или крутится фигура. Во время превращения — ничего. */
  private handleDir(dir: Dir): void {
    if (this.isPaused) return;
    this.round.steer(dir);
  }

  /** Пробел или тап: уронить фигуру в стакане. */
  private handleDrop(): void {
    if (this.isPaused) return;
    this.round.drop();
  }
}
