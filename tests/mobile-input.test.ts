// @vitest-environment jsdom
// スマホ版の入力と保存の分離。試作（trial.ts）にあった確認の代わりに、完成版の部品と実際の営業で確かめる。
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FlickMatcher, KEYS, MOD } from '../src/core/flick';
import { FLICK_DIFFICULTY, dailyRanks, withFlick } from '../src/core/flickStyle';
import { CONDITIONS, NORMAL_RULES } from '../src/core/daily';
import { parseRecord, PlaySession } from '../src/core/session';
import { SaveStore } from '../src/core/save';
import { DIFFICULTIES, difficultyOf, nextRank, rankFor } from '../src/core/shopConfig';
import { Sheet } from '../src/mobile/dom';
import { Keypad } from '../src/mobile/keypad';
import { flickLink, inputMode } from '../src/mobile/inputMode';
import { flickPlay, PLAYERS } from './flickBot';

const ev = (type: string, id: number, x: number, y: number) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), { pointerId: id, clientX: x, clientY: y });
const DIR = [[0, 0], [-30, 0], [0, -30], [30, 0], [0, 30]];

describe('フリックキー', () => {
  let typed: string[];
  let pad: Keypad;
  const key = (c: string) => pad.el.querySelector<HTMLElement>(`.key[data-key="${c}"]`)!;
  const down = (c: string, id = 1) => key(c).dispatchEvent(ev('pointerdown', id, 100, 100));
  const send = (type: string, id: number, x: number, y: number) => pad.el.dispatchEvent(ev(type, id, x, y));
  beforeEach(() => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    typed = [];
    pad = new Keypad({ onKey: (k) => typed.push(k), onBack: () => typed.push('BACK'), onClear: () => typed.push('CLEAR') });
  });

  it('すべてのキーのすべての向きが、書いてある字になる', () => {
    const want: string[] = [];
    for (const chars of KEYS) chars.forEach((c, d) => {
      if (!c) return;
      want.push(c);
      down(chars[0]);
      send('pointermove', 1, 100 + DIR[d][0] / 2, 100 + DIR[d][1] / 2);
      send('pointerup', 1, 100 + DIR[d][0], 100 + DIR[d][1]);
    });
    expect(typed).toEqual(want);
    for (const c of 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんー') expect(want).toContain(c);
    expect(want).toContain(MOD);
  });

  it('両手打ち：前の指が残っていても、押した順に決まり、二重に入らない', () => {
    down('あ', 1);
    down('か', 2);
    send('pointerup', 1, 100, 100);
    send('pointerup', 2, 70, 100);
    expect(typed).toEqual(['あ', 'き']);
  });

  it('指が取り消されたとき・一時停止で離したときは入らない', () => {
    down('あ'); send('pointercancel', 1, 100, 100); send('pointerup', 1, 100, 100);
    down('か'); pad.release(); send('pointerup', 1, 100, 100);
    expect(typed).toEqual([]);
  });

  it('1文字消す・全消しは、打ちかけの指を決めてから動く', () => {
    down('さ');
    const [back, clear] = pad.el.querySelectorAll('.cmd');
    back.dispatchEvent(ev('pointerdown', 2, 0, 0));
    clear.dispatchEvent(ev('pointerdown', 3, 0, 0));
    expect(typed).toEqual(['さ', 'BACK']);
    clear.dispatchEvent(ev('pointerup', 3, 4, 4));
    expect(typed).toEqual(['さ', 'BACK', 'CLEAR']);
  });

  it('全消しは、触れたまま離れた所へずらして離すと消えない', () => {
    const clear = pad.el.querySelector('.cmd.clear')!;
    clear.dispatchEvent(ev('pointerdown', 3, 0, 0));
    clear.dispatchEvent(ev('pointerup', 3, 60, 0));
    expect(typed).toEqual([]);
  });

  it('短いはじきも、離すときに指が戻ったはじきも、はじいた字になる。戻して止めたときだけ取り消す', () => {
    let now = 1000;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    down('か'); send('pointermove', 1, 87, 100); send('pointerup', 1, 87, 100);
    down('か'); send('pointermove', 1, 70, 100); now += 40; send('pointermove', 1, 92, 100); send('pointerup', 1, 97, 100);
    down('か'); send('pointermove', 1, 70, 100); now += 300; send('pointermove', 1, 99, 100); send('pointerup', 1, 99, 100);
    down('か'); send('pointermove', 1, 94, 106); send('pointerup', 1, 94, 106);
    clock.mockRestore();
    expect(typed).toEqual(['き', 'き', 'か', 'か']);
  });

  it('両手打ち：次の指が触れても、前の指のはじきは最後まで待つ。後の指が先に離れても順は変わらない', () => {
    down('あ', 1); down('か', 2);
    send('pointermove', 1, 70, 100); send('pointerup', 1, 70, 100); send('pointerup', 2, 100, 100);
    down('さ', 1); down('た', 2);
    send('pointermove', 1, 100, 70); send('pointerup', 2, 100, 100); send('pointerup', 1, 100, 70);
    expect(typed).toEqual(['い', 'か', 'す', 'た']);
  });

  it('キーの間に触れても近いキーが反応し、かなからはみ出した指は⌫にならない', () => {
    const box = (e: Element, x: number, y: number, w: number, h: number) => { e.getBoundingClientRect = () => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h }) as DOMRect; };
    box(pad.el.querySelector('.cmd.del.left')!, 8, 0, 54, 100);
    box(key('あ'), 68, 0, 77, 48); box(key('か'), 151, 0, 77, 48); box(key('た'), 68, 54, 77, 48);
    const touch = (x: number, y: number) => { send('pointerdown', 7, x, y); send('pointerup', 7, x, y); };
    touch(147, 20); touch(149, 20); touch(100, 50); touch(100, 53); touch(59, 20); touch(40, 20);
    expect(typed).toEqual(['あ', 'か', 'あ', 'た', 'あ', 'BACK']);
  });

  it('1文字消すキーを左へはじくと、全部消える（1回だけ）。ほかの向きでは消えない', () => {
    const back = pad.el.querySelector<HTMLElement>('.cmd.del')!;
    const at = (type: string, x: number, y = 0) => back.dispatchEvent(ev(type, 5, x, y));
    at('pointerdown', 100); at('pointermove', 90); at('pointermove', 80); at('pointermove', 40); at('pointerup', 40);
    expect(typed).toEqual(['BACK', 'CLEAR']);
    typed.length = 0;
    at('pointerdown', 100); at('pointermove', 140); at('pointermove', 100, 60); at('pointerup', 100, 60);
    at('pointermove', 20);
    expect(typed).toEqual(['BACK']);
  });

  it('左右どちらにも、上に1文字消す・下に全消しがある', () => {
    const names = (side: string) => [...pad.el.querySelectorAll(`.cmd.${side}`)].map((b) => b.getAttribute('aria-label'));
    expect(names('left')).toEqual(['1文字消す。左へはじくと全部消す', '打ちかけを全部消す']);
    expect(names('right')).toEqual(names('left'));
  });

  it('長押しで4方向の字が開き、そのままはじける。短く押したときは開かない', () => {
    vi.useFakeTimers();
    down('か');
    vi.advanceTimersByTime(300);
    expect(key('か').classList.contains('held')).toBe(false);
    send('pointerup', 1, 100, 100);
    vi.advanceTimersByTime(500);
    expect(pad.el.querySelector('.held')).toBeNull();
    down('か');
    vi.advanceTimersByTime(500);
    expect(key('か').classList.contains('held')).toBe(true);
    send('pointermove', 1, 100, 70);
    expect(key('か').dataset.at).toBe('2');
    send('pointerup', 1, 100, 70);
    expect(pad.el.querySelector('.held')).toBeNull();
    expect(typed).toEqual(['か', 'く']);
    vi.useRealTimers();
  });

  it('濁点待ちの間は、キーの字が足りない印に変わる', () => {
    const m = new FlickMatcher('ぱ');
    m.input('は');
    pad.mark(m.mod);
    expect(pad.el.querySelector('.mod.call')?.textContent).toContain('゜×2');
    pad.mark(null);
    expect(pad.el.querySelector('.call')).toBeNull();
    expect(pad.el.querySelector('.mod b')?.textContent).toBe('小゛゜');
  });

  it('案内：次の字のキーと向きだけが光る', () => {
    pad.guide('え', true);
    expect([...pad.el.querySelectorAll<HTMLElement>('.hint')].map((e) => [e.dataset.key, e.dataset.dir])).toEqual([['あ', '3']]);
    pad.guide(null);
    expect(pad.el.querySelectorAll('.hint')).toHaveLength(0);
  });
});

