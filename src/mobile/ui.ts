// 画面全体の組み立て。営業中は「帯・店内・調達・打ちかけ・キー」、ほかは店を背景にした1枚の画面を重ねる。
import { tutorialText } from './tutorial';
import { Hud } from './hud';
import { Icons, Sheet, esc } from './dom';
import type { PortraitScreen } from './screen';
import type { MobileGame } from './game';
import { buildScreen } from './screens';
import { buildRunPick } from './screensRun';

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

  constructor(readonly g: MobileGame, readonly root: HTMLElement, stage: HTMLElement) {
    this.icons = new Icons(() => g.art);
    this.hud = new Hud(g, this.icons);
    const after = () => { g.menu.reset(); };
    this.sheet = new Sheet('sheet', after);
    this.dialog = new Sheet('dialog', after);
    this.coach.className = 'coach';
    this.coach.hidden = true;
    this.turn.className = 'turn';
    this.turn.innerHTML = '<p>画面を縦にすると遊べます</p>';
    stage.append(this.hud.chips, this.hud.voice, this.coach);
    root.prepend(this.hud.bar);
    root.append(this.hud.trips, this.hud.typed, g.pad.el, this.sheet.el, this.dialog.el, this.turn);
    // 選択・長押しのメニュー・2本指の拡大・引っぱっての更新を止める（送れる所は残す）
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    root.addEventListener('dblclick', (e) => e.preventDefault());
  }

  miss() {
    this.hud.miss();
    navigator.vibrate?.(this.g.settings.fxLevel === 0 ? 0 : 25);
  }

  update() {
    const g = this.g;
    const loading = g.artState === 'loading';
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
      const p = Math.round(g.artProgress * 100);
      this.sheet.show('load', p, () => `<div class="body load"><h1 class="logo">タイピング酒場</h1><p>お店の準備中… ${p}%</p><div class="gauge"><i style="width:${p}%"></i></div></div>`);
      return;
    }
    if (play) {
      (g.sc as PortraitScreen).setUnder(0);
      this.sheet.hide();
      this.hud.update();
      this.updateCoach();
      this.updateDialog();
      return;
    }
    this.dialog.hide();
    this.coach.hidden = true;
    buildScreen(this);
    const low = this.sheet.el.querySelector<HTMLElement>('.title .counter') ?? (view === 'try' ? g.pad.el : null);
    (g.sc as PortraitScreen).setUnder(low?.offsetHeight ?? 0);
  }

  /** れんしゅうの手順の札 */
  private updateCoach() {
    const g = this.g;
    const t = g.tutorial;
    const on = !!t && t.step !== 'done' && !g.paused;
    this.coach.hidden = !on;
    if (!on) return;
    const { title, text } = tutorialText(t);
    const html = `<b>${esc(title)}</b><p>${text}</p>`;
    if (this.coach.dataset.h !== title + text) {
      this.coach.dataset.h = title + text;
      this.coach.innerHTML = html;
    }
    this.root.dataset.step = t.step;
  }

  private updateDialog() {
    const g = this.g;
    if (!g.tutorial) delete this.root.dataset.step;
    if (g.paused || g.tutorial?.step === 'done') {
      const done = !g.paused;
      const items = g.menuItems();
      const note = done ? '本番は3分間。調達に出ている間も時計は進むので、素材が尽きる前に取りに行くのがコツです。'
        : g.runUI.inRun ? `中断すると、${(g.runUI.run?.day ?? 0) + 1}日目は開店からやり直しになります。` : '';
      this.dialog.show(done ? 'done' : 'pause', [items.map((i) => i.text), done], (u) => `<div class="box"><h2>${done ? '練習はおしまい！' : '一時停止中'}</h2>${note ? `<p>${note}</p>` : ''}<div class="stack">${items.map((it, i) => u.btn(esc(MENU_NAME[it.kana] ?? it.text), () => { g.sound.select(); it.act(); }, { cls: i ? 'b' : 'b main' })).join('')}</div></div>`);
      return;
    }
    if (g.runUI.pick) { buildRunPick(this, this.dialog); return; }
    this.dialog.hide();
  }
}

/** ひらがなの打つ言葉を、ボタンの言い方にする */
export const MENU_NAME: Record<string, string> = {
  さいかい: '営業にもどる', やりなおす: 'はじめからやりなおす', やめる: 'やめてタイトルへ', たいとる: 'タイトルへ',
  もういちど: 'もういちど', はじめる: 'はじめる', ぽすと: 'X にポスト', らんきんぐ: 'ランキング', ふくびき: 'ふくびき（引ける！）',
};
