// 画面を右へなでると戻る。「もどる」や「店に戻る」に指を伸ばさなくても、画面のどこからでも戻れる。

/** 【戻ると決まる距離】px。これより手前で離せば、何も起きない */
export const SWIPE_PX = 72;
/** 【なで始めとみなす距離】px。ここから矢印を出す */
const START_PX = 14;
/** 端末の「端からなでて戻る」と二重に動かないよう、左端は受け付けない */
const EDGE_PX = 22;

/** 使い方を知らせ終えた印 */
const TIP_KEY = 'sakaba-flick-swipe-tip';

export interface BackAct { label: string; act: () => void }

export class SwipeBack {
  readonly el = document.createElement('div');
  private from: { id: number; x: number; y: number; back: BackAct; on: boolean } | null = null;
  private muteUntil = 0;

  /** back：いま戻れる操作（なければ null）。触れた場所によって変わる */
  constructor(private readonly root: HTMLElement, private readonly back: (at: HTMLElement) => BackAct | null) {
    this.el.className = 'swipe';
    this.el.hidden = true;
    this.el.setAttribute('aria-hidden', 'true');
    this.el.innerHTML = '<i>◀</i><b></b>';
    root.append(this.el);
    root.addEventListener('pointerdown', (e) => this.down(e), true);
    root.addEventListener('pointermove', (e) => this.move(e), true);
    root.addEventListener('pointerup', (e) => this.up(e), true);
    root.addEventListener('pointercancel', () => this.end(), true);
    // なで終えた指の下のボタンを押したことにしない
    root.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.back')) this.tip();
      if (!e.detail || performance.now() > this.muteUntil) return;
      e.stopPropagation();
      e.preventDefault();
    }, true);
  }

  private down(e: PointerEvent) {
    // 新しく触れた指のタップは、なで終えた直後でも受け付ける
    this.muteUntil = 0;
    // 2本目の指が触れたら、なでる操作とはみなさない
    if (this.from) { this.end(); return; }
    if (e.clientX < EDGE_PX) return;
    const back = this.back(e.target as HTMLElement);
    if (back) this.from = { id: e.pointerId, x: e.clientX, y: e.clientY, back, on: false };
  }

  private move(e: PointerEvent) {
    const f = this.from;
    if (!f || f.id !== e.pointerId) return;
    const dx = e.clientX - f.x;
    const dy = Math.abs(e.clientY - f.y);
    if (!f.on) {
      // 縦に送る指・左へ動く指は見送る
      if (dy > START_PX || dx < -START_PX) { this.from = null; return; }
      if (dx < START_PX || dx < dy * 1.5) return;
      f.on = true;
      this.el.querySelector('b')!.textContent = f.back.label;
      this.el.hidden = false;
    }
    const p = Math.max(0, Math.min(1, dx / SWIPE_PX));
    this.el.style.setProperty('--p', p.toFixed(3));
    this.el.style.top = `${Math.round(f.y - this.root.getBoundingClientRect().top)}px`;
    this.el.classList.toggle('go', p >= 1);
  }

  private up(e: PointerEvent) {
    const f = this.from;
    if (!f || f.id !== e.pointerId) return;
    this.move(e);
    const go = f.on && e.clientX - f.x >= SWIPE_PX;
    if (f.on) this.muteUntil = performance.now() + 350;
    this.end();
    if (!go) return;
    this.learned();
    f.back.act();
  }

  private learned() {
    try {
      if (localStorage.getItem(TIP_KEY)) return true;
      localStorage.setItem(TIP_KEY, '1');
      return false;
    } catch { return true; }
  }

  /** 周辺の画面で、ボタンで戻った最初の1回だけ（営業中は注文に重なるので出さない）、もっと楽な戻り方を知らせる */
  private tip() {
    if (this.learned()) return;
    const el = document.createElement('div');
    el.className = 'swipe-tip';
    el.setAttribute('role', 'status');
    el.textContent = '画面を右へなでても戻れます ▶▶';
    this.root.append(el);
    window.setTimeout(() => el.remove(), 3000);
  }

  private end() {
    this.from = null;
    this.el.hidden = true;
    this.el.classList.remove('go');
  }
}
