import { CandidateInput, type Target } from './candidates';
import { inputStyle } from './inputStyle';
import type { RomajiMatcher } from './romaji';
import { Rng } from './rng';
import { procurementReward, rewardKeys } from './procurementRewards';
import { DIFFICULTIES, type Difficulty, type IngredientId, type TripId } from './shopConfig';

export interface Word {
  text: string;
  kana: string;
}

export type MinigameEvent =
  | { type: 'key'; ok: boolean; count: number }
  | { type: 'word'; id: string }
  | { type: 'gain'; ingredient: IngredientId; amount: number; x: number; y: number; big?: boolean }
  | { type: 'loss'; ingredient: IngredientId; x: number; y: number }
  | { type: 'bite'; big: boolean }
  | { type: 'escape'; id: string };

export interface MinigameResult {
  gains: Partial<Record<IngredientId, number>>;
  correctKeys: number;
  missKeys: number;
  /** 記録・実績用：捕獲が確定した大物の魚と鉄角ジカの数、競りの最長連勝 */
  feats: MinigameFeats;
}

export interface MinigameFeats { bigFish: number; deer: number; streak: number }

/** 4つの調達ミニゲームの共通部分。時間・入力・成果・演出用のイベント */
export abstract class Minigame<T = unknown> {
  abstract readonly kind: TripId;
  readonly duration: number;
  timeLeft: number;
  gains: Partial<Record<IngredientId, number>> = {};
  correctKeys = 0;
  missKeys = 0;
  readonly input: CandidateInput<T>;
  protected events: MinigameEvent[] = [];
  /** れんしゅう：調達の時間が減らず、失敗もしない（説明を読みながら、ゆっくり試せるように） */
  practice = false;
  /** 記録・実績用の確定した出来事（演出や素材の数から推定しない） */
  feats: MinigameFeats = { bigFish: 0, deer: 0, streak: 0 };

  constructor(protected readonly rng: Rng, readonly difficulty: Difficulty = DIFFICULTIES[1]) {
    this.duration = inputStyle.tripSeconds[difficulty.id];
    this.timeLeft = this.duration;
    this.input = new CandidateInput(() => this.targets(), (kana) => inputStyle.matcher(kana, difficulty.id === 'easy') as RomajiMatcher);
  }

  get finished() {
    return this.timeLeft <= 0;
  }

  abstract targets(): Target<T>[];
  protected abstract onWord(t: Target<T>): void;
  protected abstract onMiss(): void;
  protected abstract step(dt: number): void;

  update(dt: number) {
    if (this.finished) return;
    if (!this.practice) this.timeLeft = Math.max(0, this.timeLeft - dt);
    this.step(dt);
    this.input.prune(new Set(this.targets().map((t) => t.id)));
  }

  key(ch: string) {
    if (this.finished) return;
    const r = this.input.key(ch);
    if (r.kind === 'miss') {
      this.missKeys++;
      this.events.push({ type: 'key', ok: false, count: 0 });
      this.onMiss();
      return;
    }
    if (r.rest) return;
    this.correctKeys++;
    this.events.push({ type: 'key', ok: true, count: r.count });
    for (const t of r.done) {
      this.events.push({ type: 'word', id: t.id });
      this.onWord(t);
    }
  }

