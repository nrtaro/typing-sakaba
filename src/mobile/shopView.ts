// 縦画面の店内。出来事の受け取り・時間の進め方・人の動きは PC版（ShopView）のまま使い、
// 背景・注文札・知らせの位置だけを縦画面用に描く。残り時間や在庫は DOM（hud.ts）が受け持つ。
import type { Shop } from '../core/shop';
import type { FlickMatcher } from '../core/flick';
import type { IngredientId } from '../core/shopConfig';
import { TAVERN_SEATS, TAVERN_DOOR } from '../core/tavernNavigation';
import type { Art } from '../ui/amber/art';
import { AMBER } from '../ui/amber/layout';
import { comboFx } from '../ui/comboFx';
import { C } from '../ui/palette';
import type { Screen } from '../ui/screen';
import { ShopView, URGENT, CONFETTI, FINAL_SECONDS, cardBadge } from '../ui/shopView';
import { FAMILY_COLOR } from '../core/build';
import { COUNTER, Room, ROOM_H, ROOM_Y } from './room';
import { MW } from './screen';
import { drawKana, fitKana, kanaSize, minSize, splitKana } from './kana';

const CARD_W = 77;
const BADGE = { 1: '#dce4ee', 2: '#ffe27a', 3: '#ff9a5a' } as const;

export class MobileShopView extends ShopView {
  protected override width = MW;
  protected override canvasBanner = false;
  protected override notes = { x: 74, callout: 116, chain: 132, pair: 92 };
  private readonly room = new Room();

  override targetPos(id: string) {
    if (id.startsWith('seat:')) {
      const s = TAVERN_SEATS[Number(id.slice(5))];
      return { x: s.x, y: s.ty - 44 };
    }
    return { x: MW / 2, y: 280 };
  }

  /** コンボの数字と売上は、出したばかりで空いた注文札の場所に、縦に並べて出す（客の顔と、下の段の注文札を隠さない） */
  protected override pop(slot: string, p: Parameters<ShopView['pop']>[1]) {
    super.pop(slot, slot === 'combo' ? { ...p, y: p.y - 25 } : p);
  }

  /** 怒って帰る客。ふだんは手前に描き、気持ちの吹き出しを付ける */
  private readonly mad = new WeakSet<object>();
  private madSeats: number[] = [];

  override handle(ev: Parameters<ShopView['handle']>[0], shop: Shop) {
    if (ev.type === 'angry') this.madSeats.push(ev.seat);
    super.handle(ev, shop);
    this.pops = this.pops.filter((p) => p.slot !== 'angry');
  }

  /** 知らせの文字は、暗い下地を敷いて、消える直前まで濃いまま見せる。画面の端で切れないようにする */
  protected override drawFx(sc: Screen, shop: Shop) {
    const all = this.pops;
    this.pops = [];
    const c = this.callout;
    this.callout = null;
    super.drawFx(sc, shop);
    this.callout = c;
    this.pops = all;
    if (c) {
      // 節目の掛け声（NICE! など）：棚や鍋の柄に紛れないように、暗い下地の上で弾ませる
      const grow = c.t < 0.12 ? 0.6 + (c.t / 0.12) * 0.6 : 1.2 - Math.min(0.2, (c.t - 0.12) * 0.8);
      const a = Math.min(1, (1.1 - c.t) * 3);
      const size = sc.fitSize(c.text, (14 + c.level * 1.2) * grow, 146);
      const col = c.level >= 10 ? CONFETTI[Math.floor(this.time * 12) % CONFETTI.length] : c.col;
      const w = sc.W(c.text, size) + 12;
      const { x, callout: y } = this.notes;
      sc.panel(x - w / 2, y - size / 2 - 3, w, size + 6, 'rgba(26,14,9,0.86)', col, a);
      sc.TB(c.text, x, y - size / 2, size, col, 'center', C.ink, a);
    }
    for (const p of all) if (p.slot === 'combo' && p.count !== undefined) this.drawCombo(sc, p.x, p.y, p.t, p.count, p.col);
    for (const p of all) {
      if (p.slot === 'combo' || p.t < 0) continue;
      const small = p.slot?.startsWith('tags');
      const size = Math.max(small ? 8 : 12, (small ? 8 : 12) * (1 + Math.max(0, 0.12 - p.t) * 2)) * (p.scale ?? 1);
      const w = sc.W(p.text, size) + 8;
      const x = Math.max(sc.ext.x0 + w / 2 + 2, Math.min(sc.ext.x1 - w / 2 - 2, p.x));
      const over = p.slot === 'income' ? all.find((q) => q.slot === 'combo' && q.x === p.x) : undefined;
      const y = over ? over.y + 27 : p.y - Math.min(12, p.t * 20);
      const a = Math.min(1, (1.3 - p.t) * 5);
      if (!small) sc.panel(x - w / 2, y - 2, w, size + 4, 'rgba(26,14,9,0.82)', p.col, a);
      sc.TB(p.text, x, y, size, p.col, 'center', C.ink, a);
    }
  }

