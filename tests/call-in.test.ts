// よびこみ：空席があれば客が早く来る、通常営業の別ルール
import { describe, expect, it } from 'vitest';
import { Shop } from '../src/core/shop';
import { Rng } from '../src/core/rng';
import { DIFFICULTIES, CALLIN_EVERY_MULT, CALLIN_EVERY_MULT_MANY, CALLIN_OPEN_GUESTS } from '../src/core/shopConfig';
import { NORMAL_RULES, CALLIN_RULES } from '../src/core/daily';
import { DISHES } from '../src/core/shopConfig';

/** 席を毎コマ空けたまま（すぐ帰す）seconds 秒進めて、来た客の数を数える */
function arrivals(callIn: boolean, seconds: number, keepFull = false) {
  const s = new Shop(new Rng(5), DIFFICULTIES[1], callIn ? CALLIN_RULES : NORMAL_RULES);
  let n = 0;
  for (let t = 0; t < seconds * 60; t++) {
    s.update(1 / 60);
    for (const ev of s.drainEvents()) if (ev.type === 'arrive') n++;
    if (keepFull) continue;
    s.seats.fill(null);
  }
  return n;
}

describe('よびこみのルール', () => {
  it('値：空席があるときの来店間隔は×0.5、開店直後に3人', () => {
    expect(CALLIN_EVERY_MULT).toBe(0.5);
    expect(CALLIN_OPEN_GUESTS).toBe(3);
    expect(CALLIN_RULES.callIn).toBe(true);
    expect(NORMAL_RULES.callIn).toBe(false);
  });

  it('開店直後に3人が並んでいる（ふつうのルールは0人）', () => {
    expect(new Shop(new Rng(5), DIFFICULTIES[1], CALLIN_RULES).queue).toHaveLength(3);
    expect(new Shop(new Rng(5), DIFFICULTIES[1], NORMAL_RULES).queue).toHaveLength(0);
  });

  it('空席が2つ以上あれば、ふつうのおよそ3倍の速さで客が来る（【空席が2つ以上のときの来店間隔の倍率】×0.33）', () => {
    expect(CALLIN_EVERY_MULT_MANY).toBe(0.33);
    const normal = arrivals(false, 40);
    const call = arrivals(true, 40) - CALLIN_OPEN_GUESTS;
    expect(call / normal).toBeGreaterThan(2.4);
    expect(call / normal).toBeLessThan(3.8);
  });

  it('空席が1つだけなら、およそ2倍（×0.5）', () => {
    const run = (callIn: boolean) => {
      const s = new Shop(new Rng(5), DIFFICULTIES[1], callIn ? CALLIN_RULES : NORMAL_RULES);
      s.queue.length = 0;
      let n = 0;
      for (let t = 0; t < 60 * 60; t++) {
        // 席は1つだけ空け、ほかは埋めておく。来た客はすぐ帰す
        for (let i = 1; i < s.seats.length; i++) s.seats[i] = s.seats[i] ?? { id: 900 + i, dish: s.queue[0]?.dish ?? DISHES[0], look: 0, wait: 999, maxWait: 999, state: 'eat', t: 999, lack: 0 };
        s.seats[0] = null;
        s.update(1 / 60);
        for (const ev of s.drainEvents()) if (ev.type === 'arrive') n++;
        s.queue.length = 0;
      }
      return n;
    };
    const ratio = run(true) / run(false);
    expect(ratio).toBeGreaterThan(1.6);
    expect(ratio).toBeLessThan(2.5);
  });

  it('満席のあいだは早まらない（列が先に埋まるだけ）', () => {
    const s = new Shop(new Rng(5), DIFFICULTIES[1], CALLIN_RULES);
    for (const i of s.seats.keys()) s.seats[i] = { id: 900 + i, dish: s.queue[0].dish, look: 0, wait: 999, maxWait: 999, state: 'wait', t: 0, lack: 0 };
    s.queue.length = 0;
    const n = new Shop(new Rng(5), DIFFICULTIES[1], NORMAL_RULES);
    for (const i of n.seats.keys()) n.seats[i] = { id: 900 + i, dish: s.seats[0]!.dish, look: 0, wait: 999, maxWait: 999, state: 'wait', t: 0, lack: 0 };
    for (let t = 0; t < 20 * 60; t++) { s.update(1 / 60); n.update(1 / 60); }
    expect(Math.abs(s.queue.length - n.queue.length)).toBeLessThanOrEqual(1);
  });
});

import { vi } from 'vitest';
vi.mock('../src/ui/sprites', () => ({ FAM: {}, ICON: {}, PORTRAIT: {}, WALKERS: [], guestSprite: () => null }));
import { Game } from '../src/ui/game';
import { SaveStore } from '../src/core/save';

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
    mode: 'difficulty', t: 0, daily: null, prep: null, paused: false, countdown: 0, goShown: 0, seed: 7, art: null, artState: 'ready',
    submission: { state: 'idle', receipt: null, message: '' }, recordsView: null, records: null, nameEntry: null,
    lastInput: 0, clickHintAt: 0, resultAt: -99, missFlash: 0, stickerArt: { load: vi.fn(), get: () => null },
  }) as unknown as Game;
  return { g, store };
}
const key = (k: string) => ({ key: k, repeat: false, preventDefault() {}, ctrlKey: false, metaKey: false, altKey: false, isComposing: false }) as unknown as KeyboardEvent;
const rec = (score: number) => ({ score, served: 1, maxCombo: 1, angry: 0, kps: 1, accuracy: 1, finishedAt: '' });

describe('よびこみの選び方と記録', () => {
  it('はじめは「なし」。難易度の画面で「よびこみ」と打つと切り替わり、保存される', () => {
    const { g, store } = game();
    expect(g.settings.callIn).toBe(false);
    const item = g.menuItems().find((it) => it.kana === 'よびこみ');
    expect(item?.text).toBe('よびこみ：なし');
    item!.act();
    expect(g.settings.callIn).toBe(true);
    expect(store.loadSettings().callIn).toBe(true);
    expect(g.menuItems().find((it) => it.kana === 'よびこみ')?.text).toBe('よびこみ：あり');
  });

  it('Tab でも切り替わる', () => {
    const { g } = game();
    g.onKey(key('Tab'));
    expect(g.settings.callIn).toBe(true);
  });

  it('ひがわりでは出さず、ルールにも入れない', () => {
    const { g } = game();
    g.settings.callIn = true;
    g.settings.playMode = 'daily';
    expect(g.menuItems().some((it) => it.kana === 'よびこみ')).toBe(false);
    g.start('normal');
    expect(g.session!.rules.callIn).toBe(false);
  });

  it('通常営業で「あり」なら、よびこみのルールで開店する', () => {
    const { g } = game();
    g.settings.callIn = true;
    g.start('normal');
    expect(g.session!.rules.callIn).toBe(true);
    g.settings.callIn = false;
    g.start('normal');
    expect(g.session!.rules.callIn).toBe(false);
  });

  it('自己ベストは、ふつうのルールとよびこみで別々に残す', () => {
    const { store } = game();
    store.record(rec(5000), 'normal');
    expect(store.record(rec(3000), 'normal', true)).toBe(true);
    expect(store.loadBest('normal')!.score).toBe(5000);
    expect(store.loadBest('normal', true)!.score).toBe(3000);
    expect(store.record(rec(9000), 'normal', true)).toBe(true);
    expect(store.loadBest('normal')!.score).toBe(5000);
  });
});
