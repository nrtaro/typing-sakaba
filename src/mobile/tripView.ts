// 縦画面の調達4種。獲物の動き・演出・出来事の受け取りは PC版（MinigameView）のまま使い、
// 背景・人の位置・打つ札だけを縦画面用にする。
import type { Art } from '../ui/amber/art';
import type { FlickMatcher } from '../core/flick';
import { FISHING, FishingGame, GatheringGame, HUNTING, HuntingGame, TradingGame, huntMeat, type Minigame, type Prey } from '../core/minigames';
import { procurementReward, rewardKeys } from '../core/procurementRewards';
import { TRIPS } from '../core/shopConfig';
import type { Shop } from '../core/shop';
import { AMBER, ICON_INDEX } from '../ui/amber/layout';
import { HUNT_PAD, huntLanes, placeRow, TAIL } from './huntLabels';
import { MinigameView } from '../ui/minigameView';
import { C, TRIP_COLOR, type Color } from '../ui/palette';
import type { Screen } from '../ui/screen';
import { drawCard, drawSeal, drawTail } from './card';
import { WORD, drawWord, minSize, wordBox } from './kana';
import { FLOOR_BOTTOM, MW, type PortraitScreen } from './screen';
import { GARDEN, drawTripRoom } from './tripRoom';

const CX = MW / 2;
const LAYOUT: typeof AMBER = {
  ...AMBER,
  fishing: { ...AMBER.fishing, wife: { x: 52, y: 164, h: 60 }, bobber: { x: 186, y: 200, h: 12 } },
  hunting: { ...AMBER.hunting, master: { x: 26, y: 236, h: 48 }, rabbit: { h: 24 } },
  gathering: {
    ...AMBER.gathering,
    daughter: { x: 104, y: 146, h: 46 }, basket: { x: 132, y: 147, h: 16 },
    slots: GARDEN.rows.flatMap((y) => [40, 120, 200].map((x) => ({ x, y }))),
    sprout: { size: 24 },
  },
  trading: { ...AMBER.trading, master: { x: 46, y: 252, h: 50 }, merchant: { x: 196, y: 246, h: 54 } },
};

/** 背景が届かないときの地の色（上・下） */
const PLAIN = { fishing: ['#7fb4cc', '#123a6a'], hunting: ['#e88a3a', '#7a4a22'], gathering: ['#5a7a4a', '#4a2c18'], trading: ['#7fb0d8', '#c08a4a'] } as const;

export class MobileMinigameView extends MinigameView {
  protected override L = LAYOUT;
  protected override lotAt = { x: CX, y: 150 };

  protected override preyPos(p: Pick<Prey, 'x' | 'lane'> & Partial<Pick<Prey, 'kind'>>) {
    const band = p.lane < 0.25 ? 0 : p.lane < 0.7 ? 1 : 2;
    const [lo, hi] = HUNTING.bands[band];
    // 体の大きいシカは、左で構えるおやじに重ならない所までにする（柵を越える時間は変わらない）
    const from = p.kind === 'deer' ? 82 : 50;
    return { x: from + p.x * (this.huntRight - from), y: this.lanes.y[band] + (p.lane - (lo + hi) / 2) * 20 };
  }

  /** かりの通り道の高さと札の形、右端（画面の大きさで決まる） */
  private lanes = huntLanes(73, 284, 8.6);
  private huntRight = 240;

  protected override anchor(game: Minigame<unknown>, ev: Parameters<MinigameView['anchor']>[1]) {
    const p = super.anchor(game, ev);
    // さいしゅ：摘んだ畑の土の上（次に生えた札の読みに重ねない）
    const slot = game instanceof GatheringGame ? this.L.gathering.slots[ev.x] : null;
    return slot ? { x: slot.x, y: slot.y + 4 } : p;
  }

  /** 同時に減った分は1つの数字にまとめる（「-1」が重なって、1つしか減っていないように見えるのを防ぐ） */
  override handle(ev: Parameters<MinigameView['handle']>[0], game: Minigame<unknown>) {
    super.handle(ev, game);
    const [a, b] = this.pops.slice(-2);
    const m = b && a.t === 0 && a.x === b.x && a.y === b.y ? /^-(\d+)( .+)$/.exec(a.text) : null;
    if (!m || b.text !== `-1${m[2]}`) return;
    a.text = `-${Number(m[1]) + 1}${m[2]}`;
    this.pops.pop();
  }

