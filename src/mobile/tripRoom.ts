// 調達の場面の背景。PC版の横長の絵を、縦画面で使う所だけ切り出す。温室だけは畑を詰めて組み直す。
import type { Art } from '../ui/amber/art';
import type { Screen } from '../ui/screen';
import type { TripId } from '../core/shopConfig';

/** 縦画面の x=0 に合わせる、元の絵の左端と、縦のずらし */
export const TRIP_CROP: Record<Exclude<TripId, 'gathering'>, { x: number; y: number }> = {
  fishing: { x: 38, y: 20 },
  hunting: { x: 14, y: 20 },
  trading: { x: 74, y: 20 },
};
/** 採取：畑の列の幅と、芽の高さ */
export const GARDEN = { rows: [196, 272], cell: (w: number) => Math.min(98, w / 3) };

const cache = new Map<string, HTMLCanvasElement>();

function garden(art: Art, width: number) {
  const key = `g${Math.ceil(width)}`;
  let c = cache.get(key);
  if (c) return c;
  const { img } = art.sheet('bg-gathering');
  const k = img.naturalWidth / 480;
  c = document.createElement('canvas');
  c.width = Math.ceil(width * k);
  c.height = Math.round(310 * k);
  const g = c.getContext('2d')!;
  const put = (sx: number, sy: number, sw: number, sh: number, x: number, y: number, w = sw, h = sh) => g.drawImage(img, sx * k, sy * k, sw * k, sh * k, x * k, y * k, w * k + 1, h * k + 1);
  // 奥のガラスと棚
  const sx = Math.max(0, Math.min(480 - width, 268 - width / 2));
  put(sx, 0, width, 116, 0, 0);
  // 手前の土：畑の下の土を、上下に折り返しながら並べる（段の境目の明るさがそろい、継ぎ目が見えない）
  const soil = { x: 146, y: 227, w: 290, h: 13 };
  for (let y = 119, i = 0; y < 310; y += soil.h, i++) {
    g.save();
    g.translate(0, (i % 2 ? y + soil.h : y) * k);
    g.scale(1, i % 2 ? -1 : 1);
    for (let x = -((i >> 1) * 83 % soil.w); x < width; x += soil.w) put(soil.x, soil.y, soil.w, soil.h, x, 0);
    g.restore();
  }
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
    const c = garden(art, e.w);
    const k = c.width / Math.ceil(e.w);
    const y0 = Math.max(0, e.y0);
    if (e.y0 < 0) sc.PR(e.x0, e.y0, e.w, 1 - e.y0, '#cfe0b4');
    sc.blit(c, 0, y0 * k, c.width, (e.y1 - y0) * k, e.x0, y0, e.w, e.y1 - y0);
    return;
  }
  const { img } = art.sheet(`bg-${kind}`);
  const k = img.naturalWidth / 480;
  // 枠が広いときも、絵の外（黒い帯）が見えない所まで寄せる
  const at = { ...TRIP_CROP[kind] };
  at.x = Math.max(-e.x0, Math.min(480 - e.x1, at.x));
  // 絵の下端が見える高さなら、絵ごと下げる（端を引き伸ばすと縦じまになる）。上は空なので、伸ばしても目立たない
  at.y = Math.max(at.y, e.y1 - 270);
  const sy = Math.max(0, e.y0 - at.y);
  const h = Math.min(270, e.y1 - at.y) - sy;
  sc.blit(img, (e.x0 + at.x) * k, sy * k, e.w * k, h * k, e.x0, at.y + sy, e.w, h);
  // 絵より上は、端の1段を引き伸ばしてつなぐ
  if (e.y0 < at.y) sc.blit(img, (e.x0 + at.x) * k, 0, e.w * k, 2, e.x0, e.y0, e.w, at.y - e.y0 + 0.5);
}
