import { startingStock } from './startingStock';
import { Crew } from './crew';
import { BANQUET_MULT, BANQUET_PENALTY_MULT, BANQUET_WAIT_MULT, HIDEN_MULT, NORMAL_RULES, type DayRules } from './daily';
import { CandidateInput, type Target } from './candidates';
import { inputStyle } from './inputStyle';
import type { RomajiMatcher } from './romaji';
import { BIG_NEED, ENCHO_COMBO, FEVER_EVERY, KEIKI_EVERY, HEAT_GAP, HEAT_MISS_KEEP, HEAT_STEP, IDLE_MIN, LATE_RATIO, LONG_KANA, YOI_DAY, PLENTY_AT, PREP_SECS, IPPATSU_MISS, SETS, setKey, QUICK_RATIO, REFILL_EAT, emptyBuildStats, isPolicy, pairKey, pairOf, type BuildMods, type BuildStats, type PolicyId } from './build';
import { priceOf, type Factor, type Price } from './dishPrice';
import { Rng } from './rng';
import { entryDistance, TAVERN_SEATS, WALK_SPEED } from './tavernNavigation';
import {
  DAY_LENGTH, DIFFICULTIES, DISHES, INGREDIENT_ORDER, PHASES, SHOP, TRIPS, dishGroup,
  type Difficulty, type Dish, type IngredientId, type Trip, type TripId,
  CALLIN_EVERY_MULT, CALLIN_EVERY_MULT_MANY, CALLIN_OPEN_GUESTS,
} from './shopConfig';

export const LOOK_COUNT = 7;
/** 記録・実績：閉店前の何秒を「最後」とみなすか */
export const LATE_SECONDS = 20;

export interface Guest {
  id: number;
  dish: Dish;
  look: number;
  wait: number;
  maxWait: number;
  state: 'walk' | 'wait' | 'eat';
  /** walk/eat の残り時間 */
  t: number;
  /** 席までの経路長から決まる入店時間。描画も同じ時間を使う。 */
  walkDuration?: number;
  /** 画像演出の配膳待ち。判定と売上は注文成立時、食事時間は受渡し後から。 */
  awaitingDelivery?: boolean;
  /** 素材が足りないと言われた演出の残り時間 */
  lack: number;
  /** おかわり注文：食べ終わったあとに頼むもう1品（見えている） */
  extra?: Dish;
  /** おかわりの2品目を待っている（待たせても怒らずに帰る） */
  refill?: boolean;
  /** 予約の宴会のお客（売上が大きく、怒ると減点も大きい。品切れ札では断れない） */
  banquet?: boolean;
  /** 繁盛記：大盛りの注文（素材2倍・売上アップ）／せっかちなお客（待ち時間が短い） */
  big?: boolean;
  /** 繁盛記：注文のときに約束した大盛りの倍率と、その出どころ（大盛り上等か、営業条件の「大食いの日」か） */
  bigMult?: number;
  bigFrom?: 'policy' | 'road';
  hasty?: boolean;
}

/** お題で増える言葉：品切れ札（しなぎれ）とひでんの */
export type SkillId = 'shinagire' | 'hiden';
export const SKILL_KANA: Record<SkillId, string> = { shinagire: 'しなぎれ', hiden: 'ひでんの' };

export type TargetData = { kind: 'order'; seat: number } | { kind: 'trip'; trip: Trip } | { kind: 'skill'; skill: SkillId };

type Gains = Partial<Record<IngredientId, number>>;

export type ShopEvent =
  | { type: 'key'; ok: boolean; count: number }
  | { type: 'serve'; seat: number; gain: number; combo: number; hiden?: boolean; banquet?: boolean;
      /** 繁盛記：この皿に効いた方針・まとめ出しの何皿目か（0 は打った皿）・酒を付けたか・この皿で初めて成立したかけ合わせ */
      tags?: PolicyId[]; chain?: number; poured?: boolean; pair?: string; pairs?: number; dish?: Dish;
      /** 掛ける前の額・上限の前の倍率・実際に払われた倍率・上限で止まったか・効いた倍率 */
      base?: number; raw?: number; paid?: number; capped?: boolean; factors?: Factor[];
      /** 型：この皿で初めて成立した型／この皿に効いた型の数／一発勝負の結果（true＝ミスなし、false＝ミスあり）／連打の熱の倍率 */
      set?: string; sets?: number; clean?: boolean; heat?: number;
      /** この皿でその日はじめて成立したかけ合わせ・型のすべて（pair・set はその先頭） */
      newPairs?: string[]; newSets?: string[] }
  /** 繁盛記：延長営業で閉店が延びた */
  | { type: 'extend'; secs: number }
  /** 繁盛記：1回の入力でいっしょに出た皿の数と合計 */
  | { type: 'chain'; count: number; total: number; seats: number[] }
  /** 繁盛記：大入りが始まった／終わった */
  | { type: 'fever'; on: boolean; secs: number }
  /** 景気づけ：KEIKI_EVERY 皿目に増えた素材 */
  | { type: 'keiki'; items: { id: IngredientId; n: number }[] }
  /** 繁盛記：とれたての皿が用意できた */
  | { type: 'fresh'; n: number }
  /** 繁盛記：こまめな仕込みで素材が増えた */
  | { type: 'restock'; n: number }
  | { type: 'lack'; seat: number; missing: IngredientId[] }
  | { type: 'tripStart'; trip: Trip }
  | { type: 'tripEnd'; trip: Trip; gains: Gains; overflow: Gains; lucky: boolean; delayed?: boolean }
  /** 届くまで時間がかかる：調達した素材が届いた */
  | { type: 'delivery'; trip: Trip; gains: Gains; overflow: Gains }
  /** 素材が傷んで減った */
  | { type: 'spoil'; ing: IngredientId; n: number }
  /** 品切れ札で注文を断った */
  | { type: 'decline'; seat: number }
  /** ひでんの：次の1皿を売上2倍にする */
  | { type: 'hiden' }
  /** 予約の宴会のお客が来た */
  | { type: 'banquet'; dish: Dish }
  /** ミスで素材をこぼした */
  | { type: 'spill'; ing: IngredientId }
  /** おかわり：食べ終わったお客がもう1品たのんだ */
  | { type: 'refill'; seat: number }
  /** おかわりを待ちきれず、怒らずに帰った */
  | { type: 'leave'; seat: number }
  | { type: 'arrive'; seat: number }
  | { type: 'angry'; seat: number }
  /** ミスでコンボが切れた */
  | { type: 'comboBreak' }
  | { type: 'phase'; index: number }
  | { type: 'end' };

/** 繁盛記の見積もりの条件：まとめ出しの何皿目か／ミスなしで打ったか／まかないで素材が減らないか */
export interface QuoteCtx { chain: number; clean: boolean; saved: boolean }
/** 見積もり：額と倍率の内訳、効く方針、出したあとの連打の熱（熱を持っていなければ undefined） */
export type Quote = Price & { tags: PolicyId[]; heat?: number };

/** 皿を出したイベント */
export type ServeEvent = Extract<ShopEvent, { type: 'serve' }>;