  /** かりの札の、今の横の位置（獲物の中心からのずれ）。急に飛ばさず、なめらかに動かす */
  private readonly shiftOf = new Map<string, number>();
  private slideAt = 0;

  protected override crateAt(i: number) {
    return { x: 86 + (i % 5) * 16, y: 280 - Math.floor(i / 5) * 13 };
  }

  /** つり：低い画面では場面ごと縮めて、女将の頭の上に空を残す（1 なら縮めない） */
  private fishZoom = 1;

  /** 【女将の頭の上に残す空】上の帯の下端からの高さ */
  private fitFishing(y0: number, w: number) {
    const f = this.L.fishing;
    const want = FLOOR_BOTTOM - (y0 + 24 + 36);
    // 背景の絵の幅（480）より外は見せない
    const k = this.fishZoom = Math.min(1, Math.max(0.66, w / 478, want / (FLOOR_BOTTOM - (f.wife.y - 60))));
    // 縮めきれない横に広い画面では、女将だけを少し小さくする
    f.wife.h = Math.max(44, Math.min(60, want / k - (FLOOR_BOTTOM - f.wife.y)));
    // 浮きは、打つ札の上に見える高さに置く
    f.bobber.y = Math.min(200, FLOOR_BOTTOM - 86 / k);
    return k;
  }

  /** 店の絵（調達先の背景が届かないと art は空になるので、人物と素材の絵はこちらで描く） */
  base: Art | null = null;

  protected override drawInner(sc: Screen, game: Minigame<unknown>, shop: Shop) {
    const keep = this.art;
    this.art ??= this.base;
    try { this.drawTrip(sc, game, shop); } finally { this.art = keep; }
  }

  private drawTrip(sc: Screen, game: Minigame<unknown>, shop: Shop) {
    const art = this.art;
    if (!art) return;
    // 背景が届かなかったときは、地の色だけの場所で遊べるようにする
    const plain = !art.hasTrip(game.kind);
    const e = sc.ext;
    // 釣った魚が、上の帯に隠れない高さで弧を描く
    const zoom = game instanceof FishingGame ? this.fitFishing(e.y0, e.w) : 1;
    const room = 146 - (FLOOR_BOTTOM - (FLOOR_BOTTOM - e.y0 - 24) / zoom);
    this.catchRise = { big: Math.max(10, room - 19), small: Math.max(16, room - 9) };
    sc.clearScreen();
    if (game instanceof HuntingGame) {
      this.lanes = huntLanes(e.y0 + 24, 284, Math.max(8.6, minSize(sc, 7)));
      this.L.hunting.rabbit.h = this.lanes.rabbit;
      this.huntRight = e.x1;
    }
    if (game instanceof GatheringGame) {
      const cell = GARDEN.cell(e.w);
      // 低い画面では、看板娘の頭が上の帯に隠れないように少し下げる
      this.L.gathering.daughter.y = Math.max(146, e.y0 + 22 + 46);
      // 札は畑の真上に出るので、看板娘とかごは畑の列の間に立たせる
      this.L.gathering.daughter.x = CX - cell / 2 - 6;
      this.L.gathering.basket.x = CX - cell / 2 + 13;
      this.L.gathering.slots.forEach((s, i) => { s.x = CX + ((i % 3) - 1) * cell; });
    }
    if (plain) {
      const [sky, ground] = PLAIN[game.kind];
      sc.PR(e.x0, e.y0, e.w, e.h, ground);
      sc.fade(e.x0, e.y0, e.w, e.h, sky, 1, 0, 'y');
    } else (sc as PortraitScreen).zoomed(zoom, () => drawTripRoom(sc, art, game.kind));
    if (shop.phaseIndex === 2) sc.PR(e.x0, e.y0, e.w, e.h, '#141032', 0.32);
    (sc as PortraitScreen).zoomed(zoom, () => this.drawActors(sc, art, game, plain));
    if (this.flashT > 0) sc.cover(this.flashCol, 0.5 * this.flashT / 0.22);
    this.drawTexts(sc, game);
  }

