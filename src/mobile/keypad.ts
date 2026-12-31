// 自作のフリックキー。指ごとに動きを追い、文字が決まったら onKey を呼ぶ。
import { KEYS, MOD, flickDir, type Dir } from '../core/flick';

/** 【はじいたとみなす距離】px（仮の値。実機で決める） */
export const FLICK_PX = 18;

export interface KeypadHandlers {
  onKey(key: string): void;
  onBack(): void;
  onClear(): void;
  /** 指が触れた瞬間（音で受け付けを知らせる） */
  onTouch?(): void;
}

interface Touch { btn: HTMLElement; chars: string[]; x: number; y: number; dir: Dir }

export class Keypad {
  readonly el = document.createElement('div');
  private readonly touches = new Map<number, Touch>();
  private readonly pop = document.createElement('div');
  private readonly keys: { el: HTMLElement; chars: string[] }[] = [];
  private guided = '';

  constructor(private readonly on: KeypadHandlers) {
    this.el.className = 'pad';
    this.pop.className = 'pop';
    this.pop.hidden = true;
    const kana = (i: number) => this.button(KEYS[i], KEYS[i][0] === MOD ? '小゛゜' : KEYS[i][0]);
    const back = this.command('⌫', '1文字消す', () => on.onBack());
    const clear = this.command('全消し', '打ちかけを全部消す', () => on.onClear());
    const mod = kana(9);
    mod.classList.add('mod');
    back.classList.add('tall');
    clear.classList.add('tall');
    // 「ー」は料理名によく出るので、1回押すだけのキーも置く（わ行の右はじきでも打てる）
    // かなの3列を画面の中央に置き、両わきに同じ幅の列を付ける（スマホの標準のかなキーと同じ並び）
    const crest = (side: string) => { const e = document.createElement('i'); e.className = `crest ${side}`; return e; };
    clear.classList.add('left');
    this.el.append(crest('left'), kana(0), kana(1), kana(2), back, kana(3), kana(4), kana(5), clear, kana(6), kana(7), kana(8), crest('right'), mod, kana(10), this.button(['ー'], 'ー'), this.pop);
    this.el.addEventListener('pointermove', (e) => this.move(e));
    this.el.addEventListener('pointerup', (e) => { this.move(e); this.commit(e.pointerId); });
    this.el.addEventListener('pointercancel', (e) => this.drop(e.pointerId));
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    // iOS：続けて触ったときの拡大や文字の選択を止める
    this.el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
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

  private button(chars: string[], label: string) {
    const b = document.createElement('div');
    b.className = 'key';
    b.setAttribute('role', 'button');
    b.dataset.key = chars[0];
    this.keys.push({ el: b, chars });
    b.innerHTML = `<b>${label}</b>${chars.slice(1).map((c, i) => `<s class="d${i + 1}">${c}</s>`).join('')}`;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      // 両手打ち：前の指が離れる前に次を触ったら、前の文字を先に決める（打った順を守る）
      for (const id of [...this.touches.keys()]) this.commit(id);
      b.setPointerCapture(e.pointerId);
      this.touches.set(e.pointerId, { btn: b, chars, x: e.clientX, y: e.clientY, dir: 0 });
      b.classList.add('on');
      this.on.onTouch?.();
      this.show(b, chars[0] === MOD ? '' : chars[0]);
    });
    return b;
  }

  private command(label: string, name: string, run: () => void) {
    const b = document.createElement('div');
    b.className = 'key cmd';
    b.setAttribute('role', 'button');
    b.setAttribute('aria-label', name);
    b.innerHTML = `<b>${label}</b>`;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      for (const id of [...this.touches.keys()]) this.commit(id);
      b.classList.add('on');
      run();
    });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => b.classList.remove('on'));
    return b;
  }

  private move(e: PointerEvent) {
    const t = this.touches.get(e.pointerId);
    if (!t || t.chars.length < 2) return;
    t.dir = flickDir(e.clientX - t.x, e.clientY - t.y, FLICK_PX);
    this.show(t.btn, t.chars[t.dir]);
  }

  private commit(id: number) {
    const t = this.touches.get(id);
    if (!t) return;
    this.drop(id);
    const key = t.chars[t.dir];
    if (key) this.on.onKey(key);
  }

  private drop(id: number) {
    this.touches.get(id)?.btn.classList.remove('on');
    this.touches.delete(id);
    if (!this.touches.size) this.pop.hidden = true;
  }

  /** 押しかけの指をすべて忘れる（一時停止・画面の切り替え） */
  release() {
    for (const id of [...this.touches.keys()]) this.drop(id);
  }

  /** 指で隠れないよう、キーの上（上の段は横）に今の文字を大きく出す */
  private show(b: HTMLElement, ch: string) {
    this.pop.hidden = !ch;
    this.pop.textContent = ch;
    // いちばん上の段だけは横に出す（上に出すと、打ちかけの言葉と調達の札を隠す）
    const upper = b.offsetTop < 20;
    const side = b.offsetLeft + b.offsetWidth / 2 < this.el.offsetWidth * 0.6 ? 1 : -1;
    this.pop.style.left = `${b.offsetLeft + b.offsetWidth / 2 + (upper ? side * (b.offsetWidth / 2 + 33) : 0)}px`;
    this.pop.style.top = `${b.offsetTop + (upper ? 62 : 0)}px`;
  }
}