  /** コンボの数字。続くほど大きくなり、色が変わる。1皿目は売上だけを見せる */
  private drawCombo(sc: Screen, x: number, y: number, t: number, count: number, plain: string) {
    if (count < 2) return;
    const fx = comboFx(count);
    const a = Math.min(1, (1.3 - t) * 4);
    const punch = 1 + Math.max(0, 0.18 - t) * (3 + fx.level * 0.4);
    const col = fx.max ? CONFETTI[Math.floor((this.time + t) * 12) % CONFETTI.length] : plain;
    const size = Math.min(22, fx.numberSize) * punch;
    const word = fx.max ? 'FEVER' : `COMBO${fx.level >= 6 ? '!!' : fx.level ? '!' : ''}`;
    const n = sc.W(String(count), size);
    const w = n + 4 + sc.W(word, 8);
    const foot = y + 23; // 数字と COMBO の字の下をそろえる
    sc.PR(x - w / 2 - 4, foot - size - 1, w + 8, size + 3, '#1a0e09', 0.6 * a);
    sc.TB(String(count), x - w / 2, foot - size, size, col, 'left', C.ink, a);
    sc.TB(word, x - w / 2 + n + 4, foot - 9, 8, col, 'left', C.ink, a);
  }

  protected override drawOrders(sc: Screen, shop: Shop) {
    super.drawOrders(sc, shop);
    if (!this.art) return;
    // 席を立ったばかりの客のうち、怒った席から出た客に印を付ける
    for (const e of this.exits) {
      const at = this.madSeats.findIndex((i) => Math.abs(TAVERN_SEATS[i].x - e.x) < 5 && Math.abs(TAVERN_SEATS[i].ty - e.y) < 6);
      if (at >= 0) { this.mad.add(e); this.madSeats.splice(at, 1); }
      if (!this.mad.has(e)) continue;
      // ほかの客の注文札の前では、札の後ろを通す（読みを隠さない）
      const behind = shop.seats.some((s, i) => s?.state === 'wait' && Math.abs(TAVERN_SEATS[i].x - e.x) < CARD_W / 2 + 12 && e.y > TAVERN_SEATS[i].ty - 80 && e.y - 45 < TAVERN_SEATS[i].ty - 30);
      if (!behind) this.drawWalker(sc, this.art, e.look, e.x, e.y, e.distance, true);
      // 札の後ろに隠れている間は、吹き出しの中に顔を出す（だれが怒って帰ったか分かるように）
      const face = behind ? 17 : 0;
      const hh = behind ? 18 : 13;
      const w = sc.W('プンプン！', 9) + 8 + face;
      const x = Math.max(sc.ext.x0 + 2, Math.min(sc.ext.x1 - w - 2, e.x - w / 2));
      let y = e.y - 56 - (hh - 13);
      // ほかの注文札に重なるときは、その札の上へ逃がす
      for (let i = shop.seats.length - 1; i >= 0; i--) {
        const c = shop.seats[i]?.state === 'wait' ? this.cardBox(sc, shop, i) : null;
        if (c && x < c.x + c.w && x + w > c.x && y < c.y + c.h && y + hh > c.y) y = c.y - hh - 1;
      }
      y = Math.max(sc.ext.y0 + 2, y) + Math.sin(this.time * 18) * 0.8;
      sc.panel(x, y, w, hh, '#fff7ea', '#c5301c');
      const { art } = this;
      if (behind) sc.clip(x + 1, y + 1, face, hh - 2, () => super.drawWalker(sc, art, e.look, x + 1 + face / 2, y + 2 + AMBER.tavern.walker.h, 0, true, true));
      sc.T('プンプン！', x + face + (w - face) / 2, y + (hh - 9) / 2, 9, '#b0200e', 'center');
    }
  }

