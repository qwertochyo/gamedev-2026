import './style.css';
import './menu.css';
import './game.css';
import { createGame } from './game/config';
import { setupMenu } from './menu';

const game = document.querySelector<HTMLElement>('#game')!;
setupMenu(() => {
  game.hidden = false;
  createGame('playfield');
});
