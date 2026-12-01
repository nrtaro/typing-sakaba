// やり直しを速く：通常営業・ひがわりの一時停止から「やりなおす」、繁盛記の負けた日の「この日をやり直す」
import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/ui/sprites', () => ({ FAM: {}, ICON: {}, PORTRAIT: {}, WALKERS: [], guestSprite: () => null }));
import { Game } from '../src/ui/game';
import { SaveStore } from '../src/core/save';
import { RETRY_COUNTDOWN } from '../src/ui/screens/shared';
import { DAY_RETRIES, closeDay, emptyMeta, goalFor, newRun, readMeta, retryDay } from '../src/core/run';
import { emptyBuildStats, pairKey } from '../src/core/build';

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}
function game() {
  const store = new SaveStore(memory());
  const calls: string[] = [];
  const sound = new Proxy({} as Record<string, unknown>, { get: (o, k) => (k in o ? o[k as string] : (...a: unknown[]) => calls.push(`${String(k)}(${a.join(',')})`)) });
  const g = Object.assign(Object.create(Game.prototype) as Game, {
    store, settings: store.loadSettings(), sound, menu: { reset: vi.fn(), typed: '', active: [], key: vi.fn(), backspace: vi.fn() },
    view: { update: vi.fn(), handle: vi.fn() }, tripView: { art: null, update: vi.fn(), handle: vi.fn() },
    mode: 'title', t: 0, daily: null, prep: null, paused: false, countdown: 0, goShown: 0, seed: 7, art: null, artState: 'ready',
    submission: { state: 'idle', receipt: null, message: '' }, recordsView: null, records: null, nameEntry: null,
    lastInput: 0, clickHintAt: 0, resultAt: -99, missFlash: 0, stickerArt: { load: vi.fn(), get: () => null },
  }) as unknown as Game;
  return { g, calls };
}

describe('通常営業・ひがわり：一時停止から「やりなおす」', () => {
  it('一時停止のメニューに「やりなおす」があり、選ぶと新しい営業を短い数えで始める', () => {
    const { g, calls } = game();
    g.start('normal');
    expect(g.countdown).toBe(3);
    const first = g.session;
    g.paused = true;
    const item = g.menuItems().find((it) => it.kana === 'やりなおす');
    expect(item).toBeDefined();
    calls.length = 0;
    item!.act();
    expect(g.session).not.toBe(first);
    expect(g.paused).toBe(false);
    expect(g.mode).toBe('play');
    expect(g.countdown).toBe(RETRY_COUNTDOWN);
    expect(RETRY_COUNTDOWN).toBe(1.5);
    // 数えの音は1回だけ（最初の数字の分）
    expect(calls.filter((c) => c.startsWith('count('))).toEqual(['count(2)']);
  });

  it('やり直しても難易度は同じ', () => {
    const { g } = game();
    g.start('hard');
    const before = g.session!.shop.difficulty;
    g.paused = true;
    g.menuItems().find((it) => it.kana === 'やりなおす')!.act();
    expect(g.session!.shop.difficulty).toBe(before);
  });

  it('ひがわりで日付が変わっていたら、前の日のお題で開店せず、今日のお題の画面へ戻す', () => {
    const { g } = game();
    g.settings.playMode = 'daily';
    g.start('normal');
    g.daily = { date: '2000-01-01', conds: g.daily!.conds };
    g.paused = true;
    g.menuItems().find((it) => it.kana === 'やりなおす')!.act();
    expect(g.mode).toBe('daily');
    expect(g.daily!.date).not.toBe('2000-01-01');
  });

  it('れんしゅうの一時停止には出さない', () => {
    const { g } = game();
    g.startTutorial();
    g.paused = true;
    expect(g.menuItems().some((it) => it.kana === 'やりなおす')).toBe(false);
  });
});