  /** 人物・獲物・火花など、場面の中のもの */
  private drawActors(sc: Screen, art: Art, game: Minigame<unknown>, plain: boolean) {
    if (plain && (game instanceof FishingGame || game instanceof HuntingGame)) { /* 人物と獲物の絵も届いていない */ }
    else if (game instanceof FishingGame) this.drawFishingArt(sc, art, game);
    else if (game instanceof HuntingGame) this.drawHuntingArt(sc, art, game);
    else if (game instanceof GatheringGame) this.drawGatheringArt(sc, art, game);
    else if (game instanceof TradingGame) this.drawTradingArt(sc, art, game);
    for (const f of this.fxs) art.drawAnim(sc, 'fx', f.anim, this.time - f.start, f.x, f.y, art.scaleFor('fx', f.anim === '水しぶき' ? 8 : 14, f.h));
    this.drawBursts(sc);
  }

  /** 打つ札・帯・知らせ */
  private drawTexts(sc: Screen, game: Minigame<unknown>) {
    const e = sc.ext;
    const zoom = game instanceof FishingGame ? this.fishZoom : 1;
    if (game instanceof FishingGame) this.fishingUi(sc, game);
    else if (game instanceof HuntingGame) this.huntingUi(sc, game);
    else if (game instanceof GatheringGame) this.gatheringUi(sc, game);
    else if (game instanceof TradingGame) this.tradingUi(sc, game);
    this.topBar(sc, game);
    // 取れた数：しいれは積んだ箱の上、かりは上の帯のすぐ下、さいしゅは畑の土に出し、打つ札と人の顔を隠さない
    this.pops.forEach((p, i) => {
      const at = game instanceof TradingGame ? { x: 118, y: 232 - (this.pops.length - 1 - i) * 16 }
        : game instanceof HuntingGame ? { x: 34 + i * 58, y: e.y0 + 24 } : { x: CX + (p.x - CX) * zoom, y: FLOOR_BOTTOM - (FLOOR_BOTTOM - p.y) * zoom - Math.min(6, p.t * 18) };
      if (game instanceof HuntingGame) {
        // 当てた場所に少し出してから、上の帯の下へ飛ばす（手応えと、取れた数を結びつける）
        const f = Math.max(0, 1 - Math.max(0, p.t - 0.2) / 0.18) ** 2;
        at.x += (p.x - at.x) * f;
        at.y += (p.y - at.y) * f;
      }
      const w = sc.W(p.text, 12) + 8;
      const x = Math.max(e.x0 + w / 2 + 2, Math.min(e.x1 - w / 2 - 2, at.x));
      const a = Math.min(1, (1.2 - p.t) * 5);
      sc.panel(x - w / 2, at.y - 2, w, 16, 'rgba(26,14,9,0.82)', p.col, a);
      sc.TB(p.text, x, at.y, 12, p.col, 'center', C.ink, a);
    });
    // しいれの一言は、次の品物の札が出たら引っ込める
    if (this.shout && !(game instanceof TradingGame && game.lot.outcome === 'open')) {
      const sh = this.shout;
      const pop = sh.big ? 1 + Math.max(0, sh.t - 1.2) * 2.5 : 1;
      const hunt = game instanceof HuntingGame;
      const size = Math.min((hunt ? 11 : sh.big ? 17 : 15) * pop, sc.fitSize(sh.text, 20, MW - 12));
      // かりは、手前の獲物に重ならない空の側に出す
      const y = hunt ? e.y0 + 25 : game instanceof FishingGame ? 180 : game instanceof TradingGame ? Math.max(e.y0 + 44, 122) + 36 : e.y1 - size - 8;
      const a = Math.min(1, sh.t * 5);
      const w = sc.W(sh.text, size) + 12;
      const cx = hunt ? e.x1 - w / 2 - 4 : CX;
      sc.panel(cx - w / 2, y - 3, w, size + 6, 'rgba(26,14,9,0.85)', sh.col, a);
      sc.TB(sh.text, cx, y, size, sh.col, 'center', C.ink, a);
    }
    if (this.missFlash > 0) sc.PR(e.x0, e.y1 - 3, e.w, 3, C.red, this.missFlash * 3);
  }

