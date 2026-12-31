// 自作のフリックキー。指ごとに動きを追い、文字が決まったら onKey を呼ぶ。
import { pixel } from './pixels';
import { KEYS, MOD, flickDir, type Dir } from '../core/flick';

/** 【はじいたとみなす距離】px。18では短いはじきが「あ」の段になったので縮めた（2027-01-01 の公開後の感想から。実機で決める） */
export const FLICK_PX = 12;

/** 【はじきをやめたとみなす距離】px と【戻してから待つ時間】ms。離すときに指が少し戻っただけでは取り消さない */
const CANCEL_PX = 6;
const CANCEL_MS = 150;

/** 【両わきのキーを狭く見る幅】px。かなを打つ指が少しはみ出しても、⌫や全消しにしない */
const SIDE_INSET = 16;

/** 【全消しをやめられる距離】px。触れたまま、これより動かして離すと消えない */
const CLEAR_SLOP = 30;

/** 【長押しとみなす時間】ms。4方向のかなを、キーのまわりに出す */
export const HOLD_MS = 500;

/** 【続けて押したかなを見せておく時間】ms */
const TAP_SHOW_MS = 900;

export interface KeypadHandlers {
  /** 同じキーを続けて押している途中なら、いま出ているかなを返す（あ→い→う） */
  onKey(key: string): unknown;
  onBack(): void;
  onClear(): void;
  /** 指が触れた瞬間（音で受け付けを知らせる） */
  onTouch?(): void;
}

interface Touch { btn: HTMLElement; chars: string[]; x: number; y: number; dir: Dir; /** 最後にはじいた形だった時刻 */ at: number; hold: number }
interface Command { btn: HTMLElement; x: number; y: number; flick?: () => void; up?: () => void }
interface PadKey { el: HTMLElement; side: number; down(e: PointerEvent): void }

export class Keypad {
  readonly el = document.createElement('div');
  private readonly touches = new Map<number, Touch>();
  private readonly commands = new Map<number, Command>();
  private readonly all: PadKey[] = [];
  private readonly pop = document.createElement('div');
  private readonly keys: { el: HTMLElement; chars: string[] }[] = [];
  private guided = '';
  private fade = 0;
  private marked = '';
  private readonly modKey: HTMLElement;