export interface ShopStats {
  served: number;
  /** 残り20秒以内（ちょうどを含む）に出した皿の数 */
  lateServes: number;
  /** 予約の宴会の注文を出した数 */
  banquetServed: number;
  angry: number;
  maxCombo: number;
  correctKeys: number;
  missKeys: number;
  trips: number;
  sales: number;
  tips: number;
  /** 素材切れで止まった秒数：調達に出ていないあいだ、待っているお客がいて、どの注文も素材が足りなかった時間（助言に使う） */
  stuck: number;
}

/** 一日の営業。時間で進み、打った文字で料理を出したり調達に出たりする */
export class Shop {
  clock = 0;
  score = 0;
  combo = 0;
  comboMistakes = 0;
  stock: Record<IngredientId, number>;
  seats: (Guest | null)[] = Array.from({ length: SHOP.seats }, () => null);
  queue: Guest[] = [];
  away: Trip | null = null;
  ended = false;
  stats: ShopStats = { served: 0, lateServes: 0, banquetServed: 0, angry: 0, maxCombo: 0, correctKeys: 0, missKeys: 0, trips: 0, sales: 0, tips: 0, stuck: 0 };
  readonly input: CandidateInput<TargetData>;
  /** 配膳の係。料理を出すと席へ運び、置いてからお客が食べ始める */
  readonly crew = new Crew<Guest>();
  private spawnTimer = 1;
  private entryTimer = 0;
  private nextId = 1;
  private events: ShopEvent[] = [];
  private lastPhase = 0;
  /** 調達に出た時間帯（当たりの判定に使う） */
  private awayPhase = 0;
  /** 前にこぼしてからのミスの数 */
  missSinceSpill = 0;
  /** れんしゅう：営業の時計を止める（お客は増えず、待ち時間も減らない。配膳や食事は進む） */
  holdTime = false;
  /** れんしゅう：調達の言葉を出さない（教えている手順の順番を守るため） */
  noTrips = false;
  /** れんしゅう：この調達の言葉だけを出す（null はすべて） */
  onlyTrip: TripId | null = null;
  /** 品切れ札・ひでんのを使った回数 */
  used: Record<SkillId, number> = { shinagire: 0, hiden: 0 };
  /** ひでんの：次に出す1皿が売上2倍 */
  hidenArmed = false;
  /** 届くまで時間がかかる：まだ届いていない素材 */
  pending: { trip: Trip; gains: Gains; at: number }[] = [];
  /** 素材が傷む：手に入れた時刻ごとのまとまり（古い順） */
  lots: { ing: IngredientId; n: number; at: number }[] = [];
  /** 予約の宴会：まだ来ていない分（来る順） */
  banquetsLeft: { at: number; dish: string }[];
  /** 繁盛記：方針のはたらき（通常営業・ひがわりでは null のまま） */
  build: BuildMods | null;
  buildStats: BuildStats = emptyBuildStats();
  /** とれたての残り皿数／大入りが終わる時刻 */
  freshUntil = 0;
  /** 最後に皿を出した時刻（おもてなしの「間」を数える） */
  lastServeAt = 0;
  /** 一発勝負：今打っている言葉でのミスの数 */
  wordMisses = 0;
  /** 連打の熱：今の熱（倍率は 1 + heat）と、前に打って皿を出した時刻 */
  heat = 0;
  private lastTypedAt = -99;
  get lastTyped() {
    return this.lastTypedAt;
  }
  /** 延長営業で延びた秒数 */
  extra = 0;
  feverUntil = 0;
  /** 方針の抽選に使う乱数（お客の並びの乱数とは分ける） */
  private brng: Rng | null = null;

  constructor(private readonly rng: Rng, readonly difficulty: Difficulty = DIFFICULTIES[1], readonly rules: DayRules = NORMAL_RULES, build: BuildMods | null = null) {
    this.stock = startingStock(this.rng);
    this.build = build;
    if (build) {
      this.brng = new Rng(Math.floor(this.rng.next() * 4294967296));
      for (const id of INGREDIENT_ORDER) this.stock[id] += build.startStock + build.phaseStock;
    }
    if (rules.storageCap !== null) for (const id of INGREDIENT_ORDER) this.stock[id] = Math.min(this.stock[id], rules.storageCap);
    if (rules.spoilAfter !== null) for (const id of INGREDIENT_ORDER) if (this.stock[id] > 0) this.lots.push({ ing: id, n: this.stock[id], at: 0 });
    this.banquetsLeft = [...rules.banquets].sort((a, b) => a.at - b.at);
    if (rules.callIn) for (let i = 0; i < CALLIN_OPEN_GUESTS; i++) this.queue.push(this.makeGuest());
    this.input = new CandidateInput(() => this.targets(), (kana) => inputStyle.matcher(kana, difficulty.id === 'easy') as RomajiMatcher);
  }

  get phaseIndex(): number {
    let t = this.clock;
    for (let i = 0; i < PHASES.length; i++) {
      if (t < PHASES[i].length) return i;
      t -= PHASES[i].length;
    }
    return PHASES.length - 1;
  }

  get timeLeft() {
    return Math.max(0, this.dayLength - this.clock);
  }

  /** 今日の営業時間（延長営業で延びることがある） */
  get dayLength() {
    return DAY_LENGTH + this.extra;
  }

  get multiplier() {
    return Math.min(this.build?.comboCap ?? SHOP.comboMaxMult, 1 + Math.floor(this.combo / SHOP.comboStep) * SHOP.comboBonus);
  }

  /** ミスしてもコンボが続く回数（ひがわりのお題で変わる） */
  get comboMissAllowance() {
    return (this.rules.comboMissAllowance ?? this.difficulty.comboMissAllowance) + (this.build?.missAllowance ?? 0);
  }

  get comboMissesLeft() {
    return Math.max(0, this.comboMissAllowance - this.comboMistakes);
  }

  /** 1種類の素材を置ける数（狭い倉庫の日だけ制限がある） */
  get storageCap() {
    return this.rules.storageCap ?? Infinity;
  }

  /** 時間帯の当たりの調達先（その日でなければ null） */
  luckyTrip(phase = this.phaseIndex): TripId | null {
    return this.rules.luckyTrips?.[phase] ?? null;
  }

  /** 開店前の仕込み：開店時の在庫を、振り分けたとおりにする */
  applyPrep(alloc: Record<IngredientId, number>) {
    for (const id of INGREDIENT_ORDER) this.stock[id] = Math.max(0, Math.min(this.storageCap, Math.floor(alloc[id] ?? 0)));
    if (this.rules.spoilAfter !== null) {
      this.lots = INGREDIENT_ORDER.filter((id) => this.stock[id] > 0).map((id) => ({ ing: id, n: this.stock[id], at: 0 }));
    }
  }

  /** あと何回使えるか（そのお題の日でなければ 0） */
  skillLeft(skill: SkillId) {
    return Math.max(0, this.rules[skill] - this.used[skill]);
  }

  /** 今使える言葉か：品切れ札は断れる注文があるとき、ひでんのはまだ構えていないとき */
  canUseSkill(skill: SkillId) {
    if (this.skillLeft(skill) <= 0) return false;
    return skill === 'shinagire' ? this.declineSeat() !== null : !this.hidenArmed;
  }

  /** 品切れ札で断る注文：作れない注文のうち、一番待たせている客（宴会は断れない） */
  declineSeat(): number | null {
    let best: number | null = null;
    this.seats.forEach((g, i) => {
      if (!g || g.state !== 'wait' || g.banquet || !this.canMake(g.dish).length) return;
      if (best === null || g.wait < this.seats[best]!.wait) best = i;
    });
    return best;
  }

