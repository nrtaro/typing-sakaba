// スマホ版の起動：部品がどの順番で読まれても、席の数・説明・難易度がスマホ版の値になること。
// 本番ビルドでは、まとめ方によって部品が切り替えより先に実行される（以前はここで練習が止まった）。
import { expect, it } from 'vitest';
import { POLICIES } from '../src/core/build';
import { goalFor } from '../src/core/run';
import { NORMAL_RULES } from '../src/core/daily';
import { PlaySession } from '../src/core/session';
import { SHOP, difficultyOf } from '../src/core/shopConfig';
import { withFlick } from '../src/core/flickStyle';
import { secondSeat, setupTutorial, tutorialStep } from '../src/ui/tutorial';

const text = () => POLICIES.find((p) => p.id === 'yobikomi')!.text;

it('先に部品を読み込んでから切り替えても、すべてスマホ版の値になり、終わるとPC版へ戻る', () => {
  expect(text()).toContain('8席が埋まっている');
  withFlick(() => {
    expect(text()).toContain('6席が埋まっている');
    expect(JSON.stringify(POLICIES)).not.toContain('8席');
    expect(SHOP.seats).toBe(6);
    expect(secondSeat()).toBeLessThan(SHOP.seats);
    expect(difficultyOf('normal').everyMult).toBe(1.5);
    expect(goalFor(0, 1, 'joren')).toBe(5000);
  });
  expect(text()).toContain('8席が埋まっている');
  expect(secondSeat()).toBe(6);
});

it('練習の2人目は、6席の店の中に座る', () => withFlick(() => {
  const s = new PlaySession(1, difficultyOf('normal'), NORMAL_RULES, null);
  const t = setupTutorial(s, 'afterAle');
  t.t = 1;
  tutorialStep(t, s, 1 / 60);
  expect(s.shop.seats).toHaveLength(6);
  expect(s.shop.seats[secondSeat()]?.dish.id).toBe('grilledFish');
}));
