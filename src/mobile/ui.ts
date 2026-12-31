// 画面全体の組み立て。営業中は「帯・店内・調達・打ちかけ・キー」、ほかは店を背景にした1枚の画面を重ねる。
import { DIFFICULTIES } from '../core/shopConfig';
import { tutorialText } from './tutorial';
import { doorProgress, openDoor } from './door';
import { Hud } from './hud';
import { Icons, Sheet, esc } from './dom';
import { wrapPhrases } from './phrases';
import { pixel, type PixelName } from './pixels';
import type { PortraitScreen } from './screen';
import type { MobileGame } from './game';
import { buildScreen } from './screens';
import { buildRunPick } from './screensRun';
import { SwipeBack, type BackAct } from './swipe';

export class MobileUI {
  readonly icons: Icons;
  readonly hud: Hud;
  /** 周辺画面（全体を覆う） */
  readonly sheet: Sheet;
  /** 営業の上に重ねる小さな窓（一時停止・練習の終わり・方針えらび） */
  readonly dialog: Sheet;
  private readonly coach = document.createElement('aside');
  private readonly turn = document.createElement('div');
  private view = '';
  private lastMode = '';
  private asking: { title: string; text: string; yes: string; act: () => void } | null = null;
  /** 横向きで高さが足りない（遊べないので「縦にして」と出す） */
  private readonly low = window.matchMedia('(orientation: landscape) and (max-height: 340px)');
  private guarded = false;

  constructor(readonly g: MobileGame, readonly root: HTMLElement, stage: HTMLElement) {
    this.icons = new Icons(() => g.art);
    this.hud = new Hud(g, this.icons);
    const after = () => { g.menu.reset(); };
    this.sheet = new Sheet('sheet', after);
    this.dialog = new Sheet('dialog', after);
    this.coach.className = 'coach';
    this.coach.hidden = true;
    this.turn.className = 'turn';
    this.turn.innerHTML = '<div class="sign"><i class="phone"></i><p>画面を縦にすると遊べます</p></div>';
    stage.append(this.hud.chips, this.hud.voice, this.coach);
    root.prepend(this.hud.bar);
    root.append(this.hud.orders, this.hud.trips, this.hud.typed, g.pad.el, this.sheet.el, this.dialog.el, this.turn);
    new SwipeBack(root, (at) => this.swipeTo(at));
    // 選択・長押しのメニュー・2本指の拡大・引っぱっての更新を止める（送れる所は残す）
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    root.addEventListener('dblclick', (e) => e.preventDefault());
    window.addEventListener('popstate', () => {
      if (!this.guarded) return;
      this.guarded = false;
      g.back();
    });
  }

  /** 右へなでたときの戻り先。見えている「もどる」「店に戻る」と同じ動きだけをする */
  private swipeTo(at: HTMLElement): BackAct | null {
    if (at.closest('.pad, .level, input, textarea, a') || !this.dialog.el.hidden) return null;
    if (this.view === 'play') {
      const home = this.hud.homeButton;
      return this.g.trip?.phase === 'game' && !home.disabled ? { label: '店に戻る', act: () => home.click() } : null;
    }
    const back = this.sheet.el.hidden ? null : this.sheet.el.querySelector<HTMLElement>('.back');
    return back ? { label: 'もどる', act: () => back.click() } : null;
  }

  /** 取り消せない操作の前に確かめる */
  ask(title: string, text: string, yes: string, act: () => void) {
    this.asking = { title, text, yes, act };
  }

  closeAsk() {
    const open = !!this.asking;
    this.asking = null;
    return open;
  }

  /** 端末の「戻る」で、営業中にページごと離れないようにする（タイトルでは、ふつうに離れられる） */
  private guard() {
    const deep = this.g.mode !== 'title' && this.g.mode !== 'intro' && this.g.artState !== 'loading';
    if (deep === this.guarded) return;
    this.guarded = deep;
    if (deep) history.pushState({ sakaba: 1 }, '');
    else if (history.state?.sakaba) history.back();
  }

  miss() {
    this.hud.miss();
    navigator.vibrate?.(this.g.settings.fxLevel === 0 ? 0 : 25);
  }