  protected add(id: IngredientId, n: number, x = 0, y = 0, big = false) {
    this.gains[id] = Math.max(0, (this.gains[id] ?? 0) + n);
    this.events.push(n >= 0 ? { type: 'gain', ingredient: id, amount: n, x, y, ...(big ? { big } : {}) } : { type: 'loss', ingredient: id, x, y });
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  result(): MinigameResult {
    return { gains: { ...this.gains }, correctKeys: this.correctKeys, missKeys: this.missKeys, feats: { ...this.feats } };
  }
}

function pickWord<W extends Word>(rng: Rng, list: W[], avoidFirst: Set<string>, avoid?: Word): W {
  const ok = list.filter((w) => w !== avoid && [...inputStyle.firstKeys(w.kana)].every((k) => !avoidFirst.has(k)));
  return rng.pick(ok.length ? ok : list.filter((w) => w !== avoid));
}

/** 初心者は短めの語で、表示を読んで入力する時間を確保する。 */
function wordsForDifficulty<W extends Word>(list: W[], difficulty: Difficulty): W[] {
  return difficulty.id === 'easy' ? list.filter(word => inputStyle.length(word.kana) <= 7) : list;
}

// ================= つり（女将）：あわせて、巻き上げる =================

/** 浮きが沈んだ瞬間に打つ合図 */
export const HOOK_WORDS: Word[] = [
  { text: 'いま！', kana: 'いま' }, { text: 'それ！', kana: 'それ' }, { text: 'ほい！', kana: 'ほい' }, { text: 'よし！', kana: 'よし' },
  { text: 'きた！', kana: 'きた' }, { text: 'えい！', kana: 'えい' }, { text: 'ほら！', kana: 'ほら' }, { text: 'せい！', kana: 'せい' },
  { text: 'そら！', kana: 'そら' }, { text: 'ほれ！', kana: 'ほれ' }, { text: 'おっと！', kana: 'おっと' },
  { text: 'ぐい！', kana: 'ぐい' }, { text: 'ひけ！', kana: 'ひけ' },
  // 段階7で足した言葉
  { text: 'いけ！', kana: 'いけ' }, { text: 'とれ！', kana: 'とれ' }, { text: 'あげ！', kana: 'あげ' }, { text: 'こい！', kana: 'こい' },
  { text: 'はい！', kana: 'はい' }, { text: 'おし！', kana: 'おし' }, { text: 'てい！', kana: 'てい' }, { text: 'ほう！', kana: 'ほう' },
  { text: 'やあ！', kana: 'やあ' }, { text: 'ぐん！', kana: 'ぐん' },
];

/** 巻き上げの語句（短め） */
export const REEL_WORDS: Word[] = [
  { text: '巻け', kana: 'まけ' }, { text: '引け', kana: 'ひけ' }, { text: '粘れ', kana: 'ねばれ' }, { text: '踏ん張れ', kana: 'ふんばれ' },
  { text: 'もう少し', kana: 'もうすこし' }, { text: 'あと少し', kana: 'あとすこし' }, { text: 'ゆっくり', kana: 'ゆっくり' }, { text: '焦らず', kana: 'あせらず' },
  { text: '寄せろ', kana: 'よせろ' }, { text: '負けるな', kana: 'まけるな' }, { text: '頑張れ', kana: 'がんばれ' }, { text: 'まだまだ', kana: 'まだまだ' },
  { text: '竿を立て', kana: 'さおをたて' }, { text: '糸を巻け', kana: 'いとをまけ' }, { text: 'よいしょ', kana: 'よいしょ' }, { text: 'こらえろ', kana: 'こらえろ' },
  { text: '逃がすな', kana: 'にがすな' }, { text: '手応えあり', kana: 'てごたえあり' }, { text: '重いぞ', kana: 'おもいぞ' }, { text: '大きいぞ', kana: 'おおきいぞ' },
  { text: '水しぶき', kana: 'みずしぶき' }, { text: '跳ねた', kana: 'はねた' }, { text: '暴れるな', kana: 'あばれるな' }, { text: 'そっと', kana: 'そっと' },
  { text: '一気に', kana: 'いっきに' }, { text: '今だ', kana: 'いまだ' }, { text: '寄ってきた', kana: 'よってきた' }, { text: '見えた', kana: 'みえた' },
  { text: '網を出せ', kana: 'あみをだせ' }, { text: '釣れるぞ', kana: 'つれるぞ' },   { text: '耐えろ', kana: 'たえろ' }, { text: '離すな', kana: 'はなすな' }, { text: '波を読め', kana: 'なみをよめ' }, { text: '寄せて', kana: 'よせて' },
  { text: 'もう一息', kana: 'もうひといき' }, { text: '引き寄せろ', kana: 'ひきよせろ' }, { text: '糸を張れ', kana: 'いとをはれ' }, { text: 'もっと', kana: 'もっと' },
  { text: 'いける', kana: 'いける' }, { text: '落ち着いて', kana: 'おちついて' }, { text: '巻き取れ', kana: 'まきとれ' }, { text: '夕焼け', kana: 'ゆうやけ' },
  { text: 'ぐいっと', kana: 'ぐいっと' }, { text: '釣り上げろ', kana: 'つりあげろ' },
  // 段階7で足した言葉
  { text: 'ぐっと', kana: 'ぐっと' }, { text: '潮目', kana: 'しおめ' }, { text: '竿を引け', kana: 'さおをひけ' }, { text: '糸鳴り', kana: 'いとなり' },
  { text: 'まだいける', kana: 'まだいける' }, { text: '力むな', kana: 'りきむな' }, { text: '手首で', kana: 'てくびで' }, { text: 'すいすい', kana: 'すいすい' },
  { text: '左へ', kana: 'ひだりへ' }, { text: '右へ', kana: 'みぎへ' }, { text: '浮いてきた', kana: 'ういてきた' }, { text: '銀色', kana: 'ぎんいろ' },
  { text: 'ひと巻き', kana: 'ひとまき' }, { text: 'ふた巻き', kana: 'ふたまき' }, { text: '潜ったぞ', kana: 'もぐったぞ' }, { text: 'よし来た', kana: 'よしきた' },
  { text: '根に潜る', kana: 'ねにもぐる' }, { text: '止まった', kana: 'とまった' }, { text: '回せ', kana: 'まわせ' }, { text: '今のうち', kana: 'いまのうち' },
  { text: 'タモを持て', kana: 'たもをもて' }, { text: 'すくえ', kana: 'すくえ' }, { text: 'ばらすな', kana: 'ばらすな' }, { text: '背びれだ', kana: 'せびれだ' },
  { text: '尾びれだ', kana: 'おびれだ' }, { text: '魚影', kana: 'ぎょえい' }, { text: '大物だ', kana: 'おおものだ' }, { text: '夕まずめ', kana: 'ゆうまずめ' },
  { text: '朝まずめ', kana: 'あさまずめ' }, { text: '潮が引く', kana: 'しおがひく' }, { text: '風を読め', kana: 'かぜをよめ' }, { text: 'ためて', kana: 'ためて' },
  { text: 'しゃくれ', kana: 'しゃくれ' }, { text: 'じわじわ', kana: 'じわじわ' }, { text: 'ぐるぐる', kana: 'ぐるぐる' }, { text: 'くるくる', kana: 'くるくる' },
];
/** 互換のための別名（出題データの確認に使う） */
export const FISHING_PHRASES = REEL_WORDS;

export const FISHING = {
  /** 浮きが沈んでから、あわせを打つまでの猶予（秒） */
  hookWindow: 1.6,
  bigWords: 3,
  /** ミスでテンションが上がり、この回数で糸が切れる */
  breakAt: 3,
  /** 大物と勝負中なら、時間切れでもこの秒数まで延長する */
  overtimeMax: 5,
};

export class FishingGame extends Minigame<null> {
  readonly kind = 'fishing' as const;
  phase: 'wait' | 'hook' | 'reel' | 'land' | 'lost' = 'wait';
  word: Word | null = null;
  /** 何匹目か（0始まり）。奇数番目（2匹目、4匹目…）は必ず大物 */
  fishIndex = 0;
  big = false;
  wordsLeft = 0;
  tension = 0;
  hookLeft = 0;
  overtime = 0;
  private timer = 0.4;
  /** 今の魚を釣るために打ち切った語の文字数（未捕獲なら報酬なし） */
  catchKeys = 0;

