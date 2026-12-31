// @vitest-environment jsdom
// スマホ版の画面の部品：お題の絵・作れなかった画面・狩りの札の数
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONDITIONS } from '../src/core/daily';
import { huntMeat } from '../src/core/minigames';
import { DIFFICULTIES } from '../src/core/shopConfig';
import { withFlick } from '../src/core/flickStyle';
import { Sheet, condIcon } from '../src/mobile/dom';
import { PortraitScreen, RISE } from '../src/mobile/screen';

const fake = () => new Proxy({} as Record<string, unknown>, { get: (o, k: string) => (k in o ? o[k] : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: (o, k: string, v) => { o[k] = v; return true; } });
afterEach(() => vi.restoreAllMocks());

describe('ひがわりのお題の絵', () => {
  it('すべてのお題で描ける（1つでも落ちると、その日のひがわりが始められない）', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => fake()) as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:,x');
    const all = Object.values(CONDITIONS);
    expect(all.length).toBeGreaterThanOrEqual(12);
    for (const c of all) expect(condIcon(c.id), c.id).toContain('<img');
  });
});

describe('画面の作り直し', () => {
  it('中身を作れなかったときは、前の画面のボタンがそのまま使える', () => {
    const s = new Sheet('sheet', () => {});
    const act = vi.fn();
    s.show('a', 1, (u) => u.btn('押す', act));
    expect(() => s.show('b', 1, () => { throw new Error('だめ'); })).toThrow('だめ');
    s.el.querySelector('button')!.click();
    expect(act).toHaveBeenCalledOnce();
  });
});

describe('文字の高さ', () => {
  it('ブラウザーで基準の違う「上端そろえ」を使わない', () => {
    const calls: { base: unknown; y: number }[] = [];
    const g = fake();
    g.fillText = (_: string, __: number, y: number) => calls.push({ base: g.textBaseline, y });
    const sc = Object.assign(Object.create(PortraitScreen.prototype), { ctx: g, S: 2, OX: 0, OY: 0, DX: 0, DY: 0 }) as PortraitScreen;
    sc.T('字', 0, 10, 10, '#fff');
    sc.TB('字', 0, 10, 10, '#fff');
    expect(calls).toEqual([1, 2].map(() => ({ base: 'alphabetic', y: 20 + 20 * RISE })));
  });
});

describe('狩りの肉の数', () => {
  it('倍率のある難しさでも1個以上の整数になる', () => {
    withFlick(() => { for (const d of DIFFICULTIES) for (const deer of [false, true]) for (let k = 1; k < 20; k++) {
      const n = huntMeat(k, deer, d);
      expect(Number.isInteger(n) && n >= 1).toBe(true);
    } });
  });
});