  /** 今打てる候補：注文中の客と、調達の言葉（誰も出かけていないとき）と、お題で増える言葉 */
  targets(): Target<TargetData>[] {
    const out: Target<TargetData>[] = [];
    this.seats.forEach((g, i) => {
      if (g && g.state === 'wait') out.push({ id: `seat:${i}`, kana: g.dish.kana, data: { kind: 'order', seat: i } });
    });
    if (!this.away && !this.noTrips) for (const t of TRIPS) if (!this.onlyTrip || t.id === this.onlyTrip) out.push({ id: `trip:${t.id}`, kana: t.kana, data: { kind: 'trip', trip: t } });
    for (const skill of ['shinagire', 'hiden'] as const) {
      if (this.canUseSkill(skill)) out.push({ id: `skill:${skill}`, kana: SKILL_KANA[skill], data: { kind: 'skill', skill } });
    }
    return out;
  }

  /** 素材が傷む日：その素材の一番古いまとまりが傷むまでの秒数（なければ null） */
  spoilsIn(id: IngredientId): number | null {
    if (this.rules.spoilAfter === null) return null;
    const lot = this.lots.find((l) => l.ing === id && l.n > 0);
    return lot ? Math.max(0, lot.at + this.rules.spoilAfter - this.clock) : null;
  }

  /** 届くまで時間がかかる日：まだ届いていない量と、一番早く届くまでの秒数 */
  pendingFor(id: IngredientId): { n: number; in: number } | null {
    const list = this.pending.filter((p) => (p.gains[id] ?? 0) > 0);
    if (!list.length) return null;
    return { n: list.reduce((a, p) => a + (p.gains[id] ?? 0), 0), in: Math.max(0, Math.min(...list.map((p) => p.at)) - this.clock) };
  }

  /** 素材を増やす（傷む日は、手に入れた時刻を覚える） */
  private addStock(id: IngredientId, n: number) {
    if (n <= 0) return;
    this.stock[id] += n;
    if (this.rules.spoilAfter !== null) this.lots.push({ ing: id, n, at: this.clock });
  }

  /** 素材を使う（傷む日は、古いまとまりから使う） */
  private takeStock(id: IngredientId, n: number) {
    this.stock[id] -= n;
    if (this.rules.spoilAfter === null) return;
    let left = n;
    for (const lot of this.lots) {
      if (lot.ing !== id || left <= 0) continue;
      const k = Math.min(lot.n, left);
      lot.n -= k;
      left -= k;
    }
    this.lots = this.lots.filter((l) => l.n > 0);
  }

  canMake(dish: Dish): IngredientId[] {
    return (Object.keys(dish.need) as IngredientId[]).filter((id) => this.stock[id] < dish.need[id]!);
  }

  drainEvents(): ShopEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ---------- 入力 ----------

  key(ch: string) {
    if (this.ended) return;
    const r = this.input.key(ch);
    if (r.kind === 'miss') {
      this.stats.missKeys++;
      this.wordMisses++;
      if (this.build && this.build.heatCap > 1) this.heat *= HEAT_MISS_KEEP;
      if (this.rules.spillEvery !== null && ++this.missSinceSpill >= this.rules.spillEvery) {
        this.missSinceSpill = 0;
        this.spill();
      }
      if (this.combo > 0 && ++this.comboMistakes > this.comboMissAllowance) {
        this.combo = 0;
        this.comboMistakes = 0;
        this.feverCount = 0;
        this.keikiCount = 0;
        this.keikiLeft = 0;
        this.keikiUsed = {};
        this.streak = 0;
        this.events.push({ type: 'comboBreak' });
      }
      this.events.push({ type: 'key', ok: false, count: 0 });
      return;
    }
    if (r.rest) return;
    this.stats.correctKeys++;
    this.events.push({ type: 'key', ok: true, count: r.count });
    if (r.done.length) {
      this.complete(r.done);
      this.wordMisses = 0;
    }
  }

  backspace() {
    this.input.backspace();
  }

  clearInput() {
    this.input.reset();
    this.wordMisses = 0;
  }

  /** 同じ言葉の候補が複数あれば、待ち時間の残りが少ない客を選ぶ */
  private complete(done: Target<TargetData>[]) {
    const sorted = [...done].sort((a, b) => this.urgency(a.data) - this.urgency(b.data));
    const t = sorted[0].data;
    if (t.kind === 'trip') this.startTrip(t.trip);
    else if (t.kind === 'skill') this.useSkill(t.skill);
    else this.serve(t.seat);
  }

  private useSkill(skill: SkillId) {
    if (!this.canUseSkill(skill)) return;
    this.used[skill]++;
    if (skill === 'hiden') {
      this.hidenArmed = true;
      this.events.push({ type: 'hiden' });
      return;
    }
    // 品切れ札：作れない注文を、怒らせずに断る（コンボも切れない）
    const seat = this.declineSeat()!;
    this.seats[seat] = null;
    this.events.push({ type: 'decline', seat });
  }

  urgency(d: TargetData): number {
    return d.kind === 'order' ? this.seats[d.seat]?.wait ?? Infinity : Infinity;
  }

  /** とれたての残り秒数（さっきのヌシ） */
  get fresh() {
    return Math.max(0, this.freshUntil - this.clock);
  }

  /** 残っている（1個以上ある）素材のうち、一番少ない素材（同じ数なら全部）。おやじの見栄の対象。残っている素材がなければ空 */
  scarcest(): IngredientId[] {
    const left = INGREDIENT_ORDER.filter((id) => this.stock[id] > 0);
    if (!left.length) return [];
    const min = Math.min(...left.map((id) => this.stock[id]));
    return left.filter((id) => this.stock[id] === min);
  }

  /** 今の時間帯が始まった時刻 */
  get phaseStart(): number {
    let t = 0;
    for (let i = 0; i < this.phaseIndex; i++) t += PHASES[i].length;
    return t;
  }

  /** 大入りの最中か */
  get fever() {
    return this.clock < this.feverUntil;
  }

  /** 料理の主素材（札のいちばん左の素材）。まとめ出しはこれが同じ注文をいっしょに出す */
  static mainOf(dish: Dish): IngredientId {
    return Object.keys(dish.need)[0] as IngredientId;
  }

  /** まとめ出しでいっしょに出る席（急ぐ順） */
  chainSeats(seat: number): number[] {
    const b = this.build;
    const g = this.seats[seat];
    if (!b || b.chain <= 0 || !g) return [];
    const main = Shop.mainOf(g.dish);
    return this.seats
      .map((x, i) => ({ x, i }))
      .filter(({ x, i }) => i !== seat && x && x.state === 'wait' && Shop.mainOf(x.dish) === main)
      .sort((p, q) => p.x!.wait - q.x!.wait)
      .slice(0, b.chain)
      .map(({ i }) => i);
  }