  /** あわせの猶予（難易度で変わる） */
  get hookWindow() {
    return FISHING.hookWindow * this.difficulty.hookMult;
  }

  get isBigNext() {
    return this.fishIndex % 2 === 1;
  }

  /** 大物と勝負している間は、時間切れでも延長する */
  get finished() {
    if (this.timeLeft > 0) return false;
    const fighting = this.big && (this.phase === 'hook' || this.phase === 'reel');
    return !(fighting && this.overtime < FISHING.overtimeMax);
  }

  targets(): Target<null>[] {
    if ((this.phase === 'hook' || this.phase === 'reel' || this.phase === 'land') && this.word) return [{ id: this.phase === 'land' ? 'hook' : this.phase, kana: this.word.kana, data: null }];
    return [];
  }

  protected step(dt: number) {
    if (this.timeLeft <= 0) this.overtime += dt;
    if (this.phase === 'hook') {
      // れんしゅうでは、かかった魚は打つまで待ってくれる
      if (!this.practice) this.hookLeft -= dt;
      if (this.hookLeft <= 0) {
        // あわせ損ねた：魚に逃げられる（同じ大きさの魚がまた来る）
        this.events.push({ type: 'escape', id: 'hook' });
        this.word = null;
        this.catchKeys = 0;
        this.phase = 'lost';
        this.timer = 0.5;
      }
      return;
    }
    if (this.phase === 'reel') return;
    this.timer -= dt;
    if (this.timer > 0) return;
    if (this.phase === 'wait' && this.timeLeft > 0) {
      this.big = this.isBigNext;
      this.phase = 'hook';
      this.hookLeft = this.hookWindow;
      this.word = this.rng.pick(HOOK_WORDS);
      this.events.push({ type: 'bite', big: this.big });
    } else if (this.phase === 'land') {
      this.big = this.isBigNext;
      this.phase = 'hook';
      this.hookLeft = this.hookWindow;
      this.events.push({ type: 'bite', big: this.big });
    } else if (this.phase === 'lost') {
      this.phase = 'wait';
      this.timer = this.rng.range(0.15, 0.3);
    }
  }

  protected onMiss() {
    if (this.phase !== 'reel' || this.practice) return;
    this.tension++;
    if (this.tension >= FISHING.breakAt) {
      // 糸が切れた：次の魚へ
      this.events.push({ type: 'escape', id: 'line' });
      this.fishIndex++;
      this.catchKeys = 0;
      this.word = null;
      this.input.reset();
      this.phase = 'lost';
      this.timer = 0.6;
    }
  }

  private reelWord(avoid?: Word) {
    const maxKeys = this.difficulty.id === 'easy' ? 5 : this.difficulty.id === 'normal' ? 6 : 8;
    return pickWord(this.rng, REEL_WORDS.filter(w => inputStyle.length(w.kana) <= maxKeys), new Set(), avoid);
  }

