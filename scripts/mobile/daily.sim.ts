// ひがわりを測る：28日ぶんを、難易度×速さで1回ずつ
import { writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { dailyConditions, defaultPrep, rulesFor } from '../../src/core/daily';
import { dailyRanks, withFlick } from '../../src/core/flickStyle';
import { difficultyOf, rankFor, type DifficultyId } from '../../src/core/shopConfig';
import { PLAYERS, flickPlay } from '../../tests/flickBot';
test('ひがわり', () => {
  const rows = withFlick(() => (['easy', 'normal', 'hard'] as DifficultyId[]).flatMap((d) => (['slow', 'mid', 'fast'] as const).map((k) => {
    const r = Array.from({ length: 28 }, (_, i) => {
      const date = `2027-01-${String(i + 1).padStart(2, '0')}`;
      const conds = dailyConditions(date), rules = rulesFor(conds, d, date);
      const s = flickPlay(i + 1, d, rules, PLAYERS[k], { prep: rules.prepBudget > 0 ? defaultPrep(rules) : null }).summary();
      return { rank: rankFor(s.score, dailyRanks(difficultyOf(d), conds)).name, conds: conds.map((c) => c.id).join('+'), s };
    });
    const y = r.map((x) => x.s.score).sort((a, b) => a - b);
    const low = [...r].sort((a, b) => a.s.score - b.s.score)[0];
    return { d, k, yen: Math.round(y.reduce((a, b) => a + b) / 28), min: y[0], max: y[27], angry: +(r.reduce((a, x) => a + x.s.angry, 0) / 28).toFixed(1), low: low.conds, ranks: ['C', 'B', 'A', 'S', 'SS', 'SSS'].map((n) => `${n}${Math.round(r.filter((x) => x.rank === n).length / 0.28)}`).join(' ') };
  })));
  writeFileSync('node_modules/.daily.json', JSON.stringify(rows));
  expect(rows).toHaveLength(9);
});