  private serve(seat: number) {
    const g = this.seats[seat];
    if (!g || g.state !== 'wait') return;
    const missing = this.canMake(g.dish);
    if (missing.length) {
      g.lack = 1.4;
      this.events.push({ type: 'lack', seat, missing });
      return;
    }
    if (!this.build) { this.serveOne(seat, 0); return; }
    // 繁盛記：先に相手を決め、打った皿 → 急ぐ順のついでの皿と1皿ずつ確定する（その時点の在庫で出せる皿だけ続く）
    const others = this.chainSeats(seat);
    const before = this.score;
    const done = [seat];
    const main = this.serveOne(seat, 0);
    const rest: ServeEvent[] = [];
    let idx = 1;
    for (const o of others) {
      const og = this.seats[o];
      if (!og || og.state !== 'wait' || this.canMake(og.dish).length) continue;
      rest.push(this.serveOne(o, idx++));
      done.push(o);
    }
    // ついでの皿が実際に出たときだけ、打った皿にまとめ出しの判子を付ける。発見は打った皿から順に記録する
    if (done.length > 1) {
      main.tags = ['matome', ...(main.tags ?? [])];
      this.buildStats.fired.matome = (this.buildStats.fired.matome ?? 0) + 1;
    }
    this.recordFinds(main, 0);
    rest.forEach((ev, i) => this.recordFinds(ev, i + 1));
    if (done.length > 1) {
      this.buildStats.maxChain = Math.max(this.buildStats.maxChain, done.length);
      this.buildStats.chainServes += done.length - 1;
      this.events.push({ type: 'chain', count: done.length, total: this.score - before, seats: done });
    }
  }

  /** コンボが c のときの売上の倍率 */
  private comboMultAt(c: number) {
    return Math.min(this.build?.comboCap ?? SHOP.comboMaxMult, 1 + Math.floor(c / SHOP.comboStep) * SHOP.comboBonus);
  }

  /**
   * 繁盛記：その席の注文を今出したらいくらか。店の状態も乱数も変えない（札の予告と会計の両方が使う）。
   * chain はまとめ出しの何皿目か（0 は打った皿）、clean はミスなしで打ったか、saved はまかないで素材が減らないか。
   * 札の予告に使う。出せない席（空き・歩いている・食べている）、調達中、方針がない営業では null
   */
  quote(seat: number, ctx: QuoteCtx): Quote | null {
    return this.away ? null : this.price(seat, ctx);
  }

  /** 会計用の見積もり：調達中かどうかは見ない。出せない席と、方針がない営業では null */
  private price(seat: number, ctx: QuoteCtx): Quote | null {
    const b = this.build;
    const g = this.seats[seat];
    if (!b || !g || g.state !== 'wait') return null;
    const { chain, clean, saved } = ctx;
    const tags: PolicyId[] = [];
    const factors: Factor[] = [];
    const tip = Math.round((g.wait / g.maxWait) * SHOP.tipMax);
    let tipB = tip * b.tipMult;
    let heat: number | undefined;
    const nextCombo = this.combo + 1 + b.comboPlus;
    // まとめ出しのついでの皿：割り引かず、その皿の条件で計算する（打った腕前の倍率は付かない）
    if (chain > 0) tags.push('matome');
    if (g.refill && b.refillMult > 1) { tags.push('betsubara'); factors.push({ id: 'betsubara', mult: b.refillMult }); }
    if (this.comboMultAt(nextCombo) > SHOP.comboMaxMult) tags.push('ryoshusho');
    if (this.fresh > 0 && b.freshMult > 1) { tags.push('nushi'); factors.push({ id: 'nushi', mult: b.freshMult }); }
    // おやじの見栄：素材を使う前の「一番少ない素材」で決める
    if (b.lowMult > 1 && this.scarcest().some((id) => g.dish.need[id])) { tags.push('mie'); factors.push({ id: 'mie', mult: b.lowMult }); }
    if (b.quickMult > 1 && g.wait / g.maxWait >= QUICK_RATIO) { tags.push('sekkachi'); factors.push({ id: 'sekkachi', mult: b.quickMult }); }
    if (b.yoyakuMult > 1) { tags.push('yoyaku'); factors.push({ id: 'yoyaku', mult: b.yoyakuMult }); }
    // 延長営業：閉店時刻を過ぎた延長のあいだ
    if (b.extendMult > 1 && this.extra > 0 && this.clock >= DAY_LENGTH) { tags.push('encho'); factors.push({ id: 'encho', mult: b.extendMult }); }
    if (b.aleMult > 1 && !g.dish.need.ale && this.stock.ale > 0) { tags.push('mouippai'); factors.push({ id: 'mouippai', mult: b.aleMult }); }
    // 呼び込み上手：8席が埋まっているあいだ
    if (b.fullMult > 1 && this.seats.every((x) => x)) { tags.push('yobikomi'); factors.push({ id: 'yobikomi', mult: b.fullMult }); }
    // 看板娘の愛想：待ち時間が半分を切ったお客
    if (b.lateMult > 1 && g.wait / g.maxWait < LATE_RATIO) { tags.push('aiso'); factors.push({ id: 'aiso', mult: b.lateMult }); }
    if (g.big && g.bigMult) {
      if (g.bigFrom === 'policy') { tags.push('oomori'); factors.push({ id: 'oomori', mult: g.bigMult }); }
      else factors.push({ id: 'big', mult: g.bigMult });
    }
    // おもてなし：前の皿から間をあけて打った皿（まとめ出しのついでの皿には付かない）
    if (b.idleMult > 1 && chain === 0 && this.clock - this.lastServeAt >= IDLE_MIN) { tags.push('omotenashi'); factors.push({ id: 'omotenashi', mult: b.idleMult }); }
    if (saved) { tags.push('makanai'); if (b.saveMult > 1) factors.push({ id: 'makanai', mult: b.saveMult }); }
    // 大漁旗：主素材がたっぷりある皿（素材を使う前の数）
    if (b.plentyMult > 1 && this.stock[Shop.mainOf(g.dish)] >= PLENTY_AT) { tags.push('tairyo'); factors.push({ id: 'tairyo', mult: b.plentyMult }); }
    if (b.morningMult > 1 && this.phaseIndex === 0) { tags.push('asaichi'); factors.push({ id: 'asaichi', mult: b.morningMult }); }
    // こまめな仕込み：時間帯のはじめの仕込みたて
    if (b.prepMult > 1 && this.clock - this.phaseStart < PREP_SECS) { tags.push('shikomi'); factors.push({ id: 'shikomi', mult: b.prepMult }); }
    if (this.fever && b.feverMult > 1) { tags.push('ooiri'); factors.push({ id: 'ooiri', mult: b.feverMult }); }
    // 景気づけ：増えた素材を使う皿（次の KEIKI_EVERY 皿のあいだ）
    if (b.keikiMult > 1 && this.keikiLeft > 0 && this.keikiIds.some((id) => g.dish.need[id])) { tags.push('keiki'); factors.push({ id: 'keiki', mult: b.keikiMult }); }
    // 手間ひま：料理そのものの素材の種類（大盛りで個数が増えても種類は同じ）
    const kinds = Object.keys(g.dish.need).length;
    if (b.tema3Mult > 1 && kinds >= 3) { tags.push('tema'); factors.push({ id: 'tema', mult: b.tema3Mult }); }
    else if (b.tema2Mult > 1 && kinds === 2) { tags.push('tema'); factors.push({ id: 'tema', mult: b.tema2Mult }); }
    if (b.boldMult > 1) { tags.push('tsuyoki'); factors.push({ id: 'tsuyoki', mult: b.boldMult }); }
    // 宵っ張り：夜（延長のあいだも夜）。朝と昼は引き換えの倍率だけ（判子なし）
    if (b.nightMult > 1) {
      if (this.phaseIndex === 2) { tags.push('yoippari'); factors.push({ id: 'yoippari', mult: b.nightMult }); }
      else factors.push({ id: 'yoippari', mult: YOI_DAY });
    }
    // 一発勝負・連打の熱：打った皿だけ（まとめ出しのついでの皿には付かない）
    if (chain === 0 && b.ippatsuMult > 1) {
      if (clean) tags.push('ippatsu');
      factors.push({ id: 'ippatsu', mult: clean ? b.ippatsuMult : IPPATSU_MISS });
    }
    if (chain === 0 && b.heatCap > 1) {
      heat = this.clock - this.lastTypedAt <= HEAT_GAP ? Math.min(b.heatCap - 1, this.heat + HEAT_STEP) : 0;
      if (heat > 0) { tags.push('netsu'); factors.push({ id: 'netsu', mult: 1 + heat }); }
    }
    // 早口自慢：長い読みの料理を打って出した皿だけ（仮名の数で数える）
    if (chain === 0 && b.longMult > 1 && g.dish.kana.length >= LONG_KANA) { tags.push('hayakuchi'); factors.push({ id: 'hayakuchi', mult: b.longMult }); }
    factors.push({ id: 'combo', mult: this.comboMultAt(nextCombo) });
    if (this.hidenArmed) factors.push({ id: 'hiden', mult: HIDEN_MULT });
    if (g.banquet) factors.push({ id: 'banquet', mult: BANQUET_MULT });
    return { ...priceOf(g.dish.price + tipB, factors), tags, heat };
  }

