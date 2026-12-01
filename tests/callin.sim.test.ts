// よびこみの測定：3つの形（決まった間隔／空席があれば呼ぶ／待っている注文がないときだけ呼ぶ）で、待ち時間・売上・怒った客を比べる
// npx vitest run tests/callin.sim.test.ts --silent=false
import { it } from 'vitest';
import { botPlay } from './bot';
import { NORMAL_RULES, CALLIN_RULES, type DayRules } from '../src/core/daily';
import type { DifficultyId } from '../src/core/shopConfig';

const FORMS: [string, DayRules][] = [['決まった間隔', NORMAL_RULES], ['空席で呼ぶ', CALLIN_RULES], ['手すきで呼ぶ', { ...CALLIN_RULES, callInIdle: true }]];

function measure(diff: DifficultyId, kps: number, rules: DayRules, seeds = 12) {
  let idle = 0, open = 0, idleMorning = 0, morning = 0, score = 0, served = 0, angry = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const s = botPlay(seed, diff, rules, kps, null, (ss) => {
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
  const rows: string[] = ['難易度 打/秒 形 | 作れる注文なし(全体/朝) | 売上 | 皿 | 怒り'];
  for (const diff of ['easy', 'normal', 'hard'] as DifficultyId[]) {
    for (const kps of [2, 3, 5, 7, 9, 12]) {
      for (const [name, rules] of FORMS) {
        const m = measure(diff, kps, rules);
        rows.push(`${diff} ${kps} ${name} | ${(m.idle * 100).toFixed(0)}% / ${(m.idleMorning * 100).toFixed(0)}% | ${m.score} | ${m.served} | ${m.angry}`);
      }
    }
  }
  console.log(rows.join('\n'));
}, 1_200_000);
