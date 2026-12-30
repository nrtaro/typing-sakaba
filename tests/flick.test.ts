import { describe, expect, it } from 'vitest';
import { DISHES, TRIPS } from '../src/core/shopConfig';
import { Rng } from '../src/core/rng';
import { inputMode } from '../src/mobile/inputMode';
import { FlickMatcher, MOD, firstStroke, flickDir, strokesFor } from '../src/mobile/flick';
import { TRIAL, Trial } from '../src/mobile/trial';

const type = (m: FlickMatcher, keys: string) => [...keys].map((k) => m.input(k));
const strokes = (w: string) => [...w].map((c) => strokesFor(c)).join('');

describe('フリックの向き', () => {
  it('短い動きはそのまま、長い動きは大きい方の軸で決める', () => {
    expect(flickDir(5, -8, 20)).toBe(0);
    expect(flickDir(-30, 10, 20)).toBe(1);
    expect(flickDir(10, -30, 20)).toBe(2);
    expect(flickDir(30, 10, 20)).toBe(3);
    expect(flickDir(-10, 30, 20)).toBe(4);
  });
});

describe('かなの判定', () => {
  it('すべての料理と調達の言葉を打てる', () => {
    for (const w of [...DISHES, ...TRIPS]) for (const loose of [false, true]) {
      const m = new FlickMatcher(w.kana, loose);
      const keys = strokes(w.kana);
      for (const k of keys) if (!m.done) expect(m.input(k), `${w.kana} ${k}`).toBe(true);
      expect(m.done, w.kana).toBe(true);
    }
  });
  it('ふつう：濁点・半濁点・小さい字まで打たないと進まない', () => {
    const m = new FlickMatcher('がぱっ');
    expect(type(m, 'か')).toEqual([true]);
    expect(m.needsMod).toBe(true);
    expect(type(m, `は${MOD}は${MOD}`)).toEqual([false, true, true, true]);
    expect(m.kanaPos).toBe(1);
    expect(type(m, `${MOD}つ${MOD}`)).toEqual([true, true, true]);
    expect(m.done).toBe(true);
  });
  it('やさしい：濁点などを省いても、付けても打てる', () => {
    const skip = new FlickMatcher('がすぱちょ', true);
    type(skip, 'かすはちよ');
    expect(skip.done).toBe(true);
    const full = new FlickMatcher('がす', true);
    expect(type(full, `か${MOD}す`)).toEqual([true, true, true]);
  });
  it('まちがえても進まない', () => {
    const m = new FlickMatcher('えーる');
    expect(type(m, 'あええ')).toEqual([false, true, false]);
    expect(m.kanaPos).toBe(1);
  });
});

describe('試作の営業', () => {
  const run = (t: Trial, s: number) => { for (let i = 0; i < s * 60; i++) t.update(1 / 60); };
  it('並ぶ注文は最初のかなが重ならず、打ち切ると売上とコンボになる', () => {
    const t = new Trial(new Rng(3), 'normal');
    run(t, 3);
    const guests = t.seats.map((g) => g!);
    expect(new Set(guests.map((g) => firstStroke(g.dish.kana))).size).toBe(TRIAL.seats);
    for (const k of strokes(guests[2].dish.kana)) t.key(k);
    expect(t.stats.served).toBe(1);
    expect(t.score).toBe(guests[2].dish.price);
    expect(t.seats[2]).toBeNull();
    t.key(MOD);
    expect(t.stats.misses).toBe(0);
  });
  it('待たせすぎると帰り、打ちかけも消える', () => {
    const t = new Trial(new Rng(3), 'normal');
    run(t, 3);
    t.key(firstStroke(t.seats[0]!.dish.kana));
    expect(t.input.typed).not.toBe('');
    run(t, TRIAL.wait.normal);
    expect(t.stats.left).toBeGreaterThan(0);
    expect(t.input.typed).toBe('');
  });
  it('時間が来たら終わり、入力を受け付けない', () => {
    const t = new Trial(new Rng(1), 'easy');
    run(t, TRIAL.seconds + 1);
    expect(t.ended).toBe(true);
    expect(t.drain().filter((e) => e.type === 'end')).toHaveLength(1);
    t.key('あ');
    expect(t.stats.misses).toBe(0);
  });
});

describe('どちらの版を開くか', () => {
  it('スマホはフリック、パソコンはキーボード。URLの指定があれば優先', () => {
    expect(inputMode('', true)).toBe('flick');
    expect(inputMode('', false)).toBe('keyboard');
    expect(inputMode('?input=keyboard', true)).toBe('keyboard');
    expect(inputMode('?input=flick', false)).toBe('flick');
    expect(inputMode('?input=other', false)).toBe('keyboard');
  });
});
