// ヒットストップ：止めている間は営業の時計・お客の待ち時間を進めない。キーは受け付ける
import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/ui/sprites', () => ({ FAM: {}, ICON: {}, PORTRAIT: {}, WALKERS: [], guestSprite: () => null }));
import { Game } from '../src/ui/game';
import { SaveStore } from '../src/core/save';
import { TICK } from '../src/core/session';
import { HITSTOP_BASE } from '../src/ui/serveFeel';

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}
function game() {
  const store = new SaveStore(memory());
  const sound = new Proxy({} as Record<string, unknown>, { get: () => () => {} });
  const g = Object.assign(Object.create(Game.prototype) as Game, {
    store, settings: store.loadSettings(), sound, menu: { reset: vi.fn(), typed: '', active: [], key: vi.fn(), backspace: vi.fn() },
    view: { update: vi.fn(), handle: vi.fn() }, tripView: { art: null, update: vi.fn(), handle: vi.fn() },
    mode: 'title', t: 0, daily: null, prep: null, paused: false, countdown: 0, goShown: 0, seed: 7, art: null, artState: 'ready',
    submission: { state: 'idle', receipt: null, message: '' }, recordsView: null, records: null, nameEntry: null,
    lastInput: 0, clickHintAt: 0, resultAt: -99, missFlash: 0, stickerArt: { load: vi.fn(), get: () => null }, hover: { add() {} },
  }) as unknown as Game;
  g.start('normal');
  g.countdown = 0;
  (g as unknown as { view: unknown }).view = { update: vi.fn(), handle: vi.fn() };
  return g;
}

describe('ヒットストップ', () => {
  it('止めている間は刻みを進めない（時計も待ち時間も減らない）', () => {
    const g = game();
    g.step(TICK);
    const ticks = g.session!.ticks;
    const left = g.session!.shop.timeLeft;
    g.hitstop = 0.05;
    g.step(TICK);
    g.step(TICK);
    expect(g.session!.ticks).toBe(ticks);
    expect(g.session!.shop.timeLeft).toBe(left);
    expect(g.hitstop).toBeCloseTo(0.05 - 2 * TICK, 5);
  });

  it('止め終わったら、ふだんどおり進む', () => {
    const g = game();
    g.hitstop = TICK / 2;
    const ticks = g.session!.ticks;
    g.step(TICK);
    g.step(TICK);
    expect(g.session!.ticks).toBe(ticks + 1);
  });

  it('止めている間も、打ったキーは受け付ける', () => {
    const g = game();
    g.hitstop = 0.1;
    const before = g.session!.record.length;
    g.session!.input('a');
    expect(g.session!.record.length).toBeGreaterThan(before);
  });

  it('止める長さは演出の設定によらず同じ（ひがわりのランキングで差が出ない）', () => {
    const soft = game();
    soft.settings.fxLevel = 0;
    soft.hitstopServe({ type: 'serve', seat: 0, gain: 100, combo: 9, paid: 12 });
    const normal = game();
    normal.settings.fxLevel = 1;
    normal.hitstopServe({ type: 'serve', seat: 0, gain: 100, combo: 9, paid: 12 });
    expect(soft.hitstop).toBe(normal.hitstop);
  });

  it('提供の知らせで、皿の大きさに合わせて止める（長いほうを残す）', () => {
    const g = game();
    g.hitstopServe({ type: 'serve', seat: 0, gain: 100, combo: 1 });
    expect(g.hitstop).toBeCloseTo(HITSTOP_BASE, 5);
    g.hitstopServe({ type: 'serve', seat: 0, gain: 100, combo: 1, paid: 30, capped: true });
    const big = g.hitstop;
    g.hitstopServe({ type: 'serve', seat: 0, gain: 100, combo: 1 });
    expect(g.hitstop).toBe(big);
  });
});

describe('ヒットストップ中も、打った文字の演出はふだんの速さで動く', () => {
  it('ゲーム：止めている間は、絵はほぼ止め、打った文字の演出の分だけふだんの時間を渡す', () => {
    const g = game();
    g.hitstop = 0.1;
    const update = (g as unknown as { view: { update: ReturnType<typeof vi.fn> } }).view.update;
    update.mockClear();
    g.step(TICK);
    const [dt, , inputDt] = update.mock.calls[0];
    expect(dt).toBeLessThan(TICK);
    expect(inputDt).toBe(TICK);
  });

  it('画面：ミスの赤い光と、打ったときの火花は、渡された入力の時間で進む', async () => {
    const { ShopView } = await import('../src/ui/shopView');
    const { Shop } = await import('../src/core/shop');
    const { Rng } = await import('../src/core/rng');
    const v = new ShopView();
    const shop = new Shop(new Rng(1));
    v.handle({ type: 'key', ok: false, count: 0 }, shop);
    expect(v.missFlash).toBeCloseTo(0.25, 5);
    v.update(0.005, shop, 0.1);
    expect(v.missFlash).toBeCloseTo(0.15, 5);
  });
});
