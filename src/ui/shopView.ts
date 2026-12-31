import { paceState } from '../core/pace';
import { comboFx } from './comboFx';

/** 紙吹雪と最大コンボの色（順に巡らせる） */
export const CONFETTI = ['#ffd25c', '#ff7fb0', '#7fc8ff', '#7ff0d8', '#e07cff', '#fff7ea', '#ffa35c'];
import { C, TRIP_COLOR, type Color } from './palette';
import { Screen, LW } from './screen';
import { FAM, guestSprite, ICON, PORTRAIT, WALKERS } from './sprites';
import { drawChair, drawLights, drawRoomLive, drawTable, pen, roomLayer, shadow } from './room';
import { SKILL_KANA, Shop, type Guest, type ServeEvent, type ShopEvent, type SkillId } from '../core/shop';
import type { Art } from './amber/art';
import { animLength, walkFrame } from './amber/manifest';
import { entryPose, WALK_SPEED } from '../core/tavernNavigation';
import { AMBER, ICON_INDEX, ORDER_CARD, TAVERN_SEATS, dishIcon } from './amber/layout';
import { TAVERN_AISLE, TAVERN_DOOR as DOOR, TAVERN_ENTRY_X } from '../core/tavernNavigation';
import { RomajiMatcher } from '../core/romaji';
import { policyTip, type Hover } from './hover';
import { setOf } from '../core/build';
import { MULT_CAP, PREVIEW_GOLD, PREVIEW_SILVER, type Factor } from '../core/dishPrice';
import { FAMILY_COLOR, FEVER_EVERY, HEAT_GAP, KEIKI_EVERY, MAX_LEVEL, POLICY_SEAL, pairOf, policyOf, type Owned, type PolicyId } from '../core/build';
import {
  DAY_LENGTH, DISHES, FAMILY_NAME, INGREDIENT_NAME, PHASES, SHOP, SOURCE, TRIPS, type Dish, type FamilyId, type IngredientId, type TripId,
} from '../core/shopConfig';

/** 席の位置（斜め上視点：2列×4席）。ty はテーブルの高さ */
export const SEATS = TAVERN_SEATS;
/** 待ち時間がこの割合を切った注文を強調する */
export const URGENT = 0.22;
/** 閉店前の緊張を高める秒数 */
export const FINAL_SECONDS = 10;


interface Exit { look: number; x: number; y: number; start: number; distance: number; path: { x: number; y: number }[] }
interface Fx { anim: string; x: number; y: number; h: number; start: number }
/** 大入り袋・景気づけ：次まで残りの皿を、それぞれの判子の横に出す（目標を目の前に見せる） */
export function tenLeft(owned: Owned[], counts: { fever: number; keiki: number; keikiMult?: number }): { index: number; text: string }[] {
  return owned.flatMap((o, index) =>
    o.id === 'ooiri' ? [{ index, text: `あと${FEVER_EVERY - counts.fever}` }]
      : o.id === 'keiki' ? [{ index, text: `${counts.keikiMult ? `×${counts.keikiMult} ` : ''}あと${KEIKI_EVERY - counts.keiki}` }] : []);
}
/** 【判子1個を押す秒数】皿の上の判子を、1つずつずらして押す */
export const SEAL_STEP = 0.06;
/** 上限で止まった皿の判子「上限」の色 */
export const CAP_COL = '#ff9a5a';
/** 式の帯の置き場所（店の絵の座標。下の段の席 y=190 のテーブルより下、下の素材の欄 y=214 より上） */
export const FORMULA_BAND = { y: 201, h: 11 };
/** 【式の帯の表示秒数】 */
const FORMULA_SECS = 3;
/**
 * 出した皿の演出の段（札の予告と同じ境目）：0＝ふつう、1＝銀（×PREVIEW_SILVER 以上）、2＝金（×PREVIEW_GOLD 以上）、3＝上限で止まった。
 * ついでの皿はいつも 0（光や揺れを重ねない）
 */
/** 自己ベストより先・遅れの色 */
const PACE_AHEAD = '#8ff0b4';
const PACE_BEHIND = '#ff8f86';

export function serveTier(ev: ServeEvent): 0 | 1 | 2 | 3 {
  if ((ev.chain ?? 0) > 0) return 0;
  if (ev.capped) return 3;
  const p = ev.paid ?? 0;
  return p >= PREVIEW_GOLD ? 2 : p >= PREVIEW_SILVER ? 1 : 0;
}
/**
 * 札の予告の目印：今この皿を出したら何倍か。×PREVIEW_SILVER 未満は出さない。
 * 1＝銀（×3〜）、2＝金（×10〜）、3＝上限（×30 で止まる）。数字は小数を切り捨てて出す
 */
export function cardBadge(q: { paid: number; capped: boolean } | null): { tier: 1 | 2 | 3; text: string } | null {
  if (!q || q.paid < PREVIEW_SILVER) return null;
  const tier = q.capped ? 3 : q.paid >= PREVIEW_GOLD ? 2 : 1;
  return { tier, text: `×${Math.floor(q.paid)}` };
}
/** 札の予告の段ごとの色（銀・金・上限） */
const BADGE_COL = { 1: '#dce4ee', 2: '#ffe27a', 3: '#ff9a5a' } as const;
/** 【演出の金額の大きさ】段ごとの、席の上の金額の文字の倍率 */
const TIER_SCALE = [1, 1.3, 1.6, 1.8] as const;
/** 【式を出す倍率】これ以上の皿だけ、掛け算の式を帯に出す */
export const FORMULA_AT = 10;
/** 全部の皿に効く方針（判子の並びでは後ろに回す） */
const EVERY_DISH: PolicyId[] = ['yoyaku', 'tsuyoki'];
/** 判子にするタグを、その皿で効いた倍率の大きい順に並べる（倍率のないタグは1.0、全部の皿に効く方針はいつも後ろ） */
export function sealOrder(ev: ServeEvent): PolicyId[] {
  const mult = (id: PolicyId) => ev.factors?.find((f) => f.id === id)?.mult ?? 1;
  const tags = ev.tags ?? [];
  return tags.map((id, i) => ({ id, i, all: EVERY_DISH.includes(id) ? 1 : 0, m: mult(id) }))
    .sort((a, b) => a.all - b.all || b.m - a.m || a.i - b.i)
    .map((x) => x.id);
}
const FACTOR_LABEL: Record<string, string> = { combo: 'コンボ', hiden: '秘伝', banquet: '宴会', big: '大盛' };
const num = (x: number) => String(Math.round(x * 100) / 100);
/** 掛け算の式（例：天ぷら盛り 230円 → ヌシ×2.2 → 大漁×1.8 → 一発×2 → コンボ×3 = 5,465円） */
export function formulaText(ev: ServeEvent): string {
  const label = (f: Factor) => `${FACTOR_LABEL[f.id] ?? POLICY_SEAL[f.id as PolicyId]}×${num(f.mult)}`;
  const head = `${ev.dish?.text ?? ''} ${Math.round(ev.base ?? 0).toLocaleString()}円`;
  // 上限で止まった皿は、止まる前の倍率も見せる（どこで止まったかが分かるように）
  const tail = ` = ${ev.capped && ev.raw ? `×${num(ev.raw)} → ` : ''}${ev.capped ? `上限×${MULT_CAP} ` : ''}${ev.gain.toLocaleString()}円`;
  const keep = [...(ev.factors ?? [])];
  const build = (cut: boolean) => [head, ...keep.map(label), ...(cut ? ['…'] : [])].join(' → ') + tail;
  // 帯（FORMULA_WIDTH）に入らなければ、効き目の小さい倍率（1に近いもの）から省いて「…」にする。コンボは残す
  let cut = false;
  while (approxWidth(build(cut)) > FORMULA_WIDTH) {
    const drop = keep.filter((f) => f.id !== 'combo').sort((a, b) => Math.abs(Math.log(a.mult)) - Math.abs(Math.log(b.mult)))[0];
    if (!drop) break;
    keep.splice(keep.indexOf(drop), 1);
    cut = true;
  }
  return build(cut);
}
/** 式の帯の幅（論理px）と、いちばん小さい文字の大きさ */
const FORMULA_WIDTH = 396;
const FORMULA_MIN_SIZE = 6.5;
/** 字の幅のおおよそ（全角1字＝文字の大きさ、半角はその半分）。帯に入るかの見積もりに使う */
const approxWidth = (s: string) => [...s].reduce((w, ch) => w + (/[ -~]/.test(ch) ? FORMULA_MIN_SIZE / 2 : FORMULA_MIN_SIZE), 0);
/** 繁盛記の知らせを出す行（目標の帯と同じ上の帯の行。左の方針の判子の列は y=45 から下） */
export const RUN_BANNER_Y = 28;
/** 帯の知らせ */
interface Banner { text: string; t: number; col: Color }
/** 【待てる知らせの数】これを超えたら古いものから捨てる */
export const BANNER_QUEUE = 3;
interface Pop { x: number; y: number; t: number; text: string; col: Color; big?: boolean; slot?: string; count?: number; scale?: number }
interface FxBounds { x: number; y: number; w: number; h: number }
interface Spark { bounds?: FxBounds; x: number; y: number; vx: number; vy: number; t: number; col: Color; /** 打ったときの火花（ヒットストップ中も止めない） */ input?: boolean }

/** 繁盛記：営業中に見せるもの（目標・方針の判子）。RunUI が毎日の開店時に渡す */
export interface RunHud {
  day: number;
  loop: number;
  goal: number;
  owned: Owned[];
  /** 方針が最後に効いた時刻と回数（判子を光らせる） */
  fired: Partial<Record<PolicyId, number>>;
  count: Partial<Record<PolicyId, number>>;
  /** 目標を越えた時刻（まだなら -1） */
  goalAt: number;
}
export function runHud(day: number, loop: number, goal: number, owned: Owned[]): RunHud {
  return { day, loop, goal, owned, fired: {}, count: {}, goalAt: -1 };
}
const CHAIN_COL = FAMILY_COLOR.chain;

/** 営業画面の見た目の状態（演出用。ゲームの計算には影響しない） */
export class ShopView {
  /** 店内の幅（紙吹雪・知らせの位置） */
  protected width = LW;
  /** 家族のひとことを Canvas に描くか（スマホ版は DOM に出す） */
  protected canvasBanner = true;
  /** 掛け声・まとめ出し・かけ合わせの知らせを出す所の中心 */
  protected notes = { x: 105, callout: 123, chain: 145, pair: 92 };

  /** 画像素材（読み込めなかったときは null で、コードで描く絵を使う） */
  art: Art | null = null;
  /** この画面の時計。一時停止中は進まない（update が呼ばれない）ので、アニメーションも止まる */
  time = 0;
  /** おやじが鍋を混ぜ続ける時刻 */
  stirUntil = 0;
  /** 店を出ていく客（演出のみ） */
  exits: Exit[] = [];
  /** 一回再生の演出（きらめきなど） */
  fxs: Fx[] = [];
  protected prevSeats: (Guest | null)[] = [];
  pops: Pop[] = [];
  sparks: Spark[] = [];
  missFlash = 0;
  comboBurst = 0;
  /** はじめての営業の案内（注文を打つ／調達する）。null なら出さない */
  guide: 'order' | 'supply' | null = null;
  comboAnchor = { x: 0, y: 0 };
  comboCount = 0;
  /** コンボの全体演出：画面の一瞬の光・揺れ・紙吹雪・中央の掛け声 */
  protected comboFlash = 0;
  protected flashPeak = 0;
  protected shakeT = 0;
  protected shakeAmp = 0;
  protected confetti: { x: number; y: number; vx: number; vy: number; t: number; life: number; col: string; spin: number }[] = [];
  protected callout: { text: string; t: number; col: string; level: number } | null = null;
  lackTrip: { id: TripId; t: number } | null = null;
  /** ノーミス営業：ミスでコンボが切れた時刻（印が割れる演出） */
  breakAt = -10;
  /** ミスで素材をこぼした時刻 */
  spillAt = -10;
  /** 品切れ札・ひでんのの札の位置（打ったときの火花を出す場所） */
  skillPos: Record<SkillId, { x: number; y: number }> = { shinagire: { x: 40, y: 34 }, hiden: { x: 40, y: 34 } };
  gotTrip: { id: TripId; t: number; gains: Partial<Record<IngredientId, number>>; overflow: Partial<Record<IngredientId, number>>; lucky: boolean } | null = null;
  /** 出かけている／帰ってきた家族のひとこと */
  banner: Banner | null = null;
  /** 繁盛記：出番を待っている帯の知らせ（同じ瞬間に来ても消えずに順に出る） */
  bannerQueue: Banner[] = [];
  /** 帯の知らせを出す。繁盛記では、出している知らせがあれば待たせる。urgent（時間帯・ラストスパート）はすぐ出し、出していたものは次に回す。通常営業は今どおり上書き */
  say(b: Banner, urgent = false) {
    if (!this.run || !this.banner) { this.banner = b; return; }
    // 急ぎの知らせ（時間帯・ラストスパート）は先に出し、出していた知らせは待ち行列の先頭に戻す
    if (urgent) { this.bannerQueue.unshift(this.banner); this.banner = b; if (this.bannerQueue.length > BANNER_QUEUE) this.bannerQueue.pop(); return; }
    this.bannerQueue.push(b);
    if (this.bannerQueue.length > BANNER_QUEUE) this.bannerQueue.shift();
  }
  /** 繁盛記の表示（通常営業・ひがわりでは null） */
  run: RunHud | null = null;
  /** マウスを乗せたときの説明の登録先 */
  hover: Hover | null = null;
  /** 演出の強さ（設定の「えんしゅつ」。ひかえめは光・揺れ・粒を減らす） */
  fxScale = 1;
  /** 通常営業：今の売上と自己ベストの同じ時刻の差（比べないときは null） */
  pace: number | null = null;
  /** 比べている自己ベストの売上（差が小さいうちは色を付けない幅に使う） */
  paceBest = 0;
  /** まとめ出しで皿が飛ぶ線・かけ合わせの知らせ・連鎖の掛け声 */
  protected links: { from: number; to: number; t: number; delay: number }[] = [];
  protected pairNote: { name: string; t: number; set?: boolean } | null = null;
  /** ×10以上の皿の掛け算の式（新しい1件だけ） */
  formula: { text: string; t: number } | null = null;
  protected chainNote: { count: number; total: number; t: number } | null = null;
  /** 目標を越えた瞬間に鳴らす音などを、Game が一度だけ拾う */
  goalHit = false;

