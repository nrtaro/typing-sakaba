// スマホ版の入口。設定の切り替え（boot）を、ほかの部品より先に読む。
import './boot';
import './style.css';
import { FONT_TEXT } from '../ui/fontText';
import { MobileGame } from './game';
import { MobileUI } from './ui';

export async function startMobile() {
  document.documentElement.dataset.input = 'flick';
  document.getElementById('legal-link')?.remove();
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const root = document.createElement('main');
  root.className = 'mb';
  const stage = document.createElement('div');
  stage.className = 'stage';
  document.body.append(root);
  root.append(stage);
  stage.append(canvas);
  canvas.style.cssText = 'width:100%;height:100%;outline:none';
  const game = new MobileGame(canvas);
  game.ui = new MobileUI(game, root, stage);
  // iOS は、指を離したときの操作でしか音を始められない
  for (const t of ['touchend', 'pointerup', 'click']) window.addEventListener(t, () => game.sound.unlock());
  await Promise.allSettled([document.fonts.load('16px "DotGothic16"', FONT_TEXT)]);
  (game.sc as { fit(): void }).fit();
  performance.mark('game:fonts-ready');
  if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) (window as unknown as { __game: MobileGame }).__game = game;
}
