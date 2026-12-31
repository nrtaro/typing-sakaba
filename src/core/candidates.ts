import { inputStyle } from './inputStyle';
import type { RomajiMatcher } from './romaji';

/** 1語分の入力判定。ローマ字（RomajiMatcher）とフリック（FlickMatcher）で共通の形 */
export interface WordMatcher {
  readonly done: boolean;
  /** 打ち終えたのに、まだ押してもよいキー（やさしいで省ける濁点など）。続けて押されても、まちがいにしない */
  readonly rest?: string;
  /** 同じキーを続けて押す人の、rest と同じ意味のキー */
  readonly restTaps?: string;
  /** かなの区切りにいるか（1文字消すで、1つのかなをまとめて戻すため）。ローマ字にはない */
  readonly atEdge?: boolean;
  wouldAccept(key: string): boolean;
  input(key: string): unknown;
}

export interface Target<T> {
  id: string;
  kana: string;
  data: T;
}

export interface Live<T, M extends WordMatcher = RomajiMatcher> {
  target: Target<T>;
  matcher: M;
}

export type CandidateKey<T> =
  | { kind: 'miss' }
  /** rest：直前の言葉の、省けた残りのキー。何も起こさず、まちがいにも正解にも数えない */
  | { kind: 'ok'; done: Target<T>[]; count: number; rest?: true };

/**
 * 入力欄を持たない入力処理。画面上のすべての候補に同時に文字を当て、
 * 打つほど候補が絞り込まれる。打ち切った候補が出たら呼び出し側に返して最初に戻る。
 */
export class CandidateInput<T, M extends WordMatcher = RomajiMatcher> {
  private live: Live<T, M>[] | null = null;
  private typedKeys = '';
  /** 直前に打ち終えた言葉の、省ける残りのキー */
  private rest: string[] = [];

  /** make は1語分の判定の作り方。省略時は今の入力方式（PC版はローマ字） */
  constructor(
    private readonly source: () => Target<T>[],
    private readonly make: (kana: string) => M = (kana) => inputStyle.matcher(kana, false) as unknown as M,
  ) {}

  /** 打った途中のローマ字（絞り込み中だけ空でない） */
  get typed(): string {
    return this.typedKeys;
  }

  /** 絞り込み中の候補（何も打っていなければ空） */
  get active(): Live<T, M>[] {
    return this.live ?? [];
  }

  matcherFor(id: string): M | null {
    return this.live?.find((l) => l.target.id === id)?.matcher ?? null;
  }

  key(ch: string): CandidateKey<T> {
    const k = ch.toLowerCase();
    if (!this.live && this.rest.some((r) => r[0] === k)) {
      this.rest = this.rest.filter((r) => r[0] === k).map((r) => r.slice(1));
      return { kind: 'ok', done: [], count: 0, rest: true };
    }
    this.rest = [];
    const pool = this.live ?? this.source().map((t) => ({ target: t, matcher: this.make(t.kana) }));
    const ok = pool.filter((l) => l.matcher.wouldAccept(k));
    if (ok.length === 0) return { kind: 'miss' };
    for (const l of ok) l.matcher.input(k);
    this.live = ok;
    this.typedKeys += k;
    const finished = ok.filter((l) => l.matcher.done);
    const done = finished.map((l) => l.target);
    const count = this.typedKeys.length;
    if (done.length) {
      this.reset();
      this.rest = finished.flatMap((l) => [l.matcher.rest ?? '', l.matcher.restTaps ?? '']).filter(Boolean);
    }
    return { kind: 'ok', done, count };
  }

  /** 1文字戻す（残りの文字を最初から当て直す）。フリックの「だ」は「た」と「゛」の2操作なので、まとめて戻す */
  backspace() {
    let keep = this.typedKeys.replace(/[^゛]゛*$/, '');
    for (;;) {
      this.reset();
      for (const c of keep) this.key(c);
      // 同じキーを続けて押して出したかなは、押した回数ぶんをまとめて戻す
      if (!keep || !this.live || (this.live as Live<T, M>[]).some((l) => l.matcher.atEdge !== false)) return;
      keep = keep.slice(0, -1);
    }
  }

  reset() {
    this.live = null;
    this.typedKeys = '';
  }

  /** 画面から消えた候補を外す。全部消えたら最初に戻る */
  prune(validIds: Set<string>) {
    if (!this.live) return;
    this.live = this.live.filter((l) => validIds.has(l.target.id));
    if (this.live.length === 0) this.reset();
  }
}