  /** 上の帯：何をしているかと残り時間 */
  private topBar(sc: Screen, game: Minigame<unknown>) {
    const e = sc.ext;
    const trip = TRIPS.find((x) => x.id === game.kind)!;
    const col = TRIP_COLOR[trip.id];
    const left = game.timeLeft;
    sc.panel(e.x0 + 2, e.y0 + 2, e.w - 4, 19, col.dark, col.main);
    sc.TB(trip.act, e.x0 + 8, e.y0 + 5.5, 12, C.w, 'left');
    const x = e.x0 + 14 + sc.W(trip.act, 12);
    const w = e.x1 - 44 - x;
    sc.PR(x, e.y0 + 8.5, w, 6, C.ink);
    sc.PR(x, e.y0 + 8.5, w * Math.max(0, left / game.duration), 6, left < 3 ? C.red3 : '#ffe27a');
    sc.TB(left > 0 ? left.toFixed(1) : game.finished ? '終了' : '延長！', e.x1 - 7, e.y0 + 5.5, 12, left > 0 ? C.w : C.gold3, 'right');
  }

  /** 1語だけを大きく出す札（つり・しいれ） */
  private big(sc: Screen, text: string, kana: string, game: Minigame<unknown>, y: number, edge: Color, pad = 0) {
    const live = game.input.active[0];
    const word = wordBox(sc, text, kana, 210 - pad, WORD.solo);
    const w = Math.max(150 + pad, Math.min(232, Math.max(sc.W(kana, word.k) + pad, sc.W(word.text, word.t)) + 20));
    const h = word.h + 13;
    drawCard(sc, CX - w / 2, y, w, h, { edge, live: !!live });
    drawWord(sc, word, live?.matcher as unknown as FlickMatcher | undefined, CX, y + 3.5);
    return { x: CX - w / 2, w, h };
  }

  private fishingUi(sc: Screen, game: FishingGame) {
    const e = sc.ext;
    if (!game.word || (game.phase !== 'hook' && game.phase !== 'land' && game.phase !== 'reel')) {
      if (!this.shout && !this.catchFx) this.hint(sc, '浮きが沈むのを待とう…', e.y1 - 40);
      return;
    }
    const y = Math.min(232, e.y1 - 62);
    const reel = game.phase === 'reel';
    const { x, w, h } = this.big(sc, game.word.text, game.word.kana, game, y, reel ? C.blue : C.gold);
    this.tag(sc, reel ? '巻き上げ' : 'あわせ', x + 4, y - 11, reel ? '#2f6fb0' : C.gold, reel ? C.w : C.ink);
    let tx = x + w - 4;
    if (reel && game.wordsLeft === 1) {
      const text = `魚×${procurementReward('fishing', game.catchKeys + rewardKeys(game.word.kana), game.big, game.difficulty.id)}`;
      tx -= sc.W(text, 8) + 8;
      this.tag(sc, text, tx, y - 11, C.gold3, C.ink);
      tx -= 3;
    }
    if (game.big) this.tag(sc, reel ? `大物 あと${game.wordsLeft}語` : '大物', tx - sc.W(reel ? `大物 あと${game.wordsLeft}語` : '大物', 8) - 8, y - 11, C.gold3, C.ink);
    if (!reel) {
      sc.PR(x + 4, y + h - 5, w - 8, 3, '#b99f70');
      sc.PR(x + 4, y + h - 5, (w - 8) * Math.max(0, game.hookLeft / game.hookWindow), 3, '#c5402a');
    } else for (let i = 0; i < FISHING.breakAt; i++) sc.PR(CX - FISHING.breakAt * 9 + i * 18 + 2, y + h - 5, 14, 3, i >= game.tension ? '#2f8a7a' : '#c5402a');
  }

  private hint(sc: Screen, text: string, y: number) {
    const w = sc.W(text, 9) + 14;
    sc.panel(CX - w / 2, y, w, 15, 'rgba(33,23,18,0.88)', C.wood4);
    sc.T(text, CX, y + 3, 9, C.cream, 'center');
  }

