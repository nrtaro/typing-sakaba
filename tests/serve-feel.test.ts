// 提供の手応え：ヒットストップの強さ・皿の音のいちばん上・かけ合わせと型の演出は初回だけ
import { describe, expect, it, vi } from 'vitest';
import {
  HITSTOP_BASE, HITSTOP_CAP, HITSTOP_MAX, dishTop, duckFor, firstOnly, hitstopFor,
} from '../src/ui/serveFeel';
import type { ServeEvent } from '../src/core/shop';
import { PREVIEW_GOLD, PREVIEW_SILVER } from '../src/core/dishPrice';

vi.mock('../src/ui/sprites', () => ({ FAM: {}, ICON: {}, PORTRAIT: {}, WALKERS: [], guestSprite: () => null }));

const serve = (o: Partial<ServeEvent> = {}): ServeEvent => ({ type: 'serve', seat: 0, gain: 100, combo: 1, ...o });

describe('ヒットストップの強さ', () => {
  it('ふつうの1皿は【提供のヒットストップ】（4コマ。ユーザーが見本で決めた、最初の仮の値の2倍）', () => {
    expect(HITSTOP_BASE).toBeCloseTo(4 / 60, 5);
    expect(hitstopFor(serve())).toBeCloseTo(HITSTOP_BASE, 5);
  });

  it('結果が大きい皿ほど長い：銀 < 金 < 上限', () => {
    const plain = hitstopFor(serve());
    const silver = hitstopFor(serve({ paid: PREVIEW_SILVER }));
    const gold = hitstopFor(serve({ paid: PREVIEW_GOLD }));
    const cap = hitstopFor(serve({ paid: 30, capped: true }));
    expect(silver).toBeGreaterThan(plain);
    expect(gold).toBeGreaterThan(silver);
    expect(cap).toBeGreaterThan(gold);
  });

  it('コンボの演出が豪華なほど長い', () => {
    expect(hitstopFor(serve({ combo: 15 }))).toBeGreaterThan(hitstopFor(serve({ combo: 7 })));
    expect(hitstopFor(serve({ combo: 7 }))).toBeGreaterThan(hitstopFor(serve({ combo: 2 })));
  });

  it('秘伝・宴会、はじめての発見（型は、かけ合わせより大きい）でも長くなる', () => {
    const plain = hitstopFor(serve());
    expect(hitstopFor(serve({ hiden: true }))).toBeGreaterThan(plain);
    const pair = hitstopFor(serve({ pair: 'a+b' }));
    expect(pair).toBeGreaterThan(plain);
    expect(hitstopFor(serve({ set: 'set:x' }))).toBeGreaterThan(pair);
  });

  it('まとめ出しのついでの皿では止めない（打った皿だけ）', () => {
    expect(hitstopFor(serve({ chain: 1, paid: PREVIEW_GOLD }))).toBe(0);
  });

  it('全部重なっても【ヒットストップの上限】まで', () => {
    expect(HITSTOP_MAX).toBeCloseTo(0.4, 5);
    expect(hitstopFor(serve({ combo: 30, paid: 30, capped: true, hiden: true, banquet: true, set: 's' }))).toBeCloseTo(HITSTOP_MAX, 5);
    expect(HITSTOP_CAP).toBeGreaterThan(0);
  });

});

describe('皿の音のいちばん上（上限 ＞ 金 ＞ はじめての発見 ＞ コンボ ＞ 方針 ＞ ふつうの提供）', () => {
  it('順に判定する', () => {
    expect(dishTop(serve({ capped: true, paid: 30, pair: 'a+b', combo: 9, tags: ['matome'] }))).toBe('cap');
    expect(dishTop(serve({ paid: PREVIEW_GOLD, pair: 'a+b', combo: 9 }))).toBe('gold');
    expect(dishTop(serve({ pair: 'a+b', combo: 9, tags: ['matome'] }))).toBe('discover');
    expect(dishTop(serve({ set: 's', combo: 9 }))).toBe('discover');
    expect(dishTop(serve({ combo: 4, tags: ['matome'] }))).toBe('combo');
    expect(dishTop(serve({ combo: 1, tags: ['matome'] }))).toBe('policy');
    expect(dishTop(serve({ combo: 1 }))).toBe('serve');
  });
});

describe('下の音を小さくするのは、めったに出ない大きな皿だけ', () => {
  it('上限・金・はじめての発見のときだけ。コンボ・方針・ふつうの皿では下げない（方針の音を聞かせる）', () => {
    expect(duckFor(serve({ capped: true, paid: 30 }))).toBe('cap');
    expect(duckFor(serve({ paid: PREVIEW_GOLD }))).toBe('gold');
    expect(duckFor(serve({ pair: 'a+b' }))).toBe('discover');
    expect(duckFor(serve({ combo: 12, tags: ['matome'] }))).toBeNull();
    expect(duckFor(serve({ tags: ['matome'] }))).toBeNull();
    expect(duckFor(serve())).toBeNull();
  });
});

describe('かけ合わせ・型の演出は、はじめて見つけた1回だけ', () => {
  it('もう見つけているかけ合わせ・型は、知らせを外す', () => {
    const ev = serve({ pair: 'a+b', set: 's', pairs: 2, sets: 1 });
    const out = firstOnly(ev, ['a+b'], ['s']);
    expect(out.pair).toBeUndefined();
    expect(out.set).toBeUndefined();
  });

  it('効いているだけの合図（何度も鳴る）も外す', () => {
    const out = firstOnly(serve({ pairs: 2, sets: 1 }), [], []);
    expect(out.pairs ?? 0).toBe(0);
    expect(out.sets ?? 0).toBe(0);
  });

  it('同じ皿で2つ成立し、先の1つだけ見つけ済みなら、もう1つを知らせる（Codex の指摘）', () => {
    const out = firstOnly(serve({ pair: 'a+b', newPairs: ['a+b', 'c+d'], set: 's', newSets: ['s', 't'] }), ['a+b'], ['s']);
    expect(out.pair).toBe('c+d');
    expect(out.set).toBe('t');
  });

  it('はじめてのものは残す。元のイベントは書き換えない', () => {
    const ev = serve({ pair: 'c+d', set: 't' });
    const out = firstOnly(ev, ['a+b'], []);
    expect(out.pair).toBe('c+d');
    expect(out.set).toBe('t');
    expect(firstOnly(serve({ pairs: 2 }), [], []) ).not.toBe(ev);
  });
});

import { duckTargets, DUCK_LEVEL } from '../src/ui/audio';
describe('下の音を小さくする出口', () => {
  it('いちばん上より下の種類だけを小さくする', () => {
    expect(duckTargets('serve')).toEqual([]);
    expect(duckTargets('combo')).toEqual(['policy', 'chain', 'serve']);
    expect(duckTargets('cap')).toEqual(['coin', 'discover', 'combo', 'policy', 'chain', 'serve']);
    expect(duckTargets('gold')).not.toContain('coin');
    expect(DUCK_LEVEL).toBeGreaterThan(0);
    expect(DUCK_LEVEL).toBeLessThan(1);
  });
});