  protected onWord(t: Target<null>) {
    if (this.phase === 'hook' || this.phase === 'land') {
      this.catchKeys = rewardKeys(t.kana);
      this.big = this.isBigNext;
      this.phase = 'reel';
      this.tension = 0;
      this.wordsLeft = this.big ? FISHING.bigWords : 1;
      this.word = this.reelWord();
      return;
    }
    this.catchKeys += rewardKeys(t.kana);
    this.wordsLeft--;
    if (this.wordsLeft > 0) {
      this.word = this.reelWord(this.word ?? undefined);
      return;
    }
    this.add('fish', fishCount(this.catchKeys, this.big, this.difficulty), 0, 0);
    if (this.big) this.feats.bigFish++;
    this.fishIndex++;
    // 次の合図は直ちに入力可能。水しぶきの演出と入力受付を分離する。
    this.word = this.rng.pick(HOOK_WORDS);
    this.phase = 'land';
    this.hookLeft = this.hookWindow;
    this.timer = 0.08;
  }
}

// ================= かり（おやじ）：速さと狙い分け =================

export const HUNTING_WORDS: Word[] = [
  { text: '砂', kana: 'すな' }, { text: '風', kana: 'かぜ' }, { text: '撃て', kana: 'うて' }, { text: '影', kana: 'かげ' },
  { text: '茂み', kana: 'しげみ' }, { text: '罠', kana: 'わな' }, { text: '牙', kana: 'きば' },
  { text: '跳ぶ', kana: 'とぶ' }, { text: '追え', kana: 'おえ' }, { text: '今だ', kana: 'いまだ' },
  { text: '右', kana: 'みぎ' }, { text: '左', kana: 'ひだり' }, { text: '前', kana: 'まえ' }, { text: '鉄', kana: 'てつ' },
  { text: '獲物', kana: 'えもの' }, { text: '狙え', kana: 'ねらえ' }, { text: '群れ', kana: 'むれ' }, { text: '弓', kana: 'ゆみ' },
  { text: '放て', kana: 'はなて' }, { text: '野営', kana: 'やえい' }, { text: '岩陰', kana: 'いわかげ' }, { text: '縄', kana: 'なわ' },
  { text: '光', kana: 'ひかり' }, { text: '迫る', kana: 'せまる' }, { text: '連射', kana: 'れんしゃ' }, { text: '足跡', kana: 'あしあと' },
  { text: '砂丘', kana: 'さきゅう' }, { text: '廃墟', kana: 'はいきょ' }, { text: '照準', kana: 'しょうじゅん' },
  { text: '一発', kana: 'いっぱつ' }, { text: '静かに', kana: 'しずかに' }, { text: '息', kana: 'いき' }, { text: '引き金', kana: 'ひきがね' },
  { text: '囲め', kana: 'かこめ' }, { text: '低く', kana: 'ひくく' }, { text: '速い', kana: 'はやい' }, { text: '夕日', kana: 'ゆうひ' },
  { text: '構え', kana: 'かまえ' }, { text: '鉄塔', kana: 'てっとう' }, { text: '突進', kana: 'とっしん' },   { text: '土煙', kana: 'つちけむり' }, { text: '旧道', kana: 'きゅうどう' }, { text: '標的', kana: 'ひょうてき' },   { text: '足音', kana: 'あしおと' }, { text: '耳', kana: 'みみ' }, { text: '尻尾', kana: 'しっぽ' }, { text: '毛皮', kana: 'けがわ' },
  { text: '待て', kana: 'まて' }, { text: '伏せろ', kana: 'ふせろ' }, { text: '回れ', kana: 'まわれ' }, { text: '追い込め', kana: 'おいこめ' },
  { text: '仕留めろ', kana: 'しとめろ' }, { text: '獣道', kana: 'けものみち' },
  { text: '草むら', kana: 'くさむら' }, { text: '岩場', kana: 'いわば' }, { text: '夜明け', kana: 'よあけ' }, { text: '双眼鏡', kana: 'そうがんきょう' },
  { text: '砂嵐', kana: 'すなあらし' }, { text: '遠吠え', kana: 'とおぼえ' }, { text: '足止め', kana: 'あしどめ' },
  { text: '物陰', kana: 'ものかげ' }, { text: '地平線', kana: 'ちへいせん' }, { text: '追跡', kana: 'ついせき' },
  { text: '狩場', kana: 'かりば' }, { text: '夕暮れ', kana: 'ゆうぐれ' }, { text: '気配', kana: 'けはい' }, { text: '急げ', kana: 'いそげ' },
  { text: '仕掛け', kana: 'しかけ' }, { text: '枯れ草', kana: 'かれくさ' }, { text: '砂利', kana: 'じゃり' }, { text: '鉄くず', kana: 'てつくず' },
  { text: '廃線', kana: 'はいせん' }, { text: '線路', kana: 'せんろ' }, { text: '見張り', kana: 'みはり' }, { text: '一撃', kana: 'いちげき' },
  // 段階7で足した言葉
  { text: '砂煙', kana: 'すなけむり' }, { text: '風下', kana: 'かざしも' }, { text: '足元', kana: 'あしもと' }, { text: '崖', kana: 'がけ' },
  { text: '谷', kana: 'たに' }, { text: '丘', kana: 'おか' }, { text: '川辺', kana: 'かわべ' }, { text: '林', kana: 'はやし' },
  { text: '枯れ木', kana: 'かれき' }, { text: '矢', kana: 'や' }, { text: '弦', kana: 'つる' }, { text: '矢じり', kana: 'やじり' },
  { text: '狙撃', kana: 'そげき' }, { text: '羽', kana: 'はね' }, { text: '素早く', kana: 'すばやく' }, { text: '射抜け', kana: 'いぬけ' },
  { text: '逃がすな', kana: 'にがすな' }, { text: '餌', kana: 'えさ' }, { text: '角', kana: 'つの' }, { text: 'ひづめ', kana: 'ひづめ' },
  { text: '羽音', kana: 'はおと' }, { text: '鳴き声', kana: 'なきごえ' }, { text: '匂い', kana: 'におい' }, { text: '風向き', kana: 'かざむき' },
  { text: '巣穴', kana: 'すあな' }, { text: '月夜', kana: 'つきよ' }, { text: '爪', kana: 'つめ' }, { text: '朝もや', kana: 'あさもや' },
  { text: '霧', kana: 'きり' }, { text: '砂山', kana: 'すなやま' }, { text: '貨車', kana: 'かしゃ' }, { text: '鉄橋', kana: 'てっきょう' },
  { text: '瓦礫', kana: 'がれき' }, { text: '看板', kana: 'かんばん' }, { text: '星', kana: 'ほし' }, { text: '風車', kana: 'ふうしゃ' },
  { text: '柵', kana: 'さく' }, { text: '小屋', kana: 'こや' }, { text: '焚き火', kana: 'たきび' }, { text: '野うさぎ', kana: 'のうさぎ' },
  { text: '若鹿', kana: 'わかじか' }, { text: '猪', kana: 'いのしし' }, { text: '鴨', kana: 'かも' }, { text: '雉', kana: 'きじ' },
  { text: '奇襲', kana: 'きしゅう' }, { text: '連携', kana: 'れんけい' }, { text: '合図', kana: 'あいず' }, { text: '伏兵', kana: 'ふくへい' },
];

export const HUNTING = {
  rabbit: { hp: 1, crossTime: 6.0 },
  deer: { hp: 3, crossTime: 9.0 },
  /**
   * 獲物の通り道（0=奥、1=手前）。3つの帯の中で毎回少しずつ高さを変える。
   * 大物もどの帯から出るか、いつ出るかは毎回変わる。
   */
  bands: [[0, 0.12], [0.42, 0.56], [0.86, 1]] as [number, number][],
  spawn: [1.3, 1.9] as [number, number],
  maxRabbits: 3,
  /** 大物が出てくる時刻（秒）の幅 */
  deerAt: [1.2, 3.0] as [number, number],
  /** 同じ通り道で前の獲物がこの位置より左に進むまで次を出さない（文字の重なり防止） */
  laneGap: 0.7,
  startle: 1.1,
};

export interface Prey {
  id: string;
  kind: 'rabbit' | 'deer';
  x: number;
  /** 画面上の高さ（0=奥、1=手前） */
  lane: number;
  /** どの帯を通るか（HUNTING.bands の番号） */
  band: number;
  speed: number;
  hp: number;
  maxHp: number;
  word: Word;
  flash: number;
  /** この獲物への命中済みの語の文字数 */
  rewardKeys?: number;
}

/** 狩りで取れる肉の数（札に書く数と、実際に取れる数を同じ計算にする） */
/** 釣れる魚の数（スマホ版のむずかしいだけ、ほかの調達とそろえるため減らす） */
export const fishCount = (keys: number, big: boolean, d: Difficulty) => Math.max(1, Math.round(procurementReward('fishing', keys, big, d.id) * (d.fishMult ?? 1)));
export const huntMeat = (keys: number, deer: boolean, d: Difficulty) => Math.max(1, Math.round(procurementReward('hunting', keys, deer, d.id) * (d.meatMult ?? 1)));

export class HuntingGame extends Minigame<Prey> {
  readonly kind = 'hunting' as const;
  prey: Prey[] = [];
  private spawn = 0.3;
  private deerSpawned = false;
  private n = 0;
  /** 今回の大物が出る時刻と帯（毎回変わる） */
  readonly deerAt = this.rng.range(HUNTING.deerAt[0], HUNTING.deerAt[1]);
  readonly deerBand = this.rng.int(0, HUNTING.bands.length - 1);