  protected pop(slot: string, p: Pop) {
    this.pops = this.pops.filter(old => old.slot !== slot);
    this.pops.push({ ...p, slot });
  }

  handle(ev: ShopEvent, shop: Shop) {
    switch (ev.type) {
      case 'key':
        if (!ev.ok) this.missFlash = 0.25;
        else {
          // 打ったときの火花は「入力の演出」：ヒットストップ中もふだんの速さで動かす
          const from = this.sparks.length;
          for (const l of shop.input.active) this.sparkAt(this.targetPos(l.target.id), shop.input.active.length === 1 ? C.gold : C.cream, 2);
          for (let i = from; i < this.sparks.length; i++) this.sparks[i].input = true;
        }
        break;
      case 'serve': {
        const seat = SEATS[ev.seat];
        // まとめ出しのついでの皿は、光・揺れ・掛け声を重ねない（打った皿の分だけにする）
        const light = (ev.chain ?? 0) > 0;
        if (ev.combo >= 1) {
          const fx = comboFx(ev.combo);
          if (!light) {
            this.flashPeak = fx.flash * this.fxScale;
            this.comboFlash = fx.flash ? 0.18 : 0;
            if (fx.shake) { this.shakeT = 0.3; this.shakeAmp = fx.shake * this.fxScale; }
          }
          for (let i = 0; i < (light ? 0 : Math.round(fx.confetti * this.fxScale)); i++) {
            this.confetti.push({
              x: Math.random() * this.width, y: -10 - Math.random() * 40, vx: (Math.random() - 0.5) * 30, vy: 40 + Math.random() * 50,
              t: 0, life: 1.6 + Math.random() * 0.8, col: CONFETTI[i % CONFETTI.length], spin: Math.random() * 6,
            });
          }
          if (this.confetti.length > 160) this.confetti.splice(0, this.confetti.length - 160);
          if (fx.callout && !light) this.callout = { text: fx.callout, t: 0, col: fx.color, level: fx.level };
          const y = seat.ty - (this.art ? ORDER_CARD.offset : 70);
          this.comboCount = ev.combo;
          this.comboAnchor = { x: seat.x, y: y + 20 };
          this.comboBurst = fx.duration;
          const col = fx.color;
          const bounds = { x: seat.x - 30, y, w: 60, h: 58 };
          this.sparkAt({ x: seat.x, y: y + 28 }, col, Math.ceil(fx.particles / 2), fx.spread, bounds);
          this.sparkAt({ x: seat.x, y: y + 28 }, C.gold3, Math.floor(fx.particles / 2), fx.spread * 0.8, bounds);
          this.pop('combo', { x: seat.x, y, t: 0, text: `${ev.combo} COMBO`, col, count: ev.combo });
        }
        if (ev.hiden || ev.banquet) {
          const label = ev.hiden && ev.banquet ? '秘伝×宴会 4倍！' : ev.hiden ? '秘伝の味 2倍！' : '宴会 2倍！';
          this.pop(`bonus${ev.seat}`, { x: seat.x, y: seat.ty - 40, t: 0, text: label, col: '#ffe27a', big: true });
          this.sparkAt({ x: seat.x, y: seat.ty - 30 }, '#ffe27a', 16, 90);
        }
        this.stirUntil = this.time + 2.4;
        this.fxs.push({ anim: 'きらめき', x: seat.x, y: seat.ty - 8, h: 22, start: this.time });
        if (!this.run) {
          this.pop('income', { x: seat.x, y: seat.ty - 18, t: 0, text: `+${ev.gain}円`, col: C.gold, big: true });
          this.sparkAt({ x: seat.x, y: seat.ty - 20 }, C.gold, 10, 80);
          break;
        }
        // 繁盛記：席ごとに売上を出し、効いた方針の判子を光らせる。ついでの皿は少し遅れて順に弾ける
        const delay = (ev.chain ?? 0) * 0.07;
        const tags = ev.tags ?? [];
        const pairs = ev.pairs ?? 0;
        const tint = pairs > 0 ? '#ffe27a' : tags.length ? FAMILY_COLOR[policyOf(tags[0]).family] : C.gold;
        const tier = serveTier(ev);
        // 大きくした金額は、大きくした分だけ上に出す（すぐ下の判子の行にかからない）
        this.pop(`income${ev.seat}`, { x: seat.x, y: seat.ty - 18 - (TIER_SCALE[tier] - 1) * 14, t: -delay, text: `+${ev.gain.toLocaleString()}円`, col: tier >= 2 ? '#ffe27a' : tint, big: true, scale: TIER_SCALE[tier] });
        if (tier >= 2) {
          // 金・上限の皿：閃光と、金の粒を多めに（「えんしゅつ」の設定に従う）
          this.sparkAt({ x: seat.x, y: seat.ty - 24 }, '#ffe27a', Math.round((tier === 3 ? 34 : 22) * this.fxScale), 130);
          this.shakeT = Math.max(this.shakeT, 0.18);
          this.shakeAmp = Math.max(this.shakeAmp, (tier === 3 ? 1.6 : 1) * this.fxScale);
        }
        // 判子は席の幅（64px）に収まるよう最大3つを、倍率の大きい順に1つずつ押す。上限で止まったら最後を「上限」にする。ついでの皿は金額だけ
        if ((ev.chain ?? 0) === 0) {
          const seals = sealOrder(ev).slice(0, ev.capped ? 2 : 3).map((t) => POLICY_SEAL[t]);
          if (ev.capped) seals.push('上限');
          const scol = (ev.sets ?? 0) > 0 ? '#ffb0e0' : tint;
          // 同じ席の前の皿の判子は消す（判子の数が減っても残らないように）
          this.pops = this.pops.filter((p) => !p.slot?.startsWith(`tags${ev.seat}-`));
          seals.forEach((text, k) => this.pop(`tags${ev.seat}-${k}`, { x: seat.x + (k - (seals.length - 1) / 2) * 19, y: seat.ty - 6, t: -delay - k * SEAL_STEP, text, col: ev.capped && k === seals.length - 1 ? CAP_COL : scol, scale: ev.capped && k === seals.length - 1 ? 1.3 : 1 }));
          if ((ev.paid ?? 0) >= FORMULA_AT) this.formula = { text: formulaText(ev), t: 0 };
        }
        this.sparkAt({ x: seat.x, y: seat.ty - 20 }, tint, Math.round((light ? 5 : 10) * this.fxScale), 80);
        for (const t of tags) {
          this.run.fired[t] = this.time + delay;
          this.run.count[t] = (this.run.count[t] ?? 0) + 1;
        }
        // 型を初めて見つけたら、かけ合わせより大きく知らせる
        if (ev.set) {
          this.pairNote = { name: setOf(ev.set)?.name ?? '', t: 0, set: true };
          this.sparkAt({ x: seat.x, y: seat.ty - 30 }, '#ffb0e0', Math.round(36 * this.fxScale), 140);
        } else if (ev.pair) {
          this.pairNote = { name: pairOf(ev.pair)?.name ?? '', t: 0 };
          this.sparkAt({ x: seat.x, y: seat.ty - 30 }, '#ffe27a', Math.round(24 * this.fxScale), 120);
        }
        break;
      }
      case 'chain': {
        const from = ev.seats[0];
        ev.seats.slice(1).forEach((to, i) => this.links.push({ from, to, t: 0, delay: i * 0.07 }));
        this.chainNote = { count: ev.count, total: ev.total, t: 0 };
        if (ev.count >= 3) { this.shakeT = 0.3; this.shakeAmp = Math.max(this.shakeAmp, (ev.count - 2) * 0.6 * this.fxScale); }
        break;
      }
      case 'fever':
        if (ev.on) {
          this.say({ text: `大入り！ ${ev.secs}秒のあいだ売上アップ`, t: 1.6, col: '#ffe27a' });
          if (this.run) this.run.fired.ooiri = this.time;
          for (let i = 0; i < Math.round(30 * this.fxScale); i++) {
            this.confetti.push({ x: Math.random() * this.width, y: -10 - Math.random() * 40, vx: (Math.random() - 0.5) * 30, vy: 50 + Math.random() * 50, t: 0, life: 1.6 + Math.random() * 0.8, col: i % 2 ? '#ffd25c' : '#fff0a8', spin: Math.random() * 6 });
          }
        }
        break;
      case 'keiki':
        // 景気づけ：5皿目に増えた素材を、帯の知らせで一度だけ見せる（大入りと同時なら、その次に出る）
        this.say({ text: `景気づけ！ ${ev.items.map((x) => `${INGREDIENT_NAME[x.id]}+${x.n}`).join(' ')}${shop.build && shop.build.keikiMult > 1 ? `（次の${KEIKI_EVERY}皿 ×${shop.build.keikiMult}）` : ''}`, t: 1.8, col: '#ffd25c' });
        break;
      case 'extend':
        this.say({ text: `延長営業！ 閉店まで+${ev.secs}秒`, t: 2.2, col: '#ffe27a' });
        this.callout = { text: '延長！', t: 0, col: '#ffe27a', level: 8 };
        if (this.run) this.run.fired.encho = this.time;
        break;
      case 'fresh':
        this.say({ text: `とれたて！ ${ev.n}秒のあいだ売上アップ`, t: 1.8, col: FAMILY_COLOR.trip });
        if (this.run) this.run.fired.nushi = this.time;
        break;
      case 'restock':
        this.say({ text: `仕込みが上がった！ 全部の素材+${ev.n}`, t: 1.8, col: FAMILY_COLOR.stock });
        if (this.run) this.run.fired.shikomi = this.time;
        break;
      case 'lack': {
        const ls = SEATS[ev.seat];
        this.pop('warning', { x: ls.x, y: ls.ty - (this.art ? ORDER_CARD.offset : 70) - 6, t: 0, text: '素材が足りない！', col: '#ff6a5a', big: true });
        this.lackTrip = { id: SOURCE[ev.missing[0]], t: 1.4 };
        break;
      }
      case 'comboBreak':
        this.breakAt = this.time;
        break;
      case 'angry': {
        const as = SEATS[ev.seat];
        this.pop('angry', { x: as.x, y: as.ty - 22, t: 0, text: 'プンプン！', col: '#ff6a5a', big: true });
        break;
      }
      case 'tripStart':
        this.say({ text: `${FAMILY_NAME[ev.trip.who]}「${ev.trip.act}に行ってくる！」`, t: 1.6, col: C.w });
        break;
      case 'tripEnd':
        if (ev.delayed) {
          this.say({ text: `${FAMILY_NAME[ev.trip.who]}「あとで届くよ！」`, t: 1.6, col: C.gold3 });
          break;
        }
        this.say(ev.lucky
          ? { text: `${FAMILY_NAME[ev.trip.who]}「大当たり！たくさん取れたよ」`, t: 1.8, col: C.gold3 }
          : Object.keys(ev.overflow).length
            ? { text: `${FAMILY_NAME[ev.trip.who]}「倉庫に入りきらない…」`, t: 1.8, col: '#ff9a8a' }
            : { text: `${FAMILY_NAME[ev.trip.who]}「ただいま！」`, t: 1.6, col: C.gold3 });
        this.gotTrip = { id: ev.trip.id, t: 1.6, gains: ev.gains, overflow: ev.overflow, lucky: ev.lucky };
        break;
      case 'phase': {
        const lucky = shop.luckyTrip(ev.index);
        const name = lucky ? TRIPS.find((tr) => tr.id === lucky)!.text : '';
        this.say({ text: `― ${PHASES[ev.index].name}の部 ―${lucky ? `　当たりは「${name}」` : ''}`, t: lucky ? 2.2 : 1.6, col: C.gold3 }, true);
        break;
      }
      case 'delivery':
        this.say(Object.keys(ev.overflow).length
          ? { text: `${TRIPS.find((tr) => tr.id === ev.trip.id)!.act}の素材が届いた（倉庫に入りきらない…）`, t: 1.8, col: '#ff9a8a' }
          : { text: `${TRIPS.find((tr) => tr.id === ev.trip.id)!.act}の素材が届いた！`, t: 1.6, col: C.gold3 });
        this.gotTrip = { id: ev.trip.id, t: 1.6, gains: ev.gains, overflow: ev.overflow, lucky: false };
        break;
      case 'spoil':
        this.pop('spoil', { x: this.width / 2, y: 182, t: 0, text: `${INGREDIENT_NAME[ev.ing]}が${ev.n}つ傷んだ…`, col: '#b8d870', big: true });
        break;
      case 'decline': {
        const ds = SEATS[ev.seat];
        this.pop(`refill${ev.seat}`, { x: ds.x, y: ds.ty - 22, t: 0, text: '品切れです、ごめんね', col: C.cream });
        this.sparkAt(this.skillPos.shinagire, C.cream, 6);
        break;
      }
      case 'hiden':
        this.say({ text: '秘伝の味、仕込んだ！ 次の1皿が売上2倍', t: 1.6, col: '#ffe27a' });
        this.sparkAt(this.skillPos.hiden, '#ffe27a', 14, 70);
        break;
      case 'banquet':
        this.say({ text: `予約の宴会のお客が来た！「${ev.dish.text}」`, t: 2.2, col: '#ffe27a' });
        break;
      case 'spill':
        this.pop('spill', { x: this.width / 2, y: 192, t: 0, text: `${INGREDIENT_NAME[ev.ing]}をこぼした！ −1`, col: '#ff8a7a', big: true });
        this.spillAt = this.time;
        break;
      case 'refill': {
        const rs = SEATS[ev.seat];
        this.pop(`refill${ev.seat}`, { x: rs.x, y: rs.ty - 22, t: 0, text: 'おかわり！', col: C.gold3, big: true });
        break;
      }
      case 'leave': {
        const ls = SEATS[ev.seat];
        this.pop(`refill${ev.seat}`, { x: ls.x, y: ls.ty - 22, t: 0, text: 'ごちそうさま', col: C.cream });
        break;
      }
      default:
        break;
    }
  }

