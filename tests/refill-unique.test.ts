// おかわり（2品目）も、同時に出ている注文と料理・読みの最初の音が重ならない（Codex の指摘：同じ注文が二席に並ぶ）
import { describe, expect, it } from 'vitest';
import { botPlay } from './bot';
import { STANDARD_RULES } from '../src/core/daily';
import { firstMora } from '../src/core/shop';

describe('おかわりの2品目', () => {
  it('おかわりが必ず出る日でも、待っている注文どうしは料理も最初の音も重ならない', { timeout: 120000 }, () => {
    const rules = { ...STANDARD_RULES, refillChance: 1 };
    let dup = 0;
    for (let seed = 1; seed <= 24; seed++) {
      botPlay(seed, 'normal', rules, 5, null, (s) => {
        const waiting = s.shop.seats.filter((g): g is NonNullable<typeof g> => g?.state === 'wait');
        const moras = waiting.map((g) => firstMora(g.dish.kana));
        if (new Set(moras).size !== moras.length) dup++;
      });
    }
    expect(dup).toBe(0);
  });
});
