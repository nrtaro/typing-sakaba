// スマホ版の進行。営業・調達・記録・モードの規則は PC版の Game をそのまま使い、
// 画面と操作（フリックキー・タップ）だけを差し替える。
import type { Difficulty } from '../core/shopConfig';
import { FAMILY_NAME, INGREDIENT_NAME, RANKS, TRIPS, rankFor } from '../core/shopConfig';
import { dailyRanks } from '../core/flickStyle';
import { SaveStore } from '../core/save';
import { MOD, firstStroke, type FlickMatcher } from '../core/flick';
import { GatheringGame } from '../core/minigames';
import { Game, localStore } from '../ui/game';
import { C } from '../ui/palette';
import { lossCauseOf, type LossCause } from '../ui/runMode';
import { drawCheers } from '../ui/screens/title';
import type { ShopView } from '../ui/shopView';
import { PortraitScreen, MW } from './screen';
import { MobileShopView } from './shopView';
import { MobileMinigameView } from './tripView';
import { MobileRankingClient } from './rankingClient';
import { Keypad } from './keypad';
import { MobileSound } from './sound';
import type { MobileUI } from './ui';

/** 保存の名前に付ける印。PC版の ?slot= では使えない文字（~）を入れ、どの枠とも重ならないようにする */
export const MOBILE_APP = '~mobile';

export class MobileGame extends Game {
  readonly pad = new Keypad({ onKey: (k) => { this.press(k); return this.tapped; }, onBack: () => { this.press('Backspace'); }, onClear: () => { this.press(' '); }, onTouch: () => { if (this.playing || this.trying) this.sound.tick(); } });
  ui: MobileUI | null = null;

  protected override makeStore(slot: string) { return new SaveStore(localStore(), slot, MOBILE_APP); }
  protected override makeSound() { return new MobileSound(this.settings); }
  protected override makeScreen(canvas: HTMLCanvasElement) { return new PortraitScreen(canvas); }
  protected override makeRanking() { return new MobileRankingClient(); }
  override makeView(): ShopView { return new MobileShopView(); }
  override makeTripView() {
    const v = new MobileMinigameView();
    v.base = this.art;
    return v;
  }

