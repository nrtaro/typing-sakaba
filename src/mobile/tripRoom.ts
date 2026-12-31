// 調達の場面の背景。PC版の横長の絵を、縦画面で使う所だけ切り出す。温室だけは畑を詰めて組み直す。
import type { Art } from '../ui/amber/art';
import type { Screen } from '../ui/screen';
import type { TripId } from '../core/shopConfig';
import { FLOOR_BOTTOM, MW } from './screen';

/** 縦画面の x=0 に合わせる、元の絵の左端と、縦のずらし */
export const TRIP_CROP: Record<Exclude<TripId, 'gathering'>, { x: number; y: number }> = {
  fishing: { x: 38, y: 20 },
  hunting: { x: 14, y: 20 },
  trading: { x: 74, y: 20 },
};
/** 見える範囲（左右の端と下端）に合わせた、絵のずらし。人を絵の中の物に立たせるときも、これを使う */
export function tripCrop(kind: Exclude<TripId, 'gathering'>, x0: number, x1: number, y1: number) {
  const at = TRIP_CROP[kind];
  return {
    // 枠が広いときも、絵の外（黒い帯）が見えない所まで寄せる
    x: Math.max(-x0, Math.min(480 - x1, at.x)),
    // 絵の下端が見える高さなら、絵ごと下げる（端を引き伸ばすと縦じまになる）。上は空なので、伸ばしても目立たない
    y: Math.max(at.y, y1 - 270),
  };
}
/** 【女将の立ち位置】釣りの背景の絵の中の、足元の座標。桟橋の板の上で、手前の杭の頭に靴がかからない所 */
export const PIER = { x: 81, y: 143 };
/** 釣りの場面の縮め方と、女将の立ち位置・背の高さ。y0・w・y1 は、縮める前に見える上端・幅・下端 */
export function fishingFit(y0: number, w: number, y1: number) {
  const y = PIER.y + tripCrop('fishing', 0, MW, y1).y;
  // 【女将の頭の上に残す空】は、上の帯（24）の下に36
  const want = FLOOR_BOTTOM - (y0 + 24 + 36);
  // 背景の絵の幅（480）より外は見せない
  const k = Math.min(1, Math.max(0.66, w / 478, want / (FLOOR_BOTTOM - (y - 60))));
  // 縮めると背景は横にも寄るので、女将も桟橋の同じ板の上へ動かす
  const x = PIER.x - tripCrop('fishing', (MW - w / k) / 2, (MW + w / k) / 2, y1).x;
  // 縮めきれない横に広い画面では、女将だけを少し小さくする
  return { k, x, y, h: Math.max(44, Math.min(60, want / k - (FLOOR_BOTTOM - y))) };
}
/** 採取：畑の列の幅と、芽の高さ */
export const GARDEN = { rows: [196, 272], cell: (w: number) => Math.min(98, w / 3) };

const cache = new Map<string, HTMLCanvasElement>();

