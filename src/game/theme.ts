import '../style.css';

const tokens = getComputedStyle(document.documentElement);
const token = (name: string): string => tokens.getPropertyValue(name).trim();

export const colorInt = (hex: string): number => Number.parseInt(hex.slice(1), 16);

export const theme = {
  font: token('--game-font'),
  background: token('--menu-bg'),
  text: token('--menu-text'),
  muted: token('--menu-muted'),
  green: token('--menu-green'),
  orange: token('--menu-orange'),
  line: token('--menu-line'),
  panel: token('--game-panel'),
  danger: token('--game-danger'),
};