describe('営業の途中で開く窓', () => {
  it('開いてすぐは押せず、待ってから触れ始めた指だけを受け付ける', () => {
    let now = 1000;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    const sheet = new Sheet('sheet', () => {});
    const run = vi.fn();
    sheet.show('pick', 1, (u) => u.btn('方針', run), 0.6);
    const b = sheet.el.querySelector('button')!;
    const tap = (from: number, to: number, detail = 1) => {
      now = from; b.dispatchEvent(ev('pointerdown', 1, 0, 0));
      now = to; b.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
    };
    tap(1100, 1150);
    tap(1500, 1700); // 開いてすぐ触れて、待ってから離した指
    expect(run).toHaveBeenCalledTimes(0);
    tap(1700, 1750);
    expect(run).toHaveBeenCalledTimes(1);
    clock.mockRestore();
  });
});

describe('スマホ版の営業と保存', () => {
  it.each(['easy', 'normal', 'hard'] as const)('%s：入力の記録から、同じ売上をもう一度作れる', (d) => withFlick(() => {
    const first = flickPlay(11, d, NORMAL_RULES, PLAYERS.mid);
    const again = new PlaySession(11, difficultyOf(d), NORMAL_RULES, null);
    for (const { gap, key } of parseRecord(first.record)!) { for (let i = 0; i < gap; i++) again.tick(); again.input(key); }
    while (!again.finished) again.tick();
    expect(first.shop.score).toBeGreaterThan(0);
    expect(again.summary()).toEqual(first.summary());
  }));

  it('ほかの注文を選び直せる：全消しのあと、別の札の頭を打てる', () => withFlick(() => {
    const s = new PlaySession(3, difficultyOf('normal'), NORMAL_RULES, null);
    while (s.shop.seats.filter((g) => g?.state === 'wait').length < 2) s.tick();
    const [a, b] = s.shop.seats.filter((g) => g?.state === 'wait');
    s.input(new FlickMatcher(a!.dish.kana, false).strokes[0]);
    expect(s.shop.input.typed).not.toBe('');
    s.input(' ');
    expect(s.shop.input.typed).toBe('');
    s.input(new FlickMatcher(b!.dish.kana, false).strokes[0]);
    expect(s.shop.input.active.some((l) => s.shop.seats[Number(l.target.id.slice(5))] === b)).toBe(true);
    expect(s.shop.stats.missKeys).toBe(0);
  }));

  it('スマホ版の自己ベストは、PC版の保存に混ざらない', () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    const pc = new SaveStore(store as never, 'mobile');
    const mobile = new SaveStore(store as never, '', '~mobile');
    mobile.saveSettings({ ...mobile.loadSettings(), volume: 0.11 });
    expect(mobile.loadSettings().volume).toBe(0.11);
    expect(pc.loadSettings().volume).not.toBe(0.11);
  });
});