  targetPos(id: string): { x: number; y: number } {
    if (id.startsWith('seat:')) {
      const s = SEATS[Number(id.slice(5))];
      return { x: s.x, y: s.ty - 52 };
    }
    if (id.startsWith('skill:')) return this.skillPos[id.slice(6) as SkillId];
    const i = TRIPS.findIndex((t) => `trip:${t.id}` === id);
    return { x: 60 + i * 118, y: 222 };
  }

  protected sparkAt(p: { x: number; y: number }, col: Color, n: number, spread = 30, bounds?: FxBounds) {
    for (let i = 0; i < n; i++) {
      this.sparks.push({ bounds, x: p.x + (Math.random() - 0.5) * 20, y: p.y, vx: (Math.random() - 0.5) * spread, vy: -20 - Math.random() * spread / 2, t: 0, col });
    }
  }

  /** inputDt：打った文字の演出（ミスの光・打ったときの火花）を進める時間。ヒットストップ中は絵を止めても、これはふだんの速さ */
  update(dt: number, shop?: Shop, inputDt = dt) {
    this.time += dt;
    this.missFlash = Math.max(0, this.missFlash - inputDt);
    this.comboBurst = shop && shop.combo < 1 ? 0 : Math.max(0, this.comboBurst - dt);
    this.comboFlash = Math.max(0, this.comboFlash - dt);
    this.shakeT = Math.max(0, this.shakeT - dt);
    for (const c of this.confetti) { c.t += dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vx *= 0.99; }
    this.confetti = this.confetti.filter((c) => c.t < c.life && c.y < 280);
    if (this.callout && (this.callout.t += dt) > 1.1) this.callout = null;
    for (const p of this.pops) p.t += dt;
    this.pops = this.pops.filter((p) => p.t < 1.3);
    for (const l of this.links) l.t += dt;
    this.links = this.links.filter((l) => l.t - l.delay < 0.45);
    if (this.pairNote && (this.pairNote.t += dt) > 2.2) this.pairNote = null;
    if (this.formula && (this.formula.t += dt) > FORMULA_SECS) this.formula = null;
    if (this.chainNote && (this.chainNote.t += dt) > 1.0) this.chainNote = null;
    if (this.sparks.length > 420) this.sparks.splice(0, this.sparks.length - 420);
    // 繁盛記：目標を越えた瞬間
    if (this.run && shop && this.run.goalAt < 0 && shop.score >= this.run.goal) {
      this.run.goalAt = this.time;
      this.goalHit = true;
      this.callout = { text: '目標突破！', t: 0, col: '#ffe27a', level: 8 };
      this.flashPeak = 0.22 * this.fxScale;
      this.comboFlash = 0.18;
      for (let i = 0; i < Math.round(70 * this.fxScale); i++) {
        this.confetti.push({ x: Math.random() * this.width, y: -10 - Math.random() * 60, vx: (Math.random() - 0.5) * 40, vy: 45 + Math.random() * 60, t: 0, life: 1.8 + Math.random(), col: CONFETTI[i % CONFETTI.length], spin: Math.random() * 6 });
      }
    }
    for (const p of this.sparks) { const d = p.input ? inputDt : dt; p.t += d; p.x += p.vx * d; p.y += p.vy * d; p.vy += 140 * d; }
    this.sparks = this.sparks.filter((p) => p.t < 0.7);
    if (this.lackTrip && (this.lackTrip.t -= dt) <= 0) this.lackTrip = null;
    if (this.gotTrip && (this.gotTrip.t -= dt) <= 0) this.gotTrip = null;
    if (this.banner && (this.banner.t -= dt) <= 0) this.banner = this.bannerQueue.shift() ?? null;
    // 席が空いたら、その客が入り口へ歩いて出ていく
    if (shop) {
      shop.seats.forEach((g, i) => {
        const prev = this.prevSeats[i];
        if (prev && (!g || g.id !== prev.id) && prev.state !== 'walk') {
          const s = SEATS[i];
          this.exits.push({ look: prev.look, x: s.x, y: s.ty - 2, start: this.time, distance: 0,
            path: [{ x: s.x + 26, y: s.ty - 2 }, { x: s.x + 26, y: TAVERN_AISLE }, { x: TAVERN_ENTRY_X, y: TAVERN_AISLE }, DOOR] });
        }
      });
      this.prevSeats = [...shop.seats];
    }
    for (const e of this.exits) {
      while (e.path.length > 1 && Math.hypot(e.path[0].x - e.x, e.path[0].y - e.y) <= 1) e.path.shift();
      const to = e.path[0];
      const dx = to.x - e.x;
      const dy = to.y - e.y;
      const d = Math.hypot(dx, dy);
      const sp = Math.min(d, WALK_SPEED * dt);
      if (d > 0) { e.x += (dx / d) * sp; e.y += (dy / d) * sp; }
      e.distance += sp;
    }
    this.exits = this.exits.filter((e) => Math.hypot(DOOR.x - e.x, DOOR.y - e.y) > 1);
    const art = this.art;
    this.fxs = art ? this.fxs.filter((f) => this.time - f.start < animLength(art.anim('fx', f.anim))) : [];
  }

  // ================= 描画 =================

  draw(sc: Screen, shop: Shop, t: number, reduce: boolean) {
    // コンボが高いときだけ、画面を一瞬だけ揺らす（減衰しながら）
    const k = this.shakeT / 0.3;
    const ox = sc.OX, oy = sc.OY;
    if (k > 0) {
      sc.OX = ox + (Math.random() - 0.5) * 2 * this.shakeAmp * k * sc.S;
      sc.OY = oy + (Math.random() - 0.5) * 2 * this.shakeAmp * k * sc.S;
    }
    try {
      this.drawScene(sc, shop, t, reduce);
    } finally {
      sc.OX = ox;
      sc.OY = oy;
    }
  }

  protected drawScene(sc: Screen, shop: Shop, t: number, reduce: boolean) {
    if (this.art) {
      this.drawAmber(sc, shop, this.art);
      this.drawRunFx(sc, shop);
      this.drawOrders(sc, shop);
      this.drawEdges(sc, shop, t);
      this.drawFx(sc, shop);
      this.drawGuide(sc, shop);
      return;
    }
    const ph = shop.phaseIndex;
    const g = sc.g;
    sc.begin();
    g.drawImage(roomLayer(ph, sc), 0, 0);
    sc.toBase();
    drawRoomLive(g, t, reduce);
    this.drawActors(sc, shop, t);
    drawLights(g, ph, sc);
    sc.present();
    this.drawRunFx(sc, shop);
    this.drawOrders(sc, shop);
    this.drawEdges(sc, shop, t);
    this.drawFx(sc, shop);
  }

  /** 上の帯はウィンドウの上端に、調達欄は下端に付ける（縦に長いウィンドウでも画面の端に揃う） */
  /** 縦長の画面の上の余白：天井の梁と、吊りランプ */
  protected drawCeiling(sc: Screen, top: number, bottom: number) {
    const e = sc.ext;
    sc.PR(e.x0, top, e.w, bottom - top, '#2b1a10');
    // 天井板
    for (let y = top + 6; y < bottom - 6; y += 7) sc.PR(e.x0, y, e.w, 0.8, '#3a2414', 0.9);
    for (let x = Math.floor(e.x0 / 60) * 60; x < e.x1; x += 60) sc.PR(x, top, 1, bottom - top, '#22140b', 0.7);
    // 店内の絵につながる太い梁
    sc.PR(e.x0, bottom - 6, e.w, 6, '#5e3b1d');
    sc.PR(e.x0, bottom - 6, e.w, 1, '#a8743f', 0.8);
    sc.PR(e.x0, bottom - 1, e.w, 1, '#1a0f08');
    // 梁から下がる吊りランプ（ゆっくり揺れて、あたたかく光る）
    // 上の帯（26）の下から梁までの見えている範囲に、天井から吊るす
    const visTop = top + 26;
    const room = bottom - 6 - visTop;
    if (room < 14) return;
    for (let x = 60; x < e.x1; x += 120) {
      for (const lx of [x, -x + 480]) {
        if (lx < e.x0 + 10 || lx > e.x1 - 10) continue;
        const sway = Math.sin(this.time * 1.3 + lx * 0.05) * 1.2;
        const ly = visTop + Math.min(room - 10, room * 0.45);
        sc.PR(lx + sway * 0.3, visTop, 0.8, ly - visTop, '#7a5a34');
        sc.radialGlow(lx + sway, ly + 4, 22, '#ffb45a', 0.35 + 0.05 * Math.sin(this.time * 3 + lx));
        sc.PR(lx - 3 + sway, ly, 6, 2, '#8a6232');
        sc.PR(lx - 2 + sway, ly + 2, 4, 5, '#ffd27a');
        sc.PR(lx - 3 + sway, ly + 7, 6, 1.5, '#8a6232');
      }
    }
  }

  /** 縦長の画面の下の余白：木のカウンターに料理や酒が並ぶ */
  protected drawCounter(sc: Screen, top: number, bottom: number) {
    const e = sc.ext;
    sc.PR(e.x0, top, e.w, bottom - top, '#2a1a10');
    sc.PR(e.x0, top, e.w, 2, '#a8743f');
    sc.PR(e.x0, top + 2, e.w, 1, '#5a3a1c');
    for (let y = top + 12; y < bottom; y += 10) sc.PR(e.x0, y, e.w, 0.6, '#3a2414', 0.8);
    // カウンターの上に、できあがった料理や酒が並ぶ（店の絵と調達欄の間の飾り）
    const room = bottom - top;
    if (!this.art || room < 70) return;
    const items = [9, 7, 12, 4, 10, 8, 13, 11];
    let n = 0;
    for (let x = Math.ceil((e.x0 + 20) / 58) * 58; x < e.x1 - 20; x += 58) {
      const icon = items[n++ % items.length];
      sc.PR(x - 8, top + 15, 16, 2, '#120a06', 0.35);
      this.art.drawIcon(sc, 'icons-dishes', icon, x - 8, top + 3, 14, 0.95);
    }
  }

