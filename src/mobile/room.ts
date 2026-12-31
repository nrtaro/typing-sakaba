// 縦の店内の背景。PC版の店内の絵を、引き伸ばさずに切り出して組み直す。
// 左上＝厨房、右＝窓と入り口、下＝床とじゅうたん。座標は基準（PC版の絵と同じ 1単位＝1/480幅）。
import type { Art } from '../ui/amber/art';

/** 絵の中の範囲（基準の座標） */
const KITCHEN_W = 151;
const WALL_TOP = 17;
/** 床板だけが写っている所 */
const PLANK = { x: 20, y: 170, w: 118, h: 38.4 };
const RUG = { x: 177, y: 107, w: 129, h: 102 };
/** 入り口の戸枠（足元の床は含めない）と、縦の店内での上端 */
const DOOR = { x: 448.5, y: 107, h: 89.5, top: 92 };
/** 窓のガラス（絵の中の位置）。縦の店内では、右の壁に出る分だけを使う */
const PANES = [[217, 255.6], [306, 344], [400.5, 439]];
const ROOM_BOTTOM = 310;

/** 店内を1枚の絵にする。width は基準の幅（240以上） */
export function buildRoom(art: Art, id: string, width: number): HTMLCanvasElement {
  const { img } = art.sheet(id);
  const k = img.naturalWidth / 480;
  const c = document.createElement('canvas');
  c.width = Math.round(width * k);
  c.height = Math.round((ROOM_BOTTOM - WALL_TOP) * k);
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const r = (n: number) => Math.round(n * k);
  // 絵の (sx,sy) から w×h を、店内の (x,y) へ同じ大きさで写す
  const put = (sx: number, sy: number, w: number, h: number, x: number, y: number) => {
    if (w > 0 && h > 0) g.drawImage(img, r(sx), r(sy), r(w), r(h), r(x), r(y - WALL_TOP), r(w), r(h));
  };
  // 床板を敷き詰める（1段ごとに横へずらして、継ぎ目をそろえない）
  // 隣どうしは鏡写しにして、つなぎ目で板の明るさと木目が切れないようにする
  for (let row = 0, y = 104; y < ROOM_BOTTOM; row++, y += PLANK.h) {
    let flip = row % 2 === 1;
    for (let x = -((row * 47) % PLANK.w); x < width; x += PLANK.w, flip = !flip) {
      if (!flip) { put(PLANK.x, PLANK.y, PLANK.w, PLANK.h, x, y); continue; }
      g.save();
      g.translate(r(x) + r(PLANK.w), 0);
      g.scale(-1, 1);
      g.drawImage(img, r(PLANK.x), r(PLANK.y), r(PLANK.w), r(PLANK.h), 0, r(y - WALL_TOP), r(PLANK.w), r(PLANK.h));
      g.restore();
    }
  }
  // 右側：壁と窓
  const rightW = width - KITCHEN_W;
  put(480 - rightW, WALL_TOP, rightW, 108 - WALL_TOP, KITCHEN_W, WALL_TOP);
  // 左側：厨房とカウンター。棚の柱は、足元の瓶の台まで切り出す
  put(0, WALL_TOP, KITCHEN_W, 118 - WALL_TOP, 0, WALL_TOP);
  put(142, 82, 15, 42, 142, 82);
  // カウンターの足元：元の絵の床まで四角く写さず、台の形だけを写して、床へ影を落とす
  const shade = (x: number, y: number, w: number, h: number, dx: number, dy: number) => {
    const f = g.createLinearGradient(r(x), r(y - WALL_TOP), r(x + dx), r(y + dy - WALL_TOP));
    f.addColorStop(0, 'rgba(24, 10, 6, 0.62)');
    f.addColorStop(1, 'rgba(24, 10, 6, 0)');
    g.fillStyle = f;
    g.fillRect(r(x), r(y - WALL_TOP), r(w), r(h));
  };
  shade(0, 150.8, 141, 7, 0, 7);
  shade(141, 124, 6, 26.8, 6, 0);
  put(0, 118, 141.4, 32.9, 0, 118);
  // じゅうたん：左半分を切り出し、右半分は鏡写しにする（明るさの違いによる筋と、横の植木の切れ端が出ない）
  const x0 = 8, y0 = DOOR.top + DOOR.h, y1 = 288;
  const half = width / 2 - x0;
  const rug = document.createElement('canvas');
  rug.width = r(half) + 1;
  rug.height = r(y1 - y0);
  const rg = rug.getContext('2d')!;
  // じゅうたんの左の縁は斜めなので、外側の床を写さないように切り抜く
  rg.beginPath();
  rg.moveTo(r(3.2), 0);
  rg.lineTo(rug.width, 0);
  rg.lineTo(rug.width, rug.height);
  rg.lineTo(r(0.6), rug.height);
  rg.clip();
  const cut = (sx: number, sy: number, w: number, h: number, x: number, y: number) => rg.drawImage(img, r(sx), r(sy), r(w), r(h), r(x), r(y), r(w), r(h));
  const row = (sy: number, h: number, y: number) => {
    for (let x = RUG.w; x < half; x += 60) cut(RUG.x + 60, sy, 61, h, x, y);
    cut(RUG.x, sy, Math.min(half + 1, RUG.w), h, 0, y);
  };
  const ch = RUG.h / 2;
  row(RUG.y + ch - 10, 20, ch - 1);
  row(RUG.y, ch, 0);
  row(RUG.y + ch, ch, y1 - y0 - ch);
  g.drawImage(rug, r(x0), r(y0 - WALL_TOP));
  g.save();
  g.translate(c.width, 0);
  g.scale(-1, 1);
  g.drawImage(rug, r(x0), r(y0 - WALL_TOP));
  g.restore();
  // 戸枠の上の樽は、下半分が戸枠で切れて浮いて見えるので、何もない腰板で隠す
  put(405, 79.5, 21, DOOR.top - 79, width - 28.5, 79.5);
  // 入り口は、じゅうたんより手前の壁
  put(DOOR.x, DOOR.y, 480 - DOOR.x, DOOR.h, width - (480 - DOOR.x), DOOR.top);
  // 戸枠の左の縁に残る植木の葉を、縁の板の色（すぐ右の列）で塗り直す
  const jamb = width - (480 - DOOR.x);
  g.drawImage(img, r(DOOR.x + 3), r(DOOR.y + 8), r(1), r(DOOR.h - 8), r(jamb), r(DOOR.top + 8 - WALL_TOP), r(2.6), r(DOOR.h - 8));
  // 戸口から床へ差す光。四角く切れないように、丸くぼかして重ねる（夜は外が暗いので差さない）
  if (!id.includes('night')) {
    g.save();
    g.beginPath();
    g.rect(0, r(y0 - WALL_TOP), c.width, c.height);
    g.clip();
    g.translate(c.width - r(6), r(y0 - WALL_TOP));
    g.scale(1, 0.75);
    const f = g.createRadialGradient(0, 0, 0, 0, 0, r(44));
    f.addColorStop(0, 'rgba(255, 232, 170, 0.62)');
    f.addColorStop(1, 'rgba(255, 232, 170, 0)');
    g.fillStyle = f;
    g.fillRect(-r(50), 0, r(60), r(60));
    g.restore();
  }
  return c;
}

