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

/** 言葉の最初に触るかな */
export const firstStroke = (word: string) => strokesFor(word[0])?.[0] ?? word[0];

/** 同じキーを続けて押したときに出る順番（あ→い→う→え→お→ぁ…）。キーの中央のかなで引く */
const SMALL: Record<string, string> = { あ: 'ぁぃぅぇぉ', た: 'っ', や: 'ゃゅょ' };
export const CYCLES = new Map(KEYS.filter((k) => k[0] !== MOD).map((k) => [k[0], [...k.filter(Boolean), ...(SMALL[k[0]] ?? '')]]));

/** かなが載っているキーの中央のかな（き・ぎ → か） */
const ROW = new Map([...CYCLES].flatMap(([key, list]) => list.map((c) => [c, key] as const)));
/**
 * 言葉の最初に触るキー。同時に出す言葉どうしで重ならないようにする。
 * 同じキーを続けて押す人は「か」も「き」も同じキーから打ち始めるので、かなではなくキーで比べる
 */
export const firstKey = (word: string) => ROW.get(firstStroke(word)) ?? firstStroke(word);

/** ［かなの位置・今の文字で済んだ操作の数・同じキーを続けて押した回数］ */
type Step = [number, number, number];

/**
 * 1語分のフリック判定。まちがえても進まない。
 * loose（やさしい）では濁点・半濁点・小さい字の操作を省いてよい（「か」で「が」も正解）。
 * はじく代わりに、同じキーを続けて押してもよい（「う」は「あ」を3回）。途中の「あ」「い」はまちがいにしない。
 */
export class FlickMatcher implements WordMatcher {
  private readonly units: string[];
  /**
   * 打ち進み方の候補。ふだんは1つ。やさしいで「っと」を続けて押すときだけ、
   * 「っ」を省いたのか、まだ回しているのかが後で決まるので、両方を持つ（先頭を表示に使う）
   */
  private at: Step[] = [[0, 0, 0]];

  constructor(readonly reading: string, private readonly loose = false) {
    this.units = [...reading].map((c) => {
      const s = strokesFor(c);
      if (!s) throw new Error(`フリックで打てない文字: ${c}（${reading}）`);
      return s;
    });
  }

  private get pos() { return this.at[0][0]; }
  private get sub() { return this.at[0][1]; }
  /** 今の文字で、同じキーを続けて押した回数 */
  get taps() { return this.at[0][2]; }

  /** 打ち終えたかなの数 */
  get kanaPos() {
    return this.pos;
  }

  /** 元のかなは打ったが、「小゛゜」がまだ残っている */
  get needsMod() {
    return this.sub > 0;
  }

  /** 残っている「小゛゜」の種類と回数 */
  get mod(): { mark: '゛' | '゜' | '小'; left: number } | null {
    if (!this.sub) return null;
    const c = this.reading[this.pos];
    return { mark: 'ぁぃぅぇぉゃゅょっ'.includes(c) ? '小' : 'ぱぴぷぺぽ'.includes(c) ? '゜' : '゛', left: this.units[this.pos].length - this.sub };
  }

  /** 同じキーを続けて押している途中で、いま出ているかな（途中でなければ空） */
  get tapped() {
    if (!this.taps) return '';
    const key = ROW.get(this.units[this.pos][0]);
    return (key && CYCLES.get(key)![this.taps - 1]) || '';
  }

  /** かなの区切りにいる（打ちかけの操作がない） */
  get atEdge() {
    return this.sub === 0 && this.taps === 0;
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

  /** やさしいで省けた小さい字を、同じキーの続けて押しで出そうとしている人の、残りの操作 */
  get restTaps() {
    if (!this.done) return '';
    let out = '';
    let [pos, , taps] = this.at[this.at.length - 1];
    for (; pos < this.units.length; pos++, taps = 0) {
      const key = ROW.get(this.units[pos][0])!;
      const to = CYCLES.get(key)!.indexOf(this.reading[pos]);
      if (to < 0) break;
      out += key.repeat(to + 1 - taps);
    }
    return out;
  }

  /** このキーを押したあとの進み方（受け付けないなら空） */
  private next(key: string): Step[] {
    if (this.done) return [];
    const out: Step[] = [];
    for (const s of this.at) for (const n of this.step(s, key)) if (!out.some((o) => o.join() === n.join())) out.push(n);
    return out;
  }

  private step([pos, sub, taps]: Step, key: string): Step[] {
    /** その向きへはじいた（または「小゛゜」を押した） */
    const flick = (pos: number, sub: number): Step | null => {
      const u = this.units[pos];
      if (!u || u[sub] !== key) return null;
      if (sub + 1 >= u.length) return [pos + 1, 0, 0];
      return [pos, sub + 1, sub ? 0 : (CYCLES.get(ROW.get(u[0]) ?? '')?.indexOf(u[0]) ?? -1) + 1];
    };
    /** 同じキーを続けて押している */
    const again = (pos: number, sub: number, taps: number): Step | null => {
      const u = this.units[pos];
      const list = u && ROW.get(u[0]) === key ? CYCLES.get(key)! : null;
      if (!list || sub > 1) return null;
      const at = list.indexOf(sub ? this.reading[pos] : u[0]);
      if (at < taps) return null;
      if (at > taps) return [pos, sub, taps + 1];
      return sub || u.length === 1 ? [pos + 1, 0, 0] : [pos, 1, taps + 1];
    };
    const here = flick(pos, sub);
    if (here) return [here];
    const skip = this.loose && sub > 0 ? flick(pos + 1, 0) ?? again(pos + 1, 0, 0) : null;
    return [skip, again(pos, sub, taps)].filter((n) => n !== null);
  }

  wouldAccept(key: string) {
    return this.next(key).length > 0;
  }

  input(key: string) {
    const n = this.next(key);
    if (n.length) this.at = n;
    return n.length > 0;
  }
}