describe('版の切り替え', () => {
  it('以前の保存値には影響されず、通常URLは端末で判定する', () => {
    localStorage.setItem('lastorder2.input', 'keyboard');
    expect(inputMode('', true)).toBe('flick');
    localStorage.setItem('lastorder2.input', 'flick');
    expect(inputMode('', false)).toBe('keyboard');
    expect(inputMode('?input=flick', false)).toBe('flick');
    expect(inputMode('', false, '#input=flick')).toBe('flick');
    localStorage.removeItem('lastorder2.input');
  });
  it('URL指定が消される掲載先でも、手動切り替え直後の一度だけ指定を使用する', () => {
    sessionStorage.setItem('lastorder2.input.once', 'flick');
    expect(inputMode('', false)).toBe('flick');
    expect(sessionStorage.getItem('lastorder2.input.once')).toBeNull();
    expect(inputMode('', false)).toBe('keyboard');
    sessionStorage.setItem('lastorder2.input.once', 'keyboard');
    expect(inputMode('', true)).toBe('keyboard');
    expect(inputMode('', true)).toBe('flick');
    sessionStorage.setItem('lastorder2.input.once', 'flick');
    expect(inputMode('?input=keyboard', false)).toBe('keyboard');
    expect(sessionStorage.getItem('lastorder2.input.once')).toBeNull();
  });
  it('PC版の切り替えリンクは、タイトルの利用規約リンクと一緒に出入りする', async () => {
    document.body.innerHTML = '<a id="legal-link" hidden></a>';
    flickLink();
    const a = document.getElementById('flick-link')!;
    expect(a.style.display).toBe('none');
    document.getElementById('legal-link')!.hidden = false;
    await new Promise((r) => setTimeout(r));
    expect(a.style.display).toBe('');
  });
});

