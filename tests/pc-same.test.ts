// PC版が変わっていないことの確認。スマホ版を作る前のコード（origin/main の src）で作った値と、
// 営業の計算・画面への描き方（canvas への命令の並び）が1つも変わらないことを確かめる。
// 値を作り直すとき：変更前のコードの隣にこのファイルを置き、PC_SAME=write で実行する。
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { dailyConditions, defaultPrep, NORMAL_RULES, rulesFor } from '../src/core/daily';
import { parseRecord, PlaySession } from '../src/core/session';
import { difficultyOf, type DifficultyId } from '../src/core/shopConfig';
import { RomajiMatcher } from '../src/core/romaji';
import { botPlay } from './bot';

const FILE = new URL('./pc-same.json', import.meta.url);
const same = (name: string, value: unknown) => {
  const all = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, unknown> : {};
  if (process.env.PC_SAME === 'write') { all[name] = value; writeFileSync(FILE, `${JSON.stringify(all, null, 1)}\n`); return; }
  expect(value).toEqual(all[name]);
};
const TRADE = 99;
/** 描画を比べる営業（つり・かり・さいしゅが出てくる種）。しいれは、ボットが出かけないので最後に別に比べる */
const CASES: [DifficultyId, number][] = [['easy', 20], ['normal', 21], ['hard', 22], ['normal', TRADE]];
const LEVELS: DifficultyId[] = ['easy', 'normal', 'hard'];

it('営業の計算：同じ種・同じ入力なら、結果も入力の記録も変更前と同じ', () => {
  const out: Record<string, string> = {};
  for (const id of LEVELS) for (let seed = 1; seed <= 4; seed++) {
    const date = `2026-12-${String(seed * 6 + 1).padStart(2, '0')}`;
    for (const [name, rules] of [['通常', NORMAL_RULES], [date, rulesFor(dailyConditions(date), id, date)]] as const) {
      const s = botPlay(seed, id, rules, 3 + seed, rules.prepBudget > 0 ? defaultPrep(rules) : null);
      out[`${id} ${name} ${seed}`] = `${s.shop.score}円 ${createHash('sha1').update(JSON.stringify([s.summary(), s.record, s.shop.stock])).digest('hex').slice(0, 12)}`;
    }
  }
  same('計算', out);
}, 60000);

it('画面：営業と調達4種の描画の命令が、変更前と同じ', async () => {
  let r = 1;
  vi.spyOn(Math, 'random').mockImplementation(() => (r = (r * 16807) % 2147483647) / 2147483647);
  let hash = createHash('sha1');
  let calls = 0;
  const ids = new WeakMap<object, string>();
  const show = (v: unknown): string => (v && typeof v === 'object' ? ids.get(v) ?? 'object' : typeof v === 'number' ? v.toFixed(3) : String(v));
  let made = 0;
  const canvas = () => {
    const name = `c${made++}`;
    const state: Record<string, unknown> = { font: '10px x' };
    const el = { width: 300, height: 150, addEventListener() {}, getContext: () => ctx, toDataURL: () => '' };
    ids.set(el, name);
    const ctx: object = new Proxy(state, {
      get: (t, k) => {
        if (k === 'canvas') return el;
        if (k in t) return t[k as string];
        return (...a: unknown[]) => {
          calls++;
          hash.update(`${name}.${String(k)}(${a.map(show).join()})`);
          if (k === 'measureText') return { width: String(a[0]).length * (parseFloat(String(state.font).match(/[\d.]+px/)?.[0] ?? '10') * 0.8) };
          if (/^create(Linear|Radial)/.test(String(k))) return { addColorStop() {} };
          if (k === 'getImageData' || k === 'createImageData') return { data: new Uint8ClampedArray(4 * 64 * 64), width: 64, height: 64 };
          return undefined;
        };
      },
      set: (t, k, v) => { t[k as string] = v; hash.update(`${name}.${String(k)}=${show(v)}`); return true; },
    });
    return el as unknown as HTMLCanvasElement;
  };
  vi.stubGlobal('window', { innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, addEventListener() {} });
  vi.stubGlobal('document', { createElement: canvas });
  vi.stubGlobal('ImageData', class { data: Uint8ClampedArray; constructor(readonly width: number, readonly height: number) { this.data = new Uint8ClampedArray(width * height * 4); } });
  vi.stubGlobal('ResizeObserver', class { observe() {} });
  vi.stubGlobal('Image', class {
    onload = () => {};
    naturalWidth = 1536; naturalHeight = 864; width = 1536; height = 864;
    set src(v: string) { ids.set(this, v.replace(/.*\//, '').replace(/[?-].*$/, '')); setTimeout(() => this.onload(), 0); }
  });
  // 読み込むだけで document を使う部品があるので、差し替えたあとで読み込む
  const { Art, manifest } = await import('../src/ui/amber/art');
  const { MinigameView } = await import('../src/ui/minigameView');
  const { Screen } = await import('../src/ui/screen');
  const { ShopView } = await import('../src/ui/shopView');
  const art = await Art.load();
  for (const k of ['fishing', 'hunting', 'gathering', 'trading'] as const) await art.ensureTrip(k);
  expect(manifest.assets.length).toBeGreaterThan(5);

  const out: Record<string, string> = {};
  for (const [id, seed] of CASES) {
    const record = parseRecord(botPlay(seed, id, NORMAL_RULES, 6).record)!;
    const s = new PlaySession(seed, difficultyOf(id), NORMAL_RULES, null);
    const sc = new Screen(canvas());
    const view = new ShopView();
    let trip = new MinigameView();
    view.art = art; trip.art = art;
    const seen = new Set<string>();
    hash = createHash('sha1');
    calls = 0;
    const step = () => {
      for (const e of s.drain()) {
        if (e.src === 'shop') view.handle(e.ev, s.shop);
        else if (e.src === 'trip' && s.trip) trip.handle(e.ev, s.trip.game);
        else if (e.src === 'session' && e.type === 'tripGame') { trip = new MinigameView(); trip.art = art; }
      }
    };
    const tick = () => {
      s.tick(); step();
      view.update(1 / 60, s.shop); trip.update(1 / 60);
      if (s.ticks % 20) return;
      if (s.trip && s.trip.phase === 'game') { seen.add(s.trip.game.kind); trip.draw(sc, s.trip.game, s.shop, s.ticks / 60, true); }
      else view.draw(sc, s.shop, s.ticks / 60, false);
    };
    if (id === 'normal' && seed === TRADE) {
      for (let n = 0; n < 60; n++) tick();
      for (const key of 'siire') s.input(key);
      while (s.ticks < 1500) {
        tick();
        const live = s.trip?.phase === 'game' && s.ticks % 9 === 0 ? s.trip.game : null;
        const t = live?.targets()[0];
        if (live && t) { s.input(live.input.active[0]?.matcher.remaining[0] ?? new RomajiMatcher(t.kana).remaining[0]); step(); }
      }
    } else {
      for (const { gap, key } of record) { for (let n = 0; n < gap; n++) tick(); s.input(key); step(); }
      while (!s.finished) tick();
    }
    out[`${id} ${seed}`] = `${calls}回 ${[...seen].sort().join('・')} ${hash.digest('hex').slice(0, 16)}`;
  }
  same('描画', out);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
}, 60000);
