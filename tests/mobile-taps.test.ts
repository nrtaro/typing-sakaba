// @vitest-environment jsdom
// 同じキーを続けて押して打つ人（あ→い→う）への対応と、画面を離れたあとの音の再開。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CandidateInput } from '../src/core/candidates';
import { CYCLES, FlickMatcher, MOD, firstKey, strokesFor } from '../src/core/flick';
import * as Words from '../src/core/minigames';
import { DISHES, TRIPS } from '../src/core/shopConfig';
import { DEFAULT_SETTINGS } from '../src/core/save';
import { MobileSound, QUIET } from '../src/mobile/sound';
import { FX_GAIN, Sound } from '../src/ui/audio';

/** 続けて押す人の打ち方。small なら、小さい字も「小゛゜」を使わずに続けて押す */
const taps = (word: string, small = false) => [...word].map((c) => {
  for (const [key, list] of CYCLES) if (small && list.includes(c)) return key.repeat(list.indexOf(c) + 1);
  const s = strokesFor(c)!;
  for (const [key, list] of CYCLES) if (list.includes(s[0])) return key.repeat(list.indexOf(s[0]) + 1) + s.slice(1);
  throw new Error(c);
}).join('');

const WORDS = [...new Set([...DISHES, ...TRIPS, ...Object.values(Words).flatMap((v) => (Array.isArray(v) ? (v as { kana?: string }[]).filter((w) => w?.kana) : []))].map((w) => (w as { kana: string }).kana))];

describe('同じキーを続けて押して打つ', () => {
  it('「う」は「あ」を3回。途中の字はまちがいにならない', () => {
    const m = new FlickMatcher('うめ');
    expect(['あ', 'あ'].map((k) => (m.input(k), m.tapped))).toEqual(['あ', 'い']);
    expect(m.kanaPos).toBe(0);
    expect(m.input('あ')).toBe(true);
    expect(m.kanaPos).toBe(1);
    expect(m.input('か')).toBe(false);
  });

  it('途中から、はじいて打つこともできる', () => {
    const m = new FlickMatcher('う');
    m.input('あ');
    expect(m.input('う')).toBe(true);
    expect(m.done).toBe(true);
  });

  it.each([false, true])('料理・調達のすべての言葉を、まちがいなしで打ち終えられる（やさしい：%s）', (loose) => {
    expect(WORDS.length).toBeGreaterThan(400);
    for (const w of WORDS) for (const keys of [[...w].map(strokesFor).join(''), taps(w), taps(w, true)]) {
      const m = new FlickMatcher(w, loose);
      for (const k of keys) if (!m.done) expect(m.input(k), `${w} ${keys}`).toBe(true);
      expect(m.done, w).toBe(true);
    }
  });

  it('同じ字が続く言葉（おお・みみ など）も、間をあけずに打てる', () => {
    const twice = WORDS.filter((w) => [...w].some((c, i, a) => i > 0 && c === a[i - 1]));
    // 言葉を足したときに気づけるよう、いまある言葉を書いておく
    expect(twice.join(' ')).toBe('にくやさいいため ぴらふおおもり ぽとふのおおなべ ぼたんのおおなべ ちげなべおおもり きむちなべおおもり どてにのおおなべ ごちそうおおざら ぜんぶのせおおざら おまかせおおざら うたげのおおざら おおきいぞ おおものだ ひくく みみ いのしし ししとう どくささこ どくささこもどき もものさけ');
    for (const w of twice) {
      const m = new FlickMatcher(w);
      for (const k of taps(w)) expect(m.input(k), w).toBe(true);
      expect(m.done, w).toBe(true);
    }
  });

  it('1文字消すは、続けて押した途中の字も、1つのかなとしてまとめて戻す', () => {
    const input = new CandidateInput<null, FlickMatcher>(() => [{ id: 'a', kana: 'かつどん', data: null }], (kana) => new FlickMatcher(kana));
    for (const k of 'かたたた') input.key(k);
    input.backspace();
    expect(input.typed).toBe('か');
    for (const k of 'たた') input.key(k);
    input.backspace();
    expect(input.typed).toBe('か');
    input.backspace();
    expect(input.typed).toBe('');
  });

  it('やさしい：省けた「っ」を続けて押しで最後まで回しても、まちがいにしない', () => {
    const input = new CandidateInput<null, FlickMatcher>(() => [{ id: 'a', kana: 'ほっと', data: null }], (kana) => new FlickMatcher(kana, true));
    const got = [...taps('ほっと', true)].map((k) => input.key(k));
    expect(got.every((r) => r.kind === 'ok')).toBe(true);
    expect(got.flatMap((r) => (r.kind === 'ok' ? r.done : []))).toHaveLength(1);
  });

  it('「か」も「き」も「が」も、同じキーから始まる言葉として数える', () => {
    expect(['かつどん', 'きのこ', 'がすぱちょ'].map(firstKey)).toEqual(['か', 'か', 'か']);
    expect(firstKey('ゆどうふ')).toBe('や');
    expect(MOD).toBe('゛');
  });
});