  /** 1皿を出して、積んだ serve イベントを返す。chain はまとめ出しの何皿目か（0 は打った皿）。発見の記録は serve() が行う */
  private serveOne(seat: number, chain: number): ServeEvent {
    const g = this.seats[seat]!;
    const b = this.build;
    const saved = !!b && b.saveChance > 0 && this.brng!.next() < b.saveChance;
    // 繁盛記：素材を使う前・コンボが進む前の状態で見積もり、その額で確定する
    const q = b ? this.price(seat, { chain, clean: this.wordMisses === 0, saved }) : null;
    if (!saved) for (const [id, n] of Object.entries(g.dish.need)) { this.takeStock(id as IngredientId, n!); this.countUse(id as IngredientId, n!); }
    this.combo += 1 + (b?.comboPlus ?? 0);
    this.comboMistakes = 0;
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
    const tip = Math.round((g.wait / g.maxWait) * SHOP.tipMax);
    const hiden = this.hidenArmed;
    this.hidenArmed = false;
    const special = (hiden ? HIDEN_MULT : 1) * (g.banquet ? BANQUET_MULT : 1);
    let gain: number;
    let poured = false;
    let clean: boolean | undefined;
    let heatNow: number | undefined;
    let tags: PolicyId[] = [];
    if (!b || !q) gain = Math.round((g.dish.price + tip) * this.multiplier * special);
    else {
      tags = [...q.tags];
      gain = q.gain;
      if (tags.includes('mouippai')) { this.takeStock('ale', 1); this.countUse('ale', 1); poured = true; }
      if (tags.includes('betsubara')) this.buildStats.refills++;
      if (chain === 0 && b.ippatsuMult > 1) clean = this.wordMisses === 0;
      if (q.heat !== undefined) {
        this.heat = q.heat;
        this.lastTypedAt = this.clock;
        heatNow = 1 + q.heat;
        this.buildStats.maxHeat = Math.max(this.buildStats.maxHeat, heatNow);
      }
      // 振り返り用：方針がなかった場合との差を、効いた方針に分ける
      // 方針がなかった場合の額：同じ元の額（営業条件のチップを含む）に、方針でない倍率（営業条件の大盛り・ふつうの上限までのコンボ・秘伝・宴会）だけを掛け、同じ上限で止める
      const plainFactors = q.factors.filter((f) => !isPolicy(f.id)).map((f) => (f.id === 'combo' ? { ...f, mult: Math.min(f.mult, SHOP.comboMaxMult) } : f));
      const plain = priceOf(q.base, plainFactors).gain;
      const st = this.buildStats;
      const whole: PolicyId | null = chain > 0 ? 'matome' : g.refill && b.refillMult > 1 ? 'betsubara' : null;
      if (whole) st.yen[whole] = (st.yen[whole] ?? 0) + Math.min(plain, gain);
      const extra = Math.max(0, gain - plain);
      for (const t of tags) st.fired[t] = (st.fired[t] ?? 0) + 1;
      for (const f of q.factors) if (f.mult > 1 && isPolicy(f.id)) st.boosted[f.id] = (st.boosted[f.id] ?? 0) + 1;
      // 増えた分は、効いた倍率（1より大きいもの）の対数の比で配る。領収書は、コンボの上限を広げた分だけ
      const weight: Partial<Record<PolicyId, number>> = {};
      for (const f of q.factors) if (f.mult > 1 && isPolicy(f.id)) weight[f.id] = (weight[f.id] ?? 0) + Math.log(f.mult);
      const comboMult = q.factors.find((f) => f.id === 'combo')?.mult ?? 1;
      if (tags.includes('ryoshusho') && comboMult > SHOP.comboMaxMult) weight.ryoshusho = Math.log(comboMult / SHOP.comboMaxMult);
      const total = Object.values(weight).reduce((a, w) => a + (w ?? 0), 0);
      if (total > 0) for (const [id, w] of Object.entries(weight) as [PolicyId, number][]) st.yen[id] = (st.yen[id] ?? 0) + (extra * w) / total;
      st.bestServe = Math.max(st.bestServe, gain);
      st.bestPaid = Math.max(st.bestPaid, q.paid);
      this.countSeen(g.dish, chain);
    }
    this.score += gain;
    this.stats.served++;
    if (this.timeLeft <= LATE_SECONDS) this.stats.lateServes++;
    if (g.banquet) this.stats.banquetServed++;
    this.stats.sales += g.dish.price;
    this.stats.tips += tip;
    const dish = g.dish;
    g.state = 'eat';
    // おかわりするお客は、1品目を早く食べ終える（席をふさいで店の回りを止めない）
    g.t = b && g.extra ? REFILL_EAT : SHOP.eatTime;
    this.lastServeAt = this.clock;
    this.crew.assign(seat, g, this.away?.who);
    let ev: ServeEvent;
    if (!b || !q) this.events.push(ev = { type: 'serve', seat, gain, combo: this.combo, hiden, banquet: !!g.banquet });
    else {
      this.events.push(ev = { type: 'serve', seat, gain, combo: this.combo, hiden, banquet: !!g.banquet, tags, chain, poured, dish, clean, heat: heatNow, base: q.base, raw: q.raw, paid: q.paid, capped: q.capped, factors: q.factors });
      // 大入り袋：コンボを切らさずに FEVER_EVERY 皿出したら大入り（最中に届いたら延ばす）
      if (b.feverSecs > 0 && ++this.feverCount >= FEVER_EVERY) {
        this.feverCount = 0;
        this.feverUntil = this.clock + b.feverSecs;
        this.feverOn = true;
        this.buildStats.fevers++;
        this.events.push({ type: 'fever', on: true, secs: b.feverSecs });
      }
      if (this.keikiLeft > 0) this.keikiLeft--;
      // 景気づけ：コンボを切らさずに KEIKI_EVERY 皿出したら、よく使った素材が増える（大入りとは別に数える）
      if (b.keikiGain > 0 && ++this.keikiCount >= KEIKI_EVERY) {
        this.keikiCount = 0;
        this.keikiBoost(b.keikiGain, tags);
        this.keikiUsed = {};
      }
    }
    return ev;
  }

