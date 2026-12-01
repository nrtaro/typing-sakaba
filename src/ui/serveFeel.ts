// 提供の瞬間の手応え：ヒットストップの長さ・皿の音のいちばん上・くり返しの知らせを外す
// （画面・音を持たない計算だけ。営業の中身＝記録の再現には関わらない）
import type { ServeEvent } from '../core/shop';
import { PREVIEW_GOLD, PREVIEW_SILVER } from '../core/dishPrice';
import { comboLevel, COMBO_MAX } from './comboFx';

// 2026-12-01 ユーザーが見本で見比べて「2倍でよい」と決めた値（最初の仮の値の2倍）
/** 【提供のヒットストップ】ふつうの1皿で止める秒数（4コマ） */
export const HITSTOP_BASE = 4 / 60;
/** 【銀の皿の上乗せ】×3 以上の皿 */
export const HITSTOP_SILVER = 2 / 60;
/** 【金の皿の上乗せ】×10 以上の皿 */
export const HITSTOP_GOLD = 6 / 60;
/** 【上限の皿の上乗せ】×30 で止まった皿 */
export const HITSTOP_CAP = 10 / 60;
/** 【コンボ1段あたりの上乗せ】コンボの演出の段（0〜10）ごと */
export const HITSTOP_COMBO_STEP = 0.008;
/** 【秘伝・宴会の上乗せ】 */
export const HITSTOP_BONUS = 4 / 60;
/** 【かけ合わせをはじめて見つけた上乗せ】 */
export const HITSTOP_PAIR = 6 / 60;
/** 【型をはじめて見つけた上乗せ】 */
export const HITSTOP_SET = 10 / 60;
/** 【ヒットストップの上限】どれだけ重なっても、これより長く止めない */
export const HITSTOP_MAX = 0.4;

/** 皿の段：0＝ふつう、1＝銀、2＝金、3＝上限（ついでの皿は 0） */
function tierOf(ev: ServeEvent): 0 | 1 | 2 | 3 {
  if ((ev.chain ?? 0) > 0) return 0;
  if (ev.capped) return 3;
  const p = ev.paid ?? 0;
  return p >= PREVIEW_GOLD ? 2 : p >= PREVIEW_SILVER ? 1 : 0;
}

/**
 * その皿で止める秒数。結果・演出・音が大きい皿ほど長い（足し算して上限で止める）。
 * まとめ出しのついでの皿は止めない（打った皿の1回だけ）。
 * 止めている間も打てるので、長さは演出の設定によらず同じにする（ひがわりのランキングで設定による差を出さない）
 */
export function hitstopFor(ev: ServeEvent): number {
  if ((ev.chain ?? 0) > 0) return 0;
  let s = HITSTOP_BASE;
  s += [0, HITSTOP_SILVER, HITSTOP_GOLD, HITSTOP_CAP][tierOf(ev)];
  s += comboLevel(Math.max(1, Math.min(ev.combo, COMBO_MAX))) * HITSTOP_COMBO_STEP;
  if (ev.hiden || ev.banquet) s += HITSTOP_BONUS;
  if (ev.set) s += HITSTOP_SET;
  else if (ev.pair) s += HITSTOP_PAIR;
  return Math.min(HITSTOP_MAX, s);
}

/** 皿の音の順位（上ほど大事）。上の音が鳴るときは、下の音を小さくする */
export const DISH_SOUND_ORDER = ['cap', 'gold', 'discover', 'combo', 'policy', 'serve'] as const;
export type DishTop = (typeof DISH_SOUND_ORDER)[number];

/** その皿で鳴る音のうち、いちばん大事なもの */
export function dishTop(ev: ServeEvent): DishTop {
  const tier = tierOf(ev);
  if (tier === 3) return 'cap';
  if (tier === 2) return 'gold';
  if (ev.pair || ev.set) return 'discover';
  if (comboLevel(Math.max(1, Math.min(ev.combo, COMBO_MAX))) > 0) return 'combo';
  if (ev.tags?.length || ev.poured) return 'policy';
  return 'serve';
}

/**
 * 下の音を小さくするときの、いちばん上の音。めったに出ない大きな皿（上限・金・はじめての発見）のときだけ下げる。
 * コンボは毎皿のように鳴るので下げる側に回さない（繁盛記で、どの方針が効いたかの音を聞かせる）。下げないときは null
 */
export function duckFor(ev: ServeEvent): DishTop | null {
  const top = dishTop(ev);
  return top === 'cap' || top === 'gold' || top === 'discover' ? top : null;
}

/**
 * かけ合わせ・型の知らせは、はじめて見つけた1回だけ。
 * もう見つけているもの（discovered・sets）と、効いているだけの合図（pairs・sets の数）を外した写しを返す
 */
export function firstOnly(ev: ServeEvent, discovered: readonly string[], sets: readonly string[]): ServeEvent {
  // 同じ皿で2つ以上はじめて成立したら、まだ見つけていない最初のものを知らせる
  const pairs = ev.newPairs ?? (ev.pair ? [ev.pair] : []);
  const setList = ev.newSets ?? (ev.set ? [ev.set] : []);
  return {
    ...ev,
    pair: pairs.find((k) => !discovered.includes(k)),
    set: setList.find((k) => !sets.includes(k)),
    pairs: 0,
    sets: 0,
  };
}
