// フリック版の釣り合いを測る：sh scripts/mobile/balance.sh [回数]
// PC=1 で、同じ指標のPC版（ローマ字のボット）を測る。TUNE='{"easy":{"everyMult":2}}' で値を仮に変えて試せる。
import { writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { STANDARD_RULES } from '../../src/core/daily';
import { withFlick } from '../../src/core/flickStyle';
import type { PlaySession } from '../../src/core/session';
import { rankFor, difficultyOf, type DifficultyId } from '../../src/core/shopConfig';
import { botPlay } from '../../tests/bot';
import { PLAYERS, flickPlay } from '../../tests/flickBot';

const N = Number(process.env.N ?? 30);
const TUNE = JSON.parse(process.env.TUNE ?? '{}') as Record<string, object>;
const LEVELS: DifficultyId[] = ['easy', 'normal', 'hard'];

function measure(d: DifficultyId, who: string, play: (seed: number, tick: (s: PlaySession) => void) => PlaySession) {
  let ticks = 0, idle = 0, tense = 0, away = 0;
  const r = Array.from({ length: N }, (_, i) => play(i * 97 + 5, (s) => {
    ticks++;
    if (s.trip) { away++; return; }
    const wait = s.shop.seats.filter((g) => g?.state === 'wait');
    if (!wait.length) idle++;
    if (wait.some((g) => g!.wait / g!.maxWait < 0.3)) tense++;
  }).summary());
  const avg = (f: (x: (typeof r)[number]) => number, digits = 1) => +(r.reduce((a, x) => a + f(x), 0) / N).toFixed(digits);
  const ranks: Record<string, number> = {};
  for (const x of r) { const n = rankFor(x.score, difficultyOf(d)).name; ranks[n] = (ranks[n] ?? 0) + 1; }
  const pct = (n: number) => `${Math.round((n / ticks) * 100)}%`;
  return { d, who, yen: avg((x) => x.score, 0), served: avg((x) => x.served), angry: avg((x) => x.angry), trips: avg((x) => x.trips), combo: avg((x) => x.maxCombo), idle: pct(idle), tense: pct(tense), away: pct(away),
    ranks: ['C', 'B', 'A', 'S', 'SS', 'SSS'].filter((n) => ranks[n]).map((n) => `${n}${Math.round((ranks[n] / N) * 100)}`).join(' ') };
}

const CASES: [string, (typeof PLAYERS)['mid']][] = [
  ...Object.entries(PLAYERS),
  ['mid ミス2%', { ...PLAYERS.mid, miss: 0.02 }], ['mid ミス10%', { ...PLAYERS.mid, miss: 0.1 }],
];
// 難易度ごとに分けて、同時に測る
test.concurrent.each(LEVELS)('%s', async (d) => {
  const rows = process.env.PC ? [2, 3.5, 5, 8].map((kps) => measure(d, `PC ${kps}打/秒`, (seed, tick) => botPlay(seed, d, STANDARD_RULES, kps, null, tick)))
    : withFlick(() => { Object.assign(difficultyOf(d), TUNE[d]); return CASES.map(([k, p]) => measure(d, k, (seed, tick) => flickPlay(seed, d, STANDARD_RULES, p, { onTick: tick }))); });
  writeFileSync(`${process.env.OUT ?? 'node_modules/.balance'}.${d}.json`, JSON.stringify(rows));
  expect(rows.length).toBeGreaterThan(3);
});