  private huntingUi(sc: Screen, game: HuntingGame) {
    const e = sc.ext;
    const typing = game.input.typed.length > 0;
    const { mode, font, reading } = this.lanes;
    const pad = HUNT_PAD[mode];
    // 体の半分が見えてから札を出す（姿の見えない獲物の言葉が、ほかの獲物の上に出ないように）
    const plans = game.prey.filter((p) => this.preyPos(p).x < e.x1 - 3).map((p) => {
      const pos = this.preyPos(p);
      const deer = p.kind === 'deer';
      const word = wordBox(sc, p.word.text, p.word.kana, 92, { main: font, read: reading }, 6);
      const n = huntMeat((deer ? p.rewardKeys ?? 0 : 0) + rewardKeys(p.word.kana), deer, game.difficulty);
      const head = deer ? (p.hp === 1 ? `大物 ×${n}` : `大物 あと${p.hp}発`) : `×${n}`;
      // 取れる数は、ふだんは札の左肩。低い画面の小物は、上の段の獲物にかからないように札の右に付ける
      const side = !deer && mode !== 'tall';
      const hw = sc.W(head, 8) + 16;
      const card = Math.max(...word.lines.map((l) => sc.W(l, word.k) + 10), sc.W(word.text, word.t) + 10, side ? 34 : Math.max(44, hw + 4));
      const h = pad + word.h;
      const tall = deer ? this.L.hunting.deer.h : this.L.hunting.rabbit.h;
      // 大物は頭の横、小物は頭の上
      const y = deer ? Math.max(e.y0 + 34, pos.y - tall + 6) : pos.y - tall - TAIL - h;
      return { p, pos, deer, word, head, hw, side, card, w: card + (side ? hw - 1 : 0), h, tall, y, x: 0 };
    });
    this.placeLabels(plans, e.x0 + 3, e.x1 - 3);
    for (const { p, pos, deer, word, head, hw, side, card, h, tall, x, y } of plans) {
      const live = game.input.active.find((l) => l.target.id === p.id);
      const dim = typing && !live;
      const edge = live ? C.gold : deer ? '#c8401e' : undefined;
      drawCard(sc, x, y, card, h, { edge, live: !!live, paper: dim ? '#d3c09a' : undefined });
      drawWord(sc, word, live?.matcher as unknown as FlickMatcher | undefined, x + card / 2, y + pad / 2 + 0.2, { ink: dim ? '#6a5434' : undefined });
      const hx = side ? x + card - 1 : x + 2;
      const hy = side ? y : y - 10;
      drawSeal(sc, hx, hy, hw, 12, deer ? '#7a1f14' : '#3a2414', deer ? '#ffb070' : '#c79a52');
      this.art?.drawIcon(sc, 'icons-dishes', ICON_INDEX.meat, hx + 1.5, hy + 1.3, 9.5);
      sc.T(head, hx + 11.5, hy + 2, 8, '#fff0d8');
      // どの獲物の札かを示す短い三角。札のふちから獲物の手前までで止め、字にも体にもかけない
      if (!deer) {
        const cx = Math.max(x + 5, Math.min(x + card - 5, pos.x));
        drawTail(sc, cx, y + h, TAIL, live ? C.gold : '#3a2012');
      } else {
        const right = x >= pos.x + 14;
        if (!right && x + card > pos.x - 18) continue; // 反対側へ移る途中
        const cy = Math.max(y + 7, Math.min(y + h - 7, pos.y - tall * 0.62));
        for (let k = 0; k < TAIL; k++) sc.PR(right ? x - 1 - k : x + card + k, cy - (TAIL - k) + 0.5, 1, (TAIL - k) * 2 - 1, edge ?? '#3a2012');
      }
    }
    if (!game.prey.length && !this.shout) this.hint(sc, '獲物が来るのを待とう…', e.y1 - 34);
  }

  /** かりの札の横の位置。同じ通り道の札は、獲物と同じ左右の順に並べ、動きは少し遅れてついていく */
  private placeLabels(plans: { p: Prey; pos: { x: number }; w: number; x: number }[], min: number, max: number) {
    const dt = Math.max(0, Math.min(0.1, this.time - this.slideAt));
    this.slideAt = this.time;
    for (const band of new Set(plans.map((q) => q.p.band))) {
      const row = plans.filter((q) => q.p.band === band).sort((a, b) => a.pos.x - b.pos.x);
      // 中と手前の通り道では、左端のおやじに重ねない
      const left = band === 0 ? min : Math.max(min, 48);
      const xs = placeRow(row.map((q) => ({ x: q.pos.x, w: q.w, deer: q.p.kind === 'deer' })), left, max);
      row.forEach((q, i) => {
        const want = xs[i] - q.pos.x;
        const now = this.shiftOf.get(q.p.id) ?? want;
        const next = now + (want - now) * Math.min(1, dt * 14);
        this.shiftOf.set(q.p.id, next);
        q.x = Math.max(min, Math.min(max - q.w, q.pos.x + next));
      });
    }
    for (const id of [...this.shiftOf.keys()]) if (!plans.some((q) => q.p.id === id)) this.shiftOf.delete(id);
  }