/** 店内の絵のうち、カウンターの前板（おやじの腰から下を隠す） */
export const COUNTER = { x: 6, y: 113, w: 137, h: 40 };

/** 朝の窓：昼の青空を、朝焼けの色に染める（窓の外の景色で、朝と昼を見分けられるように） */
function dawn(g: CanvasRenderingContext2D, k: number, width: number) {
  const off = width - 480;
  g.save();
  for (const [x0, x1] of PANES) {
    const from = Math.max(KITCHEN_W, x0 + off);
    if (x1 + off <= from) continue;
    const y = 32 - WALL_TOP;
    const h = 28;
    g.globalCompositeOperation = 'color';
    const f = g.createLinearGradient(0, y * k, 0, (y + h) * k);
    f.addColorStop(0, 'rgba(240, 130, 110, 0.85)');
    f.addColorStop(0.7, 'rgba(255, 176, 90, 0.85)');
    f.addColorStop(1, 'rgba(255, 190, 110, 0)');
    g.fillStyle = f;
    g.fillRect(from * k, y * k, (x1 + off - from) * k, h * k);
    // 低い日の光
    g.globalCompositeOperation = 'screen';
    const sx = (x1 + off - 9) * k, sy = (y + 19) * k;
    const sun = g.createRadialGradient(sx, sy, 0, sx, sy, 15 * k);
    sun.addColorStop(0, 'rgba(255, 226, 150, 0.95)');
    sun.addColorStop(0.25, 'rgba(255, 190, 110, 0.55)');
    sun.addColorStop(1, 'rgba(255, 160, 90, 0)');
    g.fillStyle = sun;
    g.fillRect(from * k, y * k, (x1 + off - from) * k, h * k);
  }
  g.restore();
}

/** 時間帯の光を、描き置きの絵に一度だけ重ねる（毎コマ重ねると遅い） */
function tint(c: HTMLCanvasElement, light: 'morning' | 'noon' | 'night', width: number) {
  if (light === 'night') return;
  const g = c.getContext('2d')!;
  if (light === 'morning') dawn(g, c.width / width, width);
  g.globalCompositeOperation = 'source-atop';
  if (light === 'noon') {
    g.fillStyle = 'rgba(255, 242, 196, 0.12)';
    g.fillRect(0, 0, c.width, c.height);
    return;
  }
  g.fillStyle = 'rgba(58, 42, 106, 0.1)';
  g.fillRect(0, 0, c.width, c.height);
  const f = g.createLinearGradient(c.width, 0, c.width * 0.2, 0);
  f.addColorStop(0, 'rgba(255, 165, 82, 0.34)');
  f.addColorStop(1, 'rgba(255, 165, 82, 0)');
  g.fillStyle = f;
  g.fillRect(0, 0, c.width, c.height);
}

/** 絵を保管して、大きさが変わったときだけ作り直す */
export class Room {
  private readonly made = new Map<string, HTMLCanvasElement>();

  /** morning なら、窓から差す赤みのある光を重ねておく。夜でない昼は全体を明るくする */
  get(art: Art, id: string, width: number, light: 'morning' | 'noon' | 'night' = 'night') {
    const w = Math.ceil(width);
    const key = `${id}:${w}:${light}`;
    let c = this.made.get(key);
    if (!c) {
      if (this.made.size > 3) this.made.clear();
      c = buildRoom(art, id, w);
      tint(c, light, w);
      this.made.set(key, c);
    }
    return c;
  }
}
export const ROOM_Y = WALL_TOP;
export const ROOM_H = ROOM_BOTTOM - WALL_TOP;