/** drop：上の帯に隠れる分だけ、奥のガラスと鉢を下げる */
function garden(art: Art, width: number, drop: number) {
  const key = `g${Math.ceil(width)}/${drop}`;
  let c = cache.get(key);
  if (c) return c;
  const { img } = art.sheet('bg-gathering');
  const k = img.naturalWidth / 480;
  c = document.createElement('canvas');
  c.width = Math.ceil(width * k);
  c.height = Math.round(310 * k);
  const g = c.getContext('2d')!;
  // 手前の土：畑の間と下の土を、上下のふちをぼかしながら少しずつ重ねる（継ぎ目と、同じ模様の並びを目立たせない）
  const strips = [{ x: 150, y: 226.5, w: 290, h: 9.5 }, { x: 152, y: 165.5, w: 280, h: 9.5 }];
  const blur = (sw: number, sh: number, draw: (tg: CanvasRenderingContext2D) => void, top: number, bottom: number) => {
    const t = document.createElement('canvas');
    t.width = Math.ceil(sw * k);
    t.height = Math.ceil(sh * k);
    const tg = t.getContext('2d')!;
    draw(tg);
    tg.globalCompositeOperation = 'destination-in';
    const f = tg.createLinearGradient(0, 0, 0, t.height);
    f.addColorStop(0, top ? 'transparent' : '#000');
    if (top) f.addColorStop(top / sh, '#000');
    f.addColorStop(1 - bottom / sh, '#000');
    f.addColorStop(1, 'transparent');
    tg.fillStyle = f;
    tg.fillRect(0, 0, t.width, t.height);
    return t;
  };
  const soils = strips.map((q) => blur(q.w, q.h, (tg) => tg.drawImage(img, q.x * k, q.y * k, q.w * k, q.h * k, 0, 0, q.w * k, q.h * k), 3, 3));
  g.fillStyle = '#6a3a1c';
  g.fillRect(0, 110 * k, c.width, c.height);
  for (let y = 108, i = 0; y < 310; y += 5, i++) {
    const q = strips[i % 2];
    // 横の始まりは段ごとに散らす。1段おきに左右を裏返す
    const from = -((i * 127) % q.w);
    for (let x = from; x < width; x += q.w - 4) {
      g.save();
      g.translate((x + (i % 4 > 1 ? q.w : 0)) * k, y * k);
      g.scale(i % 4 > 1 ? -1 : 1, 1);
      g.drawImage(soils[i % 2], 0, 0);
      g.restore();
    }
  }
  // 奥のガラスと棚と、その足元の土。下のふちをぼかして、手前の土につなぐ
  const sx = Math.max(0, Math.min(480 - width, 268 - width / 2));
  g.drawImage(blur(width, 121, (tg) => tg.drawImage(img, sx * k, 0, width * k, 121 * k, 0, 0, width * k, 121 * k), 0, 7), 0, drop * k);
  // 畑：6つを、元の絵から1つずつ写す。まわりの土は、ふちをぼかしてなじませる
  const cell = GARDEN.cell(width);
  const beds = [[[152, 122, 90], [251, 122, 90], [350, 122, 90]], [[142, 176, 94], [249, 176, 94], [358, 176, 96]]];
  beds.forEach((row, r) => row.forEach(([bx, by, bw], n) => {
    const h = r ? 50 : 45;
    const t = document.createElement('canvas');
    t.width = Math.ceil(cell * k);
    t.height = Math.ceil(h * k);
    const tg = t.getContext('2d')!;
    tg.drawImage(img, bx * k, by * k, bw * k, h * k, 0, 0, t.width, t.height);
    tg.globalCompositeOperation = 'destination-in';
    for (const [x1, y1] of [[t.width, 0], [0, t.height]]) {
      const f = tg.createLinearGradient(0, 0, x1, y1);
      const edge = (3 * k) / (x1 || y1);
      f.addColorStop(0, 'transparent'); f.addColorStop(edge, '#000'); f.addColorStop(1 - edge, '#000'); f.addColorStop(1, 'transparent');
      tg.fillStyle = f;
      tg.fillRect(0, 0, t.width, t.height);
    }
    g.drawImage(t, (width / 2 + (n - 1.5) * cell) * k, (GARDEN.rows[r] - (r ? 29 : 28)) * k);
  }));
  cache.clear();
  cache.set(key, c);
  return c;
}

export function drawTripRoom(sc: Screen, art: Art, kind: TripId) {
  const e = sc.ext;
  if (kind === 'gathering') {
    const c = garden(art, e.w, Math.round(Math.max(0, Math.min(22, e.y0 + 24 - 86))));
    const k = c.width / Math.ceil(e.w);
    const y0 = Math.max(0, e.y0);
    if (e.y0 < 0) sc.PR(e.x0, e.y0, e.w, 1 - e.y0, '#cfe0b4');
    sc.blit(c, 0, y0 * k, c.width, (e.y1 - y0) * k, e.x0, y0, e.w, e.y1 - y0);
    return;
  }
  const { img } = art.sheet(`bg-${kind}`);
  const k = img.naturalWidth / 480;
  const at = tripCrop(kind, e.x0, e.x1, e.y1);
  const sy = Math.max(0, e.y0 - at.y);
  const h = Math.min(270, e.y1 - at.y) - sy;
  sc.blit(img, (e.x0 + at.x) * k, sy * k, e.w * k, h * k, e.x0, at.y + sy, e.w, h);
  // 絵より上は、端の1段を引き伸ばしてつなぐ
  if (e.y0 < at.y) sc.blit(img, (e.x0 + at.x) * k, 0, e.w * k, 2, e.x0, e.y0, e.w, at.y - e.y0 + 0.5);
}