  targets(): Target<Prey>[] {
    return this.prey.map((p) => ({ id: p.id, kana: p.word.kana, data: p }));
  }

  private usedFirst(except?: Prey) {
    const s = new Set<string>();
    for (const p of this.prey) if (p !== except) for (const k of inputStyle.firstKeys(p.word.kana)) s.add(k);
    return s;
  }

  private bandFree(band: number) {
    // 大物がいる帯には小物を入れない（追い越して重ならないように）
    return !this.prey.some((p) => p.band === band && (p.kind === 'deer' || p.x > HUNTING.laneGap));
  }

  protected step(dt: number) {
    this.spawn -= dt;
    const elapsed = this.duration - this.timeLeft;
    if (!this.deerSpawned && elapsed > this.deerAt && !this.prey.some((p) => p.band === this.deerBand && p.x > HUNTING.laneGap)) {
      this.deerSpawned = true;
      this.addPrey('deer', this.deerBand);
    }
    if (this.spawn <= 0 && this.prey.filter((p) => p.kind === 'rabbit').length < HUNTING.maxRabbits && this.timeLeft > 1.5) {
      // 大物がまだ出ていなければ、その帯は空けておく
      const free = HUNTING.bands.map((_, i) => i).filter((b) => this.bandFree(b) && (this.deerSpawned || b !== this.deerBand));
      if (free.length) {
        this.spawn = this.rng.range(HUNTING.spawn[0], HUNTING.spawn[1]);
        this.addPrey('rabbit', this.rng.pick(free));
      }
    }
    for (const p of this.prey) {
      p.x -= p.speed * dt;
      p.flash = Math.max(0, p.flash - dt);
    }
    for (const p of this.prey.filter((q) => q.x < -0.05)) this.events.push({ type: 'escape', id: p.id });
    this.prey = this.prey.filter((p) => p.x >= -0.05);
  }

  private addPrey(kind: 'rabbit' | 'deer', band: number) {
    const def = HUNTING[kind];
    const hp = kind === 'deer' && this.difficulty.id !== 'hard' ? 2 : def.hp;
    const [lo, hi] = HUNTING.bands[band];
    this.prey.push({
      id: `p${this.n++}`, kind, x: 1.05, band, lane: this.rng.range(lo, hi), speed: (1.1 / def.crossTime) * this.difficulty.preyMult,
      hp, maxHp: hp, word: pickWord(this.rng, wordsForDifficulty(HUNTING_WORDS, this.difficulty), this.usedFirst()), flash: 0,
    });
  }

  protected onMiss() {
    // 打ちかけの獲物が驚いて少し足が速くなる
    for (const l of this.input.active) l.target.data.speed *= HUNTING.startle;
  }