  /**
   * かけ合わせ・型：名前付きの組が同じ皿に効いたら「発見」として記録する（売上は変えない）。
   * 「効いた」は、その皿にタグ（倍率・効果）が付いたこと。持っているだけでは数えない。型は打った皿だけ。
   */
  private recordFinds(ev: ServeEvent, chain: number) {
    const b = this.build;
    const tags = ev.tags ?? [];
    if (!b) return;
    const found: string[] = [];
    const hit = (x: PolicyId, y: PolicyId) => { if (pairOf(pairKey(x, y)) && !found.includes(pairKey(x, y))) found.push(pairKey(x, y)); };
    for (let i = 0; i < tags.length; i++) {
      for (let j = i + 1; j < tags.length; j++) hit(tags[i], tags[j]);
    }
    const on = (id: PolicyId) => tags.includes(id);
    const setsHit = chain === 0 ? SETS.filter((x) => x.ids.every(on)) : [];
    const st = this.buildStats;
    ev.pairs = found.length;
    ev.sets = setsHit.length;
    st.maxStack = Math.max(st.maxStack, found.length);
    for (const key of found) if (!st.pairs.includes(key)) { st.pairs.push(key); ev.pair ??= key; (ev.newPairs ??= []).push(key); }
    for (const x of setsHit) if (!st.sets.includes(setKey(x))) { st.sets.push(setKey(x)); ev.set ??= setKey(x); (ev.newSets ??= []).push(setKey(x)); }
  }
  /** 景気づけ：この KEIKI_EVERY 皿で実際に倉庫から減らした素材の数 */
  private keikiUsed: Partial<Record<IngredientId, number>> = {};
  /** 景気づけで増えた素材と、その倍率が付く残りの皿の数（コンボが切れたら 0） */
  keikiIds: IngredientId[] = [];
  keikiLeft = 0;
  private countUse(id: IngredientId, n: number) {
    if (this.build && this.build.keikiGain > 0) this.keikiUsed[id] = (this.keikiUsed[id] ?? 0) + n;
  }
  /** 景気づけ：よく使った素材2種類（同じ数なら素材の並び順）を増やし、その皿に判子を付ける */
  private keikiBoost(gain: number, tags: PolicyId[]) {
    const top = INGREDIENT_ORDER.filter((id) => (this.keikiUsed[id] ?? 0) > 0)
      .sort((a, b) => (this.keikiUsed[b] ?? 0) - (this.keikiUsed[a] ?? 0) || INGREDIENT_ORDER.indexOf(a) - INGREDIENT_ORDER.indexOf(b))
      .slice(0, 2);
    if (!top.length) return;
    for (const id of top) this.addStock(id, gain);
    // 増えた素材を使う皿は、次の KEIKI_EVERY 皿のあいだ倍率が付く
    this.keikiIds = top;
    this.keikiLeft = KEIKI_EVERY;
    if (!tags.includes('keiki')) tags.push('keiki');
    const st = this.buildStats;
    st.fired.keiki = (st.fired.keiki ?? 0) + 1;
    st.keiki += gain * top.length;
    st.keikiBoosts++;
    this.events.push({ type: 'keiki', items: top.map((id) => ({ id, n: gain })) });
  }
  /** コンボを切らさずに出した皿の数（方針の有無にかかわらず。10皿で seen.tens を数える） */
  private streak = 0;
  /** 出した皿を数える（次の日の選ぶ画面の見込み） */
  private countSeen(dish: Dish, chain: number) {
    const v = this.buildStats.seen;
    v.served++;
    // 早口自慢は打った皿だけに効くので、長い読みの皿も打った皿だけ数える
    if (chain === 0 && dish.kana.length >= LONG_KANA) v.long++;
    const kinds = Object.keys(dish.need).length;
    if (kinds === 2) v.kinds2++;
    else if (kinds >= 3) v.kinds3++;
    if (this.phaseIndex === 0) v.morning++;
    else if (this.phaseIndex === 2) v.night++;
    this.streak++;
    if (this.streak % KEIKI_EVERY === 0) v.fives++;
    if (this.streak >= FEVER_EVERY) { this.streak = 0; v.tens++; }
  }
  private feverOn = false;
  /** 大入り袋：コンボを切らさずに出した皿の数（コンボが切れたら 0） */
  feverCount = 0;
  /** 景気づけ：コンボを切らさずに出した皿の数（KEIKI_EVERY で素材が増える。コンボが切れたら 0） */
  keikiCount = 0;

  /** ミスで素材をこぼす：打っている料理の素材から。打っていなければ一番多い素材から */
  private spill() {
    const dishes = this.input.active
      .map((l) => l.target.data)
      .filter((d): d is { kind: 'order'; seat: number } => d.kind === 'order')
      .map((d) => this.seats[d.seat]?.dish)
      .filter((d): d is Dish => !!d);
    const fromDish = dishes.flatMap((d) => Object.keys(d.need) as IngredientId[]).find((id) => this.stock[id] > 0);
    const most = [...INGREDIENT_ORDER].sort((a, b) => this.stock[b] - this.stock[a])[0];
    const ing = fromDish ?? (this.stock[most] > 0 ? most : null);
    if (!ing) return;
    this.takeStock(ing, 1);
    this.events.push({ type: 'spill', ing });
  }

  /** 調達の札を押して出発する（スマホ版。言葉を打つのと同じ条件で受け付ける） */
  departByTap(id: TripId): boolean {
    const t = this.targets().find((x) => x.data.kind === 'trip' && x.data.trip.id === id);
    if (!t || t.data.kind !== 'trip' || this.ended) return false;
    this.startTrip(t.data.trip);
    return true;
  }

  private startTrip(trip: Trip) {
    if (this.away) return;
    this.away = trip;
    this.awayPhase = this.phaseIndex;
    this.crew.leave(trip.who);
    this.stats.trips++;
    this.input.reset();
    this.events.push({ type: 'tripStart', trip });
  }