  /** 注文札の置き場所と、中の字の大きさ */
  private cardBox(sc: Screen, shop: Shop, i: number) {
    const seat = TAVERN_SEATS[i];
    const base = kanaSize(sc);
    const lines = splitKana(shop.seats[i]!.dish.kana, Math.floor((CARD_W - 6) / base));
    const kana = fitKana(lines, base, CARD_W - 5);
    // 料理名・素材の数・印は、小さい画面でも11px相当より小さくしない
    const small = minSize(sc, 7);
    const top = small + 4;
    // 素材の段は、数の字が大きくなる小さい画面では、その分だけ高くする
    const row = Math.max(13, small + 6);
    const h = top + row + lines.length * (kana + 1);
    return { x: seat.x - CARD_W / 2, y: seat.ty - 24 - h, w: CARD_W, h, lines, kana, small, top, row };
  }

  protected override drawScene(sc: Screen, shop: Shop, t: number) {
    if (!this.art) return;
    void t;
    this.light = (['morning', 'noon', 'night'] as const)[shop.phaseIndex] ?? 'night';
    // 掛け声・同時の皿・組の知らせは、上の棚の前に縦に並べる（コンボの数字と注文札に重ねない）
    const top = sc.ext.y0;
    const low = sc.ext.h < 225; // 棚が見えない低い画面では、おやじと看板娘の間へ上げる
    this.notes = low ? { x: 118, callout: top + 14, chain: top + 28, pair: top + 32 } : { x: 88, callout: top + 27, chain: top + 40, pair: top + 62 };
    this.drawAmber(sc, shop, this.art);
    this.drawRunFx(sc, shop);
    this.drawGuideLight(sc, shop);
    this.drawOrders(sc, shop);
    this.drawFx(sc, shop);
    const left = shop.timeLeft;
    if (left <= FINAL_SECONDS && left > 0) {
      const beat = 1 - (Math.ceil(left) - left);
      sc.fade(sc.ext.x0, sc.ext.y0, sc.ext.w, 26, '#ff3a2a', 0.4 + 0.45 * beat, 0, 'y');
    }
    this.drawGuide(sc, shop);
  }

  protected override drawRoomBack(sc: Screen, art: Art, bg: string) {
    const e = sc.ext;
    if (e.y0 < ROOM_Y) this.drawCeiling(sc, e.y0, ROOM_Y + 1);
    const img = this.room.get(art, bg, e.w, this.light);
    const k = img.width / Math.ceil(e.w);
    const y0 = Math.max(e.y0, ROOM_Y);
    const h = Math.min(e.y1, ROOM_Y + ROOM_H) - y0;
    // 揺れている間は、ひと回り大きい絵を下に敷く（画面の端に暗い帯を出さない）
    if (this.shakeT > 0) sc.blit(img, 0, (y0 - ROOM_Y) * k, e.w * k, h * k, e.x0 - 8, y0 - 8, e.w + 16, h + 16);
    sc.blit(img, 0, (y0 - ROOM_Y) * k, e.w * k, h * k, e.x0, y0, e.w, h);
    this.shift = -e.x0;
  }

  /** 朝は窓から赤みのある光が低く差し、昼は店全体が明るい */
  private light: 'morning' | 'noon' | 'night' = 'noon';
  /** 広い枠では、厨房と入り口を左右の端へ寄せる（席は中央のまま） */
  private shift = 0;

  protected override drawKitchen(sc: Screen, draw: () => void) {
    sc.shifted(-this.shift, 0, draw);
  }

  protected override drawCounterFront(sc: Screen, art: Art, bg: string) {
    const img = this.room.get(art, bg, sc.ext.w, this.light);
    const k = img.width / Math.ceil(sc.ext.w);
    sc.blit(img, COUNTER.x * k, (COUNTER.y - ROOM_Y) * k, COUNTER.w * k, COUNTER.h * k, COUNTER.x, COUNTER.y, COUNTER.w, COUNTER.h);
  }

  /** 外で待つ列。見せるのは戸口の2人まで（残りの人数は「外で◯人待ち」に出す）。右端の席の客に重ねない */
  protected override queueAt(i: number) {
    return i < 2 ? { x: TAVERN_DOOR.x - 1 + i * 5, y: TAVERN_DOOR.y - 1 - i * 9 } : { x: 9999, y: 0 };
  }

  protected override heartAt(i: number) {
    return { x: 20 + i * 38, y: 176 + (i % 2) * 66 };
  }

