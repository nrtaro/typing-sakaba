// ルールの版：公開より前の版で遊ばれた記録を、今の版でやり直して「一致しない」と決めつけない（点検で消す候補に入れない）
import { describe, expect, it } from 'vitest';
import { RULESET } from '../src/core/ranking';
import { dailyConditions, defaultPrep, jstDate, rulesFor } from '../src/core/daily';
import { validateSubmission } from '../worker/validation';
import { auditRow, RULESET_SINCE, type ScoreRow } from '../worker/audit';
import { botPlay } from './bot';

function realRow(createdAt: number, over: Partial<ScoreRow> = {}): ScoreRow {
  const date = jstDate();
  const rules = rulesFor(dailyConditions(date), 'normal', date);
  const prep = rules.prepBudget > 0 ? defaultPrep(rules) : null;
  const s = botPlay(7, 'normal', rules, 5, prep);
  const m = s.summary();
  return {
    id: 1, date, difficulty: 'normal', name: '店主', score: m.score, served: m.served, max_combo: m.maxCombo, angry: m.angry,
    accuracy: m.accuracy, kps: m.kps, seed: 7, record: s.record, prep: prep ? JSON.stringify(prep) : null, created_at: createdAt, ...over,
  };
}

describe('送信にルールの版を付ける', () => {
  const now = new Date();
  const base = () => {
    const date = jstDate(now);
    return { date, difficulty: 'normal', name: '店主', player: '12345678-1234-4123-8123-123456789abc', score: 0, served: 0, maxCombo: 0, angry: 0, accuracy: 1, kps: 0,
      conds: dailyConditions(date).map((c) => c.id), seed: 1, record: '', prep: null };
  };
  it('今の版の送信だけ受け付ける。版のない送信（古いタブ）は、読み込み直すよう知らせる', () => {
    expect(RULESET).toBe(2);
    expect(validateSubmission({ ...base(), ruleset: RULESET }, now).ok).toBe(true);
    const old = validateSubmission(base(), now);
    expect(old.ok).toBe(false);
    expect(old.ok ? '' : old.error).toContain('読み込み直して');
    expect(validateSubmission({ ...base(), ruleset: 1 }, now).ok).toBe(false);
  });
});

describe('点検：版の切り替わりより前の記録は確かめない', () => {
  const since = 1_800_000_000;
  it('切り替わりより前に保存された記録は「旧版」。成績が今の版と合わなくても、消す候補（一致しない）にしない', () => {
    const r = auditRow(realRow(since - 1, { score: 1 }), since);
    expect(r.status).toBe('old');
  });
  it('切り替わり以後の本物の記録は「一致」、成績だけ書き換えたものは「一致しない」', () => {
    expect(auditRow(realRow(since), since).status).toBe('ok');
    const row = realRow(since + 10);
    expect(auditRow({ ...row, score: row.score + 30 }, since).status).toBe('mismatch');
  });
  it('切り替わりの時刻は、公開したとき（2026-12-01）に決めた。それより前の記録は確かめず、時刻が決まっていなければどれも確かめない', () => {
    expect(RULESET_SINCE).toBeGreaterThan(1_764_000_000);
    expect(auditRow(realRow(RULESET_SINCE! - 1)).status).toBe('old');
    expect(auditRow(realRow(since), null).status).toBe('old');
  });
});
