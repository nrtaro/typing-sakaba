// 繁盛記の入口：はじめの方針を8つにしたとき、初回の挑戦の結果が下がらないか（npx vitest run tests/gate.sim.test.ts --silent=false）
import { it } from 'vitest';
import { botRun, prefer, RANDOM } from './runBot';
import { FORMER_STARTERS, emptyMeta } from '../src/core/run';

const SEEDS = 24;
const SLOW = prefer('遅い人向け', ['yoyaku', 'matome', 'mouippai', 'sekkachi', 'ryoshusho', 'yobikomi', 'shikomi', 'nushi']);

it('はじめの方針 8つ と 18 の比べ', () => {
  const rows = ['打/秒 選び方 方針 | クリア率 | 平均の到達日（1〜4）'];
  for (const kps of [3, 3.5, 4.5, 6]) {
    for (const strat of [RANDOM, SLOW]) {
      for (const all of [false, true]) {
        let clears = 0, days = 0;
        for (let seed = 1; seed <= SEEDS; seed++) {
          const meta = emptyMeta();
          if (all) meta.policies = [...FORMER_STARTERS];
          const r = botRun(seed * 7 + 3, strat, kps, 0.05, 1, meta);
          if (r.cleared) clears++;
          days += r.cleared ? 4 : r.day + 1;
        }
        rows.push(`${kps} ${strat.name} ${all ? '18' : '8'} | ${Math.round((clears / SEEDS) * 100)}% | ${(days / SEEDS).toFixed(2)}`);
      }
    }
  }
  console.log(rows.join('\n'));
}, 1_200_000);
