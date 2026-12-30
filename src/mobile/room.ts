// 縦の店内の背景。PC版の店内の絵を、引き伸ばさずに切り出して組み直す。
// 左上＝厨房、右＝窓と入り口、下＝床とじゅうたん。座標は基準（PC版の絵と同じ 1単位＝1/480幅）。
import type { Art } from '../ui/amber/art';

/** 絵の中の範囲（基準の座標） */
const KITCHEN_W = 151;
const WALL_TOP = 17;
/** 床板だけが写っている所 */
const PLANK = { x: 28, y: 163, w: 108, h: 58 };
const RUG = { x: 177, y: 106, w: 258, h: 103 };
const DOOR = { x: 451, y: 112, h: 96 };
const ROOM_BOTTOM = 310;
const BLEND = 14;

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
  const soft = (sx: number, sy: number, w: number, h: number, x: number, y: number) => {
    const t = document.createElement('canvas');
    t.width = r(w);
    t.height = r(h);
    const tg = t.getContext('2d')!;
    tg.drawImage(img, r(sx), r(sy), r(w), r(h), 0, 0, r(w), r(h));
    const fade = tg.createLinearGradient(0, 0, r(BLEND * 2), 0);
    fade.addColorStop(0, 'transparent');
    fade.addColorStop(1, '#000');
    tg.globalCompositeOperation = 'destination-in';
    tg.fillStyle = fade;
    tg.fillRect(0, 0, t.width, t.height);
    g.drawImage(t, r(x), r(y - WALL_TOP));
  };
  // 床板を敷き詰める（1段ごとに横へずらして、継ぎ目をそろえない）
  for (let row = 0, y = 104; y < ROOM_BOTTOM; row++, y += PLANK.h) {
    for (let x = -((row * 47) % PLANK.w); x < width; x += PLANK.w) put(PLANK.x, PLANK.y, PLANK.w, PLANK.h, x, y);
  }
  // 右側：壁・窓と、入り口の横の植木
  const rightW = width - KITCHEN_W;
  put(480 - rightW, WALL_TOP, rightW, 106 - WALL_TOP, KITCHEN_W, WALL_TOP);
  put(438, 100, 42, 70, width - 42, 100);
  // 左側：厨房とカウンター
  put(0, WALL_TOP, KITCHEN_W, 118 - WALL_TOP, 0, WALL_TOP);
  put(0, 118, 143, 35, 0, 118);
  // じゅうたん：左右と上下の半分ずつを切り出し、足りない真ん中だけ足す
  const x0 = 8, x1 = width - 8, y0 = 170, y1 = 288;
  const cw = Math.min((x1 - x0) / 2, RUG.w / 2), ch = Math.min((y1 - y0) / 2, RUG.h / 2);
  const mid = RUG.y + RUG.h / 2;
  const half = (sy: number, h: number, y: number) => {
    if (x1 - x0 > RUG.w) for (let x = x0 + cw; x < x1 - cw; x += 60) put(RUG.x + 100, sy, Math.min(61, x1 - cw - x + 1), h, x, y);
    put(RUG.x, sy, cw + BLEND, h, x0, y);
    // 右半分は左端をぼかして重ね、明るさの違いによる縦の筋を消す
    soft(RUG.x + RUG.w - cw - BLEND, sy, cw + BLEND, h, x1 - cw - BLEND, y);
  };
  const gap = y1 - y0 - ch * 2;
  if (gap > 0) half(mid - gap / 2, gap + 1, y0 + ch);
  half(RUG.y, ch + .5, y0);
  half(RUG.y + RUG.h - ch, ch, y1 - ch);
  // 絵の右端に残る植木の切れ端を床板で隠す
  put(PLANK.x, PLANK.y, 12, PLANK.h, width - 12, 206);
  put(PLANK.x, PLANK.y, 9, PLANK.h, width - 9, 206 + PLANK.h);
  // 入り口は、じゅうたんより手前の壁
  put(DOOR.x, DOOR.y, 480 - DOOR.x, DOOR.h, width - (480 - DOOR.x), DOOR.y);
  return c;
}

/** 店内の絵のうち、カウンターの前板（おやじの腰から下を隠す） */
export const COUNTER = { x: 6, y: 113, w: 137, h: 40 };

/** 絵を保管して、大きさが変わったときだけ作り直す */
export class Room {
  private readonly made = new Map<string, HTMLCanvasElement>();

  get(art: Art, id: string, width: number) {
    const w = Math.ceil(width);
    const key = `${id}:${w}`;
    let c = this.made.get(key);
    if (!c) {
      if (this.made.size > 3) this.made.clear();
      c = buildRoom(art, id, w);
      this.made.set(key, c);
    }
    return c;
  }
}
export const ROOM_Y = WALL_TOP;
export const ROOM_H = ROOM_BOTTOM - WALL_TOP;
