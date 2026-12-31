// 縦画面用の描画面。基準の幅は240（PC版は480）。高さは、置かれた枠に合わせて変わる。
// 下端（手前のテーブル）をそろえ、背の高い画面ほど上（天井側）が広く見える。
import { Screen } from '../ui/screen';
import { C, type Color } from '../ui/palette';

/** 店内の基準の幅と、これより低くは切らない高さ（手前の卓〜おやじの頭） */
export const MW = 240;
export const MIN_H = 206;
/** 店内の下端（手前の机の足元の少し下） */
export const FLOOR_BOTTOM = 290;
/** おやじの頭の上端 */
const HEAD_Y = 78;
/** 横に広げる上限（これより広い枠では、全体を大きくして上を切る） */
const MAX_W = 420;

/**
 * 【字の上端から土台の線まで】字の大きさに対する割合。
 * Canvas の「上端そろえ」は、Safari と Chrome で基準が違う（このフォントでは約0.28字ぶん）。
 * 土台の線でそろえて、どのブラウザーでも同じ高さに描く。
 */
export const RISE = 0.908;

export class PortraitScreen extends Screen {
  /** 見えている範囲の上端（基準の座標） */
  top = 0;
  /** 下のボタンやキーで隠れる高さ（CSS の px）。その分だけ店内を上げる */
  under = 0;

  setUnder(px: number) {
    if (Math.abs(px - this.under) < 1) return;
    this.under = px;
    this.fit();
  }

  /** 上の px（CSS）が看板で隠れるとき、おやじの頭がその下に出るように店内を下げる */
  showBelow(px: number) {
    const s = this.S / Math.min(3, window.devicePixelRatio || 1);
    this.setUnder(-Math.max(0, FLOOR_BOTTOM - this.vh - (HEAD_Y - px / s)) * s);
  }

  /** 測った文字の幅（基準の座標）。同じ札の字を毎コマ測り直さない */
  private readonly widths = new Map<string, number>();

  /** 下端の中央をそろえたまま、k 倍に縮めて描く（低い画面で、場面を広く見せる）。中では ext も広がる */
  zoomed(k: number, draw: () => void) {
    if (k === 1) { draw(); return; }
    const { S, vw, vh, DX, DY } = this;
    const bottom = vh - DY;
    this.S = S * k;
    this.vw = vw / k;
    this.vh = vh / k;
    this.DX = (this.vw - MW) / 2;
    this.DY = this.vh - bottom;
    try { draw(); } finally { Object.assign(this, { S, vw, vh, DX, DY }); }
  }

  override W(text: string, size: number) {
    const key = `${size}|${text}`;
    let w = this.widths.get(key);
    if (w === undefined) {
      if (this.widths.size > 600) this.widths.clear();
      w = super.W(text, size);
      this.widths.set(key, w);
    }
    return w;
  }

  override T(text: string, x: number, y: number, size: number, col: Color, align: CanvasTextAlign = 'left', alpha = 1) {
    const { ctx } = this;
    const at = this.toDevice(x, y);
    this.font(size);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = col;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, at.x, at.y + size * this.S * RISE);
    ctx.globalAlpha = 1;
  }

  override TB(text: string, x: number, y: number, size: number, col: Color, align: CanvasTextAlign = 'center', stroke: Color = C.ink, alpha = 1) {
    const { ctx } = this;
    const at = this.toDevice(x, y);
    const base = at.y + size * this.S * RISE;
    this.font(size);
    ctx.globalAlpha = alpha;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = Math.max(2, this.S * 1.3);
    ctx.strokeStyle = stroke;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, at.x, base);
    ctx.fillStyle = col;
    ctx.fillText(text, at.x, base);
    ctx.globalAlpha = 1;
  }

  override fit() {
    this.widths?.clear();
    const box = this.canvas.parentElement?.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cw = Math.max(1, Math.round((box?.width || window.innerWidth) * dpr));
    const ch = Math.max(1, Math.round((box?.height || window.innerHeight) * dpr));
    if (this.canvas.width !== cw) this.canvas.width = cw;
    if (this.canvas.height !== ch) this.canvas.height = ch;
    // とても横長の枠では、左右に黒い帯が出ないところまで広げる
    this.S = Math.max(Math.min(cw / MW, ch / MIN_H), cw / MAX_W);
    this.vw = Math.min(MAX_W, cw / this.S);
    this.vh = ch / this.S;
    this.DX = (this.vw - MW) / 2;
    // 高さに余裕があれば、手前の床も少し見せる
    const hidden = Math.min(this.vh * 0.6, (this.under * dpr) / this.S);
    const bottom = FLOOR_BOTTOM + Math.max(0, Math.min(14, (this.vh - hidden - 260) * 0.4)) + hidden;
    this.top = bottom - this.vh;
    this.DY = -this.top;
    this.OX = Math.round((cw - this.vw * this.S) / 2);
    this.OY = 0;
    this.version++;
  }
}
