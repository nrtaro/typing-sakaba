// 縦画面の店内。出来事の受け取り・時間の進め方・人の動きは PC版（ShopView）のまま使い、
// 背景・注文札・知らせの位置だけを縦画面用に描く。残り時間や在庫は DOM（hud.ts）が受け持つ。
import type { Shop } from '../core/shop';
import type { FlickMatcher } from '../core/flick';
import type { IngredientId } from '../core/shopConfig';
import { TAVERN_SEATS, TAVERN_DOOR } from '../core/tavernNavigation';
import type { Art } from '../ui/amber/art';
import { C } from '../ui/palette';
import type { Screen } from '../ui/screen';
import { ShopView, URGENT, FINAL_SECONDS, cardBadge } from '../ui/shopView';
import { FAMILY_COLOR } from '../core/build';
import { COUNTER, Room, ROOM_H, ROOM_Y } from './room';
import { MW } from './screen';
import { drawKana, kanaSize, splitKana } from './kana';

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

  /** 売上の飛び文字は、コンボの数字と重ならないように少し下から出し、画面の端で切れないようにする */
  protected override pop(slot: string, p: Parameters<ShopView['pop']>[1]) {
    const x = Math.max(38, Math.min(MW - 38, p.x));
    super.pop(slot, slot === 'income' ? { ...p, x, y: p.y + 20 } : { ...p, x });
  }

  protected override drawScene(sc: Screen, shop: Shop, t: number) {
    if (!this.art) return;
    void t;
    this.drawAmber(sc, shop, this.art);
    this.drawRunFx(sc, shop);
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
    const img = this.room.get(art, bg, e.w);
    const k = img.width / Math.ceil(e.w);
    const y0 = Math.max(e.y0, ROOM_Y);
    const h = Math.min(e.y1, ROOM_Y + ROOM_H) - y0;
    sc.blit(img, 0, (y0 - ROOM_Y) * k, e.w * k, h * k, e.x0, y0, e.w, h);
    this.shift = -e.x0;
  }

  /** 広い枠では、厨房と入り口を左右の端へ寄せる（席は中央のまま） */
  private shift = 0;

  protected override drawKitchen(sc: Screen, draw: () => void) {
    sc.shifted(-this.shift, 0, draw);
  }

  protected override drawCounterFront(sc: Screen, art: Art, bg: string) {
    const img = this.room.get(art, bg, sc.ext.w);
    const k = img.width / Math.ceil(sc.ext.w);
    sc.blit(img, COUNTER.x * k, (COUNTER.y - ROOM_Y) * k, COUNTER.w * k, COUNTER.h * k, COUNTER.x, COUNTER.y, COUNTER.w, COUNTER.h);
  }

  protected override queueAt(i: number) {
    return { x: TAVERN_DOOR.x - 3 + (i % 2) * 7, y: TAVERN_DOOR.y - 4 - i * 9 };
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
    const a = dim ? 0.55 : 1;
    const KANA_SIZE = kanaSize(sc);
    const lines = splitKana(g.dish.kana, Math.floor((CARD_W - 6) / KANA_SIZE));
    const w = CARD_W;
    const h = 24 + lines.length * (KANA_SIZE + 1);
    const x = seat.x - w / 2;
    const y = seat.ty - 24 - h - (live ? 1.5 : 0);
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
    sc.panel(x, y, w, h, live ? '#fff6d8' : short ? '#e9d3b4' : '#f4e2ba', edge, a);
    sc.PR(x + 1, y + 1, w - 2, 1, edge, a);
    sc.PR(seat.x - 2, y + h, 4, 2, edge, a);

    // 料理名と、素材の過不足
    const nameW = sc.W(g.dish.text, 7);
    sc.T(g.dish.text, x + 4, y + 2.6, nameW > w - 8 ? sc.fitSize(g.dish.text, 7, w - 8, 5.5) : 7, '#7a5230', 'left', a);

    lines.forEach((line, n) => drawKana(sc, line, n ? lines[0].length : 0, live?.matcher as unknown as FlickMatcher | undefined, seat.x, y + 11 + n * (KANA_SIZE + 1), KANA_SIZE, { alpha: dim ? 0.55 : 1 }));

    // 素材：足りないものは赤い地と「×」
    const iy = y + h - 13;
    const step = Math.min(19, (w - 6) / ids.length);
    let ix = seat.x - (ids.length * step) / 2 + (step - 17) / 2;
    for (const ing of ids) {
      const ok = shop.stock[ing] >= g.dish.need[ing]!;
      if (!ok) sc.PR(ix - 0.5, iy - 0.5, 17.5, 9.5, '#c5402a', a * (0.75 + 0.25 * Math.sin(this.time * 8)));
      this.icon(sc, ing, ix, iy - 0.5, 9, a);
      sc.T(`×${g.dish.need[ing]}`, ix + 9, iy + 1.2, 6.5, ok ? '#3a2414' : '#ffffff', 'left', a);
      ix += step;
    }
    // 待ち時間
    sc.PR(x + 3, y + h - 3, w - 6, 2, '#b99f70', a);
    sc.PR(x + 3, y + h - 3, (w - 6) * Math.max(0, p), 2, p > 0.5 ? '#3f8a44' : p > URGENT ? '#c98a16' : '#d2301c', a);

    // 札の上の印：1つだけ出す（急ぎ ＞ 宴会 ＞ いっしょに ＞ おかわり ＞ 倍率）
    const tag = (text: string, fill: string, col: string, line: string) => {
      const tw = sc.W(text, 7) + 7;
      sc.panel(x - 1, y - 8, tw, 10, fill, line, dim ? 0.7 : 1);
      sc.T(text, x + 2.5, y - 6.6, 7, col, 'left', dim ? 0.8 : 1);
    };
    if (big && shop.combo >= 2) tag(`${shop.combo}コンボ`, '#2a1b26', '#ffe27a', '#ffd25c');
    else if (urgent) tag('いそいで！', '#7a1810', '#ffe3dc', '#ff6a5a');
    else if (g.banquet) tag('予約の宴会 2倍', '#7a4a10', '#fff0b0', '#ffe27a');
    else if (also) tag('いっしょに出る', '#1c3a4a', '#d8f4ff', FAMILY_COLOR.chain);
    else if (g.refill) tag('おかわり', '#5a3a10', '#fff0b0', C.gold2);
    else if (shop.canUseSkill('shinagire') && shop.declineSeat() === i && !typing) tag('断れる', '#3a1418', '#ffc4b8', '#c06060');
    else if (badge) tag(badge.text, '#2a1b26', BADGE[badge.tier], BADGE[badge.tier]);
    const right = (text: string, fill: string, col: string, off: number) => {
      const tw = sc.W(text, 7) + 5;
      sc.panel(x + w + 1 - tw - off, y - 8, tw, 10, fill, col, a);
      sc.T(text, x + w + 1 - tw / 2 - off, y - 6.6, 7, '#fff0d8', 'center', a);
      return off + tw + 1;
    };
    let off = 0;
    if (g.big) off = right('大盛', '#7a4a10', FAMILY_COLOR.stock, off);
    if (g.hasty) off = right('急ぎ客', '#5a1018', '#ff6a5a', off);
    if (g.extra) right('＋1品', '#3a2a10', C.gold2, off);
  }

  /** はじめての営業：注文札を指す吹き出し */
  protected override drawGuide(sc: Screen, shop: Shop) {
    if (this.guide !== 'order' || shop.input.typed) return;
    const i = shop.seats.findIndex((g) => g?.state === 'wait');
    if (i < 0) return;
    const s = TAVERN_SEATS[i];
    const text = '下のキーではじいて出す';
    const w = sc.W(text, 8.5) + 12;
    const x = Math.max(2, Math.min(MW - w - 2, s.x - w / 2));
    const y = s.ty - 88 + Math.sin(this.time * 5) * 2;
    sc.glow(x, y, w, 15, C.gold3);
    sc.panel(x, y, w, 15, '#fff3d6', C.gold2);
    sc.T(text, x + w / 2, y + 3, 8.5, '#3a2414', 'center');
    for (let r = 0; r < 5; r++) sc.PR(s.x - (4 - r), y + 15 + r, (4 - r) * 2 + 1, 1, C.gold2);
  }
}
