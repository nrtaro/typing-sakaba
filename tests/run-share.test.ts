// 繁盛記の結果の共有：店の名前・方針5つ・一番の皿の倍率を、ポストの文と1枚の絵に
import { describe, expect, it } from 'vitest';
import { emptyBuildStats, pairKey, policyOf, type PolicyId } from '../src/core/build';
import { closeDay, emptyMeta, newRun, readMeta, type RunSummary } from '../src/core/run';
import { HASHTAG, postLength, runCardModel, runShareText, shareText, shopNameOf } from '../src/ui/share';

function summary(o: Partial<RunSummary> = {}): RunSummary {
  return {
    cleared: true, loop: 2, day: 3, total: 123456, sig: 'matome',
    owned: [{ id: 'matome', lv: 3 }, { id: 'mouippai', lv: 2 }, { id: 'yobikomi', lv: 1 }, { id: 'ryoshusho', lv: 2 }, { id: 'sekkachi', lv: 1 }],
    days: [0, 1, 2, 3].map((d) => ({ sales: 1000, goal: 900, served: 10, maxCombo: 5, angry: 0, maxChain: 3, bestServe: 500, road: 'joren' as const, bestPaid: d === 2 ? 12.5 : 3 })),
    pairs: [pairKey('matome', 'mouippai')], at: '', first: false, ...o,
  };
}

describe('店の名前', () => {
  it('主力の方針を含むかけ合わせがあれば、その名前', () => {
    expect(shopNameOf(summary({ pairs: [pairKey('ryoshusho', 'sekkachi'), pairKey('matome', 'mouippai')] }))).toBe('酒場『乾杯の大号令』');
  });
  it('主力を含まなければ、最初に成立したかけ合わせ', () => {
    expect(shopNameOf(summary({ pairs: [pairKey('ryoshusho', 'sekkachi')] }))).toBe('酒場『電光石火』');
  });
  it('かけ合わせがなければ主力の方針、それもなければ家族の店', () => {
    expect(shopNameOf(summary({ pairs: [] }))).toBe('酒場『まとめ出し』');
    expect(shopNameOf(summary({ pairs: [], sig: null }))).toBe('酒場『家族の味』');
  });
});

describe('一番の皿の倍率を残す', () => {
  it('閉店で、その日の一番の倍率を日の結果に残し、読み直しても消えない', () => {
    const meta = emptyMeta();
    const run = newRun(meta, 1, 'r');
    closeDay(run, meta, { sales: 99999999, served: 1, maxCombo: 1, angry: 0, build: { ...emptyBuildStats(), bestPaid: 7.25 } });
    expect(run.days[0].bestPaid).toBe(7.25);
    const again = readMeta(JSON.parse(JSON.stringify(meta)));
    expect(again.active!.days[0].bestPaid).toBe(7.25);
  });
  it('古い保存（倍率がない）は 0 として読む', () => {
    const meta = emptyMeta();
    const run = newRun(meta, 1, 'r');
    closeDay(run, meta, { sales: 99999999, served: 1, maxCombo: 1, angry: 0, build: emptyBuildStats() });
    const raw = JSON.parse(JSON.stringify(meta));
    delete raw.active.days[0].bestPaid;
    expect(readMeta(raw).active!.days[0].bestPaid).toBe(0);
  });
});

describe('ポストの文', () => {
  it('のれん・店の名前・方針5つ・一番の皿・合計が入る', () => {
    const t = runShareText(summary());
    expect(t).toContain('繁盛記');
    expect(t).toContain('のれん2枚目');
    expect(t).toContain('走りきった');
    expect(t).toContain('酒場『乾杯の大号令』');
    for (const id of ['matome', 'mouippai', 'yobikomi', 'ryoshusho', 'sekkachi'] as PolicyId[]) expect(t).toContain(policyOf(id).name);
    expect(t).toContain('×12.5');
    expect(t).toContain('123,456円');
    expect(t).toContain(HASHTAG);
  });
  it('店じまいした挑戦は、何日目までかを書く', () => {
    expect(runShareText(summary({ cleared: false, day: 1 }))).toContain('2日目で店じまい');
  });
  it('名前の長い方針が5つでも、X の長さに収まる', () => {
    const long = summary({ owned: (['ryoshusho', 'mouippai', 'omotenashi', 'tsuyoki', 'yoippari'] as PolicyId[]).map((id) => ({ id, lv: 3 })) });
    expect(postLength(runShareText(long))).toBeLessThanOrEqual(280);
  });
});

describe('1枚の絵の中身', () => {
  it('見出し・店の名前・方針（名前と段階と系統）・一番の皿・合計', () => {
    const m = runCardModel(summary());
    expect(m.shop).toBe('酒場『乾杯の大号令』');
    expect(m.policies.map((p) => p.name)).toEqual(['まとめ出し', 'とりあえずもう一杯', '呼び込み上手', '領収書はいらない', '待たせない店']);
    expect(m.policies[0]).toMatchObject({ lv: 3, family: 'chain' });
    expect(m.best).toBe('×12.5');
    expect(m.total).toBe('123,456円');
    expect(m.status).toContain('のれん2枚目');
  });
  it('倍率がないとき（古い記録）は「―」', () => {
    const s = summary();
    for (const d of s.days) d.bestPaid = 0;
    expect(runCardModel(s).best).toBe('―');
  });
});

describe('通常営業のポスト：Sの上の段', () => {
  it('SS・SSS にも、ひとことがある（Cのひとことにならない）', () => {
    const base = { score: 16000, difficulty: 'ふつう', difficultyId: 'normal' as const, title: 'x', daily: null };
    expect(shareText({ ...base, rank: 'SS' }, null)).not.toContain('家族で囲む');
    expect(shareText({ ...base, rank: 'SSS' }, null)).not.toContain('家族で囲む');
  });
});

import { vi } from 'vitest';
vi.mock('../src/ui/sprites', () => ({ FAM: {}, ICON: {}, PORTRAIT: {}, WALKERS: [], guestSprite: () => null }));
import { SaveStore } from '../src/core/save';

describe('最終結果の札', () => {
  async function ui(cleared: boolean) {
    const { RunUI } = await import('../src/ui/runMode');
    const data = new Map<string, string>();
    const store = new SaveStore({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) });
    const g: any = { store, t: 0, mode: 'run', tutorial: null, menu: { reset() {} }, view: { run: null }, sound: new Proxy({}, { get: () => () => {} }), refreshCollection() {}, toTitle() {} };
    const r = new RunUI(g);
    r.outcome = { passed: cleared, cleared, result: summary().days[3], newPairs: [], newSets: [], newPolicies: [], summary: summary({ cleared }), achievements: [], coins: 0, yen: {} };
    r.screen = 'end';
    return r;
  }
  // 繁盛記の画面をまるごと読み込むので、全部のテストを並べて流すと5秒を越えることがある
  it('クリアでも店じまいでも「ぽすと」「がぞう」がある（もとの3つの札の並びは変えない）', { timeout: 30000 }, async () => {
    for (const cleared of [true, false]) {
      const kana = (await ui(cleared)).menuItems().map((it) => it.kana);
      expect(kana.slice(1, 3)).toEqual(['ずかん', 'たいとる']);
      expect(kana).toContain('ぽすと');
      expect(kana).toContain('がぞう');
    }
  });
});
