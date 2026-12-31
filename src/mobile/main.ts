// スマホ版の入口。席の数や難易度の切り替え（useFlick）は、読み込む前に src/main.ts が済ませている。
import './style.css';
import './skin.css';
import './play.css';
import './festive.css';
import { FONT_TEXT } from '../ui/fontText';
import { MobileGame } from './game';
import { MobileUI } from './ui';
import { RISE } from './screen';
import { cardText } from '../ui/runCard';

export async function startMobile() {
  document.documentElement.dataset.input = 'flick';
  Object.assign(cardText, { baseline: 'alphabetic', rise: RISE });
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
  canvas.setAttribute('aria-label', 'タイピング酒場。フリック入力で料理を出すゲーム');
  const game = new MobileGame(canvas);
  game.ui = new MobileUI(game, root, stage);
  // iOS は、指を離したときの操作でしか音を始められない
  for (const t of ['touchend', 'pointerup', 'click']) window.addEventListener(t, () => game.sound.unlock());
  await Promise.allSettled([document.fonts.load('16px "DotGothic16"', FONT_TEXT)]);
  (game.sc as { fit(): void }).fit();
  performance.mark('game:fonts-ready');
  // 動作確認用。本番ビルドでは、手元のサーバーで ?debug を付けたときだけ（公開先では使えない）
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (import.meta.env.DEV || (local && new URLSearchParams(location.search).has('debug'))) (window as unknown as { __game: MobileGame }).__game = game;
}