  /** 途中帰還は獲得済みのみ。時間満了時は最低量を保証する。 */
  returnFromTrip(gains: Partial<Record<IngredientId, number>>, earlyReturn = false) {
    const trip = this.away;
    if (!trip) return;
    const amounts: Gains = {};
    // 時間帯の当たり：出かけた時間帯の当たりなら多く、それ以外は少なく持ち帰る
    const lucky = this.luckyTrip(this.awayPhase) === trip.id;
    // 朝市：朝に出かけた調達は多く、昼と夜は少なく持ち帰る
    const market = this.build ? (this.awayPhase === 0 ? this.build.morningTrip : this.build.laterTrip) : 1;
    const mult = (this.rules.luckyTrips ? (lucky ? this.rules.luckyMult : this.rules.unluckyMult) : 1) * (this.build?.tripMult ?? 1) * market;
    for (const id of trip.gives) {
      const got = Math.max(earlyReturn ? 0 : trip.minimum[id] ?? 0, Math.floor(gains[id] ?? 0));
      amounts[id] = mult === 1 ? got : Math.max(earlyReturn ? 0 : 1, Math.round(got * mult));
    }
    this.away = null;
    // 届くまで時間がかかる日は、あとで届く
    if (this.rules.deliveryDelay > 0) {
      this.pending.push({ trip, gains: amounts, at: this.clock + this.rules.deliveryDelay });
      this.events.push({ type: 'tripEnd', trip, gains: amounts, overflow: {}, lucky, delayed: true });
      return;
    }
    const { final, overflow } = this.receive(trip, amounts);
    this.events.push({ type: 'tripEnd', trip, gains: final, overflow, lucky });
    // さっきのヌシ：何か持ち帰ったら、次の数皿が「とれたて」
    if (this.build && this.build.freshSecs > 0 && Object.values(final).some((n) => (n ?? 0) > 0)) {
      this.freshUntil = this.clock + this.build.freshSecs;
      this.events.push({ type: 'fresh', n: this.build.freshSecs });
    }
  }

  /** 素材を倉庫に入れる。狭い倉庫の日は、置ききれない分は持ち帰れない */
  private receive(trip: Trip, amounts: Gains) {
    const final: Gains = {};
    const overflow: Gains = {};
    for (const id of trip.gives) {
      let n = amounts[id] ?? 0;
      const room = Math.max(0, this.storageCap - this.stock[id]);
      if (n > room) {
        overflow[id] = n - room;
        n = room;
      }
      this.addStock(id, n);
      final[id] = n;
    }
    return { final, overflow };
  }

  // ---------- 時間 ----------

  update(dt: number) {
    if (this.ended) return;
    // れんしゅう：時計を止めたまま、配膳・食事・調達の帰りだけを進める
    if (this.holdTime) {
      this.seats.forEach((g, i) => {
        if (!g) return;
        g.lack = Math.max(0, g.lack - dt);
        if (g.state === 'walk') { g.t -= dt; if (g.t <= 0) g.state = 'wait'; }
        else if (g.state === 'eat' && !g.awaitingDelivery && (g.t -= dt) <= 0) this.seats[i] = null;
      });
      this.crew.update(dt, this.seats.filter((g) => g !== null).length, this.away?.who);
      if (this.input.active.length) this.input.prune(new Set(this.targets().map((t) => t.id)));
      return;
    }
    this.clock += dt;
    const ph = this.phaseIndex;
    if (ph !== this.lastPhase) {
      this.lastPhase = ph;
      this.events.push({ type: 'phase', index: ph });
      // こまめな仕込み：時間帯が変わるたびに素材が増える
      if (this.build && this.build.phaseStock > 0) {
        for (const id of INGREDIENT_ORDER) this.addStock(id, this.build.phaseStock);
        this.buildStats.prep += this.build.phaseStock * INGREDIENT_ORDER.length;
        this.events.push({ type: 'restock', n: this.build.phaseStock });
      }
    }
    if (this.feverOn && !this.fever) {
      this.feverOn = false;
      this.events.push({ type: 'fever', on: false, secs: 0 });
    }
    // 延長営業：閉店の時点で勢いがあれば、1日1回だけ営業を延ばす
    if (this.clock >= this.dayLength && this.build && this.build.extendSecs > 0 && this.extra === 0 && this.combo >= ENCHO_COMBO) {
      this.extra = this.build.extendSecs;
      this.buildStats.extended = this.extra;
      this.events.push({ type: 'extend', secs: this.extra });
    }
    if (this.clock >= this.dayLength) {
      this.ended = true;
      this.input.reset();
      this.events.push({ type: 'end' });
      return;
    }

    // 届くまで時間がかかる：届く時刻になった素材を入れる
    if (this.pending.length) {
      const due = this.pending.filter((p) => p.at <= this.clock);
      this.pending = this.pending.filter((p) => p.at > this.clock);
      for (const p of due) {
        const { final, overflow } = this.receive(p.trip, p.gains);
        this.events.push({ type: 'delivery', trip: p.trip, gains: final, overflow });
      }
    }
    // 素材が傷む：手に入れてから時間がたったまとまりを捨てる
    if (this.rules.spoilAfter !== null && this.lots.length) {
      const limit = this.clock - this.rules.spoilAfter;
      const lost: Gains = {};
      for (const lot of this.lots) {
        if (lot.at > limit) continue;
        const k = Math.min(lot.n, this.stock[lot.ing]);
        this.stock[lot.ing] -= k;
        lot.n = 0;
        if (k > 0) lost[lot.ing] = (lost[lot.ing] ?? 0) + k;
      }
      this.lots = this.lots.filter((l) => l.n > 0);
      for (const [ing, n] of Object.entries(lost)) this.events.push({ type: 'spoil', ing: ing as IngredientId, n: n! });
    }
    // 予約の宴会：時刻になったら、列の先頭に案内する
    while (this.banquetsLeft.length && this.banquetsLeft[0].at <= this.clock) {
      const b = this.banquetsLeft.shift()!;
      const dish = DISHES.find((d) => d.id === b.dish) ?? DISHES[DISHES.length - 1];
      const maxWait = PHASES[ph].maxWait * this.difficulty.waitMult * BANQUET_WAIT_MULT * (this.build?.waitMult ?? 1);
      this.queue.unshift({ id: this.nextId++, dish, look: this.nextId % LOOK_COUNT, wait: maxWait, maxWait, state: 'walk', t: 0, lack: 0, banquet: true });
      this.events.push({ type: 'banquet', dish });
    }

    // 素材切れで止まった時間（成績には使わない。負けた日の助言だけ）
    if (!this.away) {
      let waiting = false;
      let can = false;
      for (const g of this.seats) {
        if (g?.state !== 'wait') continue;
        waiting = true;
        if (!this.canMake(g.dish).length) { can = true; break; }
      }
      if (waiting && !can) this.stats.stuck += dt;
    }
    // 手すきで呼ぶ：待っている注文が1つもなく（打つものがない）、列も空で、空席があるときだけ、次の客を早く呼ぶ
    const empty = this.rules.callIn && !this.queue.length ? this.seats.filter((g) => !g).length : 0;
    // 駆け込み（スマホ版）：閉店の前だけ、打つものがあっても客を次々に入れる。怒る前に閉店するので、遅い人の減点は増えない
    const rush = this.rules.callIn && this.timeLeft <= (this.difficulty.rushSecs ?? 0);
    const calling = empty > 0 && !this.seats.some((g) => g?.state === 'wait');
    const callMult = (empty >= 2 ? CALLIN_EVERY_MULT_MANY : CALLIN_EVERY_MULT) * (this.phaseIndex === 0 ? this.difficulty.morningCallMult ?? 1 : 1);
    this.spawnTimer -= Math.max(calling ? dt / callMult : dt, rush ? dt / (this.difficulty.rushEvery ?? 1) : 0);
    if (this.spawnTimer <= 0) {
      this.spawnTimer = PHASES[ph].every * this.difficulty.everyMult * (this.build?.everyMult ?? 1) * this.rng.range(0.75, 1.25);
      if (this.queue.length < SHOP.queueMax) this.queue.push(this.makeGuest());
    }
    // 同じ入口へ重ねて出さず、歩幅ぶんの間隔を空けて案内する。
    this.entryTimer = Math.max(0, this.entryTimer - dt);
    if (!this.away && this.entryTimer <= 0) {
      for (let i = 0; i < this.seats.length && this.queue.length; i++) {
        if (this.seats[i]) continue;
        const g = this.queue.shift()!;
        g.state = 'walk';
        g.walkDuration = entryDistance(TAVERN_SEATS[i]) / (WALK_SPEED * (this.build?.walkMult ?? 1));
        g.t = g.walkDuration;
        this.seats[i] = g;
        this.events.push({ type: 'arrive', seat: i });
        this.entryTimer = 0.45 / (this.build?.walkMult ?? 1);
        break;
      }
    }

    this.seats.forEach((g, i) => {
      if (!g) return;
      g.lack = Math.max(0, g.lack - dt);
      if (g.state === 'walk') {
        g.t -= dt;
        if (g.t <= 0) g.state = 'wait';
      } else if (g.state === 'wait') {
        // 調達中は残り二人が機嫌を取るので待ち時間が止まる（お題によっては減り続ける）
        if (this.away && !this.rules.awayWaitRate) return;
        g.wait -= this.away ? dt * this.rules.awayWaitRate : dt;
        if (g.wait <= 0 && g.refill) {
          // おかわりの2品目は、待たせても怒らずに帰る
          this.seats[i] = null;
          this.events.push({ type: 'leave', seat: i });
        } else if (g.wait <= 0) {
          this.seats[i] = null;
          this.stats.angry++;
          if (!this.build?.keepCombo) {
            this.combo = 0;
            this.comboMistakes = 0;
            this.feverCount = 0;
            this.keikiCount = 0;
            this.keikiLeft = 0;
            this.keikiUsed = {};
            this.streak = 0;
          }
          if (!this.build?.noAngryPenalty) this.score = Math.max(0, this.score - SHOP.angryPenalty * (this.build?.angryMult ?? 1) * this.rules.angryPenaltyMult * (g.banquet ? BANQUET_PENALTY_MULT : 1));
          this.events.push({ type: 'angry', seat: i });
        }
      } else if (g.state === 'eat') {
        if (g.awaitingDelivery) return;
        g.t -= dt;
        if (g.t <= 0 && g.extra && !this.ended) {
          // おかわり：食べ終わったら、見せていたもう1品をたのむ
          g.dish = g.extra;
          g.extra = undefined;
          // 2品目は別の注文：大盛りの約束は引き継がない
          g.big = undefined;
          g.bigMult = undefined;
          g.bigFrom = undefined;
          g.refill = true;
          g.state = 'wait';
          g.wait = g.maxWait;
          g.lack = 0;
          this.events.push({ type: 'refill', seat: i });
        } else if (g.t <= 0) this.seats[i] = null;
      }
    });
    this.crew.update(dt, this.seats.filter((g) => g !== null).length, this.away?.who);
    // 打っている途中のときだけ、消えた候補を外す（毎刻み候補を作り直さない）
    if (this.input.active.length) this.input.prune(new Set(this.targets().map((t) => t.id)));
  }

