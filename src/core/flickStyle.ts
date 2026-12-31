// スマホ版（縦画面・フリック入力）の入力方式と調整値。useFlick() を呼ぶまでは何も変えない。
import { FlickMatcher, firstKey, MOD, strokesFor } from './flick';
// 注意：ここから run.ts や build.ts を読み込まない（席の数を入れた説明文が、切り替え前の8席で作られてしまう）
import { RUN_TUNE, setInputStyle, type InputStyle } from './inputStyle';
import { DIFFICULTIES, RANKS, SHOP, rankMin, type Difficulty, type DifficultyId } from './shopConfig';
import { CREW_HOME } from './crew';
import { setTavernLayout } from './tavernNavigation';

/** 言葉をフリックで打つときの操作の数（濁点・小さい字の操作を含む） */
export const flickCount = (kana: string) => [...kana].reduce((n, c) => n + (strokesFor(c)?.length ?? 1), 0);

/**
 * 【1操作あたりの長さ】フリックの1操作を、ローマ字の何打鍵ぶんとみなすか。
 * 料理96品の平均がローマ字11.0打鍵・フリック7.8操作、調達の言葉が7.0打鍵・4.6操作なので、その間をとる。
 */
export const KEYS_PER_FLICK = 1.5;

export const FLICK_STYLE: InputStyle = {
  matcher: (kana, loose) => new FlickMatcher(kana, loose),
  keys: (kana) => [...kana].map((c) => strokesFor(c) ?? c).join(''),
  firstKeys: (kana) => new Set([firstKey(kana)]),
  firstSound: firstKey,
  length: (kana) => Math.round(flickCount(kana) * KEYS_PER_FLICK),
  typable: new RegExp(`^[ぁ-んー${MOD}]$`),
  recordChar: `[ぁ-んー${MOD}BSEFHGM]`,
  /** 【調達の時間】PC版は 15/10/10 秒。1語に時間がかかるので長くする */
  tripSeconds: { easy: 18, normal: 14, hard: 12 },
};

/** 縦の店内の席（幅240・3列×2段）。描画と、歩く時間の計算で同じ値を使う */
export const FLICK_TAVERN = {
  seats: [196, 270].flatMap((ty) => [40, 120, 200].map((x) => ({ x, ty }))),
  door: { x: 236, y: 208 },
  aisle: 232,
  entryX: 222,
};
export const FLICK_CREW_HOME = { wife: { x: 160, y: 137 }, daughter: { x: 180, y: 139 } };

/**
 * 【難易度ごとの調整】PC版の値から変える所だけ。
 * rankMins は【Sの売上】【SSの売上】【SSSの売上】：倍率のままだと、普通の人・速い人が最高ランクに張り付くため、上の段だけ離す。
 * やさしいは、遅い人がA中心、普通の人がSSに届く所に、Sの基準も合わせる
 */
export const FLICK_DIFFICULTY: Record<DifficultyId, Partial<Difficulty>> = {
  easy: { everyMult: 2.1, waitMult: 1.8, morningCallMult: 0.6, preyMult: 0.4, meatMult: 0.9, rushSecs: 25, rushEvery: 0.4, rivalMult: 0.3, rankMult: 0.42, rankMins: { S: 5800, SS: 8500, SSS: 12500 } },
  normal: { rushSecs: 25, rushEvery: 0.4, everyMult: 1.5, waitMult: 1.05, preyMult: 0.9, meatMult: 0.85, rivalMult: 0.6, hookMult: 2, sproutLifeMult: 1.75, rankMult: 0.85, rankMins: { B: 4500, A: 7100, SS: 13500, SSS: 18000 } },
  hard: { rushSecs: 25, rushEvery: 0.4, fishMult: 0.88, everyMult: 1.05, waitMult: 0.78, nightWaitMult: 0.73, preyMult: 0.8, rivalMult: 0.65, hookMult: 1.5, sproutLifeMult: 1.8, rankMult: 1, rankMins: { SSS: 20000 } },
};

/**
 * 【ひがわりのランク基準の倍率】お題がきつい日ほど、通常営業より低い売上で同じランクにする（書いていないお題は 1）。
 * 2つのお題の倍率を掛ける。値は、お題ごとの平均売上÷通常営業の平均売上（docs/mobile/balance.md）から決めた
 */
export const DAILY_RANK_MULT: Record<DifficultyId, Record<string, number>> = {
  easy: { delivery: 0.7, spoil: 0.75, smallStore: 0.9, busyAway: 0.95, noMiss: 0.85, spill: 0.95 },
  normal: { delivery: 0.5, spoil: 0.68, smallStore: 0.8, busyAway: 0.85, noMiss: 0.7, spill: 0.92 },
  hard: { delivery: 0.36, spoil: 0.6, smallStore: 0.65, busyAway: 0.75, noMiss: 0.7, spill: 0.92 },
};

/** その日のお題に合わせたランク基準を持つ難易度（100円きざみ） */
export function dailyRanks(d: Difficulty, conds: readonly { id: string }[]): Difficulty {
  const mult = conds.reduce((a, c) => a * (DAILY_RANK_MULT[d.id][c.id] ?? 1), 1);
  return { ...d, rankMins: Object.fromEntries(RANKS.map((r) => [r.name, Math.round((rankMin(r, d) * mult) / 100) * 100])) };
}

/** 【繁盛記の倍率】お客の間隔・待ち時間・目標額（日ごと）。PC版が 1。遅い人が1日目で終わらないよう、はじめの2日を軽くする */
export const FLICK_RUN = { every: 1.25, wait: 1.1, goal: [0.55, 0.7, 0.8, 0.8], dayCoins: 5000, consolation: 2500 };

/** フリック版の設定に切り替える。戻す関数を返す（サーバーでの検証とテストで使う） */
export function useFlick(): () => void {
  const style = setInputStyle(FLICK_STYLE);
  const layout = setTavernLayout(FLICK_TAVERN);
  const home = structuredClone(CREW_HOME);
  const seats = SHOP.seats;
  const diffs = structuredClone(DIFFICULTIES);
  const run = { ...RUN_TUNE };
  Object.assign(RUN_TUNE, FLICK_RUN);
  Object.assign(CREW_HOME.wife, FLICK_CREW_HOME.wife);
  Object.assign(CREW_HOME.daughter, FLICK_CREW_HOME.daughter);
  SHOP.seats = FLICK_TAVERN.seats.length;
  for (const d of DIFFICULTIES) Object.assign(d, FLICK_DIFFICULTY[d.id]);
  return () => {
    setInputStyle(style);
    setTavernLayout(layout);
    Object.assign(CREW_HOME.wife, home.wife);
    Object.assign(CREW_HOME.daughter, home.daughter);
    SHOP.seats = seats;
    Object.assign(RUN_TUNE, run);
    DIFFICULTIES.forEach((d, i) => { for (const k of ['rankMins', 'nightWaitMult', 'morningCallMult', 'meatMult', 'rushSecs', 'rushEvery', 'fishMult'] as const) delete d[k]; Object.assign(d, diffs[i]); });
  };
}

/** フリック版の設定で計算し、終わったら必ずPC版へ戻す */
export function withFlick<T>(run: () => T): T {
  const back = useFlick();
  try { return run(); } finally { back(); }
}
