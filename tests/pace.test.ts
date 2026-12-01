// 通常営業の目の前の目標：Sの上の段、次のランクまであと○円、自己ベストとの比べ（ゴースト）
import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/ui/sprites', () => ({ FAM: {}, ICON: {}, PORTRAIT: {}, WALKERS: [], guestSprite: () => null }));
import { DAY_LENGTH, DIFFICULTIES, RANKS, rankFor, nextRank } from '../src/core/shopConfig';
import { PACE_STEP, paceAt, paceState } from '../src/core/pace';
import { Game } from '../src/ui/game';
import { SaveStore } from '../src/core/save';
import { TICK } from '../src/core/session';

const [easy, normal] = DIFFICULTIES;
const rec = (score: number, pace?: number[]) => ({ score, served: 1, maxCombo: 1, angry: 0, kps: 1, accuracy: 1, finishedAt: '', ...(pace ? { pace } : {}) });

describe('Sの上の段', () => {
  it('SS と SSS を足す（Sまでの値は変えない）', () => {
    expect(RANKS.map((r) => r.name)).toEqual(['SSS', 'SS', 'S', 'A', 'B', 'C']);
    expect(RANKS.find((r) => r.name === 'S')!.min).toBe(12000);
    expect(rankFor(12000, normal).name).toBe('S');
    expect(rankFor(15000, normal).name).toBe('SS');
    expect(rankFor(18000, normal).name).toBe('SSS');
    expect(rankFor(15000 * easy.rankMult, easy).name).toBe('SS');
  });
});

describe('次のランクまで あと○円', () => {
  it('ひとつ上のランクと、足りない額', () => {
    expect(nextRank(8000, normal)).toEqual({ name: 'A', need: 1000 });
    expect(nextRank(12000, normal)).toEqual({ name: 'SS', need: 3000 });
    expect(nextRank(0, easy)).toEqual({ name: 'B', need: Math.ceil(6000 * easy.rankMult) });
  });
  it('いちばん上なら null', () => {
    expect(nextRank(99999, normal)).toBeNull();
  });
});

describe('自己ベストとの比べ（同じ時刻の売上）', () => {
  it('【ベストの推移を残す間隔】10秒', () => {
    expect(PACE_STEP).toBe(10);
  });
  it('推移があれば、その間を直線でつなぐ（0秒は0円）', () => {
    const best = rec(9000, [1000, 3000, 6000]);
    expect(paceAt(best, 0)).toBe(0);
    expect(paceAt(best, 5)).toBe(500);
    expect(paceAt(best, 10)).toBe(1000);
    expect(paceAt(best, 15)).toBe(2000);
    expect(paceAt(best, 30)).toBe(6000);
  });
  it('推移の最後より後は、最後の点から閉店の売上へつなぐ', () => {
    const best = rec(9000, [1000, 3000, 6000]);
    expect(paceAt(best, DAY_LENGTH)).toBe(9000);
    expect(paceAt(best, 30 + (DAY_LENGTH - 30) / 2)).toBe(7500);
  });
  it('推移のない古い記録は、閉店の売上まで一定の速さで増えたものとみなす', () => {
    expect(paceAt(rec(9000), DAY_LENGTH / 2)).toBe(4500);
  });
  it('壊れた推移（配列でない・数でない）は無いものとして扱う', () => {
    expect(paceAt({ ...rec(9000), pace: 5 as unknown as number[] }, DAY_LENGTH / 2)).toBe(4500);
    expect(paceAt({ ...rec(9000), pace: ['x'] as unknown as number[] }, DAY_LENGTH / 2)).toBe(4500);
  });
  it('差が小さいうちは色を付けない（【比べない幅】50円か、ベストの1%の大きいほう）', () => {
    expect(paceState(30, 9000)).toBe('even');
    expect(paceState(-89, 9000)).toBe('even');
    expect(paceState(91, 9000)).toBe('ahead');
    expect(paceState(-120, 9000)).toBe('behind');
    expect(paceState(-49, 1000)).toBe('even');
    expect(paceState(-51, 1000)).toBe('behind');
  });
});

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
  return { g, store };
}
function open(g: Game) {
  g.start('normal');
  g.countdown = 0;
  (g as unknown as { view: unknown }).view = { update: vi.fn(), handle: vi.fn() };
}

describe('営業中の記録と比べ', () => {
  it('営業中に10秒ごとの売上を残す', () => {
    const { g } = game();
    open(g);
    for (let i = 0; i < 25 * 60; i++) g.step(TICK);
    expect(g.pace).toHaveLength(2);
  });

  it('推移を残した自己ベストがあれば、今の売上とベストの同じ時刻の差を返す。なければ null', () => {
    const { g, store } = game();
    open(g);
    expect(g.paceDiff()).toBeNull();
    store.record(rec(9000, Array.from({ length: 18 }, (_, i) => (i + 1) * 500)), 'normal');
    open(g);
    for (let i = 0; i < 18 * 60; i++) g.step(TICK);
    g.session!.shop.score = 700;
    const clock = g.session!.shop.clock;
    expect(g.paceDiff()).toBeCloseTo(700 - clock * 50, 0);
  });

  it('推移のない古いベストとは比べない。まだ1皿も出していないうちも比べない', () => {
    const { g, store } = game();
    store.record(rec(9000), 'normal');
    open(g);
    g.session!.shop.score = 500;
    expect(g.paceDiff()).toBeNull();
    store.record(rec(9999, [100]), 'normal');
    open(g);
    expect(g.paceDiff()).toBeNull();
    g.session!.shop.score = 50;
    expect(g.paceDiff()).not.toBeNull();
  });

  it('ひがわりでは比べない（よびこみは、よびこみのベストと比べる）', () => {
    const { g, store } = game();
    store.record(rec(9000, [100]), 'normal');
    g.settings.playMode = 'daily';
    open(g);
    expect(g.paceDiff()).toBeNull();
    g.settings.playMode = 'normal';
    g.settings.callIn = true;
    open(g);
    expect(g.paceDiff()).toBeNull();
    store.record(rec(5000, [100]), 'normal', true);
    open(g);
    g.session!.shop.score = 10;
    expect(g.paceDiff()).not.toBeNull();
  });
});
