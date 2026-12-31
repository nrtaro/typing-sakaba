// 出す順の効き目と、時間帯ごとの忙しさを測る：npx vitest run --config scripts/mobile/vitest.balance.ts scripts/mobile/strategy.sim.ts
import { writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { STANDARD_RULES } from '../../src/core/daily';
import { withFlick } from '../../src/core/flickStyle';
import type { PlaySession } from '../../src/core/session';
import type { DifficultyId } from '../../src/core/shopConfig';
import { PLAYERS, flickPlay } from '../../tests/flickBot';

const N = 60;
const CASES: [DifficultyId, keyof typeof PLAYERS][] = [['easy', 'slow'], ['normal', 'mid'], ['normal', 'fast'], ['hard', 'fast']];
test('出す順と時間帯', () => {
  const rows = withFlick(() => CASES.map(([d, k]) => {
    const play = (order: 'urgent' | 'late' | 'random', onTick?: (s: PlaySession) => void) =>
      Math.round(Array.from({ length: N }, (_, i) => flickPlay(i * 97 + 5, d, STANDARD_RULES, PLAYERS[k], { order, onTick }).summary().score).reduce((a, b) => a + b) / N);
    const ph = [0, 1, 2].map(() => ({ t: 0, wait: 0, tense: 0 }));
    const urgent = play('urgent', (s) => {
      if (s.trip) return;
      const p = ph[s.shop.phaseIndex], w = s.shop.seats.filter((g) => g?.state === 'wait');
      p.t++; p.wait += w.length; if (w.some((g) => g!.wait / g!.maxWait < 0.3)) p.tense++;
    });
    return { d, k, 急ぐ順: urgent, でたらめ: play('random'), 余裕から: play('late'), 待つ客: ph.map((p) => (p.wait / p.t).toFixed(1)).join('→'), 急ぎ: ph.map((p) => `${Math.round((p.tense / p.t) * 100)}%`).join('→') };
  }));
  console.table(rows);
  writeFileSync('node_modules/.strategy.json', JSON.stringify(rows));
  expect(rows).toHaveLength(4);
}, 300000);