  /**
   * 式の帯：店の絵の座標で、下の段の席（テーブル）より下・下の素材の欄より上に1行。
   * 注文の札は席の上に出るので、画面の形（16:9・4:3）にかかわらず札とは重ならない
   */
  protected drawFormula(sc: Screen) {
    const f = this.formula!;
    const a = Math.min(1, f.t * 8, (FORMULA_SECS - f.t) * 3);
    const size = sc.fitSize(f.text, 8, FORMULA_WIDTH, FORMULA_MIN_SIZE);
    const tw = sc.W(f.text, size) + 12;
    const x = Math.max(4, 240 - tw / 2);
    sc.panel(x, FORMULA_BAND.y, tw, FORMULA_BAND.h, 'rgba(42,27,38,0.92)', '#ffe27a', a);
    sc.T(f.text, x + 6, FORMULA_BAND.y + 1.5, size, '#ffe9b4', 'left', a);
  }

  protected drawEdges(sc: Screen, shop: Shop, t: number) {
    const e = sc.ext;
    // 縦に長いウィンドウでは、店内の絵の上下（暗い部分）を帯の地の色で覆い、画面の枠として見せる
    if (e.y0 < 0) {
      this.drawCeiling(sc, e.y0, 26);
      this.drawCounter(sc, 210, e.y1);
    }
    if (this.run && this.formula) this.drawFormula(sc);
    sc.shifted(0, e.y0, () => {
      this.drawHud(sc, shop);
      this.drawRules(sc, shop);
      if (this.run) this.drawRunHud(sc, shop, this.run);
    });
    sc.shifted(0, e.y1 - 270, () => this.drawSupply(sc, shop, t));
  }

  protected drawActors(sc: Screen, shop: Shop, t: number) {
    const g = sc.g;
    const R = pen(g);
    const away = shop.away?.who as FamilyId | undefined;
    const items: { y: number; d: () => void }[] = [];
    if (away !== 'master') items.push({ y: 104, d: () => g.drawImage(FAM.master[Math.floor(t * 3) % 2], 64, 80 + (Math.floor(t * 2) % 2)) });
    for (const k of ['wife', 'daughter'] as const) {
      if (away === k) continue;
      const s = shop.crew.members[k];
      const img = s.moving ? FAM[k][Math.floor(s.distance / 8) % 2] : FAM[k][0];
      items.push({
        y: s.y,
        d: () => {
          shadow(g, s.x, s.y, 14);
          g.drawImage(img, Math.round(s.x - img.width / 2), Math.round(s.y - img.height + (s.moving ? 0 : Math.floor(t * 2) % 2)));
          if (s.serving && s.jobs[0]?.guest.awaitingDelivery) {
            const px = Math.round(s.x + 3);
            const py = Math.round(s.y - img.height + 11);
            R(px - 1, py + 2, 12, 1, '#7a6a72'); R(px, py, 10, 2, C.w); R(px + 2, py - 2, 6, 2, C.gold2); R(px + 3, py - 3, 3, 1, C.gold3);
          }
        },
      });
    }
    SEATS.forEach((seat, i) => {
      const gst = shop.seats[i];
      items.push({
        y: seat.ty,
        d: () => {
          shadow(g, seat.x, seat.ty + 15, 22);
          drawChair(g, seat.x, seat.ty);
          if (gst && gst.state !== 'walk') {
            const mood = gst.state === 'eat' ? 1 : gst.wait / gst.maxWait;
            const bob = gst.state === 'eat' ? Math.floor(t * 4) % 2 : 0;
            g.drawImage(guestSprite(gst.look, mood), seat.x - 8, seat.ty - 24 + bob);
          }
          const plate = gst && gst.state === 'eat'
            ? (gst.dish.need.fish ? C.blue3 : gst.dish.need.meat ? C.red3 : gst.dish.need.ale ? C.gold : C.green3)
            : null;
          drawTable(g, seat.x, seat.ty, plate);
        },
      });
      // 入り口から席へ歩いてくる客
      if (gst && gst.state === 'walk') {
        const p = 1 - Math.max(0, gst.t) / (gst.walkDuration ?? SHOP.walkTime);
        const { x, y, distance } = entryPose(seat, p);
        items.push({ y, d: () => { shadow(g, x - 1, y, 12); g.drawImage(WALKERS[gst.look % WALKERS.length][Math.floor(distance / 8) % 2], Math.round(x - 7), Math.round(y - 20)); } });
      }
    });
    shop.queue.forEach((q, i) => items.push({ y: 205 - i * 10, d: () => g.drawImage(WALKERS[q.look % WALKERS.length][0], 446 + (i % 2) * 8, 182 - i * 11) }));
    items.sort((a, b) => a.y - b.y).forEach((it) => it.d());
    if (shop.away && !shop.rules.awayWaitRate) {
      // 残った二人が客の機嫌を取っている（音符とハート）
      for (let i = 0; i < 6; i++) {
        const p = (t * 0.7 + i / 6) % 1;
        const sx = 200 + i * 40;
        const sy = 110 + (i % 2) * 60 - p * 18;
        g.save();
        g.globalAlpha = 1 - p;
        if (i % 2) { R(sx, sy, 2, 2, C.pink); R(sx + 3, sy, 2, 2, C.pink); R(sx, sy + 1, 5, 2, C.pink); R(sx + 1, sy + 3, 3, 1, C.pink); R(sx + 2, sy + 4, 1, 1, C.pink); }
        else { R(sx + 3, sy - 4, 1, 6, C.gold3); R(sx + 1, sy + 1, 3, 2, C.gold3); R(sx + 4, sy - 4, 2, 1, C.gold3); }
        g.restore();
      }
    }
  }

  protected drawHud(sc: Screen, shop: Shop) {
    const ph = shop.phaseIndex;
    const e = sc.ext;
    sc.panel(e.x0 + 3, 2, e.w - 6, 24, 'rgba(42,27,38,0.94)', C.wood3);
    let acc = 0;
    const bx = 8;
    const bw = 168;
    PHASES.forEach((p, i) => {
      const w = (p.length / DAY_LENGTH) * bw;
      sc.PR(bx + acc, 19, w - 1, 4, i === 0 ? '#f6d29a' : i === 1 ? '#5fb4ea' : '#6a4a9a', i === ph ? 1 : 0.5);
      sc.T((i === 2 ? '☾ ' : '☀ ') + p.name, bx + acc + w / 2, 4, 10, i === ph ? C.gold3 : C.cream, 'center', i === ph ? 1 : 0.5);
      acc += w;
    });
    sc.PR(bx + Math.min(1, shop.clock / DAY_LENGTH) * bw - 0.5, 16, 1.5, 9, shop.extra > 0 && shop.clock > DAY_LENGTH ? '#ffe27a' : C.w);
    const left = shop.timeLeft;
    // 残り10秒：1秒ごとに時計が大きく弾み、画面の上下の縁が赤く脈打つ
    const last = left <= FINAL_SECONDS && left > 0;
    const beat = last ? 1 - (Math.ceil(left) - left) : 0;
    const size = last ? 12 * (1 + 0.35 * Math.max(0, beat - 0.6) / 0.4) : 12;
    sc.TB(`残り ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`, 184, 6 - (size - 12) / 2, size, left < 20 ? C.red3 : C.w, 'left');
    if (last) {
      const glow = 0.4 + 0.45 * beat;
      sc.fade(e.x0, 26, e.w, 26, '#ff3a2a', glow, 0, 'y');
    }
    // 自己ベストとの比べ：同じ時刻のベストより先なら緑、遅れていれば赤で、売上と差を出す
    const pace = this.run ? null : this.pace;
    const state = pace === null ? 'even' : paceState(pace, this.paceBest);
    const ahead = state === 'ahead';
    sc.T('売上', 262, pace === null || state === 'even' ? 9 : 6, 9, C.cream, 'left', 0.85);
    const sales = `${shop.score.toLocaleString()}円`;
    // 差を出すときは、数字を少し上げて小さくし、下に差の行を入れる
    const showGap = pace !== null && state !== 'even';
    sc.TB(sales, 288, showGap ? 2.5 : 5, sc.fitSize(sales, showGap ? 13 : 14, 82), state === 'even' ? C.gold : ahead ? PACE_AHEAD : PACE_BEHIND, 'left');
    if (pace !== null && state !== 'even') {
      // 売上の数字の下に、ベストとの差（縮めすぎて読めなくならないよう、数字の下の幅を使う）
      const gap = `ベスト${ahead ? '+' : '−'}${Math.round(Math.abs(pace)).toLocaleString()}円`;
      sc.T(gap, 288, 17, sc.fitSize(gap, 6.5, 80, 5), ahead ? PACE_AHEAD : PACE_BEHIND, 'left');
    }
    if (shop.combo > 1) {
      const mult = shop.multiplier;
      const label = `${shop.combo}コンボ` + (mult > 1 ? ` ×${mult.toFixed(1)}` : '');
      const fx = comboFx(shop.combo);
      // 増えた瞬間：文字の後ろに丸い光が広がって消え、火花が散る（四角い背景は使わない）
      if (this.comboBurst > 0) {
        const age = fx.duration - this.comboBurst;
        const tw = sc.W(label, 13);
        const gx = 476 - tw / 2;
        sc.radialGlow(gx, 12, 16 + age * 40 + fx.level * 2, fx.color, Math.max(0, 0.7 - age * 0.9), 0.45);
        for (let n = 0; n < 6 + fx.level; n++) {
          const ang = n * 2.399 + age;
          const r = 6 + age * (50 + fx.level * 4);
          sc.PR(gx + Math.cos(ang) * r * 1.4, 12 + Math.sin(ang) * r * 0.5, 1.5, 1.5, n % 2 ? fx.color : C.gold3, Math.max(0, 1 - age * 1.4));
        }
      }
      // 7 からは色が巡り、増えた瞬間に少し大きく弾む
      const hot = fx.level >= 2;
      const col = fx.max ? CONFETTI[Math.floor(this.time * 10) % CONFETTI.length] : hot ? fx.color : this.comboBurst > 0 ? C.gold3 : mult > 1 ? C.pink : C.w;
      const punch = 1 + Math.max(0, this.comboBurst - (fx.duration - 0.15)) * (1 + fx.level * 0.15);
      sc.TB(label, 476, 5, sc.fitSize(label, 13 * punch, 100), col, 'right');
      if (shop.comboMissAllowance > 0) {
        const budget = `ミス猶予 あと${shop.comboMissesLeft}回`;
        const width = sc.W(budget, 5.5);
        sc.PR(473 - width, 18, width + 4, 7, C.ink);
        sc.T(budget, 475, 19, 5.5, shop.comboMissesLeft ? C.cream : C.red3, 'right');
      }
    }
  }