  protected override drawWalker(sc: Screen, art: Art, look: number, x: number, y: number, distance: number, flip: boolean, still = false) {
    // 入り口の近くだけ、広がった分を右の端へ引き伸ばす
    const p = Math.max(0, (x - 206) / (TAVERN_DOOR.x - 206));
    super.drawWalker(sc, art, look, x + this.shift * p, y, distance, flip, still);
  }

  protected override drawOrderCard(sc: Screen, shop: Shop, i: number, big: boolean, also = false) {
    const g = shop.seats[i]!;
    const seat = TAVERN_SEATS[i];
    const typing = shop.input.typed.length > 0;
    const live = shop.input.active.find((l) => l.target.id === `seat:${i}`);
    const dim = typing && !live && !also;
    // 打っている間のほかの札：透かさずに地を暗くする（次の注文の読みを、先に読めるように）
    const a = dim ? 0.8 : 1;
    const box = this.cardBox(sc, shop, i);
    const { x, w, h, lines, small, top, row, kana: KANA_SIZE } = box;
    const y = box.y - (live ? 1.5 : 0);
    const ids = Object.keys(g.dish.need) as IngredientId[];
    const short = ids.some((id) => shop.stock[id] < g.dish.need[id]!);
    const p = g.wait / g.maxWait;
    const urgent = p < URGENT && !g.refill;
    const badge = this.run && !also && !live && !short ? cardBadge(shop.quote(i, { chain: 0, clean: true, saved: false })) : null;
    const edge = also ? FAMILY_COLOR.chain : live ? C.gold : urgent ? '#ff5a4a' : short ? C.red2 : badge ? BADGE[badge.tier] : '#8a6232';

    if (live) { sc.PR(x + 1, y + 3, w, h, '#0c0604', 0.45); sc.glow(x, y, w, h, C.gold); }
    if (also) sc.glow(x, y, w, h, FAMILY_COLOR.chain, 0.7);
    if (urgent) sc.glow(x, y, w, h, '#ff4a3a', 0.5 + 0.4 * Math.sin(this.time * 12));
    if (badge && badge.tier >= 2) sc.glow(x, y, w, h, BADGE[badge.tier], 0.4 + 0.2 * Math.sin(this.time * 4));
    // 生成りの木札：縦画面では明るい札に濃い字の方が、屋外でも読める
    sc.panel(x, y, w, h, live ? '#fff6d8' : dim ? '#cdb78e' : short ? '#e9d3b4' : '#f4e2ba', edge);
    sc.PR(x + 1, y + 1, w - 2, 1, edge, a);
    sc.PR(seat.x - 2, y + h, 4, 2, edge, a);

    // 料理名と、素材の過不足
    sc.T(g.dish.text, x + 4, y + 2.6, sc.fitSize(g.dish.text, small, w - 7, 5.5), dim ? '#4e3018' : '#6e4726', 'left');

    lines.forEach((line, n) => drawKana(sc, line, n ? lines[0].length : 0, live?.matcher as unknown as FlickMatcher | undefined, seat.x, y + top + n * (KANA_SIZE + 1), KANA_SIZE, { alpha: dim ? 0.85 : 1 }));

    // 素材：足りないものは赤い地と「×」
    const iy = y + h - row + 0.5;
    const icon = Math.max(9, small);
    const cells = ids.map((ing) => icon + sc.W(`×${g.dish.need[ing]}`, small) + 1);
    const gap = Math.min(4, (w - 6 - cells.reduce((m, c) => m + c, 0)) / Math.max(1, ids.length - 1));
    let ix = seat.x - (cells.reduce((m, c) => m + c, 0) + gap * (ids.length - 1)) / 2;
    ids.forEach((ing, n) => {
      const ok = shop.stock[ing] >= g.dish.need[ing]!;
      if (!ok) {
        // 赤い地は濃いまま保ち、点滅は枠だけにする（白い数字がいつでも読めるように）
        sc.PR(ix - 1.5, iy - 1.5, cells[n] + 3, row - 3.5, '#ffb84a', a * (0.5 + 0.5 * Math.sin(this.time * 8)));
        sc.PR(ix - 0.5, iy - 0.5, cells[n] + 1, row - 5.5, '#b0301c', a);
      }
      this.icon(sc, ing, ix, iy - 0.5 + (row - 5.5 - icon) / 2, icon, a);
      sc.T(`×${g.dish.need[ing]}`, ix + icon, iy + (row - 6.5 - small) / 2 + 0.6, small, ok ? '#3a2414' : '#ffffff', 'left', a);
      ix += cells[n] + gap;
    });
    // 待ち時間
    sc.PR(x + 3, y + h - 3, w - 6, 2, '#b99f70', a);
    sc.PR(x + 3, y + h - 3, (w - 6) * Math.max(0, p), 2, p > 0.5 ? '#3f8a44' : p > URGENT ? '#c98a16' : '#d2301c', a);

    // 札の上の印：1つだけ出す（急ぎ ＞ 宴会 ＞ いっしょに ＞ おかわり ＞ 倍率）
    const plain = !g.big && !g.hasty && !g.extra;
    const tag = (text: string, fill: string, col: string, line: string) => {
      const tw = sc.W(text, small) + 7;
      // 右の列では右にそろえる（左にそろえると、低い画面で女将と看板娘の顔に重なる）
      const tx = i % 3 === 2 && plain ? x + w + 1 - tw : x - 1;
      sc.panel(tx, y - small - 1, tw, small + 3, fill, line, dim ? 0.7 : 1);
      sc.T(text, tx + 3.5, y - small + 0.4, small, col, 'left', dim ? 0.8 : 1);
    };
    if (big && shop.combo >= 2) tag(`${shop.combo}コンボ`, '#2a1b26', '#ffe27a', '#ffd25c');
    else if (urgent) tag(sc.ext.h < 225 && i < 3 ? '急ぎ！' : 'いそいで！', '#7a1810', '#ffe3dc', '#ff6a5a');
    else if (g.banquet) tag('予約の宴会 2倍', '#7a4a10', '#fff0b0', '#ffe27a');
    else if (also) tag('いっしょに出る', '#1c3a4a', '#d8f4ff', FAMILY_COLOR.chain);
    else if (g.refill) tag('おかわり', '#5a3a10', '#fff0b0', C.gold2);
    else if (shop.canUseSkill('shinagire') && shop.declineSeat() === i && !typing) tag('断れる', '#3a1418', '#ffc4b8', '#c06060');
    else if (badge) tag(badge.text, '#2a1b26', BADGE[badge.tier], BADGE[badge.tier]);
    const right = (text: string, fill: string, col: string, off: number) => {
      const tw = sc.W(text, small) + 5;
      sc.panel(x + w + 1 - tw - off, y - small - 1, tw, small + 3, fill, col, a);
      sc.T(text, x + w + 1 - tw / 2 - off, y - small + 0.4, small, '#fff0d8', 'center', a);
      return off + tw + 1;
    };
    let off = 0;
    if (g.big) off = right('大盛', '#7a4a10', FAMILY_COLOR.stock, off);
    if (g.hasty) off = right('急ぎ客', '#5a1018', '#ff6a5a', off);
    if (g.extra) right('＋1品', '#3a2a10', C.gold2, off);
  }