  protected onWord(t: Target<Prey>) {
    const p = this.prey.find((q) => q.id === t.id);
    if (!p) return;
    p.rewardKeys = (p.rewardKeys ?? 0) + rewardKeys(t.kana);
    p.hp--;
    p.flash = 0.25;
    if (p.hp <= 0) {
      this.add('meat', huntMeat(p.rewardKeys, p.kind === 'deer', this.difficulty), p.x, p.lane, p.kind === 'deer');
      if (p.kind === 'deer') this.feats.deer++;
      this.prey = this.prey.filter((q) => q !== p);
    } else {
      p.word = pickWord(this.rng, wordsForDifficulty(HUNTING_WORDS, this.difficulty), this.usedFirst(p), p.word);
    }
  }
}

// ================= さいしゅ（看板娘）：見極め =================

export const GATHER_GOOD: (Word & { ing: IngredientId })[] = [
  { text: 'にんじん', kana: 'にんじん', ing: 'veg' }, { text: 'かぶ', kana: 'かぶ', ing: 'veg' }, { text: 'たまねぎ', kana: 'たまねぎ', ing: 'veg' },
  { text: 'じゃがいも', kana: 'じゃがいも', ing: 'veg' }, { text: 'トマト', kana: 'とまと', ing: 'veg' }, { text: 'ねぎ', kana: 'ねぎ', ing: 'veg' },
  { text: 'だいこん', kana: 'だいこん', ing: 'veg' }, { text: 'キャベツ', kana: 'きゃべつ', ing: 'veg' }, { text: 'なす', kana: 'なす', ing: 'veg' },
  { text: 'ピーマン', kana: 'ぴーまん', ing: 'veg' }, { text: 'かぼちゃ', kana: 'かぼちゃ', ing: 'veg' }, { text: 'ほうれんそう', kana: 'ほうれんそう', ing: 'veg' },
  { text: 'ごぼう', kana: 'ごぼう', ing: 'veg' }, { text: 'れんこん', kana: 'れんこん', ing: 'veg' }, { text: 'さつまいも', kana: 'さつまいも', ing: 'veg' },
  { text: 'しいたけ', kana: 'しいたけ', ing: 'mush' }, { text: 'まいたけ', kana: 'まいたけ', ing: 'mush' }, { text: 'えのき', kana: 'えのき', ing: 'mush' },
  { text: 'しめじ', kana: 'しめじ', ing: 'mush' }, { text: 'なめこ', kana: 'なめこ', ing: 'mush' }, { text: 'エリンギ', kana: 'えりんぎ', ing: 'mush' },
  { text: 'マッシュルーム', kana: 'まっしゅるーむ', ing: 'mush' }, { text: 'きくらげ', kana: 'きくらげ', ing: 'mush' },
  { text: 'ブロッコリー', kana: 'ぶろっこりー', ing: 'veg' }, { text: 'レタス', kana: 'れたす', ing: 'veg' }, { text: 'きゅうり', kana: 'きゅうり', ing: 'veg' }, { text: 'オクラ', kana: 'おくら', ing: 'veg' },
  { text: 'セロリ', kana: 'せろり', ing: 'veg' }, { text: 'とうもろこし', kana: 'とうもろこし', ing: 'veg' }, { text: 'はくさい', kana: 'はくさい', ing: 'veg' }, { text: 'アスパラ', kana: 'あすぱら', ing: 'veg' },
  { text: 'ひらたけ', kana: 'ひらたけ', ing: 'mush' }, { text: 'ポルチーニ', kana: 'ぽるちーに', ing: 'mush' }, { text: 'トリュフ', kana: 'とりゅふ', ing: 'mush' }, { text: 'くりたけ', kana: 'くりたけ', ing: 'mush' },
  { text: 'はなびらたけ', kana: 'はなびらたけ', ing: 'mush' },
  // 段階7で足した言葉
  { text: 'こまつな', kana: 'こまつな', ing: 'veg' }, { text: 'みずな', kana: 'みずな', ing: 'veg' }, { text: 'しそ', kana: 'しそ', ing: 'veg' },
  { text: 'みょうが', kana: 'みょうが', ing: 'veg' }, { text: 'ししとう', kana: 'ししとう', ing: 'veg' }, { text: 'ズッキーニ', kana: 'ずっきーに', ing: 'veg' },
  { text: 'パプリカ', kana: 'ぱぷりか', ing: 'veg' }, { text: 'いんげん', kana: 'いんげん', ing: 'veg' }, { text: 'えだまめ', kana: 'えだまめ', ing: 'veg' },
  { text: 'そらまめ', kana: 'そらまめ', ing: 'veg' }, { text: 'さといも', kana: 'さといも', ing: 'veg' }, { text: 'やまいも', kana: 'やまいも', ing: 'veg' },
  { text: 'かいわれ', kana: 'かいわれ', ing: 'veg' }, { text: 'もやし', kana: 'もやし', ing: 'veg' }, { text: 'チンゲンサイ', kana: 'ちんげんさい', ing: 'veg' },
  { text: 'ゴーヤ', kana: 'ごーや', ing: 'veg' }, { text: 'ルッコラ', kana: 'るっこら', ing: 'veg' }, { text: 'ラディッシュ', kana: 'らでぃっしゅ', ing: 'veg' },
  { text: 'ぶなしめじ', kana: 'ぶなしめじ', ing: 'mush' }, { text: 'あんず茸', kana: 'あんずたけ', ing: 'mush' }, { text: 'ならたけ', kana: 'ならたけ', ing: 'mush' },
  { text: 'むきたけ', kana: 'むきたけ', ing: 'mush' }, { text: 'ひらきのこ', kana: 'ひらきのこ', ing: 'mush' }, { text: 'やまぶしたけ', kana: 'やまぶしたけ', ing: 'mush' },
];
export const GATHER_BAD: Word[] = [
  { text: 'べにてんぐたけ', kana: 'べにてんぐたけ' }, { text: 'つきよたけ', kana: 'つきよたけ' }, { text: 'かえんたけ', kana: 'かえんたけ' },
  { text: 'どくつるたけ', kana: 'どくつるたけ' }, { text: 'にがくりたけ', kana: 'にがくりたけ' }, { text: 'てんぐたけ', kana: 'てんぐたけ' },
  { text: 'どくささこ', kana: 'どくささこ' }, { text: 'かきしめじ', kana: 'かきしめじ' }, { text: 'にせくろはつ', kana: 'にせくろはつ' }, { text: 'ひかげしびれたけ', kana: 'ひかげしびれたけ' },
  // 段階7で足した言葉
  { text: 'どくささこもどき', kana: 'どくささこもどき' }, { text: 'くさうらべにたけ', kana: 'くさうらべにたけ' }, { text: 'にがくりもどき', kana: 'にがくりもどき' }, { text: 'しびれたけ', kana: 'しびれたけ' },
  { text: 'ころりたけ', kana: 'ころりたけ' }, { text: 'ふくろつるたけ', kana: 'ふくろつるたけ' }, { text: 'どくべにたけ', kana: 'どくべにたけ' }, { text: 'あせたけ', kana: 'あせたけ' },
];

export interface Sprout {
  id: string;
  word: Word;
  ing: IngredientId | null;
  slot: number;
  life: number;
  maxLife: number;
}

export const GATHER_SLOTS = 6;
export const GATHER = { poisonLoss: 2, poisonRate: 0.14, life: [3.6, 4.6] as [number, number] };

export class GatheringGame extends Minigame<Sprout> {
  readonly kind = 'gathering' as const;
  sprouts: Sprout[] = [];
  /** 摘んだ順（毒を打つと最後に摘んだものからこぼれる） */
  basket: IngredientId[] = [];
  private spawn = 0.1;
  private n = 0;

