// よびこみの測定：速く打つ人が「作れる注文がない」時間と売上（npx vitest run tests/callin.sim.test.ts --silent=false）
import { it } from 'vitest';
import { botPlay } from './bot';
import { NORMAL_RULES, CALLIN_RULES } from '../src/core/daily';
import { PHASES } from '../src/core/shopConfig';
import type { DifficultyId } from '../src/core/shopConfig';

function measure(diff: DifficultyId, kps: number, callIn: boolean, seeds = 12) {
  let idle = 0, open = 0, idleMorning = 0, morning = 0, score = 0, served = 0, angry = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const s = botPlay(seed, diff, callIn ? CALLIN_RULES : NORMAL_RULES, kps, null, (ss) => {
      if (ss.trip) return;
      const shop = ss.shop;
      const can = shop.seats.some((g) => g?.state === 'wait' && !shop.canMake(g.dish).length);
      open++;
      if (!can) idle++;
      if (shop.phaseIndex === 0) { morning++; if (!can) idleMorning++; }
    });
    score += s.shop.score; served += s.shop.stats.served; angry += s.shop.stats.angry;
  }
  return { idle: idle / open, idleMorning: idleMorning / Math.max(1, morning), score: Math.round(score / seeds), served: +(served / seeds).toFixed(1), angry: +(angry / seeds).toFixed(1) };
}

it('よびこみの測定', () => {
  void PHASES;
  const rows: string[] = ['難易度 打/秒 ルール | 作れる注文なし(全体/朝) | 売上 | 皿 | 怒り'];
  for (const diff of ['easy', 'normal', 'hard'] as DifficultyId[]) {
    for (const kps of [3, 5, 7, 9, 12]) {
      for (const callIn of [false, true]) {
        const m = measure(diff, kps, callIn);
        rows.push(`${diff} ${kps} ${callIn ? 'よびこみ' : 'ふつう'} | ${(m.idle * 100).toFixed(0)}% / ${(m.idleMorning * 100).toFixed(0)}% | ${m.score} | ${m.served} | ${m.angry}`);
      }
    }
  }
  console.log(rows.join('\n'));
}, 600_000);
