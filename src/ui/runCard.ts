// 繁盛記の結果を1枚の絵にする（X などに貼るための画像。1200x675＝16:9）
import { FAMILY_COLOR, MAX_LEVEL } from '../core/build';
import type { RunSummary } from '../core/run';
import { C } from './palette';
import { HASHTAG, runCardModel } from './share';

export const CARD_W = 1200;
export const CARD_H = 675;
/** 字の縦のそろえ方。スマホ版は、ブラウザーでずれない土台の線に替える（rise は字の大きさに対する割合） */
export const cardText: { baseline: CanvasTextBaseline; rise: number } = { baseline: 'top', rise: 0 };
const FONT = "'DotGothic16', 'MS Gothic', monospace";

/** 結果の絵を描いた canvas を返す。bg は店の絵（読み込めていれば、暗くして背景に敷く。何のゲームか一目で分かるように） */
export function paintRunCard(s: RunSummary, bg: HTMLImageElement | null = null): HTMLCanvasElement {
  const m = runCardModel(s);
  const cv = document.createElement('canvas');
  cv.width = CARD_W;
  cv.height = CARD_H;
  const g = cv.getContext('2d')!;
  const text = (t: string, x: number, y: number, size: number, col: string, align: CanvasTextAlign = 'left', max?: number) => {
    g.font = `${size}px ${FONT}`;
    g.textAlign = align;
    g.textBaseline = cardText.baseline;
    // 長い文字は幅に収まるまで小さくする
    while (max && g.measureText(t).width > max && size > 12) { size -= 2; g.font = `${size}px ${FONT}`; }
    y += size * cardText.rise;
    g.fillStyle = '#1a0e08';
    g.fillText(t, x + 3, y + 3);
    g.fillStyle = col;
    g.fillText(t, x, y);
  };
  const panel = (x: number, y: number, w: number, h: number, fill: string, line: string) => {
    g.fillStyle = fill;
    g.fillRect(x, y, w, h);
    g.strokeStyle = line;
    g.lineWidth = 4;
    g.strokeRect(x + 2, y + 2, w - 4, h - 4);
  };
  // 背景：店の明かりのような、暗い木目に暖かい光
  g.fillStyle = C.bg;
  g.fillRect(0, 0, CARD_W, CARD_H);
  if (bg && bg.naturalWidth > 0) {
    // ドット絵なのでぼかさずに、画面いっぱいに切り取って敷き、文字が読めるように暗くする
    g.imageSmoothingEnabled = false;
    const k = Math.max(CARD_W / bg.naturalWidth, CARD_H / bg.naturalHeight);
    const w = bg.naturalWidth * k;
    const h = bg.naturalHeight * k;
    g.drawImage(bg, (CARD_W - w) / 2, (CARD_H - h) / 2, w, h);
    g.imageSmoothingEnabled = true;
    g.fillStyle = 'rgba(23,16,28,0.62)';
    g.fillRect(0, 0, CARD_W, CARD_H);
  }
  const glow = g.createRadialGradient(CARD_W / 2, 180, 40, CARD_W / 2, 180, 620);
  glow.addColorStop(0, m.cleared ? 'rgba(255,190,90,0.45)' : 'rgba(110,130,180,0.4)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, CARD_W, CARD_H);
  for (let y = 520; y < CARD_H; y += 36) { g.fillStyle = 'rgba(165,100,60,0.18)'; g.fillRect(0, y, CARD_W, 2); }
  // 見出し
  text('タイピング酒場　繁盛記', 60, 40, 40, C.gold);
  text(m.status, 60, 96, 32, m.cleared ? C.gold3 : C.blue3);
  // 店の名前
  text(m.shop, CARD_W / 2, 160, 76, C.w, 'center', CARD_W - 120);
  // 方針5つ：系統の色の札に名前と段階
  const n = Math.max(1, m.policies.length);
  const cw = 200;
  const gap = 16;
  const x0 = CARD_W / 2 - (n * cw + (n - 1) * gap) / 2;
  m.policies.forEach((p, i) => {
    const x = x0 + i * (cw + gap);
    const col = FAMILY_COLOR[p.family];
    panel(x, 280, cw, 120, 'rgba(36,23,14,0.95)', col);
    text(p.name, x + cw / 2, 304, 28, C.w, 'center', cw - 20);
    text('◆'.repeat(p.lv) + '◇'.repeat(Math.max(0, MAX_LEVEL - p.lv)), x + cw / 2, 352, 26, col, 'center');
  });
  if (!m.policies.length) text('方針なし', CARD_W / 2, 320, 32, C.gray, 'center');
  // 一番の皿と合計
  panel(120, 430, 440, 120, 'rgba(36,23,14,0.95)', C.gold2);
  text('一番の皿', 150, 448, 28, C.cream2);
  text(m.best, 530, 480, 56, C.gold, 'right');
  panel(640, 430, 440, 120, 'rgba(36,23,14,0.95)', C.gold2);
  text('合計の売上', 670, 448, 28, C.cream2);
  text(m.total, 1050, 480, 56, C.gold3, 'right', 360);
  text(HASHTAG, CARD_W - 60, 600, 30, C.cream, 'right');
  return cv;
}

/** 結果の絵を画像として保存する（遊ぶ人が札を選んだときだけ） */
export function saveRunCard(s: RunSummary, bg: HTMLImageElement | null = null) {
  const cv = paintRunCard(s, bg);
  cv.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `typing-sakaba-hanjoki-noren${s.loop}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, 'image/png');
}