  targets(): Target<Sprout>[] {
    return this.sprouts.map((s) => ({ id: s.id, kana: s.word.kana, data: s }));
  }

  protected step(dt: number) {
    this.spawn -= dt;
    if (this.spawn <= 0 && this.sprouts.length < 5) {
      this.spawn = this.rng.range(0.5, 0.8);
      const free = Array.from({ length: GATHER_SLOTS }, (_, i) => i).filter((i) => !this.sprouts.some((s) => s.slot === i));
      if (free.length) {
        const used = new Set<string>();
        for (const s of this.sprouts) for (const k of inputStyle.firstKeys(s.word.kana)) used.add(k);
        const bad = this.rng.next() < this.difficulty.poisonRate;
        // 片方だけの畑にしない。不足している食材を狙って摘めるように両方を出す。
        const present = new Set(this.sprouts.map(s => s.ing));
        const wanted = !present.has('veg') ? 'veg' : !present.has('mush') ? 'mush' : null;
        const good = wanted ? GATHER_GOOD.filter(w => w.ing === wanted) : GATHER_GOOD;
        const w = bad ? pickWord(this.rng, GATHER_BAD, used) : pickWord(this.rng, wordsForDifficulty(good, this.difficulty), used);
        const life = this.rng.range(GATHER.life[0], GATHER.life[1]) * this.difficulty.sproutLifeMult;
        this.sprouts.push({ id: `s${this.n++}`, word: w, ing: bad ? null : (w as unknown as { ing: IngredientId }).ing, slot: this.rng.pick(free), life, maxLife: life });
      }
    }
    for (const s of this.sprouts) s.life -= dt;
    this.sprouts = this.sprouts.filter((s) => s.life > 0);
  }

  protected onMiss() {}

  protected onWord(t: Target<Sprout>) {
    const s = t.data;
    this.sprouts = this.sprouts.filter((q) => q.id !== s.id);
    if (s.ing) {
      const amount = procurementReward('gathering', rewardKeys(t.kana), false, this.difficulty.id);
      for (let i = 0; i < amount; i++) this.basket.push(s.ing);
      this.add(s.ing, amount, s.slot, 0);
    } else {
      // 毒きのこを摘んでしまった：かごからこぼれる
      let lostAny = false;
      for (let i = 0; i < GATHER.poisonLoss; i++) {
        const lost = this.basket.pop();
        if (lost) {
          this.add(lost, -1, s.slot, 0);
          lostAny = true;
        }
      }
      if (!lostAny) this.events.push({ type: 'loss', ingredient: 'mush', x: s.slot, y: 0 });
    }
  }
}

// ================= しいれ（おやじ）：早い者勝ちの競り =================

export const ALE_GOODS: Word[] = [
  { text: '黒ビール', kana: 'くろびーる' }, { text: 'ペールエール', kana: 'ぺーるえーる' }, { text: 'ラガー', kana: 'らがー' },
  { text: 'はちみつ酒', kana: 'はちみつしゅ' }, { text: 'ぶどう酒', kana: 'ぶどうしゅ' }, { text: 'りんご酒', kana: 'りんごしゅ' },
  { text: '米の酒', kana: 'こめのさけ' }, { text: 'ラム酒', kana: 'らむしゅ' }, { text: '白ワイン', kana: 'しろわいん' },
  { text: '赤ワイン', kana: 'あかわいん' }, { text: 'ウイスキー', kana: 'ういすきー' }, { text: '果実酒', kana: 'かじつしゅ' },
  { text: '地ビール', kana: 'じびーる' }, { text: '梅酒', kana: 'うめしゅ' },
  { text: 'シードル', kana: 'しーどる' }, { text: 'ポートワイン', kana: 'ぽーとわいん' }, { text: 'どぶろく', kana: 'どぶろく' }, { text: 'スタウト', kana: 'すたうと' },
  { text: '桃の酒', kana: 'もものさけ' }, { text: '薬草酒', kana: 'やくそうしゅ' }, { text: '麦の酒', kana: 'むぎのさけ' },
  // 段階7で足した言葉
  { text: 'ハイボール', kana: 'はいぼーる' }, { text: 'ジン', kana: 'じん' }, { text: 'ウォッカ', kana: 'うぉっか' }, { text: 'テキーラ', kana: 'てきーら' },
  { text: 'ブランデー', kana: 'ぶらんでー' }, { text: '芋焼酎', kana: 'いもじょうちゅう' }, { text: '麦焼酎', kana: 'むぎじょうちゅう' }, { text: '甘酒', kana: 'あまざけ' },
  { text: 'にごり酒', kana: 'にごりざけ' }, { text: '古酒', kana: 'こしゅ' }, { text: '蜂蜜酒', kana: 'みーど' }, { text: '杏の酒', kana: 'あんずのさけ' },
];
export const SPICE_GOODS: Word[] = [
  { text: '胡椒', kana: 'こしょう' }, { text: '唐辛子', kana: 'とうがらし' }, { text: '山椒', kana: 'さんしょう' },
  { text: 'シナモン', kana: 'しなもん' }, { text: '生姜', kana: 'しょうが' }, { text: 'にんにく', kana: 'にんにく' },
  { text: '黒胡椒', kana: 'くろこしょう' }, { text: 'ナツメグ', kana: 'なつめぐ' }, { text: 'サフラン', kana: 'さふらん' },
  { text: 'わさび', kana: 'わさび' }, { text: 'からし', kana: 'からし' }, { text: 'バジル', kana: 'ばじる' },
  { text: 'ローズマリー', kana: 'ろーずまりー' }, { text: 'クミン', kana: 'くみん' }, { text: '八角', kana: 'はっかく' },
  { text: 'ターメリック', kana: 'たーめりっく' }, { text: 'カルダモン', kana: 'かるだもん' }, { text: 'クローブ', kana: 'くろーぶ' }, { text: 'パプリカ', kana: 'ぱぷりか' },
  { text: 'オレガノ', kana: 'おれがの' }, { text: '岩塩', kana: 'がんえん' }, { text: '柚子胡椒', kana: 'ゆずこしょう' },
  // 段階7で足した言葉
  { text: 'コリアンダー', kana: 'こりあんだー' }, { text: 'ディル', kana: 'でぃる' }, { text: 'タイム', kana: 'たいむ' }, { text: 'セージ', kana: 'せーじ' },
  { text: 'ミント', kana: 'みんと' }, { text: '陳皮', kana: 'ちんぴ' }, { text: '花椒', kana: 'ほあじゃお' }, { text: 'ガラムマサラ', kana: 'がらむまさら' },
  { text: '五香粉', kana: 'うーしゃんふぇん' }, { text: '月桂樹', kana: 'げっけいじゅ' }, { text: '赤山椒', kana: 'あかざんしょう' }, { text: '黒糖', kana: 'こくとう' },
];
/** 互換のための別名（出題データの確認に使う） */
export const TRADE_PHRASES = [...ALE_GOODS, ...SPICE_GOODS];

export const TRADING = {
  /** ミスなしのおまけ（通常の箱数は文字数で決まる） */
  bonus: 1,
  /** ライバルが打ち始めるまでの時間と速さ（打鍵/秒）。品物ごとに速くなる */
  rivalDelay: 0.5,
  rivalSpeed: 2.6,
  rivalGrow: 0.35,
  rivalMax: 5.5,
  pause: 0.4,
};

export interface Lot {
  item: 'ale' | 'spice';
  word: Word;
  /** ライバルの進み具合（0〜1） */
  rival: number;
  rivalKeys: number;
  rivalSpeed: number;
  delay: number;
  missed: boolean;
  outcome: 'open' | 'won' | 'lost';
}

export class TradingGame extends Minigame<null> {
  /** 今続いている落札の数（負けると0に戻る） */
  private winStreak = 0;
  readonly kind = 'trading' as const;
  lot: Lot;
  /** 次に競りに出る品物（打っている間も見せる） */
  next: Lot;
  lots = 0;
  wins = 0;
  losses = 0;
  private pause = 0;

