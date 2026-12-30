import { describe, expect, it } from 'vitest';
import { DISHES, TRIPS } from '../src/core/shopConfig';
import { inputMode } from '../src/mobile/inputMode';
import { FlickMatcher, MOD, flickDir, strokesFor } from '../src/core/flick';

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

describe('どちらの版を開くか', () => {
  it('スマホはフリック、パソコンはキーボード。URLの指定があれば優先', () => {
    expect(inputMode('', true)).toBe('flick');
    expect(inputMode('', false)).toBe('keyboard');
    expect(inputMode('?input=keyboard', true)).toBe('keyboard');
    expect(inputMode('?input=flick', false)).toBe('flick');
    expect(inputMode('?input=other', false)).toBe('keyboard');
    // 手動で選んだ版は、端末の判定より優先し、URL の指定には負ける
    expect(inputMode('', true, 'keyboard')).toBe('keyboard');
    expect(inputMode('', false, 'flick')).toBe('flick');
    expect(inputMode('?input=flick', true, 'keyboard')).toBe('flick');
    expect(inputMode('', true, 'こわれた値')).toBe('flick');
  });
});