  update() {
    const g = this.g;
    const loading = g.artState === 'loading';
    this.guard();
    if (this.low.matches) g.autoPause();
    const play = !loading && g.mode === 'play' && !!g.shop;
    const view = loading ? 'load' : play ? 'play' : g.trying ? 'try' : 'menu';
    if (view !== this.view) {
      this.view = view;
      this.root.dataset.view = view;
      g.pad.release();
      (g.sc as { fit(): void }).fit();
    }
    if (g.mode !== this.lastMode) {
      this.lastMode = g.mode;
      this.root.dataset.mode = g.mode;
      g.pad.guide(null);
    }
    if (loading) {
      doorProgress(g.artProgress);
      return;
    }
    openDoor();
    this.warnArt();
    if (play) {
      (g.sc as PortraitScreen).setUnder(0);
      this.sheet.hide();
      this.hud.update();
      this.updateCoach();
      this.updateDialog();
      return;
    }
    if (!this.showAsk()) this.dialog.hide();
    this.coach.hidden = true;
    buildScreen(this);
    const low = this.sheet.el.querySelector<HTMLElement>('.title .counter') ?? (view === 'try' ? g.pad.el : null);
    // 横向きでは札やキーが右に並ぶので、店内は上げない
    const sc = g.sc as PortraitScreen;
    const board = innerWidth > innerHeight ? this.sheet.el.querySelector<HTMLElement>('.title .board') : null;
    // 横向きのタイトルでは、看板と記録の下におやじの顔が見える所まで、店内を下げる
    if (board) sc.showBelow(board.getBoundingClientRect().bottom);
    else sc.setUnder(low && low.offsetWidth > innerWidth * 0.8 ? low.offsetHeight : 0);
  }

  /** 店の絵を読めなかったとき：遊べるが見た目が欠けるので、読み直すボタンを出す */
  private artWarned = false;
  private warnArt() {
    if (this.artWarned || this.g.artState !== 'failed' || this.root.querySelector('.art-warn')) return;
    const bar = document.createElement('div');
    bar.className = 'art-warn';
    bar.setAttribute('role', 'alert');
    bar.innerHTML = '<span>絵を読み込めませんでした</span><button type="button">もう一度</button><button type="button" class="x" aria-label="閉じる">×</button>';
    const [again, close] = bar.querySelectorAll('button');
    again.addEventListener('click', () => location.reload());
    close.addEventListener('click', () => { this.artWarned = true; bar.remove(); });
    this.root.append(bar);
  }

  /** れんしゅうの手順の札 */
  private updateCoach() {
    const g = this.g;
    const t = g.tutorial;
    const on = !!t && t.step !== 'done' && !g.paused && g.trip?.phase !== 'intro'; // 出発の知らせには重ねない
    this.coach.hidden = !on;
    if (!on) return;
    const { title, text } = tutorialText(t);
    const html = `<b>${esc(title)}</b><p>${text}</p>`;
    if (this.coach.dataset.h !== title + text) {
      this.coach.dataset.h = title + text;
      this.coach.innerHTML = html;
      wrapPhrases(this.coach);
    }
    this.root.dataset.step = t.step;
  }

  private showAsk() {
    const a = this.asking;
    if (!a) return false;
    this.dialog.show('ask', [a.title], (u) => `<div class="box wood hang"><h2>${esc(a.title)}</h2><p>${esc(a.text)}</p><div class="stack">${u.btn('もどる', () => { this.g.sound.select(); this.asking = null; }, { cls: 'b main' })}${u.btn(esc(a.yes), () => { this.g.sound.select(); this.asking = null; a.act(); }, { cls: 'b danger' })}</div></div>`);
    return true;
  }