describe('繁盛記：負けた日の「この日をやり直す」', () => {
  const facts = (sales: number, pairs: string[] = []) => ({ sales, served: 30, maxCombo: 12, angry: 0, build: { ...emptyBuildStats(), pairs } });

  it('1回の挑戦でできるやり直しは1回', () => {
    expect(DAY_RETRIES).toBe(1);
    const meta = emptyMeta();
    expect(newRun(meta, 1, 'r').retry).toBe(1);
  });

  it('やり直すと、同じ日の開店に戻り、挑戦は終わらない（負けの数・挑戦の数は増えない）', () => {
    const meta = emptyMeta();
    const run = newRun(meta, 1, 'r');
    run.stage = 'open';
    meta.active = run;
    retryDay(run, meta, facts(goalFor(0, 1, run.road) - 1));
    expect(run.retry).toBe(0);
    expect(run.stage).toBe('open');
    expect(run.day).toBe(0);
    expect(run.days).toHaveLength(0);
    expect(meta.active).toBe(run);
    expect(meta.runs).toBe(0);
    expect(meta.losses).toBe(0);
    expect(meta.last).toBeNull();
  });

  it('やり直した日に見つけたかけ合わせは、図鑑に残る', () => {
    const meta = emptyMeta();
    const run = newRun(meta, 1, 'r');
    run.stage = 'open';
    retryDay(run, meta, facts(0, [pairKey('matome', 'mouippai')]));
    expect(meta.discovered).toContain(pairKey('matome', 'mouippai'));
  });

  it('残りがないときは、やり直せない', () => {
    const meta = emptyMeta();
    const run = newRun(meta, 1, 'r');
    run.retry = 0;
    expect(() => retryDay(run, meta, facts(0))).toThrow();
  });

  it('やり直しの残りは保存して読み直しても変わらない（古い保存は1回あるものとして読む）', () => {
    const meta = emptyMeta();
    const run = newRun(meta, 1, 'r');
    run.retry = 0;
    meta.active = run;
    expect(readMeta(JSON.parse(JSON.stringify(meta))).active!.retry).toBe(0);
    const old = JSON.parse(JSON.stringify(meta));
    delete old.active.retry;
    expect(readMeta(old).active!.retry).toBe(1);
  });

  it('やり直さずに店じまいすれば、今までどおり挑戦は終わる', () => {
    const meta = emptyMeta();
    const run = newRun(meta, 1, 'r');
    const out = closeDay(run, meta, facts(0));
    expect(out.summary).not.toBeNull();
    expect(meta.active).toBeNull();
  });
});

