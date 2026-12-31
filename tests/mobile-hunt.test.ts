// 狩り（スマホ版）：札・三角・獲物が重ならないこと。模擬の狩りを流し、描画と同じ計算で位置を求めて数える
import { describe, expect, it } from 'vitest';
import { HUNTING, HuntingGame } from '../src/core/minigames';
import { Rng } from '../src/core/rng';
import { difficultyOf } from '../src/core/shopConfig';
import { HUNT_PAD, huntLanes, placeRow, TAIL } from '../src/mobile/huntLabels';

type Box = { id: string; what: string; x: number; y: number; w: number; h: number };
const hit = (a: Box, b: Box) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;

// [名前, 上の帯の下端, 左端, 右端, 読みの字]。実際の画面で測った値
const SCREENS: [string, number, number, number, number][] = [
  ['320×568', 108, -37.7, 277.7, 11], ['375×667', 108, -24.1, 264.1, 8.6], ['412×730', 108, -14.1, 254.1, 8.6],
  ['375×812', 73.4, 0, 240, 8.6], ['430×932', 44.9, 0, 240, 8.6], ['320×480', 110.6, -90, 330, 11],
];

describe('狩りの札と獲物（スマホ版）', () => {
  it.each(SCREENS)('%s：上の帯に入らず、段どうしで重ならない', (_, top, _l, _r, reading) => {
    const { y, card, mode, rabbit } = huntLanes(top, 284, reading);
    const above = rabbit + TAIL + card + (mode === 'tall' ? 10 : 0);
    expect(y[0] - above - 1.4).toBeGreaterThanOrEqual(top - 0.01);
    expect(y[1] - above - 1.4).toBeGreaterThanOrEqual(y[0] + 1.4 - 0.01);
  });

  it.each(SCREENS)('%s：どの画面でも、読みを付けたまま本文を大きく出す', (_, top, _l, _r, reading) => {
    const l = huntLanes(top, 284, reading);
    expect(l.font).toBeGreaterThanOrEqual(11);
    expect(l.font).toBeGreaterThanOrEqual(l.reading);
    // 読みは、画面の上で10px相当より小さくしない
    expect(l.reading).toBeGreaterThanOrEqual(reading * 0.9);
    expect(l.card).toBeCloseTo(HUNT_PAD[l.mode] + l.reading + l.font + 3);
  });

  it.each(SCREENS)('%s：札が、ほかの札・獲物・三角にほとんどかからない', (name, top, x0, x1, reading) => {
    const { mode, font, reading: read, rabbit, y: lanes, card } = huntLanes(top, 284, reading);
    let frames = 0; const bad: Record<string, number> = {};
    for (const d of ['easy', 'normal', 'hard'] as const) for (let seed = 1; seed <= 30; seed++) {
      const g = new HuntingGame(new Rng(seed), difficultyOf(d));
      for (let i = 0; i < 60 * 11; i++) {
        g.update(1 / 60);
        if (i % 6) continue;
        const boxes: Box[] = [];
        for (const band of [0, 1, 2]) {
          const row = g.prey.filter((p) => p.band === band).map((p) => {
            const deer = p.kind === 'deer', from = deer ? 82 : 50, [lo, hi] = HUNTING.bands[band];
            const text = Math.max(p.word.kana.length * Math.min(read, 92 / p.word.kana.length), p.word.text.length * font) + 10;
            const side = !deer && mode !== 'tall';
            return { id: p.id, deer, x: from + p.x * (x1 - from), y: lanes[band] + (p.lane - (lo + hi) / 2) * 20, w: side ? Math.max(34, text) + 25 : Math.max(deer ? 72 : 44, text) };
          }).filter((p) => p.x < x1 - 3).sort((a, b) => a.x - b.x);
          const xs = row.length ? placeRow(row, band ? Math.max(x0 + 3, 48) : x0 + 3, x1 - 3) : [];
          row.forEach((p, k) => {
            const tall = p.deer ? 48 : rabbit, ch = card;
            const cy = p.deer ? p.y - tall + 6 : p.y - tall - TAIL - ch;
            boxes.push({ id: p.id, what: '札', x: xs[k], y: cy, w: p.w, h: ch });
            // 大物の角と足は細いので、体の部分で見る
            boxes.push(p.deer ? { id: p.id, what: '獲物', x: p.x - 14, y: p.y - 30, w: 32, h: 22 } : { id: p.id, what: '獲物', x: p.x - 11, y: p.y - rabbit + 2, w: 22, h: rabbit - 3 });
            if (!p.deer) boxes.push({ id: p.id, what: '三角', x: Math.max(xs[k] + 5, Math.min(xs[k] + p.w - 30, p.x)) - 3, y: cy + ch, w: 6, h: TAIL });
          });
        }
        frames++;
        const seen = new Set<string>();
        boxes.forEach((a, m) => boxes.forEach((b, n) => { if (n > m && hit(a, b) && !(a.what === '獲物' && b.what === '獲物')) seen.add([a.what, b.what].sort().join('と')); }));
        for (const k of seen) bad[k] = (bad[k] ?? 0) + 1;
      }
    }
    const rate = (k: string) => (bad[k] ?? 0) / frames;
    console.log(name, mode, font.toFixed(1), Object.entries(bad).map(([k, v]) => `${k} ${(100 * v / frames).toFixed(1)}%`).join('、') || '重なりなし');
    expect(rate('三角と札')).toBe(0);
    expect(rate('三角と獲物')).toBe(0);
    expect(rate('札と札')).toBe(0);
    expect(rate('札と獲物')).toBeLessThan(0.05);
  });
});
