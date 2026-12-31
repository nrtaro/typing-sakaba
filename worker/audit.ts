// 保存された上位の記録を、手元でやり直して確かめる（Workers の無料プランでは送信のたびにできないため）。
// データベースの1行を受け取り、遊んだ記録どおりにやり直して、保存された成績と一致するかを返す。
import { dailyConditions } from '../src/core/daily';
import type { ScoreSubmission } from '../src/core/ranking';
import { INGREDIENT_ORDER, type DifficultyId, type IngredientId } from '../src/core/shopConfig';
import { rulesOf, type Platform } from './platform';
import { verifyPlay } from './verify';

/** scores テーブルの1行（確かめるのに使う列だけ） */
export interface ScoreRow {
  id: number;
  date: string;
  difficulty: DifficultyId;
  name: string;
  score: number;
  served: number;
  max_combo: number;
  angry: number;
  accuracy: number;
  kps: number;
  seed: number | null;
  record: string | null;
  prep: string | null;
  /** 保存した時刻（UNIX 秒） */
  created_at: number;
}

export type AuditResult = { id: number; name: string; score: number; status: 'ok' | 'mismatch' | 'noRecord' | 'old'; reason?: string };

/**
 * 今のルールの版（RULESET）を公開した時刻（UNIX 秒）。これより前に保存された記録は、前の版で遊ばれたので、今の版では確かめない（「旧版」）。
 * 公開するときに、公開した時刻を入れる。null のあいだ（公開前）は、どの記録も確かめない。
 * 公開のあとに届く古い版の送信は、送信の受け付け（validation.ts の ruleset）ではじいている
 */
export const RULESET_SINCE: number | null = 1796125035;
/** スマホ版の今のルールの版（FLICK_RULESET）を公開した時刻（2027-01-01） */
export const FLICK_RULESET_SINCE: number | null = 1798734671;

function readPrep(text: string | null): Record<IngredientId, number> | null | undefined {
  if (text === null) return null;
  try {
    const v = JSON.parse(text) as Record<string, unknown>;
    if (!v || typeof v !== 'object') return undefined;
    return Object.fromEntries(INGREDIENT_ORDER.map((id) => [id, Number(v[id])])) as Record<IngredientId, number>;
  } catch {
    return undefined;
  }
}

export function auditRow(row: ScoreRow, since?: number | null, platform: Platform = 'pc'): AuditResult {
  if (since === undefined) since = platform === 'flick' ? FLICK_RULESET_SINCE : RULESET_SINCE;
  const base = { id: row.id, name: row.name, score: row.score };
  if (row.seed === null || row.record === null) return { ...base, status: 'noRecord' };
  if (since === null || !(row.created_at >= since)) return { ...base, status: 'old' };
  const prep = readPrep(row.prep);
  if (prep === undefined) return { ...base, status: 'mismatch', reason: '仕込みの振り分けを読み取れない' };
  const s: ScoreSubmission = {
    date: row.date, difficulty: row.difficulty, name: row.name, player: '', score: row.score, served: row.served,
    maxCombo: row.max_combo, angry: row.angry, accuracy: row.accuracy, kps: row.kps,
    conds: dailyConditions(row.date).map((c) => c.id), seed: row.seed, record: row.record, prep,
  };
  const v = rulesOf(platform, () => verifyPlay(s));
  return v.ok ? { ...base, status: 'ok' } : { ...base, status: 'mismatch', reason: v.error };
}