describe('繁盛記：負けた日の画面の流れ', () => {
  async function settle() { for (let i = 0; i < 5; i++) await Promise.resolve(); }
  async function fixture(score: number) {
    const { RunUI } = await import('../src/ui/runMode');
    const data = new Map<string, string>();
    const fail = { run: false };
    const store = new SaveStore({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { if (fail.run && k.includes('run')) throw Error('quota'); data.set(k, v); }, removeItem: (k) => void data.delete(k) });
    const m = store.loadRun();
    m.active = newRun(m, 444, 'lose-once');
    m.active.day = 1;
    m.active.stage = 'open';
    m.active.owned = [{ id: 'matome', lv: 1 }];
    m.active.days = [{ sales: goalFor(0, 1, 'joren'), goal: goalFor(0, 1, 'joren'), served: 1, maxCombo: 1, angry: 0, maxChain: 1, bestServe: 0, road: 'joren', bestPaid: 0 }];
    store.saveRun(m);
    const started: unknown[] = [];
    const g: any = {
      store, t: 0, mode: 'play', tutorial: null, menu: { reset() {} }, view: { run: {} }, sound: new Proxy({}, { get: () => () => {} }), refreshCollection() {},
      startRunDay: (plan: unknown, _hud: unknown, countdown?: number) => started.push({ plan, countdown }), toTitle() {},
      session: { shop: { score, stats: { served: 1, maxCombo: 1, angry: 0 }, buildStats: emptyBuildStats() } },
    };
    const ui = new RunUI(g);
    ui.run = ui.meta.active;
    // 営業中に昼の方針を足した（保存には入っていない）
    ui.run!.owned.push({ id: 'mouippai', lv: 1 });
    return { ui, g, store, started, fail };
  }

  it('負けてやり直しが残っていれば、挑戦を終えずに選ぶ画面を出し、その状態を保存する', async () => {
    const { ui, store } = await fixture(0);
    ui.finishDay();
    await settle();
    expect(ui.screen).toBe('lost');
    expect(ui.menuItems().map((it) => it.kana)).toEqual(['やりなおす', 'みせじまい']);
    const saved = store.loadRun();
    expect(saved.active?.stage).toBe('lost');
    expect(saved.active?.retry).toBe(1);
    expect(saved.runs).toBe(0);
  });

  it('「やりなおす」で、朝の方針だけを持って同じ日を開店し直す。開店前の数えは短い（1.5秒）', async () => {
    const { ui, store, started } = await fixture(0);
    ui.finishDay();
    await settle();
    ui.menuItems()[0].act();
    await settle();
    expect(started).toHaveLength(1);
    expect((started[0] as { countdown?: number }).countdown).toBe(RETRY_COUNTDOWN);
    expect(ui.run?.day).toBe(1);
    expect(ui.run?.owned.map((o) => o.id)).toEqual(['matome']);
    expect(store.loadRun().active?.retry).toBe(0);
    expect(store.loadRun().active?.stage).toBe('open');
    expect(store.loadRun().runs).toBe(0);
  });

  it('選ぶ前に読み込み直しても、同じ二択に戻る（回数を使わずにやり直せない）', async () => {
    const { ui, g, store, started } = await fixture(0);
    g.session.shop.buildStats = { ...emptyBuildStats(), pairs: [pairKey('matome', 'mouippai')] };
    ui.finishDay();
    await settle();
    const { RunUI } = await import('../src/ui/runMode');
    const again = new RunUI(g);
    again.run = again.meta.active;
    again.enter();
    expect(again.screen).toBe('lost');
    expect(again.menuItems().map((it) => it.kana)).toEqual(['やりなおす', 'みせじまい']);
    again.menuItems()[0].act();
    await settle();
    expect(started).toHaveLength(1);
    expect(again.run?.owned.map((o) => o.id)).toEqual(['matome']);
    expect(store.loadRun().active?.retry).toBe(0);
    // 負けた日に見つけたかけ合わせは、読み込み直しても消えない
    expect(store.loadRun().discovered).toContain(pairKey('matome', 'mouippai'));
  });

  it('読み込み直してから「店じまい」でも、ごほうびは一度だけ', async () => {
    const { ui, g, store } = await fixture(0);
    ui.finishDay();
    await settle();
    const { RunUI } = await import('../src/ui/runMode');
    const again = new RunUI(g);
    again.run = again.meta.active;
    again.enter();
    again.menuItems()[1].act();
    await settle();
    expect(again.screen).toBe('end');
    const coins = store.loadCollection().coins;
    expect(coins).toBeGreaterThan(0);
    expect(store.loadRun().runs).toBe(1);
    expect(store.loadRun().active).toBeNull();
    again.menuItems().find((it) => it.kana === 'もういちど');
    expect(store.loadCollection().coins).toBe(coins);
  });

  it('別のタブでもう選んでいたら、こちらの選択は確定させない', async () => {
    const { ui, g, store } = await fixture(0);
    ui.finishDay();
    await settle();
    const { RunUI } = await import('../src/ui/runMode');
    const other = new RunUI(g);
    other.run = other.meta.active;
    other.enter();
    other.menuItems()[1].act();
    await settle();
    expect(store.loadRun().runs).toBe(1);
    ui.menuItems()[0].act();
    await settle();
    expect(ui.saveNote).toContain('別タブ');
    expect(store.loadRun().runs).toBe(1);
    expect(store.loadRun().active).toBeNull();
  });

  it('選択待ちの保存に失敗したら二択を出さず、再試行で保存できたら二択を出す', async () => {
    const { ui, store, fail } = await fixture(0);
    fail.run = true;
    ui.finishDay();
    await settle();
    expect(ui.screen).toBe('hub');
    expect(ui.menuItems().map((it) => it.kana)).toEqual(['さいしこう', 'もどる']);
    expect(store.loadRun().active?.stage).toBe('open');
    fail.run = false;
    ui.menuItems()[0].act();
    await settle();
    expect(ui.screen).toBe('lost');
    expect(store.loadRun().active?.stage).toBe('lost');
  });

  it('やり直した日にまた負けたら、選ぶ画面は出ずに最終結果へ', async () => {
    const { ui, g } = await fixture(0);
    ui.finishDay();
    await settle();
    ui.menuItems()[0].act();
    await settle();
    g.session = { shop: { score: 0, stats: { served: 1, maxCombo: 1, angry: 0 }, buildStats: emptyBuildStats() } };
    g.view.run = {};
    ui.finishDay();
    await settle();
    expect(ui.screen).toBe('end');
    expect(ui.outcome?.summary?.cleared).toBe(false);
  });

  it('この画面で Esc を押したら「店じまい」と同じ', async () => {
    const { ui, store } = await fixture(0);
    ui.finishDay();
    await settle();
    ui.escape();
    await settle();
    expect(ui.screen).toBe('end');
    expect(store.loadRun().runs).toBe(1);
  });

  it('「店じまい」なら、今までどおり最終結果へ', async () => {
    const { ui, store } = await fixture(0);
    ui.finishDay();
    await settle();
    ui.menuItems()[1].act();
    await settle();
    expect(ui.screen).toBe('end');
    expect(store.loadRun().active).toBeNull();
    expect(store.loadRun().runs).toBe(1);
  });

  it('目標に届いた日は、今までどおり日の結果へ', async () => {
    const { ui } = await fixture(goalFor(1, 1, 'joren'));
    ui.finishDay();
    await settle();
    expect(ui.screen).toBe('day');
  });
});
