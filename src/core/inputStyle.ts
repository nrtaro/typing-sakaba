// 入力方式の差し込み口。既定はPC版のローマ字。スマホ版は起動時にフリック（flickStyle.ts）へ切り替える。
import type { WordMatcher } from './candidates';
import { defaultRomaji, firstKeys, RomajiMatcher } from './romaji';

export interface InputStyle {
  /** 1語分の判定を作る。loose＝やさしい（フリックで濁点などを省いてよい） */
  matcher(kana: string, loose: boolean): WordMatcher;
  /** 言葉を打つときのキーの並び（自動で遊ぶ見本に使う） */
  keys(kana: string): string;
  /** 最初に押すキーの候補（同時に出す言葉どうしの重なりを避ける） */
  firstKeys(kana: string): Set<string>;
  /** 注文どうしの重なりを避けるときの、最初の音 */
  firstSound(kana: string): string;
  /** 言葉の長さ（ローマ字の打鍵数に相当する数）。調達の報酬・語の選び方・競り相手の速さに使う */
  length(kana: string): number;
  /** 営業中に受け付ける文字 */
  typable: RegExp;
  /** 入力記録に使う1文字（正規表現の文字の集合） */
  recordChar: string;
  /** 調達の時間（秒） */
  tripSeconds: { easy: number; normal: number; hard: number };
}

/** 読みの最初の音（小さい「ゃゅょ」などは前の文字と一緒に数える） */
export const firstMora = (kana: string) => (/^.[ぁぃぅぇぉゃゅょ]/.test(kana) ? kana.slice(0, 2) : kana.slice(0, 1));

export const ROMAJI_STYLE: InputStyle = {
  matcher: (kana) => new RomajiMatcher(kana),
  keys: (kana) => defaultRomaji(kana),
  firstKeys,
  firstSound: firstMora,
  length: (kana) => defaultRomaji(kana).length,
  typable: /^[a-z-]$/,
  recordChar: '[a-z\\-BSE]',
  tripSeconds: { easy: 15, normal: 10, hard: 10 },
};

export let inputStyle: InputStyle = ROMAJI_STYLE;

/** 入力方式を切り替える。前の方式を返す */
export function setInputStyle(s: InputStyle): InputStyle {
  const old = inputStyle;
  inputStyle = s;
  return old;
}

/** 【繁盛記の入力方式ごとの倍率】PC版は 1。スマホ版は flickStyle.ts が起動時に入れ替える */
export const RUN_TUNE = {
  every: 1, wait: 1, goal: [1, 1, 1, 1],
  /** 【届かなかった日のご祝儀】目標にぴったり届く手前での額（円）。達成率を掛けて100円きざみにする */
  consolation: 0,
  /** 【越えた日ごとの貯金】（円） */
  dayCoins: 3000,
};