  /** ひがわりのお題：上の帯の下、画面の左に、お題ごとの小さな札を縦に並べる */
  protected drawRules(sc: Screen, shop: Shop) {
    const e = sc.ext;
    const r = shop.rules;
    const x0 = e.x0 + (this.run ? 32 : 6);
    let y = this.run ? 43 : 28;
    const chip = (text: string, col: Color, edge: Color = C.wood3, extra = 0, dx = 0, fill: Color = 'rgba(42,27,38,0.94)') => {
      const w = sc.W(text, 8) + 12 + extra;
      sc.panel(x0 + dx, y, w, 13, fill, edge);
      sc.T(text, x0 + dx + 6, y + 2, 8, col);
      const at = { x: x0 + dx + sc.W(text, 8) + 8, y, w };
      y += 15;
      return at;
    };
    if (r.storageCap !== null) chip(`倉庫は${r.storageCap}個まで`, C.cream);
    if (r.awayWaitRate > 0) chip('調達中もお客が待つ', '#ffc9a0');
    const lucky = shop.luckyTrip();
    if (lucky) chip(`当たり：${TRIPS.find((t) => t.id === lucky)!.text} ×${r.luckyMult}`, C.gold3, C.gold2);
    if (r.spillEvery !== null) {
      // 次にこぼすまでのミスの数を、丸で見せる（こぼした直後は赤く光る）
      const left = r.spillEvery - shop.missSinceSpill;
      const hot = this.time - this.spillAt < 0.8;
      const at = chip('こぼすまで', hot ? '#ff8a7a' : C.cream, hot ? '#ff5a4a' : C.wood3, r.spillEvery * 6);
      for (let k = 0; k < r.spillEvery; k++) sc.PR(at.x + 2 + k * 6, at.y + 4, 4, 4, k < left ? C.teal3 : '#5a1018');
    }
    if (r.refillChance > 0) chip('おかわり注文あり', C.cream);
    if (r.deliveryDelay > 0) chip(`素材が届くまで${r.deliveryDelay}秒`, '#ffc9a0');
    if (r.spoilAfter !== null) chip(`素材は${r.spoilAfter}秒で傷む`, '#c8e08a');
    if (r.banquets.length) {
      // 次の宴会：時刻と料理と素材（来店中なら、そう出す）
      const here = [...shop.seats, ...shop.queue].some((g) => g?.banquet && g.state !== 'eat');
      const next = shop.banquetsLeft[0];
      if (here) chip('宴会のお客が来店中！ 売上2倍', '#ffe27a', C.gold3);
      else if (next) {
        const dish = DISHES.find((d) => d.id === next.dish)!;
        const left = Math.max(0, next.at - shop.clock);
        const ids = Object.keys(dish.need) as IngredientId[];
        const text = `宴会まで ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}「${dish.text}」`;
        const at = chip(text, left < 15 ? '#ffe27a' : C.cream, left < 15 ? C.gold3 : C.wood3, ids.length * 11);
        ids.forEach((id, k) => this.icon(sc, id, at.x + 2 + k * 11, at.y + 1.5, 10));
      }
    }
    // 品切れ札・ひでんの：打つ言葉の札。今使えないときは暗く、ひでんのを構えたら光る
    for (const skill of ['shinagire', 'hiden'] as const) {
      if (r[skill] <= 0) continue;
      const leftN = shop.skillLeft(skill);
      if (skill === 'hiden' && shop.hidenArmed) {
        const at = chip('秘伝の味：次の1皿が売上2倍！', '#ffe27a', C.gold3);
        sc.glow(x0, at.y, at.w, 13, C.gold3, 0.4 + 0.3 * Math.sin(this.time * 6));
        this.skillPos[skill] = { x: x0 + at.w / 2, y: at.y + 6 };
        continue;
      }
      const usable = shop.canUseSkill(skill);
      const live = shop.input.active.find((l) => l.target.id === `skill:${skill}`);
      const m = live?.matcher ?? new RomajiMatcher(SKILL_KANA[skill]);
      const label = `${skill === 'shinagire' ? '品切れ札' : 'ひでんの'} ×${leftN}`;
      const rw = sc.W(m.typed + m.remaining, 7) + 4;
      const at = chip(label, usable ? C.cream : C.gray, live ? C.gold : usable ? C.gold2 : C.wood3, rw + 4);
      if (live) sc.glow(x0, at.y, at.w, 13, C.gold);
      sc.roma(m.typed, m.remaining, at.x + 4 + rw / 2, at.y + 3, 7, live ? 'active' : usable ? 'idle' : 'dim');
      this.skillPos[skill] = { x: x0 + at.w / 2, y: at.y + 6 };
    }
    if (r.comboMissAllowance !== null) {
      // 割れた直後は赤く震え、ひびが入る。少しすると元に戻る
      const age = this.time - this.breakAt;
      const broken = age < 1.2;
      const shake = broken && age < 0.4 ? Math.sin(age * 80) * 1.5 * (1 - age / 0.4) : 0;
      const at = chip('ノーミス', broken ? '#ff8a7a' : C.teal3, broken ? '#ff5a4a' : C.teal3, 0, shake, broken ? '#5a1018' : 'rgba(42,27,38,0.94)');
      if (broken) {
        const a = Math.min(1, (1.2 - age) * 2);
        // ひび：斜めに走る線と、札の右に「コンボが切れた」
        for (let k = 0; k < 6; k++) sc.PR(x0 + shake + at.w / 2 - 3 + k * 1.2, at.y + k * 2.2, 1, 2.4, C.w, a);
        sc.TB('コンボが切れた', x0 + at.w + 4 + Math.min(age, 0.3) * 6, at.y + 2, 8, '#ff8a7a', 'left', C.ink, a);
      }
    }
  }

  protected drawOrders(sc: Screen, shop: Shop) {
    const typing = shop.input.typed.length > 0;
    const active = shop.input.active;
    // 1つに絞り込めた札には、コンボを付ける（大きさは変えず、隣の注文を隠さない）
    const focus = typing && active.length === 1 && active[0].target.data.kind === 'order' ? active[0].target.id : null;
    // 繁盛記「まとめ出し」：打っている皿といっしょに出る注文を、打つ前から見せる
    const also = focus ? new Set(shop.chainSeats(Number(focus.slice(5))).filter((s) => !shop.canMake(shop.seats[s]!.dish).length)) : null;
    shop.seats.forEach((gst, i) => {
      if (!gst || gst.state !== 'wait') return;
      this.drawOrderCard(sc, shop, i, `seat:${i}` === focus, !!also?.has(i));
    });
  }

  /** 注文の札。big は打っている札を大きく描く（コンボもこの札に付ける） */
  protected drawOrderCard(sc: Screen, shop: Shop, i: number, big: boolean, also = false) {
    const gst = shop.seats[i]!;
    const typing = shop.input.typed.length > 0;
    const active = shop.input.active;
    const seat = SEATS[i];
    const live = active.find((l) => l.target.id === `seat:${i}`);
    const dim = typing && !live && !also;
    // 同じ料理の候補のうち、先に出す客だけを金色に
    const twins = active
      .filter((l) => l.target.data.kind === 'order' && l.target.kana === gst.dish.kana)
      .sort((a, b) => shop.urgency(a.target.data) - shop.urgency(b.target.data));
    const first = !!live && twins.length > 1 && twins[0] === live;
    const second = !!live && twins.length > 1 && !first;
    const k = 1;
    const bw = 62 * k;
    const bh = (this.art ? ORDER_CARD.height : 42) * k;
    const bottom = seat.ty - (this.art ? ORDER_CARD.offset : 70) + (this.art ? ORDER_CARD.height : 42);
    const x = Math.max(2, Math.min(LW - bw - 2, seat.x - bw / 2));
    // 打っている札は少しだけ浮かせる
    const y = bottom - bh - (live ? 2 : 0);
    const cx = x + bw / 2;
    const short = Object.entries(gst.dish.need).some(([id, n]) => shop.stock[id as IngredientId] < n!);
    // 繁盛記：今この皿を出したら何倍か（店の状態は変えない見積もり）。ほかの枠の色が先に勝つ
    const badge = this.run && !also && !second && !live && !short ? cardBadge(shop.quote(i, { chain: 0, clean: true, saved: false })) : null;
    const edge = also ? CHAIN_COL : second ? C.cream2 : live ? C.gold : short ? (Math.sin(this.time * 8) > 0 ? '#ff5a4a' : C.red2) : badge ? BADGE_COL[Math.min(2, badge.tier) as 1 | 2] : C.wood4;
    const a = dim ? 0.5 : 1;
    if (live) sc.PR(x + 1, y + 3, bw, bh, '#0c0604', 0.45);
    if (live) sc.glow(x, y, bw, bh, second ? C.cream2 : C.gold);
    if (also) sc.glow(x, y, bw, bh, CHAIN_COL, 0.55 + 0.3 * Math.sin(this.time * 10));
    // 上限の段：札の後ろがやわらかく脈打って光る
    if (badge?.tier === 3) sc.glow(x, y, bw, bh, BADGE_COL[3], (0.35 + 0.2 * Math.sin(this.time * 4)) * a);
    sc.panel(x, y, bw, bh, live ? '#4a2c3c' : 'rgba(42,27,38,0.93)', edge, a);
    if (badge) {
      // 段ごとに付くものが1つずつ増える（色が見分けにくい人にも、形と動きで分かる）
      //   銀：細い縁と「×3」の札／金：太い縁・四隅の飾りと、札の上を光が横切る／上限：さらに後ろが脈打って光る（上）
      const t = badge.tier >= 2 ? 2 : 1;
      sc.PR(x - t, y - t, bw + t * 2, t, edge, a);
      sc.PR(x - t, y + bh, bw + t * 2, t, edge, a);
      sc.PR(x - t, y, t, bh, edge, a);
      sc.PR(x + bw, y, t, bh, edge, a);
      if (badge.tier >= 2) {
        for (const [cx2, cy2] of [[x - 3, y - 3], [x + bw + 1, y - 3], [x - 3, y + bh + 1], [x + bw + 1, y + bh + 1]] as const) sc.PR(cx2, cy2, 2, 2, C.cream, a);
        // 光が横切る：1.8秒に1回、細い光の筋が左から右へ（文字の上は薄く）
        const ph = (this.time * 0.55 + i * 0.37) % 1;
        if (ph < 0.6) {
          const sx = x + (ph / 0.6) * (bw + 8) - 4;
          for (let k2 = 0; k2 < 3; k2++) {
            const lx = sx + k2 * 2;
            if (lx > x && lx < x + bw - 1) sc.PR(lx, y + 1, 1, bh - 2, C.w, (0.22 - k2 * 0.06) * a);
          }
        }
      }
      // 右上の小さな札：倍率の数字だけ
      const bc = BADGE_COL[badge.tier];
      const tw2 = sc.W(badge.text, 7) + 6;
      // 料理名（札の上から2px）にかからないよう、札の上の縁にまたがる位置
      sc.panel(x + bw - tw2 + 2, y - 8, tw2, 9, 'rgba(26,16,22,0.95)', bc, a);
      sc.T(badge.text, x + bw - tw2 + 5, y - 7.5, 7, bc, 'left', a);
    }
    sc.PR(seat.x - 2, bottom, 4, 2, edge, a);
    sc.PR(seat.x - 1, bottom + 2, 2, 1, edge, a);
    const nameSize = sc.fitSize(gst.dish.text, (this.art ? 10 : 10) * k, bw - 6);
    sc.T(gst.dish.text, cx, y + 2 * k, nameSize, dim ? C.gray : C.w, 'center');
    const m = live?.matcher ?? new RomajiMatcher(gst.dish.kana);
    const romaSize = sc.fitSize(m.typed + m.remaining, 9 * k, bw - 6, 6);
    sc.roma(m.typed, m.remaining, cx, y + 13 * k, romaSize, live ? 'active' : dim ? 'dim' : 'idle');
    const ids = Object.keys(gst.dish.need) as IngredientId[];
    const isz = (this.art ? 9 : 12) * k;
    const step = 14 * k;
    let ix = cx - ids.length * step / 2 + 1;
    const iy = y + (this.art ? 23 : 24) * k;
    for (const ing of ids) {
      const ok = shop.stock[ing] >= gst.dish.need[ing]!;
      if (!ok) {
        // 足りない素材：赤い丸が脈打ち、素材の絵は暗く沈む
        const pulse = 0.55 + 0.35 * Math.sin(this.time * 8);
        sc.radialGlow(ix + isz / 2, iy + isz / 2, isz * 0.95, '#ff4a3a', (dim ? 0.3 : 0.9) * pulse);
        sc.PR(ix - 1, iy - 1, isz + 2, isz + 2, '#5a1018', dim ? 0.3 : 0.75);
      }
      this.icon(sc, ing, ix, iy, isz, dim ? 0.35 : ok ? 1 : 0.55);
      if (!this.art) sc.PR(ix, y + 36, 12, 1.5, TRIP_COLOR[SOURCE[ing]].main, dim ? 0.4 : 1);
      // 数量や不足の印も、ほかの言葉を打っている間は札と同じだけ弱める
      if (gst.dish.need[ing]! > 1) {
        sc.PR(ix + 5 * k, iy + 3 * k, 9 * k, 6 * k, C.ink, dim ? 0.4 : 1);
        sc.T(`×${gst.dish.need[ing]}`, ix + 10 * k, iy + 3 * k, 5.5 * k, ok ? C.cream : C.red3, 'center', dim ? 0.35 : 1);
      }
      if (!ok) sc.TB('×', ix + isz / 2, iy - 1, 11 * k, '#ff6a5a', 'center', C.ink, dim ? 0.35 : 1);
      ix += step;
    }
    const p = gst.wait / gst.maxWait;
    sc.PR(x + 4, y + bh - 3, bw - 8, 2, C.ink, a);
    sc.PR(x + 4, y + bh - 3, (bw - 8) * p, 2, p > 0.5 ? C.green : p > 0.25 ? C.gold : C.red, a);
    // 時間切れが近い注文：札が赤く点滅し、上に「いそいで！」（おかわりの2品目は怒らないので出さない）
    const urgent = p < URGENT && !gst.refill;
    if (urgent) {
      const blink = 0.5 + 0.5 * Math.sin(this.time * 12);
      sc.glow(x, y, bw, bh, '#ff4a3a', (dim ? 0.25 : 0.45) + 0.45 * blink);
      if (!first) sc.TB('いそいで！', x + 2, y - 10, 8, blink > 0.5 ? '#ffd0c8' : '#ff6a5a', 'left', C.ink, dim ? 0.6 : 1);
    }
    if (first) sc.TB('▼先に出す', cx, y - 10, 8, C.gold3, 'center');
    if (also) sc.TB('＋いっしょに', cx, y - 10, 8, CHAIN_COL, 'center');
    if (gst.banquet) {
      // 宴会の札：金の縁と「予約の宴会」の帯
      sc.glow(x, y, bw, bh, '#ffe27a', 0.35 + 0.2 * Math.sin(this.time * 4));
      const tag = '予約の宴会 2倍';
      const tw2 = sc.W(tag, 7) + 8;
      sc.panel(x + bw / 2 - tw2 / 2, y + bh - 1, tw2, 10, '#7a4a10', C.gold3, a);
      sc.T(tag, x + bw / 2, y + bh + 0.5, 7, '#fff0b0', 'center', a);
    } else if (shop.canUseSkill('shinagire') && shop.declineSeat() === i && !typing) {
      sc.panel(x + 1, y + bh - 1, sc.W('しなぎれで断れる', 6) + 6, 9, '#3a1418', '#c06060');
      sc.T('しなぎれで断れる', x + 4, y + bh + 0.5, 6, '#ffb0a0', 'left');
    }
    if (gst.extra) this.drawExtraTag(sc, gst.extra, x + bw, first || urgent || (big && shop.combo >= 2) ? y - 22 : y - 9, dim);
    if (gst.refill && !typing && !first) sc.TB('おかわり', x + 2, y - 9, 8, C.gold3, 'left', C.ink);
    // 繁盛記：大盛り（素材2倍・売上アップ）と、せっかちなお客の印。札の右上の角に付ける
    if (gst.big) {
      sc.panel(x + bw - 27, y - 6, 28, 10, '#7a4a10', FAMILY_COLOR.stock, a);
      sc.T('大盛り', x + bw - 13, y - 4.5, 7, '#fff0b0', 'center', a);
    }
    if (gst.hasty) {
      sc.panel(x + bw - (gst.big ? 39 : 11), y - 6, 11, 10, '#5a1018', '#ff6a5a', a);
      sc.T('急', x + bw - (gst.big ? 33.5 : 5.5), y - 4.5, 7, '#ffd0c8', 'center', a);
    }
    // 打っている札の上にコンボを付ける（目線を動かさずに見えるように）
    if (big && shop.combo >= 2) {
      const fx = comboFx(shop.combo);
      const text = `${shop.combo}コンボ`;
      const tw = sc.W(text, 8) + 8;
      sc.panel(x - 2, y - 11, tw, 12, '#2a1b26', fx.color);
      sc.T(text, x - 2 + tw / 2, y - 9, 8, fx.color, 'center');
      const allow = shop.comboMissAllowance;
      for (let n = 0; n < allow; n++) sc.PR(x + tw + 2 + n * 6, y - 7, 4, 4, n < shop.comboMissesLeft ? C.teal3 : C.ink);
    }
  }