  /** 外付けキーボードでは Esc の一時停止・戻るだけ受け付ける */
  override onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') super.onKey(e);
  }

  /** 営業以外の画面は、すべてにぎわう店を背景にする */
  override get overTavern() { return this.mode !== 'play'; }

  /** 営業・調達で打てる状態か */
  get playing() {
    return this.mode === 'play' && !!this.session && !this.paused && this.countdown <= 0 && this.tutorial?.step !== 'done' && !this.runUI.pick;
  }

  /** 開店したら、調達先の背景を1か所ずつ先に読む（遅い回線で、出発のたびに待たせない） */
  private warmed = false;
  private async warm() {
    this.warmed = true;
    for (const id of ['fishing', 'hunting', 'gathering', 'trading'] as const) await this.art?.ensureTrip(id).catch(() => {});
  }

  /** 【調達先の絵を待つ秒数】これを過ぎたら、地の色だけの場所で始める（返事のない通信で止まったままにしない） */
  private static readonly TRIP_WAIT = 6;
  private tripWait: { trip: unknown; since: number } | null = null;
  private giveUpArt(now: number) {
    const trip = this.mode === 'play' && !this.paused ? this.session?.trip : null;
    const art = this.tripView.art;
    if (trip?.phase !== 'intro' || !art || art.hasTrip(trip.game.kind)) { this.tripWait = null; return; }
    if (this.tripWait?.trip !== trip) this.tripWait = { trip, since: now };
    else if (now - this.tripWait.since > MobileGame.TRIP_WAIT * 1000) this.tripView.art = null;
  }

  private failed = '';
  /** 1コマの描画で失敗しても、次のコマから続ける（画面が止まって再読み込みしかなくなるのを防ぐ） */
  override frame(now: number) {
    if (!this.warmed && this.art && this.mode === 'play') void this.warm();
    this.giveUpArt(now);
    try { super.frame(now); } catch (e) {
      const name = String(e);
      if (name !== this.failed) { this.failed = name; reportError(e); }
      requestAnimationFrame((n) => this.frame(n));
    }
  }

  /** 端末の「戻る」：営業中は一時停止、ほかの画面では画面の「もどる」と同じ */
  back() {
    if (this.ui?.closeAsk()) return;
    if (this.mode === 'play' && !this.runUI.pick) { if (this.tutorial?.step === 'done') this.toTitle(); else this.autoPause(); return; }
    super.onKey(new KeyboardEvent('keydown', { key: 'Escape' }));
  }

  /** 言葉を打って進む周辺画面（はじめの案内・試し打ち）か */
  get trying() {
    return this.mode === 'intro' || (this.mode === 'help' && this.helpPage === 0);
  }

  /** 案内・試し打ちで、ちがうキーを押した時刻（次に押すキーを強く見せる） */
  tryMissAt = -10;

  /** 同じキーを続けて押している途中の、いま出ているかな */
  private get tapped(): string {
    const input = this.playing ? (this.trip ? this.trip.game.input : this.shop!.input) : this.trying ? this.menu : null;
    const list = (input?.active ?? []).map((l) => l.matcher as unknown as FlickMatcher);
    // 1回目は、中央のかなで先へ進む言葉があれば、それを打っているとみなす
    const on = list.filter((m) => m.tapped && !m.needsMod);
    return on.find((m) => m.taps > 1)?.tapped ?? (on.length === list.length ? on[0]?.tapped ?? '' : '');
  }

  press(k: string) {
    this.sound.unlock();
    this.lastInput = this.t;
    if (this.playing) {
      const input = this.trip ? this.trip.game : this.shop!;
      const before = input === this.shop ? this.shop!.stats.missKeys : this.trip!.game.missKeys;
      this.session!.input(k);
      const after = input === this.shop ? this.shop!.stats.missKeys : this.trip?.game.missKeys ?? before;
      if (after > before) this.ui?.miss();
      this.drainEvents();
      return;
    }
    if (!this.trying) return;
    if (k === 'Backspace') { this.menu.backspace(); return; }
    if (k === ' ') { this.menu.reset(); return; }
    const r = this.menu.key(k);
    if (r.kind === 'miss') {
      this.sound.miss();
      this.ui?.miss();
      this.tryMissAt = this.t;
      return;
    }
    this.tryMissAt = -10;
    this.sound.key(this.menu.typed.length || 1);
    if (r.done.length) { r.done[0].data.act(); this.menu.reset(); }
  }

  /** この営業の前に、同じ難易度の記録がなかった */
  firstRecord = false;
  /** 閉店したときの、素材切れ・怒り・ミスの大きさ（Cのときの助言に使う） */
  cause: LossCause | null = null;

  override finish() {
    const d = this.session!.shop.difficulty.id;
    this.firstRecord = !(this.daily ? this.store.loadDailyBest(this.daily.date, d) : this.store.loadBest(d));
    this.cause = lossCauseOf(this.session!.shop.stats);
    super.finish();
    // ひがわりは、お題のきつさに合わせた基準でランクを付ける
    if (this.result?.daily) {
      const r = rankFor(this.result.score, this.rankDiff!);
      Object.assign(this.result, { rank: r.name, title: r.title });
    }
    // 1円も売れていない日は、更新として祝わない
    if (this.result && this.result.score <= 0) this.result.best = false;
  }

  private ranksOf: { key: unknown; diff: Difficulty } | null = null;
  /** いまの営業のランク基準（繁盛記と練習にはない） */
  get rankDiff(): Difficulty | null {
    const s = this.session;
    if (!s || this.runUI.inRun || this.tutorial) return null;
    if (this.ranksOf?.key !== s) this.ranksOf = { key: s, diff: this.daily ? dailyRanks(s.shop.difficulty, this.daily.conds) : s.shop.difficulty };
    return this.ranksOf.diff;
  }

  /** コンボの倍率がその営業ではじめて上がった時に、得を言葉で伝える */
  private multSeen: { key: unknown; at: number } = { key: null, at: 1 };
  private cheerCombo() {
    if (!this.playing || this.runUI.inRun) return;
    const m = this.shop!.multiplier;
    if (this.multSeen.key !== this.session) this.multSeen = { key: this.session, at: 1 };
    if (m <= this.multSeen.at) return;
    this.multSeen.at = m;
    this.view.say({ text: `コンボ${this.shop!.combo}！ 売上${m}倍`, t: 1.6, col: C.gold3 });
  }

  private rankSeen: { key: unknown; at: number } = { key: null, at: 0 };
  /** ランクの基準を越えた瞬間を祝う */
  private cheerRank() {
    const d = this.rankDiff;
    if (!d || !this.playing) return;
    const rank = rankFor(this.shop!.score, d);
    const at = RANKS.length - RANKS.indexOf(rank);
    if (this.rankSeen.key !== this.session) this.rankSeen = { key: this.session, at };
    if (at <= this.rankSeen.at) return;
    this.rankSeen.at = at;
    this.sound.sparkle();
    this.view.say({ text: `ランク${rank.name}に届いた！`, t: 1.6, col: C.gold3 });
  }

  /** 練習のあと、そのまま「やさしい」の通常営業を始める */
  startFirst() {
    this.leavePlay();
    this.pickMode('normal');
    this.start('easy');
  }

  /** 調達から早めに戻る */
  tapHome() {
    if (!this.playing) return;
    this.session!.input('Enter');
    this.drainEvents();
  }

  override autoPause() {
    super.autoPause();
    this.pad.release();
  }

  override draw() {
    const sc = this.sc;
    if (this.artState === 'loading') {
      sc.clearScreen();
      this.ui?.update();
      return;
    }
    if (this.mode === 'play' && this.shop) {
      this.cheerRank();
      this.cheerCombo();
      if (this.trip?.phase === 'game' || this.trip?.phase === 'outro') {
        this.tripView.draw(sc, this.trip.game, this.shop, this.t, this.trip.phase === 'game');
      } else this.view.draw(sc, this.shop, this.t, false);
      if (this.trip && this.trip.phase !== 'game') this.drawTripSign();
      this.drawCountdownSign();
    } else if (this.demo) {
      this.demo.view.drawTavern(sc, this.demo.shop);
      // 近い席の声が重なって読めなくならないように、先に出た声だけを残す
      this.cheers = this.cheers.filter((c, i, all) => !all.slice(0, i).some((o) => Math.abs(o.x - c.x) < 46 && Math.abs(o.y - o.t * 14 - (c.y - c.t * 14)) < 13));
      // 声の字は、店が見えているタイトルだけに出す（ほかの画面の文に透けて混ざらないように）
      if (this.mode === 'title') drawCheers(this);
      // 祝う場面では、店の灯りを落としすぎない
      const glad = this.mode === 'result' || (this.mode === 'run' && ['day', 'end'].includes(this.runUI.screen));
      sc.cover('#170e0a', this.mode === 'title' ? 0.12 : glad ? 0.22 : 0.55);
    } else sc.clearScreen();
    this.pad.aid = !!this.settings.keyAid;
    this.ui?.update();
  }

  /** 見えている範囲の中心（縦） */
  private get midY() {
    const e = this.sc.ext;
    return (e.y0 + e.y1) / 2;
  }

  /** 調達への出発と、帰ってきたときの知らせ */
  private drawTripSign() {
    const sc = this.sc;
    const away = this.shop!.away;
    const trip = this.trip!;
    if (!away) return;
    const y = this.midY - 30;
    sc.cover(C.bg, 0.45);
    sc.panel(16, y, MW - 32, 52, 'rgba(42,27,38,0.96)', C.gold);
    if (this.art) this.art.drawHead(sc, `family-${away.who}`, 0, 24, y + 8, 36, 0.5);
    // 帰りの札の下から、直前の掛け声をはみ出させない
    if (trip.phase === 'outro') this.tripView.shout = null;
    if (trip.phase === 'intro') {
      sc.TB(`${FAMILY_NAME[away.who]}が${away.place}へ`, 70, y + 9, 13, C.gold3, 'left');
      sc.TB(`${away.act}に出かけた！`, 70, y + 29, 12, C.w, 'left');
      return;
    }
    const gains = trip.game.result().gains;
    sc.TB(trip.earlyReturn ? `${FAMILY_NAME[away.who]}が戻った！` : `${FAMILY_NAME[away.who]}「ただいま！」`, 70, y + 9, 12, C.gold3, 'left');
    const text = away.gives.map((id) => `${INGREDIENT_NAME[id]}+${Math.max(trip.earlyReturn ? 0 : away.minimum[id] ?? 0, gains[id] ?? 0)}`).join('　');
    sc.TB(text, 70, y + 29, sc.fitSize(text, 12, 146), C.w, 'left');
  }

  private drawCountdownSign() {
    const sc = this.sc;
    const cx = MW / 2;
    const cy = this.midY;
    if (this.countdown > 0) {
      const n = Math.ceil(this.countdown);
      const p = 1 - (this.countdown - (n - 1));
      const size = 64 * (p < 0.15 ? 1.6 - (p / 0.15) * 0.6 : 1 - (p - 0.15) * 0.15);
      sc.cover(C.bg, 0.45);
      sc.radialGlow(cx, cy, 40 + p * 80, '#ffd25c', 0.5 * (1 - p));
      sc.TB(String(n), cx, cy - size / 2, size, '#ffe7a6', 'center', '#3a1408', Math.min(1, (1 - p) * 4));
      sc.TB('開店まで', cx, cy - 56, 13, C.cream, 'center', C.ink);
      return;
    }
    if (this.goShown > 0) {
      const p = 1 - this.goShown / 0.9;
      const a = Math.min(1, this.goShown * 3);
      const size = 40 * (p < 0.12 ? 0.6 + (p / 0.12) * 0.6 : 1.2 - Math.min(0.2, (p - 0.12) * 0.5));
      sc.radialGlow(cx, cy, 50 + p * 120, '#ffb45a', 0.55 * a);
      sc.TB('開店！', cx, cy - size / 2, size, '#ffd25c', 'center', '#3a1408', a);
    }
  }

  /** 自動の通しプレイ用：今の場面で次に押すキー（毒と、素材の足りない注文は選ばない。出せる注文がなければ、足りない素材の調達へ） */
  nextKey(): string | null {
    const target = this.trip?.phase === 'game' ? this.trip.game : this.trip ? null : this.shop;
    if (!target) return null;
    const seats = this.shop!.seats.filter((s) => s?.state === 'wait');
    const lack = seats.every((s) => this.shop!.canMake(s!.dish).length) ? seats[0] && this.shop!.canMake(seats[0].dish)[0] : undefined;
    const ok = (t: { id: string }) => {
      if (target instanceof GatheringGame) return !!target.sprouts.find((s) => s.id === t.id)?.ing;
      if (target !== this.shop) return true;
      if (lack && t.id.startsWith('trip:')) return TRIPS.some((x) => t.id === `trip:${x.id}` && x.gives.includes(lack));
      const g = t.id.startsWith('seat:') ? target.seats[Number(t.id.slice(5))] : null;
      return !!g && !target.canMake(g.dish).length;
    };
    const live = target.input.active.find((l) => ok(l.target)) ?? target.input.active[0];
    if (live) return (live.matcher as unknown as { strokes: string }).strokes[0] ?? MOD;
    const next = (target.targets() as { id: string; kana: string }[]).find(ok);
    return next ? firstStroke(next.kana) : null;
  }
}
