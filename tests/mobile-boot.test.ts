// スマホ版の起動：設定の切り替えが、ほかの部品より先に効くこと（席の数を入れた説明文が8席のままにならない）
import { expect, it } from 'vitest';

it('起動すると、方針の説明・席・難易度・繁盛記の目標がスマホ版の値になる', async () => {
  await import('../src/mobile/boot');
  const { POLICIES } = await import('../src/core/build');
  const { SHOP, difficultyOf } = await import('../src/core/shopConfig');
  const { goalFor } = await import('../src/core/run');
  expect(POLICIES.find((p) => p.id === 'yobikomi')!.text).toContain('6席が埋まっている');
  expect(JSON.stringify(POLICIES)).not.toContain('8席');
  expect(SHOP.seats).toBe(6);
  expect(difficultyOf('normal').everyMult).toBe(1.5);
  expect(goalFor(0, 1, 'joren')).toBe(5000);
});