  /** おかわりの札：「もう1品」と2品目の素材の絵（右端をそろえる） */
  protected drawExtraTag(sc: Screen, extra: Dish, right: number, y: number, dim: boolean) {
    const ids = Object.keys(extra.need) as IngredientId[];
    const tw = sc.W('＋もう1品', 8) + 8 + ids.length * 11;
    const x = Math.min(LW - 2, right + 4) - tw;
    const a = dim ? 0.45 : 1;
    sc.panel(x, y - 3, tw, 13, '#3a2a10', C.gold2, a);
    sc.T('＋もう1品', x + 3, y - 0.5, 8, C.gold3, 'left', a);
    ids.forEach((id, k) => this.icon(sc, id, x + sc.W('＋もう1品', 8) + 5 + k * 11, y - 1.5, 10, a));
  }

  /** はじめての営業の案内：吹き出しと、指し示す矢印 */
  protected drawGuide(sc: Screen, shop: Shop) {
    if (!this.guide) return;
    const bob = Math.sin(this.time * 5) * 2;
    let tx: number;
    let ty: number;
    let text = '';
    const below = false;
    if (this.guide === 'order') {
      const i = shop.seats.findIndex((g) => g && g.state === 'wait');
      if (i < 0) return;
      // 札の左横から、右向きの矢印で指す（上の帯や客にかぶらない）
      const cardX = SEATS[i].x - 31;
      const cardY = SEATS[i].ty - (this.art ? ORDER_CARD.offset : 70);
      const t2 = '料理名を打つと出せる';
      const w2 = sc.W(t2, 9) + 16;
      const bx2 = cardX - w2 - 10 + bob;
      const by2 = cardY + 9;
      sc.glow(bx2, by2, w2, 18, C.gold3);
      sc.panel(bx2, by2, w2, 18, '#fff3d6', C.gold2);
      sc.T(t2, bx2 + w2 / 2, by2 + 4, 9, '#3a2414', 'center');
      for (let r = 0; r < 6; r++) sc.PR(bx2 + w2 + r, by2 + 9 - (5 - r), 1, (5 - r) * 2 + 1, C.gold2);
      return;
    } else {
      // 一番少ない食材の調達欄を指す
      const e = sc.ext;
      const w = Math.min(150, (e.w - 8 - 12) / 4);
      const left = e.x0 + (e.w - (w * 4 + 12)) / 2;
      let best = 0;
      let low = Infinity;
      TRIPS.forEach((tr, k) => {
        const n = Math.min(...tr.gives.map((g) => shop.stock[g]));
        if (n < low) { low = n; best = k; }
      });
      tx = left + best * (w + 4) + w / 2;
      ty = 214 + (e.y1 - 270) - 3;
      text = '減ったら下の言葉で調達';
    }
    const w = sc.W(text, 9) + 16;
    const bx = Math.max(4, Math.min(LW - w - 4, tx - w / 2));
    const by = (below ? ty + 10 : ty - 32) + bob;
    sc.glow(bx, by, w, 18, C.gold3);
    sc.panel(bx, by, w, 18, '#fff3d6', C.gold2);
    sc.T(text, bx + w / 2, by + 4, 9, '#3a2414', 'center');
    // 矢印
    const ax = tx;
    const ay = by + 18;
    for (let r = 0; r < 6; r++) sc.PR(ax - (5 - r), ay + r, (5 - r) * 2 + 1, 1, C.gold2);
  }

  /** 調達パネル：調達の言葉・担当・取れる素材と残り数を1つの枠にまとめ、色で結ぶ */
  protected drawSupply(sc: Screen, shop: Shop, t: number) {
    const e = sc.ext;
    sc.PR(e.x0, 210, e.w, e.y1 - 210, C.ink);
    sc.PR(e.x0, 210, e.w, 1, C.wood3);
    const typing = shop.input.typed.length > 0;
    // 4つの欄をウィンドウの幅いっぱいに広げる（広すぎるときは間をあけて中央に寄せる）
    const w = Math.min(150, (e.w - 8 - 12) / 4);
    const left = e.x0 + (e.w - (w * 4 + 12)) / 2;
    TRIPS.forEach((tr, i) => {
      const x = left + i * (w + 4);
      const y = 214;
      const h = 52;
      const col = TRIP_COLOR[tr.id];
      const live = shop.input.active.find((l) => l.target.id === `trip:${tr.id}`);
      const isAway = shop.away?.id === tr.id;
      const blocked = !!shop.away && !isAway;
      const dim = blocked || (typing && !live);
      const lackHere = this.lackTrip?.id === tr.id && Math.floor(t * 6) % 2 === 0;
      const a = dim ? 0.55 : 1;
      if (live) sc.glow(x, y, w, h);
      sc.panel(x, y, w, h, col.dark, live ? C.gold : lackHere ? C.red3 : col.main, a);
      sc.PR(x + 1, y + 1, w - 2, 18, col.main, dim ? 0.35 : 0.55);
      if (this.art) this.art.drawHead(sc, `family-${tr.who}`, 0, x + 3, y + 3, 14, 0.42, a);
      else sc.spr(PORTRAIT[tr.who], x + 3, y + 4, 1, a);
      sc.TB(tr.text, x + 20, y + 2, 13, live ? C.gold3 : C.w, 'left', C.ink, dim ? 0.5 : 1);
      const m = live?.matcher ?? new RomajiMatcher(tr.kana);
      const rx = x + 23 + sc.W(tr.text, 13);
      sc.roma(m.typed, m.remaining, rx + sc.W(m.typed + m.remaining, 9) / 2, y + 6, 9, live ? 'active' : dim ? 'dim' : 'idle');
      tr.gives.forEach((ing, k) => {
        const ex = x + 6 + k * Math.max(54, (w - 12) / 2);
        const ey = y + 21;
        const n = shop.stock[ing];
        const low = n <= 2;
        const shake = low && n <= 1 ? Math.sin(t * 30) * 1 : 0;
        if (low) {
          // 残りわずか：赤い光が脈打ち、0〜1個では素材の絵が小刻みに揺れる
          const pulse = 0.5 + 0.5 * Math.sin(t * (n === 0 ? 10 : 6));
          sc.radialGlow(ex + 11, ey + 11, 22, '#ff3a2a', (dim ? 0.35 : 0.85) * pulse);
          sc.panel(ex - 3, ey - 2, 50, 24, 'rgba(90,16,24,0.55)', n === 0 ? '#ff5a4a' : C.red2, dim ? 0.5 : 0.6 + 0.4 * pulse);
        }
        this.icon(sc, ing, ex - 1 + shake, ey - 1, 24, dim ? 0.5 : n === 0 ? 0.55 : 1);
        // 繁盛記「おやじの見栄」：いま一番少ない素材（これを使う皿は売上アップ）
        if (shop.build && shop.build.lowMult > 1 && shop.scarcest().includes(ing)) sc.TB(`見栄×${shop.build.lowMult}`, ex + 34, ey - 6, 8, FAMILY_COLOR.stock, 'center', C.ink, dim ? 0.5 : 1);
        sc.TB(`×${n}`, ex + 24, ey + 4, 13, low ? '#ff7a6a' : C.w, 'left', C.ink, dim ? 0.5 : 1);
        // 届くまで時間がかかる：届く途中の量。素材が傷む：一番古い分が傷むまでの秒数
        const coming = shop.pendingFor(ing);
        const rots = n > 0 ? shop.spoilsIn(ing) : null;
        // 素材の絵の真下に小さく出す（隣の素材の欄にはみ出さない）
        if (coming) sc.TB(`+${coming.n} ${Math.ceil(coming.in)}秒後`, ex + 11, ey + 22.5, 6.5, '#ffd9a0', 'center', C.ink, dim ? 0.5 : 1);
        else if (rots !== null && rots <= 12) {
          const blink = rots < 5 && Math.floor(t * 4) % 2 === 0;
          sc.TB(`傷む${Math.ceil(rots)}秒`, ex + 11, ey + 22.5, 6.5, blink ? C.w : '#c8e08a', 'center', C.ink, dim ? 0.5 : 1);
        }
        // 狭い倉庫：上限まで入っていたら「満」
        if (shop.rules.storageCap !== null && n >= shop.rules.storageCap) {
          const mx = ex + 26 + sc.W(`×${n}`, 13);
          sc.panel(mx, ey + 5, 10, 10, '#5a3a14', C.gold2, dim ? 0.5 : 1);
          sc.T('満', mx + 5, ey + 6.5, 7, C.gold3, 'center', dim ? 0.5 : 1);
        }
        if (low && !dim) {
          sc.panel(ex - 4, ey - 4, 9, 10, '#ff5a4a', C.ink);
          sc.T('!', ex + 0.5, ey - 3, 8, C.w, 'center');
        }
        const got = this.gotTrip?.id === tr.id ? this.gotTrip : null;
        if (got && got.gains[ing]) sc.TB(`+${got.gains[ing]}`, ex + 44, ey - 2 - (1.6 - got.t) * 5, 8, C.gold3, 'center');
        if (got && got.overflow[ing]) sc.TB(`あふれ−${got.overflow[ing]}`, ex + 30, ey + 14 - (1.6 - got.t) * 4, 7, '#ff8a7a', 'center');
      });
      // 時間帯の当たり：欄の上の境目に札を掛ける
      if (shop.luckyTrip() === tr.id) {
        const tag = `当たり ×${shop.rules.luckyMult}`;
        const tw = sc.W(tag, 7) + 8;
        const pulse = 0.75 + 0.25 * Math.sin(t * 5);
        sc.glow(x + w - tw - 4, y - 6, tw, 11, C.gold3, 0.5 * pulse);
        sc.panel(x + w - tw - 4, y - 6, tw, 11, '#7a4a10', C.gold3);
        sc.T(tag, x + w - tw / 2 - 4, y - 4.5, 7, '#fff0b0', 'center');
      }
      if (isAway) {
        sc.PR(x + 1, y + 1, w - 2, h - 2, '#000000', 0.45);
        sc.TB(`${tr.act}中…`, x + w / 2, y + 20, 11, C.gold3, 'center');
      }
    });
  }

