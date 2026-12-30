// 繁盛記の釣り合いを測る：sh scripts/mobile/balance.sh 繁盛記（PC=1 でPC版、RUN='{"goal":[0.5,0.7,0.8,0.8]}' で仮の値）
import { writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { emptyMeta } from '../../src/core/run';
import { RUN_TUNE } from '../../src/core/inputStyle';
import { withFlick } from '../../src/core/flickStyle';
import { allMeta, botRun, BUILDS, NONE, RANDOM } from '../../tests/runBot';

const SEEDS = [11, 23, 37, 41, 59, 67, 83, 97];
const PC = !!process.env.PC;
const WHO = PC ? [['PC 4.5', 4.5, 0.06, 0.5], ['PC 6.5', 6.5, 0.04, 0.35], ['PC 9', 9, 0.03, 0.25]] as const
  : [['slow', 1.2, 0.05, 0.9], ['mid', 2.2, 0.05, 0.6], ['fast', 3.5, 0.05, 0.4], ['expert', 5, 0.03, 0.3]] as const;
const CASES = WHO.flatMap((w) => ([['方針なし', [NONE], emptyMeta, 1], ['でたらめ', [RANDOM], emptyMeta, 1], ['組み方9種', BUILDS, allMeta, 1], ['組み方9種 のれん3', BUILDS, allMeta, 3], ['組み方9種 のれん6', BUILDS, allMeta, 6]] as const).map((c) => [w, c] as const));
const part = Number(process.env.PART ?? 0), parts = Number(process.env.PARTS ?? 1);

test('繁盛記', () => {
  const go = () => CASES.filter((_, i) => i % parts === part).map(([[who, kps, miss, think], [name, strats, meta, loop]]) => {
    Object.assign(RUN_TUNE, JSON.parse(process.env.RUN ?? '{}'));
    const seeds = strats.length > 1 ? SEEDS.slice(0, 4) : SEEDS;
    const r = strats.flatMap((st) => seeds.map((s) => botRun(s, st, kps, miss, loop, meta(), false, think)));
    const day = (d: number) => { const x = r.flatMap((b) => b.days[d] ? [b.days[d]] : []); return x.length ? `${Math.round(x.reduce((a, y) => a + y.sales / y.goal, 0) / x.length * 100)}%(${Math.round(x.length / r.length * 100)})` : '-'; };
    const all = r.flatMap((b) => b.days);
    return { i: CASES.findIndex((c) => c[0][0] === who && c[1][0] === name), who, name, clear: `${Math.round(r.filter((b) => b.cleared).length / r.length * 100)}%`, d1: day(0), d2: day(1), d3: day(2), d4: day(3), angry: +(all.reduce((a, d) => a + d.angry, 0) / all.length).toFixed(1) };
  });
  const rows = PC ? go() : withFlick(go);
  writeFileSync(`${process.env.OUT ?? 'node_modules/.run'}.${part}.json`, JSON.stringify(rows));
  expect(rows.length).toBeGreaterThan(0);
}, 300000);