  constructor(private readonly on: KeypadHandlers) {
    this.el.className = 'pad';
    this.pop.className = 'pop';
    this.pop.hidden = true;
    const kana = (i: number) => this.button(KEYS[i], KEYS[i][0] === MOD ? '小゛゜' : KEYS[i][0]);
    // どちらの手でも届くように、「1文字消す」と「全消し」は左右の両方に置く
    const back = (side: string) => this.command(`${pixel('del')}<small>◀全消し</small>`, '1文字消す。左へはじくと全部消す', `del ${side}`, () => on.onBack(), () => on.onClear());
    const clear = (side: string) => this.command(`${pixel('broom')}<small>全消し</small>`, '打ちかけを全部消す', `clear ${side}`, null, undefined, () => on.onClear());
    const mod = this.modKey = kana(9);
    mod.classList.add('mod');
    // 「ー」は料理名によく出るので、1回押すだけのキーも置く（わ行の右はじきでも打てる）
    // かなの3列を画面の中央に置き、両わきに同じ幅の列を付ける（スマホの標準のかなキーと同じ並び）
    this.el.append(back('left'), clear('left'), kana(0), kana(1), kana(2), kana(3), kana(4), kana(5), kana(6), kana(7), kana(8), mod, kana(10), this.button(['ー'], 'ー'), back('right'), clear('right'), this.pop);
    // 触れた所にいちばん近いキーが受け取る（キーとキーの間に触れても、必ずどれかが反応する）
    this.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.pick(e)?.down(e);
    });
    this.el.addEventListener('pointermove', (e) => this.move(e));
    this.el.addEventListener('pointerup', (e) => { this.move(e); this.lift(e.pointerId); this.endCommand(e); });
    this.el.addEventListener('pointercancel', (e) => { this.drop(e.pointerId); this.endCommand(null, e.pointerId); });
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    // iOS：続けて触ったときの拡大や文字の選択を止める
    this.el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  }

  /** 触れた点にいちばん近いキー。両わきのキーは、かなの側を狭く見る */
  private pick(e: PointerEvent): PadKey | undefined {
    let best: PadKey | undefined;
    let min = Infinity;
    for (const k of this.all) {
      const r = k.el.getBoundingClientRect();
      if (!r.width) continue;
      const left = r.left + (k.side > 0 ? SIDE_INSET : 0);
      const right = r.right - (k.side < 0 ? SIDE_INSET : 0);
      const d = Math.hypot(Math.max(left - e.clientX, 0, e.clientX - right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
      if (d < min) { min = d; best = k; }
    }
    return best ?? this.all.find((k) => k.el.contains(e.target as Node));
  }

  /** 次に打つ字のキーを光らせ、はじく向きを示す。show が false なら何も出さない */
  guide(key: string | null, show = false) {
    const want = key && show ? key : '';
    if (want === this.guided) return;
    this.guided = want;
    let found = false;
    // 「ー」は専用のキーを優先して案内する
    for (const k of [...this.keys].reverse()) {
      const d = found || !want ? -1 : k.chars.indexOf(want);
      if (d >= 0) found = true;
      k.el.classList.toggle('hint', d >= 0);
      if (d >= 0) k.el.dataset.dir = String(d);
      else delete k.el.dataset.dir;
    }
  }

  /** 4方向のかなを、いつもキーに書いておく（設定で選べる） */
  set aid(on: boolean) {
    if (this.el.classList.contains('aid') !== on) this.el.classList.toggle('aid', on);
  }

  /** 「小゛゜」が要る間、キーの字をその印に変えて光らせる（mark が null なら元に戻す） */
  mark(m: { mark: string; left: number } | null) {
    const want = m ? m.mark + m.left : '';
    if (want === this.marked) return;
    this.marked = want;
    this.modKey.classList.toggle('call', !!m);
    this.modKey.querySelector('b')!.innerHTML = m ? `<span class="${m.mark === '小' ? '' : 'dm'}">${m.mark}</span>${m.left > 1 ? `<i>×${m.left}</i>` : ''}` : '小゛゜';
  }

  private button(chars: string[], label: string) {
    const b = document.createElement('div');
    b.className = 'key';
    b.setAttribute('role', 'button');
    b.dataset.key = chars[0];
    this.keys.push({ el: b, chars });
    b.innerHTML = `<b>${label}</b>${chars.slice(1).map((c, i) => `<s class="d${i + 1}">${c}</s>`).join('')}`;
    this.all.push({ el: b, side: 0, down: (e) => {
      b.setPointerCapture(e.pointerId);
      // 両手打ち：前の指がまだはじいている途中でも、そこで決めてしまわない（決めるのは、どちらかの指が離れたとき）
      const t: Touch = { btn: b, chars, x: e.clientX, y: e.clientY, dir: 0, at: 0, hold: 0 };
      this.touches.set(e.pointerId, t);
      b.classList.add('on');
      this.on.onTouch?.();
      this.show(b, chars[0] === MOD ? '' : chars[0]);
      if (chars.length > 1) t.hold = window.setTimeout(() => this.spread(e.pointerId), HOLD_MS);
    } });
    return b;
  }

  /** 長押し：4方向のかなをまわりに開く。そのままはじけば、その字になる */
  private spread(id: number) {
    const t = this.touches.get(id);
    if (!t) return;
    t.btn.classList.add('held');
    this.show(t.btn, t.chars[t.dir]);
  }

  /** run：触れた瞬間、flick：左へはじいたとき、up：その場で離したときの動き */
  private command(label: string, name: string, cls: string, run: (() => void) | null, flick?: () => void, up?: () => void) {
    const b = document.createElement('div');
    b.className = `key cmd ${cls}`;
    b.setAttribute('role', 'button');
    b.setAttribute('aria-label', name);
    b.innerHTML = `<b>${label}</b>`;
    this.all.push({ el: b, side: cls.includes('left') ? -1 : 1, down: (e) => {
      for (const id of [...this.touches.keys()]) this.commit(id);
      b.classList.add('on');
      b.setPointerCapture(e.pointerId);
      this.commands.set(e.pointerId, { btn: b, x: e.clientX, y: e.clientY, flick, up });
      run?.();
    } });
    return b;
  }

  private move(e: PointerEvent) {
    const c = this.commands.get(e.pointerId);
    // 触れた瞬間に1文字消え、そのまま左へはじくと残りも消える（1回だけ）
    if (c?.flick && e.clientX - c.x <= -FLICK_PX) {
      c.btn.classList.add('wipe');
      c.flick();
      c.flick = undefined;
    }
    const t = this.touches.get(e.pointerId);
    if (!t || t.chars.length < 2) return;
    const dx = e.clientX - t.x;
    const dy = e.clientY - t.y;
    const dir = flickDir(dx, dy, FLICK_PX);
    const now = performance.now();
    if (dir) { t.dir = dir; t.at = now; }
    // 元の場所まで戻して少し止めたときだけ取り消す。はじいた勢いで指が戻った分は、はじいたまま
    else if (t.dir && Math.hypot(dx, dy) < CANCEL_PX && now - t.at > CANCEL_MS) t.dir = 0;
    this.show(t.btn, t.chars[t.dir]);
  }

  /** 指が離れた：先に触れていた指の字から順に決める（打った順を守る） */
  private lift(id: number) {
    if (!this.touches.has(id)) return;
    for (const k of [...this.touches.keys()]) {
      this.commit(k);
      if (k === id) return;
    }
  }

  private endCommand(e: PointerEvent | null, id = e?.pointerId ?? -1) {
    const c = this.commands.get(id);
    if (!c) return;
    this.commands.delete(id);
    c.btn.classList.remove('on', 'wipe');
    if (e && Math.hypot(e.clientX - c.x, e.clientY - c.y) <= CLEAR_SLOP) c.up?.();
  }

  private commit(id: number) {
    const t = this.touches.get(id);
    if (!t) return;
    this.drop(id);
    const key = t.chars[t.dir];
    if (!key) return;
    const now = this.on.onKey(key);
    // 同じキーを続けて押している途中：いま出ているかなを、しばらく見せる
    if (!now || typeof now !== 'string') return;
    this.show(t.btn, now);
    this.pop.classList.add('tap');
    window.clearTimeout(this.fade);
    this.fade = window.setTimeout(() => { if (!this.touches.size) this.pop.hidden = true; }, TAP_SHOW_MS);
  }

  private drop(id: number) {
    const t = this.touches.get(id);
    window.clearTimeout(t?.hold);
    const b = t?.btn;
    b?.classList.remove('on', 'held');
    if (b) delete b.dataset.at;
    this.touches.delete(id);
    if (!this.touches.size) this.pop.hidden = true;
  }

  /** 押しかけの指をすべて忘れる（一時停止・画面の切り替え） */
  release() {
    for (const id of [...this.touches.keys()]) this.drop(id);
    for (const id of [...this.commands.keys()]) this.endCommand(null, id);
    this.pop.hidden = true;
  }

  private dirOf(b: HTMLElement) {
    return [...this.touches.values()].find((t) => t.btn === b)?.dir ?? 0;
  }

  /** 指で隠れないよう、キーの上（上の段は横）に今の文字を大きく出す */
  private show(b: HTMLElement, ch: string) {
    this.pop.classList.remove('tap');
    const held = b.classList.contains('held');
    if (held) b.dataset.at = String(this.dirOf(b));
    this.pop.hidden = !ch || held;
    this.pop.textContent = ch;
    // いちばん上の段だけは横に出す（上に出すと、打ちかけの言葉と調達の札を隠す）
    const upper = b.offsetTop < 20;
    const side = b.offsetLeft + b.offsetWidth / 2 < this.el.offsetWidth * 0.6 ? 1 : -1;
    this.pop.style.left = `${b.offsetLeft + b.offsetWidth / 2 + (upper ? side * (b.offsetWidth / 2 + 33) : 0)}px`;
    this.pop.style.top = `${b.offsetTop + (upper ? 62 : 0)}px`;
  }
}
