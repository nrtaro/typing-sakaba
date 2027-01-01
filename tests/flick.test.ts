import { splitKana } from '../src/mobile/kana';
import { describe, expect, it } from 'vitest';
import { DISHES, TRIPS } from '../src/core/shopConfig';
import { inputMode, inputSwitchUrl } from '../src/mobile/inputMode';
import { CandidateInput } from '../src/core/candidates';
import { deerLabelX, packRow } from '../src/mobile/huntLabels';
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
    // 「あ」は、続けて押して「え」を出す途中（あ→い→う→え）なので、まちがいに数えない。ほかの向きと、ほかのキーはまちがい
    expect(type(m, 'いかええ')).toEqual([false, false, true, false]);
    expect(m.kanaPos).toBe(1);
  });
});

describe('打ち終えたあとと、1文字消す', () => {
  const input = (loose: boolean, ...words: string[]) => new CandidateInput(() => words.map((w) => ({ id: w, kana: w, data: w })), (k) => new FlickMatcher(k, loose) as never);
  const kinds = (i: CandidateInput<string>, keys: string) => [...keys].map((k) => { const r = i.key(k); return r.kind === 'miss' ? 'miss' : r.rest ? 'rest' : r.done.length ? 'done' : 'ok'; });
  it('やさしい：どの言葉も、最後の濁点・小さい字まで正しく打ってまちがいにならない', () => {
    for (const w of [...DISHES, ...TRIPS]) {
      const r = kinds(input(true, w.kana), strokes(w.kana));
      expect(r, w.kana).not.toContain('miss');
      expect(r.filter((x) => x === 'done'), w.kana).toHaveLength(1);
    }
  });
  it('省ける残りは、その言葉の直後だけ受け流す', () => {
    expect(kinds(input(true, 'えび', 'いま'), `えひ${MOD}${MOD}`)).toEqual(['ok', 'done', 'rest', 'miss']);
    expect(kinds(input(true, 'えび', 'いま'), `えひいま${MOD}`)).toEqual(['ok', 'done', 'ok', 'done', 'miss']);
    // ふつう以上では、濁点まで打って完成なので、余りは出ない
    expect(kinds(input(false, 'えび'), `えひ${MOD}${MOD}`)).toEqual(['ok', 'ok', 'done', 'miss']);
  });
  it('⌫は、濁点や小さい字を含めて、かな1文字を消す', () => {
    const i = input(false, 'やきざかな');
    kinds(i, `やきさ${MOD}`);
    i.backspace();
    expect(i.typed).toBe('やき');
    i.backspace();
    expect(i.typed).toBe('や');
  });
});

describe('かりの札の並べ方', () => {
  it('左右の順のまま、重ならず画面に収まる', () => {
    const row = [{ x: 60, w: 50 }, { x: 80, w: 70 }, { x: 200, w: 60 }];
    const xs = packRow(row, 3, 237);
    xs.forEach((x, i) => {
      expect(x).toBeGreaterThanOrEqual(3);
      expect(x + row[i].w).toBeLessThanOrEqual(237);
      if (i) expect(x).toBeGreaterThanOrEqual(xs[i - 1] + row[i - 1].w);
    });
  });
  it('大物の札は、ふだんは左、左端では右に出て、体の上には置かない', () => {
    expect(deerLabelX(200, 70, 48)).toBe(106);
    expect(deerLabelX(60, 70, 48)).toBe(80);
    // 以前は40かけて体の前を横切らせていて、その間、線が札の字に重なり、体も隠れていた
    for (let x = 220; x > 50; x--) { const at = deerLabelX(x, 70, 48); expect(at + 70 <= x - 18 || at >= x + 14).toBe(true); }
  });
});

describe('どちらの版を開くか', () => {
  it('スマホはフリック、パソコンはキーボード。URLの指定があれば優先', () => {
    expect(inputMode('', true)).toBe('flick');
    expect(inputMode('', false)).toBe('keyboard');
    expect(inputMode('?input=keyboard', true)).toBe('keyboard');
    expect(inputMode('?input=flick', false)).toBe('flick');
    expect(inputMode('?input=other', false)).toBe('keyboard');
    expect(inputMode('', true, '#input=keyboard')).toBe('keyboard');
    expect(inputMode('', false, '#input=flick')).toBe('flick');
    expect(inputMode('?input=flick', true, '#input=keyboard')).toBe('flick');
    expect(inputMode('', true, '#input=other')).toBe('flick');
  });
  it('切り替えURLだけに版を指定し、通常URLでは端末を判定する', () => {
    const base = 'https://example.com/game/?ref=listing';
    const mobile = new URL(inputSwitchUrl(base, 'flick'));
    expect(mobile.searchParams.get('ref')).toBe('listing');
    expect(inputMode(mobile.search, false, mobile.hash)).toBe('flick');
    expect(inputMode('', false, mobile.hash)).toBe('flick');
    const pc = new URL(inputSwitchUrl(mobile.href, 'keyboard'));
    expect(inputMode(pc.search, true, pc.hash)).toBe('keyboard');
    const normal = new URL(base);
    expect(inputMode(normal.search, false, normal.hash)).toBe('keyboard');
    expect(inputMode(normal.search, true, normal.hash)).toBe('flick');
  });
});

describe('読みの2行分け', () => {
  it('どの料理も、2行にしても字が欠けず、言葉の途中で切れない', () => {
    for (const d of DISHES) {
      const lines = splitKana(d.kana, 5);
      expect(lines.join('')).toBe(d.kana);
      expect(Math.max(...lines.map((l) => l.length)), d.kana).toBeLessThanOrEqual(6);
      for (const l of lines) expect(l, d.kana).not.toMatch(/^[ぁぃぅぇぉゃゅょっーん]/);
    }
    expect(splitKana('とりのからあげ', 5)).toEqual(['とりの', 'からあげ']);
    expect(splitKana('くんせいにく', 5)).toEqual(['くんせい', 'にく']);
    expect(splitKana('くんせいにく', 6)).toEqual(['くんせいにく']);
  });
});