  private gatheringUi(sc: Screen, game: GatheringGame) {
    const typing = game.input.typed.length > 0;
    const W = GARDEN.cell(sc.ext.w) - 3;
    for (const s of game.sprouts) {
      const pos = this.L.gathering.slots[s.slot];
      const live = game.input.active.find((l) => l.target.id === s.id);
      const dim = typing && !live;
      const bad = !s.ing;
      const word = wordBox(sc, s.word.text, s.word.kana, W - 7, WORD.card);
      const h = 7.5 + word.h;
      const x = pos.x - W / 2;
      const y = pos.y - 25 - h;
      drawCard(sc, x, y, W, h, { edge: bad ? '#8a55c4' : '#5c9a52', live: !!live, paper: bad ? (live ? '#f0e2ff' : '#dcc8f0') : dim ? '#d3c09a' : undefined });
      drawWord(sc, word, live?.matcher as unknown as FlickMatcher | undefined, pos.x, y + 3, { ink: bad ? '#6a3a94' : dim ? '#6a5434' : undefined });
      // 取れる数（毒は注意）は、札の右肩に付ける
      const head = bad ? '毒！打たない' : `×${procurementReward('gathering', rewardKeys(s.word.kana), false, game.difficulty.id)}`;
      const hw = sc.W(head, 8) + 7;
      drawSeal(sc, x + W - hw - 1, y - 9, hw, 12, bad ? '#4a1f6a' : '#24482a', bad ? '#d8a8ff' : '#8fd08a');
      sc.T(head, x + W - hw / 2 - 1, y - 7, 8, '#ffffff', 'center');
      sc.PR(x + 4, y + h - 4, W - 8, 2, '#b99f70');
      sc.PR(x + 4, y + h - 4, (W - 8) * Math.max(0, s.life / s.maxLife), 2, bad ? '#7a4ab0' : '#3f8a44');
    }
  }

  private tradingUi(sc: Screen, game: TradingGame) {
    const lot = game.lot;
    const e = sc.ext;
    const y = Math.max(e.y0 + 44, 122);
    const next = (yy: number) => {
      const t = `つぎ：${game.next.word.text}`;
      const w = sc.W(t, 9) + 26;
      sc.panel(CX - w / 2, yy, w, 15, 'rgba(30,19,26,0.94)', C.gold2);
      this.art?.drawIcon(sc, 'icons-dishes', ICON_INDEX[game.next.item], CX - w / 2 + 4, yy + 1.5, 12);
      sc.T(t, CX + 8, yy + 3, 9, C.cream, 'center');
    };
    if (lot.outcome !== 'open') { next(y + 16); return; }
    const { x, w, h } = this.big(sc, lot.word.text, lot.word.kana, game, y, C.gold2, 24);
    this.art?.drawIcon(sc, 'icons-dishes', ICON_INDEX[lot.item], x + 3, y + 2, 13);
    sc.T(`×${procurementReward('trading', rewardKeys(lot.word.kana), false, game.difficulty.id)}`, x + w - 5, y + 4, 10, '#a8301a', 'right');
    const live = game.input.active[0];
    const mine = live ? (live.matcher as unknown as FlickMatcher).kanaPos / lot.word.kana.length : 0;
    sc.panel(x, y + h, w, 21, '#1e131a', C.gold2);
    for (const [k, label, v, col] of [[0, '自分', mine, C.teal3], [1, '相手', lot.rival, C.red3]] as const) {
      sc.T(label, x + 5, y + h + 2.5 + k * 9, 7.5, col);
      sc.PR(x + 26, y + h + 4 + k * 9, w - 32, 4.5, C.ink);
      sc.PR(x + 26, y + h + 4 + k * 9, (w - 32) * Math.min(1, v), 4.5, col);
    }
    next(y - 18);
  }
}
