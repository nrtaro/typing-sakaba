// フリック版の釣り合いを測る：npx vitest run --config scripts/mobile/vitest.balance.ts
import { writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { NORMAL_RULES } from '../../src/core/daily';
import { withFlick } from '../../src/core/flickStyle';
import { rankFor, difficultyOf, type DifficultyId } from '../../src/core/shopConfig';
import { PLAYERS, flickPlay } from '../../tests/flickBot';

const N = Number(process.env.N ?? 30);
test('難易度 × 速さ', () => {
  const rows = withFlick(() => (['easy', 'normal', 'hard'] as DifficultyId[]).flatMap((d) => (Object.keys(PLAYERS) as (keyof typeof PLAYERS)[]).map((k) => {
    const r = Array.from({ length: N }, (_, i) => flickPlay(i * 97 + 5, d, NORMAL_RULES, PLAYERS[k]).summary());
    const avg = (f: (x: (typeof r)[number]) => number) => r.reduce((a, x) => a + f(x), 0) / N;
    const sorted = r.map((x) => x.score).sort((a, b) => a - b);
    const ranks: Record<string, number> = {};
    for (const x of r) { const n = rankFor(x.score, difficultyOf(d)).name; ranks[n] = (ranks[n] ?? 0) + 1; }
    return { d, k, yen: Math.round(avg((x) => x.score)), min: sorted[0], max: sorted[N - 1], served: +avg((x) => x.served).toFixed(1), angry: +avg((x) => x.angry).toFixed(1), trips: +avg((x) => x.trips).toFixed(1), combo: +avg((x) => x.maxCombo).toFixed(1), ranks: JSON.stringify(ranks) };
  })));
  console.table(rows);
  if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(rows, null, 1));
  expect(rows).toHaveLength(9);
});
