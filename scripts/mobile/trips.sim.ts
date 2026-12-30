// 調達4種の持ち帰りを測る：npx vitest run --config scripts/mobile/vitest.balance.ts scripts/mobile/trips.sim.ts
import { writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { withFlick } from '../../src/core/flickStyle';
import { inputStyle } from '../../src/core/inputStyle';
import { createMinigame, GatheringGame } from '../../src/core/minigames';
import { Rng } from '../../src/core/rng';
import { difficultyOf, TRIPS, type DifficultyId } from '../../src/core/shopConfig';

function one(id: (typeof TRIPS)[number]['id'], d: DifficultyId, seed: number, p: { sps: number; miss: number; think: number }) {
  const g = createMinigame(id, new Rng(seed * 7919 + 3), difficultyOf(d));
  const rng = new Rng(seed);
  let wait = p.think;
  for (let i = 0; i < 60 * 60 && !g.finished; i++) {
    g.update(1 / 60);
    g.drainEvents();
    if ((wait -= 1 / 60) > 0 || g.finished) continue;
    const live = g.input.active[0];
    const t = (g.targets() as { id: string; kana: string }[]).find((x) => !(g instanceof GatheringGame) || !!g.sprouts.find((s) => s.id === x.id)?.ing);
    const m = live?.matcher ?? (t && inputStyle.matcher(t.kana, d === 'easy'));
    if (!m) { wait = 0.1; continue; }
    const ok = 'strokes' in m ? (m.strokes as string)[0] : (m as { remaining: string }).remaining[0];
    g.key(live && rng.next() < p.miss ? (inputStyle.typable.test('q') ? 'q' : 'ぬ') : ok);
    wait += 1 / p.sps;
    if (!g.input.active.length) wait += p.think;
  }
  return Object.values(g.result().gains).reduce((a: number, n) => a + (n ?? 0), 0);
}
const N = 60;
const table = (who: Record<string, { sps: number; miss: number; think: number }>) => (['easy', 'normal', 'hard'] as DifficultyId[]).flatMap((d) => Object.entries(who).map(([k, p]) => {
  const row: Record<string, string | number> = { d, who: k };
  for (const t of TRIPS) { const r = Array.from({ length: N }, (_, i) => one(t.id, d, i + 1, p)); row[t.text] = +(r.reduce((a, b) => a + b, 0) / N).toFixed(1); }
  return row;
}));
test('調達4種の持ち帰り（個）', () => {
  const pc = table({ 'PC 3.5打': { sps: 3.5, miss: 0.05, think: 0.5 }, 'PC 5打': { sps: 5, miss: 0.05, think: 0.4 }, 'PC 8打': { sps: 8, miss: 0.03, think: 0.25 } });
  const sp = withFlick(() => table({ slow: { sps: 1.2, miss: 0.05, think: 0.9 }, mid: { sps: 2.2, miss: 0.05, think: 0.6 }, fast: { sps: 3.5, miss: 0.05, think: 0.4 } }));
  console.table([...pc, ...sp]);
  writeFileSync('node_modules/.trips.json', JSON.stringify([...pc, ...sp]));
  expect(sp.length).toBe(9);
});
