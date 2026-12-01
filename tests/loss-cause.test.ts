// 繁盛記：負けた日の助言を、負けた原因（素材切れ・怒って帰った客・ミス）から出す
import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/ui/sprites', () => ({ FAM: {}, ICON: {}, PORTRAIT: {}, WALKERS: [], guestSprite: () => null }));
import { lossHint, lossCauseOf, STUCK_HINT, ANGRY_HINT, MISS_HINT } from '../src/ui/runMode';
import { Shop } from '../src/core/shop';
import { Rng } from '../src/core/rng';
import { DIFFICULTIES, DISHES } from '../src/core/shopConfig';
import { NORMAL_RULES } from '../src/core/daily';

const none = { stuck: 0, angry: 0, missRate: 0 };

describe('負けた原因ごとの助言', () => {
  it('目安：素材切れで止まった秒数30・怒って帰った客4人・ミス率10%', () => {
    expect(STUCK_HINT).toBe(30);
    expect(ANGRY_HINT).toBe(4);
    expect(MISS_HINT).toBe(0.1);
  });

  it('素材切れで長く止まった日は、早めの調達をすすめる', () => {
    const t = lossHint(false, [], { ...none, stuck: 45 })!;
    expect(t).toContain('素材切れ');
    expect(t).toContain('45秒');
  });

  it('怒らせた客が多い日は、お客を絞る・まとめて出す方針をすすめる（持っていても数を出す）', () => {
    const t = lossHint(false, [{ id: 'yoyaku', lv: 1 }], { ...none, angry: 6 })!;
    expect(t).toContain('6人');
    expect(t).toContain('予約のみ');
  });

  it('素材切れの助言には、選べる方針の名前だけを出す（まだ開いていない大漁旗はすすめない）', () => {
    const t = lossHint(false, [], { ...none, stuck: 45 }, ['matome', 'yoyaku', 'shikomi', 'nushi'])!;
    expect(t).toContain('こまめな仕込み');
    expect(t).not.toContain('大漁旗');
    const bare = lossHint(false, [], { ...none, stuck: 45 }, ['matome', 'yoyaku'])!;
    expect(bare).toContain('素材切れ');
    expect(bare).not.toContain('こまめな仕込み');
  });

  it('予約のみ・まとめ出しを両方持っているのに怒らせた日は、段階を上げる助言にする', () => {
    const t = lossHint(false, [{ id: 'yoyaku', lv: 1 }, { id: 'matome', lv: 1 }], { ...none, angry: 6 })!;
    expect(t).toContain('6人');
    expect(t).toContain('段階');
  });

  it('ミスが多い日は、正確さをすすめる', () => {
    const t = lossHint(false, [], { ...none, missRate: 0.18 })!;
    expect(t).toContain('ミス');
    expect(t).toContain('18%');
  });

  it('いくつも当てはまれば、目安をいちばん大きく越えた原因を出す', () => {
    expect(lossHint(false, [], { stuck: 31, angry: 12, missRate: 0.11 })).toContain('12人');
    expect(lossHint(false, [], { stuck: 90, angry: 5, missRate: 0.11 })).toContain('素材切れ');
  });

  it('どれも目安に届かなければ、今までどおり（予約のみ・まとめ出しを持っていなければ、その助言）', () => {
    expect(lossHint(false, [], none)).toContain('まとめ出し');
    expect(lossHint(false, [{ id: 'matome', lv: 1 }], none)).toBeNull();
    expect(lossHint(true, [], { ...none, stuck: 99 })).toBeNull();
  });

  it('営業の数字から原因を作る（ミス率＝ミス÷打った数）', () => {
    expect(lossCauseOf({ stuck: 12.4, angry: 3, correctKeys: 90, missKeys: 10 })).toEqual({ stuck: 12, angry: 3, missRate: 0.1 });
    expect(lossCauseOf({ stuck: 0, angry: 0, correctKeys: 0, missKeys: 0 }).missRate).toBe(0);
  });
});

describe('素材切れで止まった秒数を数える', () => {
  it('待っているお客がいて、どの注文も素材が足りないあいだを数える', () => {
    const s = new Shop(new Rng(3), DIFFICULTIES[1], NORMAL_RULES);
    for (const k of Object.keys(s.stock) as (keyof typeof s.stock)[]) s.stock[k] = 0;
    s.seats[0] = { id: 1, dish: DISHES[0], look: 0, wait: 999, maxWait: 999, state: 'wait', t: 0, lack: 0 };
    for (let i = 0; i < 60; i++) s.update(1 / 60);
    expect(s.stats.stuck).toBeCloseTo(1, 1);
  });

  it('作れる注文があれば数えない', () => {
    const s = new Shop(new Rng(3), DIFFICULTIES[1], NORMAL_RULES);
    for (const k of Object.keys(s.stock) as (keyof typeof s.stock)[]) s.stock[k] = 30;
    s.seats[0] = { id: 1, dish: DISHES[0], look: 0, wait: 999, maxWait: 999, state: 'wait', t: 0, lack: 0 };
    for (let i = 0; i < 60; i++) s.update(1 / 60);
    expect(s.stats.stuck).toBe(0);
  });
});
