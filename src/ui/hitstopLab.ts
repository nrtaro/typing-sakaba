// 開発中だけ：ヒットストップの見本。条件ごとの皿を、本番と同じ止め・演出・音で出して見比べる（F9 で一覧、数字キーで出す）
import type { ServeEvent } from '../core/shop';
import { MULT_CAP, PREVIEW_GOLD, PREVIEW_SILVER } from '../core/dishPrice';
import { pairKey, setKey, SETS } from '../core/build';
import { hitstopFor } from './serveFeel';
import type { Game } from './game';

export interface LabCase { key: string; name: string; ev: ServeEvent }

const serve = (o: Partial<ServeEvent>): ServeEvent => ({ type: 'serve', seat: 0, gain: 120, combo: 1, ...o });
const PAIR = pairKey('matome', 'mouippai');
const SET = setKey(SETS[0]);

/** 見本の皿（だいたい短い順。0 は全部のせ＝上限まで止まる） */
export const LAB_CASES: LabCase[] = [
  { key: '1', name: 'ふつうの1皿', ev: serve({}) },
  { key: '2', name: 'コンボ7（GREAT）', ev: serve({ combo: 7 }) },
  { key: '3', name: '銀の皿（×3）', ev: serve({ paid: PREVIEW_SILVER, gain: 360 }) },
  { key: '4', name: '秘伝の皿', ev: serve({ hiden: true, gain: 240 }) },
  { key: '5', name: 'コンボ15（FEVER）', ev: serve({ combo: 15 }) },
  { key: '6', name: 'かけ合わせ発見', ev: serve({ pair: PAIR, tags: ['matome', 'mouippai'] }) },
  { key: '7', name: '金の皿（×10）', ev: serve({ paid: PREVIEW_GOLD, gain: 1200 }) },
  { key: '8', name: '型を発見', ev: serve({ set: SET, tags: [...SETS[0].ids] }) },
  { key: '9', name: '上限の皿（×30）', ev: serve({ paid: MULT_CAP, capped: true, raw: 41, gain: 3600 }) },
  { key: '0', name: '全部のせ', ev: serve({ combo: 15, paid: MULT_CAP, capped: true, raw: 60, hiden: true, set: SET, gain: 7200 }) },
];

/** 一覧の1行：止める長さ（コマ＝1/60秒、ms）を倍率込みで */
export function labRows(scale: number) {
  return LAB_CASES.map((c) => {
    const sec = hitstopFor(c.ev) * scale;
    return { key: c.key, name: c.name, frames: sec * 60, ms: Math.round(sec * 1000) };
  });
}

/** 見本の皿を出す（本番と同じ止め・演出・音。売上や時計には触れない）。開発中のキー入力からだけ呼ぶ（公開版のビルドには入らない） */
export function labServe(g: Game, key: string): boolean {
  const c = LAB_CASES.find((x) => x.key === key);
  const shop = g.shop;
  if (!c || !shop) return false;
  const seat = Math.max(0, shop.seats.findIndex((x) => !!x));
  const ev = { ...c.ev, seat };
  g.hitstop = 0;
  g.view.handle(ev, shop);
  g.hitstopServe(ev);
  g.serveSounds(ev, true);
  g.lab.last = key;
  g.lab.startedAt = performance.now();
  g.lab.measured = null;
  return true;
}
