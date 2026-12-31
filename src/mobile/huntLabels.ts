// かりの札の並べ方（描画に依存しない計算だけ。テストから直接使う）

const GAP = 3;

/** 1列の札を、渡した順（左から）のまま、重ならず min〜max に収まるように並べる。元の位置からのずれは小さくする */
export function packRow(row: { x: number; w: number }[], min: number, max: number): number[] {
  const xs = row.map((q) => q.x);
  // 右端から詰め、次に左端から押し戻す
  let edge = max;
  for (let i = row.length - 1; i >= 0; i--) { xs[i] = Math.min(xs[i], edge - row[i].w); edge = xs[i] - GAP; }
  edge = min;
  for (let i = 0; i < row.length; i++) { xs[i] = Math.max(xs[i], edge); edge = xs[i] + row[i].w + GAP; }
  return xs;
}

/** 大物の札：ふだんは頭の左。左に入らなくなったら右。体の上には置かない（移る動きは描画側でなめらかにする） */
export function deerLabelX(x: number, w: number, min: number) {
  const left = x - 24 - w;
  return left < min ? x + 20 : left;
}

export interface RowItem { x: number; w: number; deer: boolean }

/** 1本の通り道の札の左端。row は獲物の位置の左から順。大物は、前を走る小物の札に当たらない側へ置く */
export function placeRow(row: RowItem[], min: number, max: number): number[] {
  const d = row.findIndex((q) => q.deer);
  if (d < 0) return packRow(row.map((q) => ({ x: q.x - q.w / 2, w: q.w })), min, max);
  const deer = row[d];
  const others = row.filter((q) => !q.deer);
  const xs = packRow(others.map((q) => ({ x: q.x - q.w / 2, w: q.w })), min, max);
  // 大物の札は、小物の体と札の両方をよける
  const free = (x: number) => x >= min && x + deer.w <= max && others.every((q, i) => x + deer.w + GAP <= Math.min(xs[i], q.x - 14) || x >= Math.max(xs[i] + q.w, q.x + 14) + GAP);
  const at = [deerLabelX(deer.x, deer.w, min), deer.x - 24 - deer.w, deer.x + 20].find(free);
  if (at === undefined && others.length) return packRow(row.map((q) => ({ x: q.x - q.w / 2, w: q.w })), min, max);
  xs.splice(d, 0, at ?? Math.max(min, Math.min(max - deer.w, deerLabelX(deer.x, deer.w, min))));
  return xs;
}

export type HuntMode = 'tall' | 'side' | 'kana';
/** 札の形：tall=取れる数を札の上に付ける／side=横に付ける／kana=さらに読みだけにする */
const FONT = { tall: 13, side: 11 };
/** 小物の体の高さと、札との間 */
export const RABBIT_H = 24;
export const TAIL = 4;

/**
 * 3本の通り道の足元の高さと、札の形。どの段の札も「上の段の獲物の足元」と「上の帯」にかからないものを、大きい順に選ぶ。
 * reading は読みの字の大きさ、top は上の帯の下端、bottom は手前の通り道の足元
 */
export function huntLanes(top: number, bottom: number, reading: number): { mode: HuntMode; font: number; y: [number, number, number]; card: number } {
  // 読みだけの札は、入る範囲で大きくする
  const kana = Math.max(reading, Math.min(14, (bottom - top - 3 * (RABBIT_H + TAIL + 10.3)) / 3));
  const font = { ...FONT, kana };
  const card = { tall: reading + 21.5, side: reading + 19.5, kana: kana + 7.5 };
  for (const mode of ['tall', 'side', 'kana'] as const) {
    const need = RABBIT_H + TAIL + card[mode] + (mode === 'tall' ? 10 : 0) + 2.8; // 2.8 は、同じ通り道の中での高さのゆれ
    const step = (bottom - top - need) / 2;
    if (step < need && mode !== 'kana') continue;
    const s = Math.min(step, need + 2);
    return { mode, font: font[mode], y: [bottom - 2 * s, bottom - s, bottom], card: card[mode] };
  }
  throw new Error('unreachable');
}
