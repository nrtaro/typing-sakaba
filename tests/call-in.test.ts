// 客の呼び込み（手すきで呼ぶ）：通常営業・ひがわりの標準。待っている注文が1つもなく、空席があれば客が早く来る。繁盛記・れんしゅうは決まった間隔のまま
import { describe, expect, it } from 'vitest';
import { Shop } from '../src/core/shop';
import { Rng } from '../src/core/rng';
import { DIFFICULTIES, CALLIN_EVERY_MULT, CALLIN_EVERY_MULT_MANY, CALLIN_OPEN_GUESTS } from '../src/core/shopConfig';
import { NORMAL_RULES, STANDARD_RULES, rulesFor, CONDITIONS } from '../src/core/daily';
import { dayPlan, emptyMeta, newRun } from '../src/core/run';
import { DISHES } from '../src/core/shopConfig';

/** 席を毎コマ空けたまま（すぐ帰す）seconds 秒進めて、来た客の数を数える */
function arrivals(callIn: boolean, seconds: number, keepFull = false) {
  const s = new Shop(new Rng(5), DIFFICULTIES[1], callIn ? STANDARD_RULES : NORMAL_RULES);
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
    expect(STANDARD_RULES.callIn).toBe(true);
    expect(NORMAL_RULES.callIn).toBe(false);
  });

  it('開店直後に3人が並んでいる（ふつうのルールは0人）', () => {
    expect(new Shop(new Rng(5), DIFFICULTIES[1], STANDARD_RULES).queue).toHaveLength(3);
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
      const s = new Shop(new Rng(5), DIFFICULTIES[1], callIn ? STANDARD_RULES : NORMAL_RULES);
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
    const s = new Shop(new Rng(5), DIFFICULTIES[1], STANDARD_RULES);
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

describe('通常営業・ひがわりの標準（手すきで呼ぶ）', () => {
  it('待っている注文があるあいだは早めない（遅い人の店は、決まった間隔と同じ）', () => {
    const run = (rules: typeof NORMAL_RULES) => {
      const s = new Shop(new Rng(5), DIFFICULTIES[1], rules);
      s.queue.length = 0;
      let n = 0;
      for (let t = 0; t < 60 * 60; t++) {
        // 席0には、いつも待っている客がいる。ほかの席は毎コマ空ける
        s.seats.fill(null);
        s.seats[0] = { id: 999, dish: DISHES[0], look: 0, wait: 999, maxWait: 999, state: 'wait', t: 0, lack: 0 };
        s.update(1 / 60);
        for (const ev of s.drainEvents()) if (ev.type === 'arrive') n++;
        s.queue.length = 0;
      }
      return n;
    };
    expect(run(STANDARD_RULES)).toBe(run(NORMAL_RULES));
  });

  it('通常営業は標準のルールで開店する。切り替えの札はない', () => {
    const { g } = game();
    expect(g.menuItems().some((it) => it.kana === 'よびこみ')).toBe(false);
    g.start('normal');
    expect(g.session!.rules.callIn).toBe(true);
  });

  it('ひがわりも標準のルール（お題はその上に重ねる）', () => {
    expect(rulesFor([CONDITIONS.banquet], 'normal', '2026-12-02').callIn).toBe(true);
  });

  it('繁盛記とれんしゅうは、決まった間隔のまま', () => {
    const meta = emptyMeta();
    expect(dayPlan(newRun(meta, 1, 'r'), meta).rules.callIn).toBe(false);
    const { g } = game();
    g.startTutorial();
    expect(g.session!.rules.callIn).toBe(false);
  });
});
