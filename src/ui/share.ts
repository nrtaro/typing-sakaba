// 結果を X（旧Twitter）にポストする文。ポストの画面を開くだけで、勝手には投稿しない。
// X は日本語1文字を2文字分と数え、上限は280（URL は23）。本文は長くても約110文字に収める。
import { dateLabel, type Condition } from '../core/daily';
import type { RankReceipt } from '../core/ranking';
import type { DifficultyId } from '../core/shopConfig';
import { pairOf, policyOf, type Family } from '../core/build';
import type { RunSummary } from '../core/run';

export interface ShareResult {
  score: number;
  difficulty: string;
  difficultyId: DifficultyId;
  rank: string;
  title: string;
  daily: { date: string; conds: Condition[] } | null;
}

export const HASHTAG = '#タイピング酒場';

/** ランクごとの家族のひとこと（店の雰囲気が伝わるように） */
const CHEER: Record<string, string> = {
  SSS: '家族そろって「伝説の夜だ！」🏮🍻🎉',
  SS: '看板娘「旅人さんが行列してる！」🍻🌟',
  S: '看板娘「満席ありがとう！」🍻✨',
  A: '女将「今夜はいい売れ行きね」🍶',
  B: 'おやじ「まずまずだな、明日も頼むぞ」🍖',
  C: '家族で囲む、あたたかい夜でした🏮',
};

/** 順位に合わせた見出し */
function placeLine(receipt: RankReceipt | null) {
  if (!receipt) return '';
  if (receipt.rank === 1) return `👑 今日の1位！（${receipt.total}人中）`;
  if (receipt.rank <= 3) return `🥇 今日${receipt.rank}位！（${receipt.total}人中）`;
  return `🏆 今日${receipt.rank}位（${receipt.total}人中）`;
}

/** ポストの本文（URL は別に付ける） */
export function shareText(r: ShareResult, receipt: RankReceipt | null): string {
  const yen = `${r.score.toLocaleString('ja-JP')}円`;
  const cheer = CHEER[r.rank] ?? CHEER.C;
  if (r.daily) {
    const conds = r.daily.conds.map((c) => c.title(r.difficultyId)).join('＋');
    return [
      `🏮タイピング酒場 ひがわり営業🏮`,
      `${dateLabel(r.daily.date)}・${r.difficulty}`,
      `お題：${conds}`,
      `💰売上 ${yen}（ランク${r.rank}）`,
      placeLine(receipt),
      cheer,
      `${HASHTAG} #ひがわり営業`,
    ].filter(Boolean).join('\n');
  }
  return [
    `🏮タイピング酒場 通常営業・${r.difficulty}🏮`,
    `💰売上 ${yen}（ランク${r.rank}「${r.title}」）`,
    cheer,
    HASHTAG,
  ].join('\n');
}

/** X での長さ（日本語や絵文字は2文字分、URL は23文字分） */
export function postLength(text: string, url = true) {
  let n = 0;
  for (const ch of text) n += /[\u0000-ჿ -‍‐-‟′-‷]/.test(ch) ? 1 : 2;
  return n + (url ? 1 + 23 : 0);
}

/** ポストの画面の URL */
export function shareUrl(r: ShareResult, receipt: RankReceipt | null, page: string): string {
  const params = new URLSearchParams({ text: shareText(r, receipt), url: page });
  return `https://x.com/intent/post?${params}`;
}

// ---------- 繁盛記 ----------

/**
 * 組んだ店の名前：主力の方針を含むかけ合わせ（なければ最初に成立したかけ合わせ）の名前。
 * かけ合わせがなければ主力の方針の名前、それもなければ「家族の味」
 */
export function shopNameOf(s: RunSummary): string {
  const pairs = s.pairs.map((k) => pairOf(k)).filter((p): p is NonNullable<typeof p> => !!p);
  const pair = pairs.find((p) => s.sig && (p.a === s.sig || p.b === s.sig)) ?? pairs[0];
  const name = pair?.name ?? (s.sig ? policyOf(s.sig).name : '家族の味');
  return `酒場『${name}』`;
}

/** 挑戦でいちばん大きかった1皿の倍率（記録がなければ 0） */
const bestPaidOf = (s: RunSummary) => Math.max(0, ...s.days.map((d) => d.bestPaid ?? 0));
const multText = (m: number) => (m > 0 ? `×${Math.floor(m * 10) / 10}` : '―');
const statusOf = (s: RunSummary) => `のれん${s.loop}枚目　${s.cleared ? '四日間を走りきった！' : `${s.day + 1}日目で店じまい`}`;

/** 繁盛記の最終結果のポストの本文（URL は別に付ける） */
export function runShareText(s: RunSummary): string {
  const best = bestPaidOf(s);
  return [
    `🏮タイピング酒場 繁盛記🏮`,
    statusOf(s),
    `🏠${shopNameOf(s)}`,
    `📜${s.owned.map((o) => policyOf(o.id).name).join('・') || '方針なし'}`,
    best > 0 ? `🍽一番の皿 ${multText(best)}` : '',
    `💰合計 ${s.total.toLocaleString('ja-JP')}円`,
    `${HASHTAG} #繁盛記`,
  ].filter(Boolean).join('\n');
}

export function runShareUrl(s: RunSummary, page: string): string {
  const params = new URLSearchParams({ text: runShareText(s), url: page });
  return `https://x.com/intent/post?${params}`;
}

/** 1枚の絵に載せる中身 */
export interface RunCardModel {
  status: string;
  shop: string;
  policies: { name: string; lv: number; family: Family }[];
  best: string;
  total: string;
  cleared: boolean;
}

export function runCardModel(s: RunSummary): RunCardModel {
  return {
    status: statusOf(s),
    shop: shopNameOf(s),
    policies: s.owned.map((o) => ({ name: policyOf(o.id).name, lv: o.lv, family: policyOf(o.id).family })),
    best: multText(bestPaidOf(s)),
    total: `${s.total.toLocaleString('ja-JP')}円`,
    cleared: s.cleared,
  };
}
