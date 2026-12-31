// 仮の値を並べて比べる：CASE="easy:slow" VARS='[{},{"waitMult":1.8}]' N=60 npx vitest run --config scripts/mobile/vitest.balance.ts scripts/mobile/tune.sim.ts
import { writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { STANDARD_RULES } from '../../src/core/daily';
import { withFlick } from '../../src/core/flickStyle';
import { difficultyOf, rankFor, type DifficultyId } from '../../src/core/shopConfig';
import { PLAYERS, flickPlay, type FlickPlayer } from '../../tests/flickBot';

const N = Number(process.env.N ?? 60);
/** 【想定する人】のほかに、いちばん遅い人と、同じキーを続けて押す人（料理名は約2.5倍の回数なので、1文字あたりの速さに直した値） */
const WHO: Record<string, FlickPlayer> = { ...PLAYERS, slowest: { sps: 0.8, miss: 0.08, think: 0.9 }, tap3: { sps: 3 / 2.5, miss: 0.05, think: 0.9 }, tap45: { sps: 4.5 / 2.5, miss: 0.05, think: 0.6 } };
const cases = (process.env.CASE ?? 'normal:mid').split(',').map((x) => x.split(':') as [DifficultyId, string]);
const vars = JSON.parse(process.env.VARS ?? '[{}]') as object[];
test('比べる', () => {
  const rows = withFlick(() => cases.flatMap(([d, k]) => vars.map((v) => {
    const diff = difficultyOf(d), keep = structuredClone(diff);
    Object.assign(diff, v);
    const run = (order: 'urgent' | 'late' | 'random') => {
      let tick = 0, wait = 0, none = 0, nt = 0, tense = 0;
      const r = Array.from({ length: N }, (_, i) => flickPlay(i * 97 + 5, d, STANDARD_RULES, WHO[k], { order, onTick: (s) => {
        if (s.trip) return;
        const w = s.shop.seats.filter((g) => g?.state === 'wait');
        if (s.shop.phaseIndex === 2) { nt++; if (w.some((g) => g!.wait / g!.maxWait < 0.3)) tense++; }
        if (s.shop.timeLeft <= 25) { tick++; wait += w.length; if (!w.length) none++; }
      } }).summary());
      const yen = Math.round(r.reduce((a, x) => a + x.score, 0) / N);
      const ranks: Record<string, number> = {};
      for (const x of r) { const n = rankFor(x.score, diff).name; ranks[n] = (ranks[n] ?? 0) + 1; }
      return { yen, angry: +(r.reduce((a, x) => a + x.angry, 0) / N).toFixed(1), last: `${(wait / tick).toFixed(1)}人/空${Math.round(none / tick * 100)}%`, tense: `${Math.round(tense / nt * 100)}%`,
        ranks: ['C', 'B', 'A', 'S', 'SS', 'SSS'].filter((n) => ranks[n]).map((n) => `${n}${Math.round(ranks[n] / N * 100)}`).join(' ') };
    };
    const u = run('urgent'), q = process.env.FAST ? null : run('random'), l = process.env.FAST ? null : run('late');
    for (const key of Object.keys(v)) if (!(key in keep)) delete (diff as unknown as Record<string, unknown>)[key];
    Object.assign(diff, keep);
    return { c: `${d}:${k}`, v: JSON.stringify(v), ...u, でたらめ: q?.yen, 余裕から: l?.yen, 差: q && `${((u.yen / q.yen - 1) * 100).toFixed(1)}%` };
  })));
  writeFileSync(process.env.OUT ?? 'node_modules/.tune.json', JSON.stringify(rows));
  expect(rows.length).toBeGreaterThan(0);
}, 300000);
