// 繁盛記の入口を軽く：はじめは8つの方針、進むと2〜3個ずつ開く。今まで遊んだ人の分はそのまま
import { describe, expect, it } from 'vitest';
import { POLICIES, policyOf, type PolicyId, emptyBuildStats } from '../src/core/build';
import { FORMER_STARTERS, availablePolicies, closeDay, emptyMeta, goalFor, newRun, readMeta, takeRoad } from '../src/core/run';

const facts = (sales: number) => ({ sales, served: 30, maxCombo: 12, angry: 0, build: emptyBuildStats() });
const STARTERS: PolicyId[] = ['matome', 'yoyaku', 'ryoshusho', 'sekkachi', 'mouippai', 'yobikomi', 'nushi', 'shikomi'];

/** 1日目から順に、目標ちょうどの売上で days 日越える（4日越えたらクリア） */
function pass(meta: ReturnType<typeof emptyMeta>, days: number) {
  const run = newRun(meta, 1, `r${meta.runs}`);
  let last = null;
  for (let d = 0; d < days; d++) {
    last = closeDay(run, meta, facts(goalFor(run.day, run.loop, run.road)));
    if (d < days - 1 && !last.summary) takeRoad(run, meta, 'joren');
  }
  return last!;
}

describe('はじめに選べる方針', () => {
  it('8つ。予約のみ・まとめ出しは必ず入る', () => {
    const got = availablePolicies(emptyMeta());
    expect(got.sort()).toEqual([...STARTERS].sort());
    expect(got).toContain('yoyaku');
    expect(got).toContain('matome');
  });

  it('はじめから選べないものには、どれも解放の条件の説明がある', () => {
    for (const p of POLICIES.filter((x) => !x.starter)) expect(p.unlock, p.id).toBeTruthy();
  });

  it('以前のはじめの方針（18）は、新しい8つと、あとで開く10に分かれる', () => {
    expect(FORMER_STARTERS).toHaveLength(18);
    expect(FORMER_STARTERS.filter((id) => !policyOf(id).starter)).toHaveLength(10);
  });
});

describe('進むと開く', () => {
  it('1日目を越えると3つ（別腹・愛想・大漁旗）', () => {
    const meta = emptyMeta();
    const out = pass(meta, 1);
    expect(out.newPolicies.sort()).toEqual(['aiso', 'betsubara', 'tairyo']);
  });

  it('3日目を越えると、さらに3つ（おもてなし・見栄・朝市）', () => {
    const meta = emptyMeta();
    const out = pass(meta, 3);
    expect(out.newPolicies).toEqual(expect.arrayContaining(['omotenashi', 'mie', 'asaichi']));
  });

  it('はじめてのクリアで2つ（一発勝負・連打の熱）、2回目のクリアで2つ（延長営業・強気の値付け）', () => {
    const meta = emptyMeta();
    const first = pass(meta, 4);
    expect(first.summary?.cleared).toBe(true);
    expect(first.newPolicies).toEqual(expect.arrayContaining(['ippatsu', 'netsu']));
    expect(availablePolicies(meta)).not.toContain('encho');
    meta.pick = 1;
    const second = pass(meta, 4);
    expect(second.newPolicies).toEqual(expect.arrayContaining(['encho', 'tsuyoki']));
  });
});

describe('今まで遊んだ人の分はそのまま', () => {
  it('この変更より前の保存で、繁盛記を遊んだことがあれば、以前のはじめの18はすべて選べる', () => {
    const old = { v: 1, loop: 1, runs: 2, policies: ['oomori'] };
    const m = readMeta(old);
    for (const id of FORMER_STARTERS) expect(availablePolicies(m)).toContain(id);
    expect(availablePolicies(m)).toContain('oomori');
  });

  it('前の保存でも、まだ1回も遊んでいなければ、新しい8つから', () => {
    expect(availablePolicies(readMeta({ v: 1, loop: 1, runs: 0 })).sort()).toEqual([...STARTERS].sort());
  });

  it('新しい保存は読み直しても増えない', () => {
    const meta = emptyMeta();
    meta.runs = 3;
    const again = readMeta(JSON.parse(JSON.stringify(meta)));
    expect(availablePolicies(again).sort()).toEqual([...STARTERS].sort());
  });

  it('保存がない人（はじめて）は8つ', () => {
    expect(availablePolicies(readMeta(null))).toHaveLength(8);
  });
});
