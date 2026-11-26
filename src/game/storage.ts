// Рекорд и настройки в localStorage. На игровых порталах и в приватном режиме хранилище бывает недоступно —
// тогда они просто не сохраняются, а игра работает дальше.

const BEST_SCORE_KEY = 'zmeytris-best-score';
const MUTED_KEY = 'zmeytris-muted';
const SHAKE_DISABLED_KEY = 'zmeytris-shake-disabled';
const EXTRA_ORDER_TIME_KEY = 'zmeytris-extra-order-time';

let shakeDisabled = loadFlag(SHAKE_DISABLED_KEY);
let extraOrderTime = loadFlag(EXTRA_ORDER_TIME_KEY);

export function loadBestScore(): number {
  try {
    return Number(localStorage.getItem(BEST_SCORE_KEY)) || 0;
  } catch {
    return 0;
  }
}

export function saveBestScore(score: number): void {
  try {
    localStorage.setItem(BEST_SCORE_KEY, String(score));
  } catch {
    // рекорд просто не сохранится
  }
}

/** Выключил ли игрок звук в прошлый раз. */
export function loadMuted(): boolean {
  return loadFlag(MUTED_KEY);
}

export function saveMuted(muted: boolean): void {
  saveFlag(MUTED_KEY, muted);
}

export function isShakeEnabled(): boolean {
  return !shakeDisabled;
}

export function toggleShake(): void {
  shakeDisabled = !shakeDisabled;
  saveFlag(SHAKE_DISABLED_KEY, shakeDisabled);
}

export function hasExtraOrderTime(): boolean {
  return extraOrderTime;
}

export function toggleExtraOrderTime(): void {
  extraOrderTime = !extraOrderTime;
  saveFlag(EXTRA_ORDER_TIME_KEY, extraOrderTime);
}

function loadFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function saveFlag(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // Настройка действует до закрытия страницы.
  }
}