describe('音：失敗の合図の大きさ', () => {
  it('スマホ版だけ小さくし、PC版の係数は変えない', () => {
    const gains = (s: Sound) => (s as unknown as { gains: Record<string, number> }).gains;
    expect([FX_GAIN.miss, FX_GAIN.angry, FX_GAIN.lack, FX_GAIN.loss]).toEqual([2, 1.75, 1.3, 1.7]);
    expect(gains(new Sound({ ...DEFAULT_SETTINGS }))).toBe(FX_GAIN);
    const mobile = gains(new MobileSound({ ...DEFAULT_SETTINGS }));
    for (const [name, v] of Object.entries(FX_GAIN)) expect(mobile[name], name).toBe(QUIET[name] ?? v);
    for (const [name, v] of Object.entries(QUIET)) expect(v, name).toBeLessThan(FX_GAIN[name]);
  });

  it('何人も同時に怒って帰っても、怒りの音は1回だけ鳴らす', () => {
    const s = new MobileSound({ ...DEFAULT_SETTINGS });
    const ac = { currentTime: 1 };
    (s as unknown as { ac: unknown }).ac = ac;
    const play = vi.spyOn(Sound.prototype, 'angry').mockImplementation(() => {});
    s.angry(); s.angry();
    expect(play).toHaveBeenCalledTimes(1);
    ac.currentTime = 1.5;
    s.angry();
    expect(play).toHaveBeenCalledTimes(2);
    play.mockRestore();
    (s as unknown as { ac: unknown }).ac = null;
  });
});

describe('音：画面を離れて戻る', () => {
  class FakeAC {
    static made: FakeAC[] = [];
    state = 'running';
    sampleRate = 100; currentTime = 0; destination = {};
    resume = vi.fn(async () => {});
    close = vi.fn(async () => { this.state = 'closed'; });
    constructor() { FakeAC.made.push(this); }
    createBuffer() { return { getChannelData: () => new Float32Array(100) }; }
    createGain() { return this.node(); }
    createDynamicsCompressor() { return this.node(); }
    private node() {
      const p = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, cancelScheduledValues() {}, linearRampToValueAtTime() {} });
      return { gain: p(), threshold: p(), knee: p(), ratio: p(), attack: p(), release: p(), connect: (x: unknown) => x, disconnect() {} };
    }
  }
  const hide = (on: boolean) => {
    Object.defineProperty(document, 'hidden', { value: on, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  };
  const make = () => {
    FakeAC.made = [];
    vi.stubGlobal('AudioContext', FakeAC);
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    return new MobileSound({ ...DEFAULT_SETTINGS });
  };
  afterEach(() => { hide(false); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('一度も触っていなければ、戻っても鳴らし始めない', () => {
    make();
    hide(true); hide(false);
    expect(FakeAC.made).toHaveLength(0);
  });

  it('隠れたら閉じ、戻ったら作り直して、流していた曲を続ける', () => {
    const s = make();
    s.play('noon');
    s.unlock();
    expect(FakeAC.made).toHaveLength(1);
    hide(true);
    expect(FakeAC.made[0].close).toHaveBeenCalled();
    s.unlock();
    expect(FakeAC.made).toHaveLength(1);
    hide(false);
    expect(FakeAC.made).toHaveLength(2);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('端末に止められた音（interrupted）は、触ると再開を頼み、動かなければ作り直す', () => {
    const s = make();
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    s.unlock();
    FakeAC.made[0].state = 'interrupted';
    s.unlock(); s.unlock();
    expect(FakeAC.made[0].resume).toHaveBeenCalled();
    expect(FakeAC.made).toHaveLength(1);
    now += 1000;
    s.unlock();
    expect(FakeAC.made).toHaveLength(2);
  });
});