  constructor(rng: Rng, difficulty?: Difficulty) {
    super(rng, difficulty);
    this.lot = this.makeLot(0);
    this.next = this.makeLot(1, this.lot.word);
  }

  /** index 番目の品物（酒と香辛料を交互に。後の品物ほどライバルが速い） */
  private makeLot(index: number, avoid?: Word): Lot {
    const item = index % 2 === 0 ? 'ale' : 'spice';
    const list = item === 'ale' ? ALE_GOODS : SPICE_GOODS;
    const word = pickWord(this.rng, wordsForDifficulty(list, this.difficulty), new Set(), avoid);
    return {
      item, word, rival: 0, rivalKeys: inputStyle.length(word.kana), delay: TRADING.rivalDelay, missed: false, outcome: 'open',
      rivalSpeed: Math.min(TRADING.rivalMax, TRADING.rivalSpeed + index * TRADING.rivalGrow) * this.difficulty.rivalMult,
    };
  }

  /** 次の品物を競りに出し、その次を用意する */
  private newLot(): Lot {
    const lot = this.next;
    this.next = this.makeLot(this.lots + 1, lot.word);
    return lot;
  }

  targets(): Target<null>[] {
    return this.lot.outcome === 'open' ? [{ id: `lot${this.lots}`, kana: this.lot.word.kana, data: null }] : [];
  }

  protected step(dt: number) {
    const lot = this.lot;
    if (lot.outcome !== 'open') {
      this.pause -= dt;
      if (this.pause <= 0) {
        this.lots++;
        this.lot = this.newLot();
      }
      return;
    }
    lot.delay -= dt;
    if (lot.delay > 0) return;
    lot.rival = Math.min(1, lot.rival + (lot.rivalSpeed * dt) / lot.rivalKeys);
    if (lot.rival >= 1) {
      // ライバルに先を越された
      lot.outcome = 'lost';
      this.losses++;
      this.winStreak = 0;
      this.pause = TRADING.pause;
      this.events.push({ type: 'escape', id: 'lot' });
    }
  }

  protected onMiss() {
    this.lot.missed = true;
  }

  protected onWord() {
    const lot = this.lot;
    lot.outcome = 'won';
    this.wins++;
    // 競りの連勝：負けを挟んだ勝ちはつなげない
    this.winStreak++;
    this.feats.streak = Math.max(this.feats.streak, this.winStreak);
    this.add(lot.item, procurementReward('trading', rewardKeys(lot.word.kana), false, this.difficulty.id) + (lot.missed ? 0 : TRADING.bonus), 0, 0);
    // 落札したら間を置かずに次の品物を出し、すぐ打ち始められるようにする
    this.lots++;
    this.lot = this.newLot();
  }
}

export function createMinigame(id: TripId, rng: Rng, difficulty?: Difficulty): Minigame<unknown> {
  switch (id) {
    case 'fishing': return new FishingGame(rng, difficulty) as Minigame<unknown>;
    case 'hunting': return new HuntingGame(rng, difficulty) as Minigame<unknown>;
    case 'gathering': return new GatheringGame(rng, difficulty) as Minigame<unknown>;
    case 'trading': return new TradingGame(rng, difficulty) as Minigame<unknown>;
  }
}
