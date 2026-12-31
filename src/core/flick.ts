// フリック入力の核：キーの並び、指の動きの読み取り、1語分のかなの判定。画面と音は扱わない。
import type { WordMatcher } from './candidates';

/** 「小゛゜」キー。押すたびに直前の文字が か→が、は→ば→ぱ、つ→っ→づ のように変わる */
export const MOD = '゛';

/** 0=そのまま 1=左 2=上 3=右 4=下 */
export type Dir = 0 | 1 | 2 | 3 | 4;

/** キーの並び（スマホ標準のフリック入力と同じ）。空欄はその向きに文字がない */
export const KEYS: string[][] = [
  [...'あいうえお'], [...'かきくけこ'], [...'さしすせそ'],
  [...'たちつてと'], [...'なにぬねの'], [...'はひふへほ'],
  [...'まみむめも'], ['や', '', 'ゆ', '', 'よ'], [...'らりるれろ'],
  [MOD], ['わ', 'を', 'ん', 'ー', ''],
];

/** 指の動き（px）から向きを決める。threshold 未満なら、はじいていない */
export function flickDir(dx: number, dy: number, threshold: number): Dir {
  if (Math.hypot(dx, dy) < threshold) return 0;
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 1 : 3;
  return dy < 0 ? 2 : 4;
}

const STROKES = new Map<string, string>();
for (const k of KEYS.flat()) if (k && k !== MOD) STROKES.set(k, k);
const variants = (from: string, to: string, times: number) => [...from].forEach((c, i) => STROKES.set(to[i], c + MOD.repeat(times)));
variants('かきくけこさしすせそたちてとはひふへほ', 'がぎぐげござじずぜぞだぢでどばびぶべぼ', 1);
variants('あいうえおやゆよつ', 'ぁぃぅぇぉゃゅょっ', 1);
variants('はひふへほ', 'ぱぴぷぺぽ', 2);
variants('うつ', 'ゔづ', 2);

/** かな1文字を出すための操作（例：が → か゛、ぱ → は゛゛）。打てない文字は null */
export function strokesFor(kana: string): string | null {
  return STROKES.get(kana) ?? null;
}

/** 言葉の最初に触るかな（同時に出す注文どうしで重ならないようにするため） */
export const firstStroke = (word: string) => strokesFor(word[0])?.[0] ?? word[0];

/**
 * 1語分のフリック判定。まちがえても進まない。
 * loose（やさしい）では濁点・半濁点・小さい字の操作を省いてよい（「か」で「が」も正解）。
 */
export class FlickMatcher implements WordMatcher {
  private readonly units: string[];
  private pos = 0;
  /** 今の文字で済んだ操作の数 */
  private sub = 0;

  constructor(readonly reading: string, private readonly loose = false) {
    this.units = [...reading].map((c) => {
      const s = strokesFor(c);
      if (!s) throw new Error(`フリックで打てない文字: ${c}（${reading}）`);
      return s;
    });
  }

  /** 打ち終えたかなの数 */
  get kanaPos() {
    return this.pos;
  }

  /** 元のかなは打ったが、「小゛゜」がまだ残っている */
  get needsMod() {
    return this.sub > 0;
  }

  /** 打ち終えた読み／残りの読み（表示用） */
  get typed() {
    return this.reading.slice(0, this.pos);
  }

  get remaining() {
    return this.reading.slice(this.pos);
  }

  /** 残りの操作（次に押すキーが先頭） */
  get strokes() {
    return this.units.slice(this.pos).join('').slice(this.sub);
  }

  get done() {
    return this.pos >= this.units.length || (this.loose && this.pos === this.units.length - 1 && this.sub > 0);
  }

  /** やさしいで濁点などを省いて打ち終えたときの、残りの操作 */
  get rest() {
    return this.done ? this.strokes : '';
  }

  private next(key: string): [number, number] | null {
    if (this.done) return null;
    const step = (pos: number, sub: number): [number, number] | null => {
      const u = this.units[pos];
      if (!u || u[sub] !== key) return null;
      return sub + 1 >= u.length ? [pos + 1, 0] : [pos, sub + 1];
    };
    return step(this.pos, this.sub) ?? (this.loose && this.sub > 0 ? step(this.pos + 1, 0) : null);
  }

  wouldAccept(key: string) {
    return this.next(key) !== null;
  }

  input(key: string) {
    const n = this.next(key);
    if (n) [this.pos, this.sub] = n;
    return !!n;
  }
}