describe('ひがわりのランクの基準', () => {
  it('きついお題ほど低い売上で同じランクになり、段の順は崩れない', () => {
    withFlick(() => {
      const d = difficultyOf('normal');
      expect(rankFor(4400, d).name).toBe('C');
      expect(rankFor(4400, dailyRanks(d, [{ id: 'delivery' }, { id: 'refill' }])).name).toBe('A');
      expect(rankFor(4400, dailyRanks(d, [{ id: 'banquet' }, { id: 'hiden' }])).name).toBe('C');
      const all = Object.keys(CONDITIONS);
      for (const x of DIFFICULTIES) for (const a of all) for (const b of all) {
        const m = dailyRanks(x, [{ id: a }, { id: b }]).rankMins!;
        expect(m.C).toBe(0);
        expect(['B', 'A', 'S', 'SS', 'SSS'].every((n, i, l) => m[n]! > (i ? m[l[i - 1]]! : 0))).toBe(true);
      }
      expect(d.rankMins).toEqual(FLICK_DIFFICULTY.normal.rankMins);
    });
  });
});

describe('ランクの基準', () => {
  it('スマホ版だけ上の2段を離し、戻すとPC版の値に戻る', () => {
    const pc = [15000, 18000].map((n) => rankFor(n, difficultyOf('normal')).name);
    withFlick(() => {
      expect(rankFor(13499, difficultyOf('normal')).name).toBe('S');
      expect(rankFor(13500, difficultyOf('normal')).name).toBe('SS');
      expect(nextRank(13500, difficultyOf('normal'))).toEqual({ name: 'SSS', need: 4500 });
      expect(rankFor(12499, difficultyOf('easy')).name).toBe('SS');
      for (const d of DIFFICULTIES) {
        const at = ['B', 'A', 'S', 'SS', 'SSS'].map((n) => { let s = 0; while (rankFor(s, d).name !== n) s += 10; return s; });
        expect([...at].sort((a, b) => a - b)).toEqual(at);
      }
    });
    expect(DIFFICULTIES.some((d) => 'rankMins' in d)).toBe(false);
    expect([15000, 18000].map((n) => rankFor(n, difficultyOf('normal')).name)).toEqual(pc);
  });
});
