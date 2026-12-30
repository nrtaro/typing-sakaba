// 試作の営業：注文を打って出すだけの短い1回。素材・調達はない。画面と音は扱わない。
import { CandidateInput } from '../core/candidates';
import { Rng } from '../core/rng';
import { DISHES, SHOP, type Dish } from '../core/shopConfig';
import { FlickMatcher, firstStroke, MOD } from '../core/flick';

/** 調整用の数値（すべて仮の値。実機で触って決める） */
export const TRIAL = {
  /** 【営業の長さ】秒 */
  seconds: 60,
  /** 【席の数】 */
  seats: 4,
  /** 【次のお客が来るまで】秒 */
  refill: 0.7,
  /** 【開店時にお客が来る間隔】秒 */
  opening: 0.5,
  /** 【お客の待ち時間】秒 */
  wait: { easy: 26, normal: 18 },
  /** 【コンボが切れずに済むミスの数】 */
  missAllowance: { easy: 3, normal: 2 },
};

export type TrialMode = 'easy' | 'normal';
export interface TrialGuest { id: number; dish: Dish; look: number; wait: number; maxWait: number }
export type TrialEvent =
  | { type: 'key'; count: number }
  | { type: 'miss'; key: string; broke: boolean }
  | { type: 'serve'; seat: number; gain: number; combo: number }
  | { type: 'arrive' | 'leave'; seat: number }
  | { type: 'end' };

export class Trial {
  timeLeft = TRIAL.seconds;
  score = 0;
  combo = 0;
  readonly stats = { served: 0, left: 0, kana: 0, keys: 0, misses: 0, maxCombo: 0 };
  /** まちがえたとき、次に打てばよかった文字（結果の助言に使う） */
  readonly trouble = new Map<string, number>();
  readonly seats: (TrialGuest | null)[] = Array.from({ length: TRIAL.seats }, () => null);
  readonly input: CandidateInput<number, FlickMatcher>;
  private readonly timers = this.seats.map((_, i) => i * TRIAL.opening);
  private nextId = 1;
  private mistakes = 0;
  private recent: string[] = [];
  private events: TrialEvent[] = [];

  constructor(private readonly rng: Rng, readonly mode: TrialMode) {
    this.input = new CandidateInput(
      () => this.seats.flatMap((g, i) => (g ? [{ id: String(g.id), kana: g.dish.kana, data: i }] : [])),
      (kana) => new FlickMatcher(kana, mode === 'easy'),
    );
  }

  get ended() {
    return this.timeLeft <= 0;
  }

  get multiplier() {
    return Math.min(SHOP.comboMaxMult, 1 + Math.floor(this.combo / SHOP.comboStep) * SHOP.comboBonus);
  }

  drain() {
    const e = this.events;
    this.events = [];
    return e;
  }

  update(dt: number) {
    if (this.ended) return;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.ended) {
      this.input.reset();
      this.events.push({ type: 'end' });
      return;
    }
    this.seats.forEach((g, i) => {
      if (!g) {
        this.timers[i] -= dt;
        if (this.timers[i] <= 0) this.arrive(i);
        return;
      }
      g.wait -= dt;
      if (g.wait > 0) return;
      this.empty(i);
      this.combo = 0;
      this.stats.left++;
      this.events.push({ type: 'leave', seat: i });
    });
    this.input.prune(new Set(this.seats.flatMap((g) => (g ? [String(g.id)] : []))));
  }

  key(key: string) {
    if (this.ended) return;
    // 打ち終えた直後に、くせで押した「小゛゜」はミスにしない
    if (key === MOD && !this.input.typed) return;
    const hint = this.expected();
    const r = this.input.key(key);
    if (r.kind === 'miss') {
      this.stats.misses++;
      if (hint) this.trouble.set(hint, (this.trouble.get(hint) ?? 0) + 1);
      const broke = this.combo > 0 && ++this.mistakes > TRIAL.missAllowance[this.mode];
      if (broke) { this.combo = 0; this.mistakes = 0; }
      this.events.push({ type: 'miss', key, broke });
      return;
    }
    this.stats.keys++;
    this.events.push({ type: 'key', count: r.count });
    if (!r.done.length) return;
    const seat = r.done.map((t) => t.data).sort((a, b) => this.seats[a]!.wait - this.seats[b]!.wait)[0];
    const { dish } = this.seats[seat]!;
    this.combo++;
    this.mistakes = 0;
    const gain = Math.round(dish.price * this.multiplier);
    this.score += gain;
    this.stats.served++;
    this.stats.kana += dish.kana.length;
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
    this.empty(seat);
    this.events.push({ type: 'serve', seat, gain, combo: this.combo });
  }

  /** 候補が1つに絞れているとき、次に打つかな */
  private expected() {
    const a = this.input.active;
    return a.length === 1 ? a[0].target.kana[a[0].matcher.kanaPos] : null;
  }

  private empty(seat: number) {
    this.seats[seat] = null;
    this.timers[seat] = TRIAL.refill;
  }

  private arrive(seat: number) {
    const taken = new Set(this.seats.flatMap((g) => (g ? [firstStroke(g.dish.kana)] : [])));
    const looks = new Set(this.seats.flatMap((g) => (g ? [g.look] : [])));
    const phase = Math.min(2, Math.floor((1 - this.timeLeft / TRIAL.seconds) * 3));
    // 同時に並ぶ注文は最初のかなが重ならない。直前に出た料理もしばらく出さない
    const pool = DISHES.filter((d) => d.from <= phase && !taken.has(firstStroke(d.kana)) && !this.recent.includes(d.id));
    const pick = <T,>(list: T[]) => list[Math.floor(this.rng.next() * list.length)];
    const dish = pick(pool);
    this.recent = [...this.recent, dish.id].slice(-8);
    const wait = TRIAL.wait[this.mode];
    this.seats[seat] = { id: this.nextId++, dish, look: pick([0, 1, 2, 3, 4, 5, 6].filter((l) => !looks.has(l))), wait, maxWait: wait };
    this.events.push({ type: 'arrive', seat });
  }
}