  private makeGuest(): Guest {
    const ph = this.phaseIndex;
    // 今テーブルにある注文・並んでいる客と同じ料理は出さない（全部出ている時だけ重複を許す）
    // おかわりで後から出る2品目も、もう決まった注文として数える
    const taken = new Set([...this.seats, ...this.queue].filter((g): g is Guest => !!g).flatMap((g) => (g.extra ? [g.dish.id, g.extra.id] : [g.dish.id])));
    let dish = this.pickDish(taken);
    let maxWait = PHASES[ph].maxWait * this.difficulty.waitMult * (this.build?.waitMult ?? 1);
    if (ph === 2) maxWait *= this.difficulty.nightWaitMult ?? 1;
    const b = this.build;
    // 繁盛記：大盛り（素材2倍・売上アップ）と、せっかちなお客（待ち時間が短い）。方針用の乱数で決める
    const big = !!b && b.bigChance > 0 && this.brng!.next() < b.bigChance;
    // 大盛りは素材だけ2倍にした写し。値段は書き換えず、会計で倍率として掛ける
    if (big) dish = { ...dish, group: dishGroup(dish), need: Object.fromEntries(Object.entries(dish.need).map(([k, n]) => [k, n! * BIG_NEED])) };
    const hasty = !!b && b.impatient > 0 && this.brng!.next() < b.impatient;
    if (hasty) maxWait *= 0.6;
    const guest: Guest = { id: this.nextId++, dish, look: this.rng.int(0, LOOK_COUNT - 1), wait: maxWait, maxWait, state: 'walk', t: 0, lack: 0 };
    if (big) { guest.big = true; guest.bigMult = b!.bigMult; guest.bigFrom = b!.levels.oomori ? 'policy' : 'road'; }
    if (hasty) guest.hasty = true;
    // おかわり注文の日だけ乱数を使う（通常営業のお客の並びは変えない）
    if (this.rules.refillChance > 0 && this.rng.next() < this.rules.refillChance) guest.extra = this.pickDish(new Set([...taken, dish.id]), dish);
    // 繁盛記：〆は別腹（方針用の乱数で決める）
    if (!guest.extra && this.build && this.build.refillChance > 0 && this.brng!.next() < this.build.refillChance) guest.extra = this.pickDish(new Set([...taken, dish.id]), dish);
    return guest;
  }

  /** also：まだ席にも列にもいないが、同じ時に出る注文（おかわりを決めるときの1品目） */
  private pickDish(taken: Set<string>, also?: Dish): Dish {
    const ph = this.phaseIndex;
    // 繁盛記・のれんの試練：手のかかる料理が、早い時間帯から出る
    const shift = this.build?.dishShift ?? 0;
    const on = (d: Dish) => d.from - shift <= ph;
    // 同時に出ている注文（席と列）と読みの最初の音が重ならない料理から選ぶ（打ち始めの1文字で、どの注文か分かるように）
    // おかわりの2品目（後から注文になる）も含める
    const busy = new Set([...this.seats, ...this.queue].filter((g): g is Guest => !!g).flatMap((g) => (g.extra ? [g.dish, g.extra] : [g.dish])).map((d) => inputStyle.firstSound(d.kana)));
    if (also) busy.add(inputStyle.firstSound(also.kana));
    const open = DISHES.filter((d) => on(d) && !taken.has(d.id));
    const fresh = open.filter((d) => !busy.has(inputStyle.firstSound(d.kana)));
    const menu = fresh.length ? fresh : open.length ? open : DISHES.filter(on);
    // 新しく出る料理と、夜のエールを少し多めに
    // 出やすさはレシピ（仲間）ごとに決め、同じレシピの料理で等分する
    const size = new Map<string, number>();
    for (const d of menu) size.set(dishGroup(d), (size.get(dishGroup(d)) ?? 0) + 1);
    const weights = menu.map((d) => (ph === 2 && dishGroup(d) === 'ale' ? 3 : d.from === ph ? 2 : 1) / size.get(dishGroup(d))!);
    let r = this.rng.next() * weights.reduce((a, b) => a + b, 0);
    let dish = menu[0];
    for (let i = 0; i < menu.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        dish = menu[i];
        break;
      }
    }
    return dish;
  }
}

export { firstMora } from './inputStyle';

export { INGREDIENT_ORDER };
