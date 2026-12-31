import { expect, it } from 'vitest';
import { STANDARD_RULES } from '../src/core/daily';
import { withFlick } from '../src/core/flickStyle';
import { fishCount } from '../src/core/minigames';
import { RUN_TUNE } from '../src/core/inputStyle';
import { Rng } from '../src/core/rng';
import { Shop } from '../src/core/shop';
import { difficultyOf } from '../src/core/shopConfig';

/** 残り left 秒から10秒間に来る客の数（席と列） */
const arrivals = (left: number) => {
  let n = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = new Shop(new Rng(seed), difficultyOf('normal'), STANDARD_RULES);
    s.clock = s.dayLength - left;
    for (let i = 0; i < 600; i++) s.update(1 / 60);
    n += s.queue.length + s.seats.filter(Boolean).length;
  }
  return n;
};

it('スマホ版は、閉店の25秒前から客が次々に来る。PC版は変わらない', () => {
  const pc = [arrivals(40), arrivals(24)];
  const phone = withFlick(() => [arrivals(40), arrivals(24)]);
  expect(phone[1]).toBeGreaterThan(phone[0] * 1.3);
  expect(Math.abs(pc[1] - pc[0])).toBeLessThan(pc[0] * 0.15);
});

it('スマホ版だけの値は、PC版へ戻すと消える', () => {
  const before = JSON.stringify([difficultyOf('hard'), RUN_TUNE]);
  const pc = fishCount(20, true, difficultyOf('hard'));
  expect(withFlick(() => fishCount(20, true, difficultyOf('hard')))).toBeLessThan(pc);
  expect(JSON.stringify([difficultyOf('hard'), RUN_TUNE])).toBe(before);
  expect(RUN_TUNE.dayCoins).toBe(3000);
});