  /** 繁盛記：目標の帯（上の帯のすぐ下・左）と、方針の判子（左端に縦に並べる） */
  protected drawRunHud(sc: Screen, shop: Shop, run: RunHud) {
    const x0 = sc.ext.x0 + 6;
    const w = 150;
    const p = Math.min(1, shop.score / Math.max(1, run.goal));
    const done = run.goalAt >= 0;
    const since = done ? this.time - run.goalAt : 99;
    const bump = done && since < 0.4 ? Math.sin((since / 0.4) * Math.PI) * 2 : 0;
    sc.panel(x0, 28 - bump, w, 13, 'rgba(42,27,38,0.94)', done ? C.gold3 : C.wood3);
    sc.PR(x0 + 1, 29 - bump, (w - 2) * p, 11, done ? '#b8862a' : '#6a3a52', 0.9);
    if (done) sc.glow(x0, 28 - bump, w, 13, C.gold3, Math.max(0.25, 1 - since) * (0.7 + 0.3 * Math.sin(this.time * 6)));
    const head = `${run.day + 1}日目`;
    sc.T(head, x0 + 4, 30 - bump, 8, C.cream);
    const over = shop.score - run.goal;
    const text = done ? `目標突破！ +${over.toLocaleString()}円` : `目標 ${run.goal.toLocaleString()}円（あと${(-over).toLocaleString()}）`;
    sc.T(text, x0 + w - 4, 30 - bump, sc.fitSize(text, 8, w - sc.W(head, 8) - 12, 5), done ? '#fff0b0' : C.w, 'right');
    // 知らせ（家族のひとこと・大入りなど）：目標の帯の右に出す。左の方針の判子の列と、注文の札の段にかからない
    let nx = x0 + w + 4;
    if (this.banner) {
      const bn = this.banner;
      const room = Math.min(230, sc.ext.x1 - 6 - nx);
      const size = sc.fitSize(bn.text, 8.5, room - 12, 6.5);
      const tw = Math.min(room, sc.W(bn.text, size) + 12);
      const ba = Math.min(1, bn.t * 3);
      sc.panel(nx, RUN_BANNER_Y, tw, 13, 'rgba(42,27,38,0.95)', C.gold, ba);
      sc.T(bn.text, nx + 6, RUN_BANNER_Y + 2, size, bn.col, 'left', ba);
      nx += tw + 3;
    }
    // とれたて・大入りの残り
    const note = (label: string, col: Color) => {
      if (nx + sc.W(label, 8) + 10 > sc.ext.x1 - 4) return;
      const tw = sc.W(label, 8) + 10;
      sc.panel(nx, 28, tw, 13, 'rgba(42,27,38,0.94)', col);
      sc.glow(nx, 28, tw, 13, col, 0.35 + 0.25 * Math.sin(this.time * 8));
      sc.T(label, nx + 5, 30, 8, col);
      nx += tw + 3;
    };
    if (shop.fever) note(`大入り ${Math.ceil(shop.feverUntil - shop.clock)}秒`, '#ffe27a');
    if (shop.fresh > 0) note(`とれたて あと${Math.ceil(shop.fresh)}秒`, FAMILY_COLOR.trip);
    const b = shop.build;
    // 連打の熱：今の倍率（HEAT_GAP 秒あくと冷める）。一発勝負：今の言葉にミスがあるか
    if (b && b.heatCap > 1 && shop.heat > 0 && shop.clock - shop.lastTyped <= HEAT_GAP) note(`熱 ×${(1 + shop.heat).toFixed(1)}`, '#ff9a5a');
    if (b && b.ippatsuMult > 1 && shop.input.typed.length > 0) note(shop.wordMisses ? '一発 ×0.8' : `一発 ×${b.ippatsuMult}`, shop.wordMisses ? '#ff7a6a' : FAMILY_COLOR.combo);
    if (shop.extra > 0 && shop.clock >= DAY_LENGTH) note('延長営業中', '#ffe27a');
    // 方針の判子：効いた瞬間に弾んで光る
    run.owned.forEach((o, i) => {
      const pol = policyOf(o.id);
      const col = FAMILY_COLOR[pol.family];
      const y = 45 + i * 25;
      const age = this.time - (run.fired[o.id] ?? -10);
      const hot = age >= 0 && age < 0.5;
      const k = hot ? 1 - age / 0.5 : 0;
      const dx = k * 3;
      if (hot) sc.radialGlow(x0 + 11 + dx, y + 10, 16 + k * 8, col, 0.75 * k);
      sc.panel(x0 + dx, y, 22, 21, hot ? '#3a2430' : 'rgba(34,22,30,0.9)', col, 1);
      sc.T(POLICY_SEAL[o.id], x0 + 11 + dx, y + 2 - k * 1.5, 8 + k * 2, hot ? C.w : col, 'center');
      for (let n = 0; n < MAX_LEVEL; n++) sc.PR(x0 + 3 + n * 6 + dx, y + 15, 4, 3, n < o.lv ? col : '#4a3a44');
      // マウスを乗せると効果（営業中も、一時停止中も）
      this.hover?.add(sc, x0, y, 22, 21, policyTip(o.id, o.lv, run.owned));
    });
    for (const left of tenLeft(run.owned, { fever: shop.feverCount, keiki: shop.keikiCount, keikiMult: shop.keikiLeft > 0 ? shop.build?.keikiMult : undefined })) {
      const ly = 45 + left.index * 25 + 5;
      sc.panel(x0 + 24, ly - 1.5, sc.W(left.text, 7.5) + 6, 11, 'rgba(34,22,30,0.9)', FAMILY_COLOR.combo, 1);
      sc.T(left.text, x0 + 27, ly, 7.5, FAMILY_COLOR.combo);
    }
  }

  /** 繁盛記：まとめ出しで皿が飛ぶ線、連鎖の掛け声、かけ合わせの知らせ、大入りの縁の光 */
  protected drawRunFx(sc: Screen, shop: Shop) {
    if (!this.run) return;
    const e = sc.ext;
    if (shop.fever) {
      const a = (0.2 + 0.12 * Math.sin(this.time * 9)) * (0.5 + 0.5 * this.fxScale);
      sc.fade(e.x0, e.y0, e.w, 14, '#ffd25c', a, 0, 'y');
      sc.fade(e.x0, e.y1, e.w, -14, '#ffd25c', a * 0.7, 0, 'y');
      sc.fade(e.x0, e.y0, 10, e.h, '#ffd25c', a, 0, 'x');
      sc.fade(e.x1, e.y0, -10, e.h, '#ffd25c', a, 0, 'x');
    }
    for (const l of this.links) {
      const t = (l.t - l.delay) / 0.3;
      if (t < 0) continue;
      const a = SEATS[l.from];
      const b = SEATS[l.to];
      // 打った卓から、ついでの卓へ光の粒が弧を描いて飛ぶ
      for (let n = 0; n < 9; n++) {
        const u = Math.min(1, t) - n * 0.05;
        if (u < 0) continue;
        const x = a.x + (b.x - a.x) * u;
        const y = a.ty - 30 + (b.ty - a.ty) * u - Math.sin(u * Math.PI) * 22;
        sc.PR(x - 1, y - 1, n === 0 ? 3 : 2, n === 0 ? 3 : 2, n === 0 ? C.w : CHAIN_COL, Math.max(0, (1 - n / 9) * (t > 1 ? 1 - (t - 1) * 2 : 1)));
      }
    }
    if (this.chainNote) {
      const c = this.chainNote;
      const grow = c.t < 0.1 ? 0.7 + c.t * 5 : 1.2 - Math.min(0.2, (c.t - 0.1) * 0.6);
      const a = Math.min(1, (1 - c.t) * 3);
      const size = (11 + Math.min(4, c.count) * 1.5) * grow;
      // 左の厨房側にまとめ、注文札の言葉と重ならないようにする。
      sc.TB(`${c.count}皿いっぺん！`, this.notes.x, this.notes.chain - c.t * 8, size, CHAIN_COL, 'center', C.ink, a);
      sc.TB(`+${c.total.toLocaleString()}円`, this.notes.x, this.notes.chain + size - c.t * 8, 9, C.gold3, 'center', C.ink, a);
    }
    if (this.pairNote) {
      const n = this.pairNote;
      const a = Math.min(1, n.t * 6, (2.2 - n.t) * 2);
      const text = n.set ? `型『${n.name}』` : `かけ合わせ『${n.name}』`;
      const size = sc.fitSize(text, 10, 154, 7);
      const tw = sc.W(text, size) + 14;
      const x = this.notes.x - tw / 2;
      const y = this.notes.pair - Math.max(0, 0.15 - n.t) * 40;
      const col = n.set ? '#ffb0e0' : '#ffe27a';
      sc.glow(x, y, tw, 20, col, a * (0.6 + 0.3 * Math.sin(this.time * 10)));
      sc.panel(x, y, tw, 20, n.set ? '#3a1030' : '#3a2410', col, a);
      sc.TB(text, x + tw / 2, y + 4.5, size, '#fff0b0', 'center', C.ink, a);
    }
  }

  /** 食材アイコン：素材があれば画像、なければコードで描いた絵 */
  icon(sc: Screen, ing: IngredientId | 'poison', x: number, y: number, size: number, alpha = 1) {
    if (this.art) this.art.drawIcon(sc, 'icons-dishes', ICON_INDEX[ing], x, y, size, alpha);
    else sc.spr(ICON[ing], x, y, size / 12, alpha);
  }

  // ================= 画像素材での描画 =================

  /** 店内の様子だけを描く（上の帯・注文・調達欄なし）。タイトル画面の背景に使う */
  drawTavern(sc: Screen, shop: Shop) {
    if (this.art) this.drawAmber(sc, shop, this.art);
  }

  /** 厨房（かまど・おやじ・カウンター）を描く。スマホ版は画面の左端へ寄せる */
  protected drawKitchen(_sc: Screen, draw: () => void) {
    draw();
  }

  protected drawRoomBack(sc: Screen, art: Art, bg: string) {
    art.drawBackground(sc, bg);
  }

  protected drawCounterFront(sc: Screen, art: Art, bg: string) {
    art.redrawRegion(sc, bg, AMBER.tavern.counterFront);
  }

  /** 調達中に、残った家族が客をもてなすハートの位置 */
  protected heartAt(i: number) {
    return { x: 196 + i * 40, y: 104 + (i % 2) * 60 };
  }

  /** 入り口で待つ i 人目の位置 */
  protected queueAt(i: number) {
    return { x: AMBER.tavern.queue.x + (i % 2) * 9, y: AMBER.tavern.queue.y - i * 10 };
  }