  /** いま出せる注文の席（はじめての営業の案内。素材が足りない札を指すと、打っても出せない） */
  private guideSeat(shop: Shop) {
    return this.guide !== 'order' || shop.input.typed ? -1 : shop.seats.findIndex((g) => g?.state === 'wait' && !shop.canMake(g.dish).length);
  }

  /** 案内の光は札の後ろに敷く（札の字を白く飛ばさない） */
  private drawGuideLight(sc: Screen, shop: Shop) {
    const s = TAVERN_SEATS[this.guideSeat(shop)];
    if (s) sc.radialGlow(s.x, s.ty - 46, 54, C.gold3, 0.45 + 0.2 * Math.sin(this.time * 5));
  }

  /** はじめての営業：出してほしい注文札を光らせ、下から矢印で指す（やり方の文は、キーのすぐ上の欄に出す） */
  protected override drawGuide(sc: Screen, shop: Shop) {
    const i = this.guideSeat(shop);
    if (i < 0) return;
    const s = TAVERN_SEATS[i];
    const y = s.ty - 21 + Math.sin(this.time * 5) * 1.5;
    for (const side of [-1, 1]) {
      const x = s.x + side * 27;
      for (let r = 0; r < 6; r++) sc.PR(x - r - 1, y + r - 1, r * 2 + 2, 1.2, C.ink);
      for (let r = 0; r < 5; r++) sc.PR(x - r, y + r, r * 2 + 1, 1.1, C.gold);
      sc.PR(x - 1.5, y + 5, 3, 5, C.gold);
    }
  }
}
