// 自己ベストとの比べ（ゴースト）：ベストの営業で、同じ時刻にいくら売っていたか
import type { DayRecord } from './save';
import { DAY_LENGTH } from './shopConfig';

/** 【ベストの推移を残す間隔】営業中、この秒数ごとに売上を残す（3分で18点） */
export const PACE_STEP = 10;

/**
 * ベストの営業の、clock 秒の時点の売上。残した点の間は直線でつなぐ（0秒は0円、最後の点のあとは閉店の売上へ）。
 * 推移を残していない古い記録は、閉店の売上まで一定の速さで増えたものとみなす
 */
/** 保存された推移が使える形か（壊れた保存や古い記録は false） */
export function validPace(p: unknown): p is number[] {
  return Array.isArray(p) && p.length > 0 && p.every((v) => typeof v === 'number' && Number.isFinite(v));
}

/** 【比べない幅】差がこの額（またはベストの1%の大きいほう）より小さいうちは、色を付けない */
export const PACE_EVEN = 50;
export function paceState(diff: number, bestScore: number): 'ahead' | 'behind' | 'even' {
  const band = Math.max(PACE_EVEN, bestScore * 0.01);
  return Math.abs(diff) < band ? 'even' : diff > 0 ? 'ahead' : 'behind';
}

export function paceAt(best: DayRecord, clock: number): number {
  const pts: [number, number][] = [[0, 0], ...(validPace(best.pace) ? best.pace : []).map((v, i): [number, number] => [(i + 1) * PACE_STEP, v])];
  const last = pts[pts.length - 1];
  if (last[0] < DAY_LENGTH) pts.push([DAY_LENGTH, best.score]);
  const t = Math.max(0, Math.min(DAY_LENGTH, clock));
  for (let i = 1; i < pts.length; i++) {
    const [t0, v0] = pts[i - 1];
    const [t1, v1] = pts[i];
    if (t <= t1) return t1 === t0 ? v1 : v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
  }
  return best.score;
}
