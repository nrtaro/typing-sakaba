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

/** 大物の札：ふだんは頭の左。左端が近づいたら、体の前を通って右へなめらかに移る */
export function deerLabelX(x: number, w: number, min: number) {
  const left = x - 24 - w;
  const right = x + 20;
  const t = Math.max(0, Math.min(1, (min + 14 - left) / 40));
  return left + (right - left) * t;
}