  protected drawAmber(sc: Screen, shop: Shop, art: Art) {
    const L = AMBER.tavern;
    const bg = shop.phaseIndex === 2 ? 'bg-tavern-night' : 'bg-tavern';
    const t = this.time;
    sc.clearScreen();
    this.drawRoomBack(sc, art, bg);
    const away = shop.away?.who as FamilyId | undefined;
    this.drawKitchen(sc, () => {
      // かまどの炎と鍋の湯気（背景のかまどには火が入っていないので重ならない）
      art.drawAnim(sc, 'fx', '炎', t, L.fire.x, L.fire.y, art.scaleFor('fx', 0, L.fire.h));
      art.drawAnim(sc, 'fx', '湯気', t, L.steam.x, L.steam.y, art.scaleFor('fx', 6, L.steam.h), false, 0.7);

      // おやじ：カウンターの奥。調理中は鍋を混ぜる。下半身はカウンターの前板で隠す
      if (away !== 'master') {
        if (t < this.stirUntil) art.drawAnim(sc, 'master-stir', '調理・鍋を混ぜる', t - (this.stirUntil - 2.4), L.master.x, L.master.y, art.scaleFor('master-stir', 0, L.master.hStir));
        else art.drawAnim(sc, 'family-master', '待機', t, L.master.x, L.master.y, art.scaleFor('family-master', 0, L.master.h));
      }
      this.drawCounterFront(sc, art, bg);
    });

    const items: { y: number; d: () => void }[] = [];
    for (const k of ['wife', 'daughter'] as const) {
      if (away === k) continue;
      const s = shop.crew.members[k];
      const id = `family-${k}`;
      const kk = art.scaleFor(id, 0, L.family[k]);
      items.push({
        y: s.y,
        d: () => {
          this.shadow(sc, s.x, s.y, 14);
          if (s.serving && s.serveStart !== null) art.drawAnim(sc, id, '配膳', shop.crew.time - s.serveStart, s.x, s.y, kk, false);
          else if (s.moving) {
            art.drawFrame(sc, `${id}-walk`, walkFrame(art.anim(`${id}-walk`, '歩行'), s.distance, L.family[k]), s.x, s.y,
              art.scaleFor(`${id}-walk`, 0, L.family[k]), s.flip);
            if (s.serving && s.jobs[0]) art.drawIcon(sc, 'icons-dishes', dishIcon(s.jobs[0].guest.dish.id),
              s.x + (s.flip ? -17 : 3), s.y - 24, 14);
          }
          else art.drawAnim(sc, id, '待機', t, s.x, s.y, kk, false);
        },
      });
    }
    const kTable = art.scaleFor('props-actions', 8, L.table.h);
    const kChair = art.scaleFor('props-actions', 9, L.chair.h);
    // 椅子と机は、見えている部分の左右中央を席の中心にそろえる（足元の登録位置は左右に少しずれているため）
    const centerX = (index: number, k: number) => {
      const f = art.frame('props-actions', index);
      return ((f.visibleBounds[0] + f.visibleBounds[2]) / 2 - f.registration[0]) * k;
    };
    const chairDx = centerX(9, kChair);
    const tableDx = centerX(8, kTable);
    SEATS.forEach((seat, i) => {
      const gst = shop.seats[i];
      items.push({
        y: seat.ty,
        d: () => {
          this.shadow(sc, seat.x, seat.ty + L.table.foot, 24);
          art.drawFrame(sc, 'props-actions', 9, seat.x - chairDx, seat.ty + L.chair.foot, kChair);
          if (gst && gst.state !== 'walk') {
            // 表情はゲームの状態から選ぶ（自動で順に再生しない）
            const anim = art.sheet('guests-seated').asset.animations![gst.look % 7];
            const mood = gst.wait / gst.maxWait;
            const state = gst.state === 'eat' ? (gst.awaitingDelivery ? 'neutral' : 'eat') : mood > 0.55 ? 'smile' : mood > 0.28 ? 'neutral' : 'angry';
            const idx = anim.states![state];
            art.drawFrame(sc, 'guests-seated', idx, seat.x, seat.ty + L.guest.foot, art.scaleFor('guests-seated', anim.states!.smile, L.guest.h));
          }
          art.drawFrame(sc, 'props-actions', 8, seat.x - tableDx, seat.ty + L.table.foot, kTable);
          if (gst && gst.state === 'eat' && !gst.awaitingDelivery) art.drawIcon(sc, 'icons-dishes', dishIcon(gst.dish.id), seat.x - 7, seat.ty + L.dish.y, 14);
        },
      });
      // 入り口から席へ歩いてくる客（絵は左向き）
      if (gst && gst.state === 'walk') {
        const p = 1 - Math.max(0, gst.t) / (gst.walkDuration ?? SHOP.walkTime);
        const { x, y, flip, distance } = entryPose(seat, p);
        items.push({ y, d: () => this.drawWalker(sc, art, gst.look, x, y, distance, flip) });
      }
    });
    for (const e of this.exits) items.push({ y: e.y, d: () => this.drawWalker(sc, art, e.look, e.x, e.y, e.distance, true) });
    // 入り口で待つ客：歩行の最初のコマで立ち止まる
    shop.queue.forEach((q, i) => {
      const { x, y } = this.queueAt(i);
      items.push({ y, d: () => this.drawWalker(sc, art, q.look, x, y, 0, false, true) });
    });
    items.sort((a, b) => a.y - b.y).forEach((it) => it.d());

    for (const f of this.fxs) art.drawAnim(sc, 'fx', f.anim, t - f.start, f.x, f.y, art.scaleFor('fx', 14, f.h));
    if (shop.away && !shop.rules.awayWaitRate) {
      // 残った二人が客の機嫌を取っている（ハート）
      for (let i = 0; i < 6; i++) {
        const p = (t * 0.7 + i / 6) % 1;
        const h = this.heartAt(i);
        art.drawIcon(sc, 'icons-dishes', 15, h.x, h.y - p * 18, 9, 1 - p);
      }
    }
  }

  protected drawWalker(sc: Screen, art: Art, look: number, x: number, y: number, distance: number, flip: boolean, still = false) {
    const anim = art.sheet('guests-walk').asset.animations![look % 7];
    const k = art.scaleFor('guests-walk', anim.frames[0], AMBER.tavern.walker.h);
    this.shadow(sc, x, y, 12);
    if (still) art.drawFrame(sc, 'guests-walk', anim.frames[0], x, y, k, flip);
    else art.drawFrame(sc, 'guests-walk', walkFrame(anim, distance, AMBER.tavern.walker.h), x, y, k, flip);
  }

  protected shadow(sc: Screen, x: number, y: number, w: number) {
    sc.PR(x - w / 2 + 2, y - 1.5, w - 4, 3, '#1a0c10', 0.28);
    sc.PR(x - w / 2, y - 0.5, w, 1.5, '#1a0c10', 0.22);
  }

  protected drawFx(sc: Screen, shop: Shop) {
    const e = sc.ext;
    // 画面の縁の光：コンボが続いている間、段階に応じて脈打つ（15 以上は色が巡る）
    const live = comboFx(shop.combo);
    if (shop.combo >= 1 && live.edge > 0) {
      const pulse = 0.78 + 0.22 * Math.sin(this.time * (4 + live.level));
      const col = live.max ? CONFETTI[Math.floor(this.time * 6) % CONFETTI.length] : live.color;
      const a = (0.12 + live.edge * 0.26) * pulse;
      const w = 6 + live.level * 1.2;
      sc.fade(e.x0, e.y0, w, e.h, col, a, 0, 'x');
      sc.fade(e.x1, e.y0, -w, e.h, col, a, 0, 'x');
      sc.fade(e.x0, e.y0, e.w, w, col, a, 0, 'y');
      sc.fade(e.x0, e.y1, e.w, -w, col, a * 0.6, 0, 'y');
    }
    // 一瞬の光
    if (this.comboFlash > 0) sc.cover('#fff4d6', this.flashPeak * (this.comboFlash / 0.18));
    for (const c of this.confetti) {
      const a = Math.min(1, (c.life - c.t) * 2);
      const flat = Math.abs(Math.sin(c.t * 8 + c.spin));
      sc.PR(c.x, c.y, 2, 0.6 + flat * 2.2, c.col, a);
    }
    for (const p of this.sparks) {
      const draw = () => sc.PR(p.x, p.y, 1.5, 1.5, p.col, 1 - p.t / 0.7);
      if (p.bounds) sc.clip(p.bounds.x, p.bounds.y, p.bounds.w, p.bounds.h, draw);
      else draw();
    }
    if (this.comboBurst > 0) {
      const fx = comboFx(this.comboCount);
      const age = fx.duration - this.comboBurst;
      const a = Math.min(1, this.comboBurst * 2);
      const { x, y } = this.comboAnchor;
      const col = fx.color;
      // 丸く柔らかい光を重ね、周りの空間に溶け込ませる（四角く切り取らない）
      const pulse = 0.75 + Math.sin(age * 12) * 0.25;
      const grow = Math.min(1, age / 0.12);
      sc.radialGlow(x, y + 4, (18 + fx.level * 2.2) * (0.6 + grow * 0.4), col, a * (0.28 + fx.level * 0.035) * pulse, 0.8);
      if (fx.level >= 4) sc.radialGlow(x, y + 4, 10 + fx.level, '#fff7ea', a * 0.25 * pulse, 0.8);
      for (let ring = 0; ring < fx.rings; ring++) {
        const r = 8 + ((age * 26 + ring * 9) % 22);
        const ra = a * 0.7 * (1 - r / 32);
        for (let k = 0; k < 24; k++) {
          const angle = k * Math.PI / 12 - age * 0.8;
          sc.PR(x + Math.cos(angle) * r, y + Math.sin(angle) * r * 0.75, 1.5, 1.5, ring % 2 ? C.gold3 : col, ra);
        }
      }
      for (let k = 0; k < fx.rays; k++) {
        const angle = k * Math.PI * 2 / fx.rays + age * 0.8;
        const r = 12 + ((age * 18 + k * 3) % 14);
        for (let jj = 0; jj < 2 + Math.ceil(fx.level / 2); jj++) {
          const radius = r + jj * 1.7;
          sc.PR(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius * 0.75, 1.5, 1.5, col, a * (1 - jj * 0.14) * (1 - radius / 34));
        }
        if (fx.level >= 3 && k % 3 === 0) {
          const xx = x + Math.cos(angle) * r, yy = y + Math.sin(angle) * r * 0.75;
          sc.PR(xx - 3, yy, 7, 1, C.w, a * 0.8);
          sc.PR(xx, yy - 3, 1, 7, C.w, a * 0.8);
        }
      }
    }
    for (const p of this.pops) {
      const a = Math.min(1, (1.3 - p.t) * 3);
      if (p.slot === 'combo' && p.count !== undefined) {
        const fx = comboFx(p.count);
        // 完了して空いた注文枠内に収め、隣の未完了の注文を隠さない。
        // 数字は出た瞬間に大きく弾んで、すっと元の大きさへ戻る
        const punch = 1 + Math.max(0, 0.18 - p.t) * (3 + fx.level * 0.4);
        const col = fx.max ? CONFETTI[Math.floor((this.time + p.t) * 12) % CONFETTI.length] : p.col;
        sc.TB(String(p.count), p.x, p.y + 1 - (punch - 1) * 6, sc.fitSize(String(p.count), fx.numberSize * punch, 58), col, 'center', C.ink, a);
        sc.TB(fx.max ? 'FEVER' : 'COMBO' + (fx.level >= 6 ? '!!' : fx.level ? '!' : ''), p.x, p.y + 31, 8, col, 'center', C.ink, a);
      } else if (p.t >= 0) sc.TB(p.text, p.x, p.y - p.t * 16, (p.slot?.startsWith('tags') ? 8 : (p.big ? 12 : 11) * (1 + Math.max(0, 0.12 - p.t) * 2.5 * (p.scale ?? 1))) * (p.scale ?? 1), p.col, 'center', C.ink, a);
    }
    if (this.callout) {
      // 節目の掛け声：厨房内（注文の札を隠さない位置）に大きく弾ませる
      const c = this.callout;
      const grow = c.t < 0.12 ? 0.6 + c.t / 0.12 * 0.6 : 1.2 - Math.min(0.2, (c.t - 0.12) * 0.8);
      const a = Math.min(1, (1.1 - c.t) * 3);
      const size = (14 + c.level * 1.2) * grow;
      const drawSize = sc.fitSize(c.text, size, 150);
      const cx = this.notes.x;
      const cy = this.notes.callout;
      const col = c.level >= 10 ? CONFETTI[Math.floor(this.time * 12) % CONFETTI.length] : c.col;
      sc.TB(c.text, cx + 1.5, cy + 1.5 - drawSize / 2, drawSize, C.ink, 'center', col, a * 0.8);
      sc.TB(c.text, cx, cy - drawSize / 2, drawSize, col, 'center', C.ink, a);
    }
    if (this.banner && !this.run && this.canvasBanner) {
      // 家族のひとことは、注文の札がない厨房の上に出す（繁盛記は上の帯の行に出す。drawRunHud）
      const size = this.run ? sc.fitSize(this.banner.text, 10, 154, 7) : 10;
      const tw = sc.W(this.banner.text, size) + 20;
      const bx = this.run ? 105 - tw / 2 : Math.max(4, 82 - tw / 2);
      sc.panel(bx, 64, tw, 18, 'rgba(42,27,38,0.95)', C.gold, Math.min(1, this.banner.t * 3));
      sc.TB(this.banner.text, bx + tw / 2, 68, size, this.banner.col, 'center', C.ink, Math.min(1, this.banner.t * 3));
    }
    // 絞り込み中だけ、打った途中のローマ字を薄く出す
    if (this.missFlash > 0) {
      const e = sc.ext;
      sc.PR(e.x0, e.y0, e.w, 2, C.red, this.missFlash * 3);
      sc.PR(e.x0, e.y1 - 2, e.w, 2, C.red, this.missFlash * 3);
    }
  }
}