  private updateDialog() {
    const g = this.g;
    if (this.showAsk()) return;
    if (!g.tutorial) delete this.root.dataset.step;
    if (g.paused || g.tutorial?.step === 'done') {
      const done = !g.paused;
      const items = g.menuItems();
      // はじめての人は、選ぶ画面をはさまず、そのまま「やさしい」の営業へ進める
      if (done && !DIFFICULTIES.some((d) => g.store.loadBest(d.id))) items.splice(0, 1, { text: '「やさしい」で開店する', kana: '', act: () => g.startFirst() }, { ...items[0], text: '営業をえらぶ', kana: '' });
      const note = done ? '本番は3分間。素材を取りに行く間も、時計は進みます。'
        : g.runUI.inRun ? `中断すると、${(g.runUI.run?.day ?? 0) + 1}日目は開店からやり直しです。` : '';
      const run = (it: (typeof items)[number]) => () => {
        g.sound.select();
        const sure = !g.tutorial && SURE[it.kana];
        if (sure) this.ask(sure[0], sure[1], sure[2], it.act); else it.act();
      };
      const pic: Record<string, PixelName> = { やりなおす: 'redo', やめる: 'door', たいとる: 'door', もういちど: 'redo', れんしゅう: 'redo' };
      this.dialog.show(done ? 'done' : 'pause', [items.map((i) => i.text), done], (u) => {
        const [first, ...rest] = items;
        // 音と演出は「いまどうなっているか」を札に出し、店じまいの操作とは段を分ける
        const isSet = (i: (typeof items)[number]) => /[：:]/.test(i.text);
        const tile = (i: (typeof items)[number]) => {
          const [name, now] = i.text.split(/[：:]/);
          return u.btn(`${pixel(isSet(i) ? (/おと|音/.test(name) ? soundPic(g.volume) : fxPic(g.settings.fxLevel)) : pic[i.kana] ?? 'lamp')}<span>${isSet(i) ? `${name === 'おと' ? '音' : esc(name)}<strong>${esc(now)}</strong>` : esc(TILE_NAME[i.kana] ?? MENU_NAME[i.kana] ?? i.text)}</span>`, run(i), { cls: `tile${isSet(i) ? ` set-tile${/なし|ひかえめ/.test(now) ? ' off' : ''}` : ''}` });
        };
        const sets = rest.filter(isSet);
        const outs = rest.filter((i) => !isSet(i));
        return `<div class="box wood hang rest"><h2>${done ? '練習はおしまい！' : 'ひと休み中'}</h2>
          <div class="rest-pic">${this.icons.img('family-wife', 0)}${pixel('mug')}${this.icons.img('family-daughter', 0)}</div>${note ? `<p>${note}</p>` : ''}
          ${u.btn(`${pixel('mug')}<span>${esc(MENU_NAME[first.kana] ?? first.text)}</span>`, run(first), { cls: 'b main big plate-btn' })}
          ${sets.length ? `<div class="tiles">${sets.map(tile).join('')}</div>` : ''}${outs.length ? `<div class="tiles outs">${outs.map(tile).join('')}</div>` : ''}</div>`;
      }, done ? 0.6 : 0); // 練習の最後の料理を打っていた指で決まらないように待つ
      return;
    }
    if (g.runUI.pick) { buildRunPick(this, this.dialog); return; }
    this.dialog.hide();
  }
}

/** 一時停止の窓で、いまの営業が消える操作（押しまちがいを防ぐ） */
const SURE: Record<string, [string, string, string] | undefined> = {
  やりなおす: ['はじめからやりなおす？', 'いまの営業の売上は残りません。', 'やりなおす'],
  やめる: ['営業をやめる？', 'いまの営業の売上は残りません。', 'やめてタイトルへ'],
};

/** いまの音量・演出の強さが、絵だけで分かるようにする */
export const soundPic = (level: number) => `sound${Math.max(0, Math.min(3, level))}` as PixelName;
export const fxPic = (level: number): PixelName => (level === 0 ? 'calm' : 'spark');

/** 一時停止の札に収まる短い言い方 */
const TILE_NAME: Record<string, string> = { やりなおす: 'やりなおす', やめる: 'タイトルへ' };

/** ひらがなの打つ言葉を、ボタンの言い方にする */
export const MENU_NAME: Record<string, string> = {
  さいかい: '営業にもどる', やりなおす: 'はじめからやりなおす', やめる: 'やめてタイトルへ', たいとる: 'タイトルへ',
  もういちど: 'もういちど', はじめる: 'はじめる', ぽすと: 'X にポスト', らんきんぐ: 'ランキング', ふくびき: '福引',
};
