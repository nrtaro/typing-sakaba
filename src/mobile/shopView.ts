// 縦画面の店内。出来事の受け取り・時間の進め方・人の動きは PC版（ShopView）のまま使い、
// 背景・注文札・知らせの位置だけを縦画面用に描く。残り時間や在庫は DOM（hud.ts）が受け持つ。
import type { Shop } from '../core/shop';
import type { FlickMatcher } from '../core/flick';
import { INGREDIENT_NAME, type IngredientId } from '../core/shopConfig';
import { TAVERN_SEATS, TAVERN_DOOR } from '../core/tavernNavigation';
import type { Art } from '../ui/amber/art';
import { comboFx } from '../ui/comboFx';
import { C } from '../ui/palette';
import type { Screen } from '../ui/screen';
import { ShopView, URGENT, CONFETTI, FINAL_SECONDS, cardBadge } from '../ui/shopView';
import { FAMILY_COLOR } from '../core/build';
import { COUNTER, Room, ROOM_H, ROOM_Y } from './room';
import { MW } from './screen';
import { BRASS, drawCard, drawSeal, drawTail } from './card';
import { WORD, drawWord, minSize, wordBox } from './kana';

/** 【注文札の幅の目安（画面の px）】低い画面で店の絵が小さくなっても、札は横に広げて読みの字を守る */
const CARD_PX = 113;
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

  /** 怒って帰る客 */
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
    const base = Math.min(22, fx.numberSize);
    const size = base * punch;
    const word = fx.max ? 'FEVER' : `COMBO${fx.level >= 6 ? '!!' : fx.level ? '!' : ''}`;
    const n = sc.W(String(count), size);
    const w = n + 4 + sc.W(word, 8);
    const foot = y + 23; // 数字と COMBO の字の下をそろえる
    // 下地は弾む前の大きさ（数字と一緒に広げると、おやじの顔を覆う）
    const plate = sc.W(String(count), base) + 4 + sc.W(word, 8);
    sc.PR(x - plate / 2 - 4, foot - base - 1, plate + 8, base + 3, '#1a0e09', 0.6 * a);
    sc.TB(String(count), x - w / 2, foot - size, size, col, 'left', C.ink, a);
    sc.TB(word, x - w / 2 + n + 4, foot - 9, 8, col, 'left', C.ink, a);
  }

  protected override drawOrders(sc: Screen, shop: Shop) {
    this.madBoxes = [];
    // 席を立ったばかりの客のうち、怒った席から出た客に印を付ける
    for (const e of this.exits) {
      // コマ落ちで少し歩いたあとでも見つけられるよう、立ってからの時間の分だけ広く探す
      const far = 6 + (this.time - e.start) * 90;
      const at = this.mad.has(e) || this.time - e.start > 0.5 ? -1 : this.madSeats.findIndex((i) => Math.hypot(TAVERN_SEATS[i].x - e.x, TAVERN_SEATS[i].ty - 2 - e.y) < far);
      if (at >= 0) { this.mad.add(e); this.madSeats.splice(at, 1); }
      if (!this.mad.has(e)) continue;
      this.drawMad(sc, shop, e);
    }
    super.drawOrders(sc, shop);
  }

  /** この1コマで、もう置いた「プンプン」 */
  private madBoxes: { x: number; y: number; w: number; h: number }[] = [];

  /** 怒って帰る客の「プンプン」。札・座っている客の顔・ほかの「プンプン」と重ならない所（頭の上 → 左右の横 → 足元）に出し、どこも空いていなければ出さない */
  private drawMad(sc: Screen, shop: Shop, e: { x: number; y: number }) {
    const size = Math.max(10, minSize(sc, 7, 13));
    const w = sc.W('プンプン', size) + 3;
    const cards = shop.seats.flatMap((s, i) => (s?.state === 'wait' ? [this.cardBox(sc, shop, i)] : []));
    const faces = shop.seats.flatMap((s, i) => (s ? [{ x: TAVERN_SEATS[i].x - 12, y: TAVERN_SEATS[i].ty - 26, w: 24, h: 24 }] : []));
    const { x0, x1 } = sc.ext;
    const spots = [[e.x - w / 2, e.y - 40 - size], [e.x - w - 9, e.y - 30], [e.x + 10, e.y - 30], [e.x - w / 2, e.y + 2]].map(([x, y]) => [Math.max(x0 + 2, Math.min(x1 - w - 2, x)), y]);
    // 肩の印の分だけ、札の上も空ける
    const at = spots.find(([x, y]) => cards.every((c) => x + w < c.x || x > c.x + c.w || y + size + 2 < c.y - 12 || y > c.y + c.h + 3)
      && [...faces, ...this.madBoxes].every((c) => x + w < c.x || x > c.x + c.w || y + size < c.y || y > c.y + c.h));
    if (at) this.madBoxes.push({ x: at[0], y: at[1], w, h: size + 2 });
    if (at) sc.TB('プンプン', at[0] + w / 2, at[1] + Math.sin(this.time * 18) * 0.8, size, '#ffe48a', 'center', '#5a0e08');
  }

  /**
   * 注文札の置き場所と、中の字の大きさ。調達の札と同じく、料理名を大きく、その上に読みを小さく置く。
   * 高さが足りない画面では、料理名の字だけを縮める（読みは11px相当を守る）。
   */
  private cardBox(sc: Screen, shop: Shop, i: number) {
    const seat = TAVERN_SEATS[i];
    const { dish } = shop.seats[i]!;
    const px = 1 / (sc.S / Math.min(3, window.devicePixelRatio || 1)); // 画面の1px が、基準の何単位か
    const pitch = Math.min(sc.ext.w / 3, Math.max(80, Math.min(120, (CARD_PX + 4) * px)));
    const w = pitch - 3;
    const cx = MW / 2 + ((i % 3) - 1) * pitch;
    const small = minSize(sc, 7);
    const top = 3.4;
    // 素材の段は、数の字が大きくなる小さい画面では、その分だけ高くする
    const row = Math.max(14.5, small + 7.5);
    // 上の段の客の顔を隠さない高さ。画面の上端より上へも出さない
    const room = Math.min(TAVERN_SEATS[3].ty - TAVERN_SEATS[0].ty - 22, i < 3 ? seat.ty - 24 - sc.ext.y0 - 1 : 999);
    const make = (main: number) => wordBox(sc, dish.text, dish.kana, w - 7, { main, read: Math.max(WORD.card.read, 13 * px) }, 10 * px);
    let word = make(Math.max(WORD.card.main, 18 * px));
    const over = top + row + word.h - room;
    if (over > 0) word = make(Math.max(word.k, word.t - over));
    const h = top + row + word.h;
    return { x: cx - w / 2, cx, y: seat.ty - 24 - h, w, h, word, small, top, row };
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
    const { x, cx, w, h, word, small, top, row } = box;
    const y = box.y - (live ? 1.5 : 0);
    const ids = Object.keys(g.dish.need) as IngredientId[];
    const lack = ids.find((id) => shop.stock[id] < g.dish.need[id]!);
    const short = !!lack;
    const p = g.wait / g.maxWait;
    const urgent = p < URGENT && !g.refill;
    const badge = this.run && !also && !live && !short ? cardBadge(shop.quote(i, { chain: 0, clean: true, saved: false })) : null;
    const edge = also ? FAMILY_COLOR.chain : live ? C.gold : urgent ? '#ff5a4a' : short ? C.red2 : badge ? BADGE[badge.tier] : BRASS;

    if (also) sc.glow(x, y, w, h, FAMILY_COLOR.chain, 0.7);
    if (urgent) sc.glow(x, y, w, h, '#ff4a3a', 0.5 + 0.4 * Math.sin(this.time * 12));
    if (badge && badge.tier >= 2) sc.glow(x, y, w, h, BADGE[badge.tier], 0.4 + 0.2 * Math.sin(this.time * 4));
    // 紙の札：縦画面では明るい札に濃い字の方が、屋外でも読める
    drawCard(sc, x, y, w, h, { edge, live: !!live, paper: live ? undefined : dim ? '#cdb78e' : short ? '#eed9bd' : undefined, foot: row, footCol: dim ? '#bda679' : undefined });
    drawTail(sc, seat.x, y + h - 0.2, 3, live ? C.gold : '#3a2012');

    // 読みと料理名
    drawWord(sc, word, live?.matcher as unknown as FlickMatcher | undefined, cx, y + top, { alpha: dim ? 0.85 : 1 });

    // 素材：足りないものは赤い地と「×」
    const iy = y + h - row + 1.5;
    const icon = Math.max(9, small);
    const cells = ids.map((ing) => icon + sc.W(`×${g.dish.need[ing]}`, small) + 1);
    const gap = Math.min(4, (w - 6 - cells.reduce((m, c) => m + c, 0)) / Math.max(1, ids.length - 1));
    let ix = cx - (cells.reduce((m, c) => m + c, 0) + gap * (ids.length - 1)) / 2;
    ids.forEach((ing, n) => {
      const ok = shop.stock[ing] >= g.dish.need[ing]!;
      if (!ok) {
        // 赤い地は濃いまま保ち、点滅は枠だけにする（白い数字がいつでも読めるように）
        sc.PR(ix - 1.5, iy - 1.5, cells[n] + 3, row - 4.5, '#ffb84a', a * (0.5 + 0.5 * Math.sin(this.time * 8)));
        sc.PR(ix - 0.5, iy - 0.5, cells[n] + 1, row - 6.5, '#b0301c', a);
      }
      this.icon(sc, ing, ix, iy - 0.5 + (row - 6.5 - icon) / 2, icon, a);
      sc.T(`×${g.dish.need[ing]}`, ix + icon, iy - 0.5 + (row - 6.5 - small) / 2, small, ok ? '#3a2414' : '#ffffff', 'left', a);
      ix += cells[n] + gap;
    });
    // 待ち時間
    sc.PR(x + 4, y + h - 4, w - 8, 2, '#a98a58', a);
    sc.PR(x + 4, y + h - 4, (w - 8) * Math.max(0, p), 2, p > 0.5 ? '#3f8a44' : p > URGENT ? '#c98a16' : '#d2301c', a);

    // 札の上の印：1つだけ出す（急ぎ ＞ 宴会 ＞ いっしょに ＞ おかわり ＞ 倍率）
    const plain = !g.big && !g.hasty && !g.extra;
    const tag = (text: string, fill: string, col: string, line: string) => {
      const tw = sc.W(text, small) + 7;
      // 右の列では右にそろえる（左にそろえると、低い画面で女将と看板娘の顔に重なる）
      const tx = i % 3 === 2 && plain ? x + w + 1 - tw : x - 1;
      drawSeal(sc, tx, y - small - 2.5, tw, small + 4, fill, line, dim ? 0.7 : 1);
      sc.T(text, tx + 3.5, y - small - 0.5, small, col, 'left', dim ? 0.8 : 1);
    };
    if (big && shop.combo >= 2) tag(`${shop.combo}コンボ`, '#2a1b26', '#ffe27a', '#ffd25c');
    else if (urgent) tag(lack ? `${INGREDIENT_NAME[lack]}がない` : 'いそいで！', '#7a1810', '#ffe3dc', '#ff6a5a');
    else if (g.banquet) tag('予約の宴会 2倍', '#7a4a10', '#fff0b0', '#ffe27a');
    else if (also) tag('いっしょに出る', '#1c3a4a', '#d8f4ff', FAMILY_COLOR.chain);
    else if (g.refill) tag('おかわり', '#5a3a10', '#fff0b0', C.gold2);
    else if (shop.canUseSkill('shinagire') && shop.declineSeat() === i && !typing) tag('断れる', '#3a1418', '#ffc4b8', '#c06060');
    else if (badge) tag(badge.text, '#2a1b26', BADGE[badge.tier], BADGE[badge.tier]);
    const right = (text: string, fill: string, col: string, off: number) => {
      const tw = sc.W(text, small) + 5;
      drawSeal(sc, x + w + 1 - tw - off, y - small - 2.5, tw, small + 4, fill, col, a);
      sc.T(text, x + w + 1 - tw / 2 - off, y - small - 0.5, small, '#fff0d8', 'center', a);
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
