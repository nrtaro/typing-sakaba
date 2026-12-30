// 周辺画面の部品。HTML を文字列で組み、押されたときの動きを番号で結ぶ。
import type { Art } from '../ui/amber/art';
import { sourceRect } from '../ui/amber/manifest';

export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const yen = (n: number) => `${Math.round(n).toLocaleString()}円`;

/** 素材の絵の1コマを、DOM に置ける画像にする（1度作ったら使い回す） */
export class Icons {
  private readonly made = new Map<string, string>();
  constructor(private readonly art: () => Art | null) {}

  /** part：上から何割を使うか（顔だけなら 0.45） */
  url(id: string, index: number, part = 1): string {
    const key = `${id}:${index}:${part}`;
    const hit = this.made.get(key);
    if (hit) return hit;
    const art = this.art();
    if (!art?.has(id)) return '';
    const s = sourceRect(art.frame(id, index));
    const h = s.h * part;
    const w = part < 1 ? Math.min(s.w, h * 1.1) : s.w;
    const k = Math.min(1, 144 / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k));
    c.height = Math.max(1, Math.round(h * k));
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    g.drawImage(art.sheet(id).img, s.x + (s.w - w) / 2, s.y, w, h, 0, 0, c.width, c.height);
    const url = c.toDataURL();
    this.made.set(key, url);
    return url;
  }

  img(id: string, index: number, cls = '', part = 1, alt = '') {
    const u = this.url(id, index, part);
    return u ? `<img class="ic ${cls}" src="${u}" alt="${esc(alt)}" draggable="false">` : '';
  }
}

export interface BtnOpt { cls?: string; off?: boolean; label?: string; pressed?: boolean }

/** 1枚の画面。中身の印（sig）が変わったときだけ作り直し、送った位置と焦点を保つ */
export class Sheet {
  readonly el = document.createElement('section');
  private acts: (() => void)[] = [];
  private sig = '';
  private id = '';

  constructor(cls: string, private readonly after: () => void) {
    this.el.className = cls;
    this.el.hidden = true;
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-i]');
      if (!b || b.getAttribute('aria-disabled') === 'true') return;
      this.acts[Number(b.dataset.i)]?.();
      this.after();
    });
  }

  /** 押せる部品。html はそのまま入るので、外から来た文字は esc() を通す */
  btn(html: string, act: () => void, o: BtnOpt = {}) {
    this.acts.push(act);
    return `<button type="button" class="${o.cls ?? 'b'}" data-i="${this.acts.length - 1}"${o.off ? ' aria-disabled="true"' : ''}${o.label ? ` aria-label="${esc(o.label)}"` : ''}${o.pressed === undefined ? '' : ` aria-pressed="${o.pressed}"`}>${html}</button>`;
  }

  hide() {
    if (this.el.hidden) return;
    this.el.hidden = true;
    this.sig = '';
    this.id = '';
    this.el.innerHTML = '';
  }

  show(id: string, state: unknown, build: (u: Sheet) => string) {
    const sig = `${id}|${JSON.stringify(state)}`;
    if (sig === this.sig) return;
    const same = this.id === id;
    const body = this.el.querySelector('.body');
    const top = same ? body?.scrollTop ?? 0 : 0;
    this.sig = sig;
    this.id = id;
    this.acts = [];
    this.el.dataset.id = id;
    this.el.innerHTML = build(this);
    this.el.classList.toggle('enter', !same);
    this.el.hidden = false;
    const now = this.el.querySelector('.body');
    if (now) now.scrollTop = top;
  }

  /** 見出しと戻るボタンのある画面の形 */
  page(title: string, back: (() => void) | null, body: string, foot = '') {
    return `<header>${back ? this.btn('‹ もどる', back, { cls: 'back' }) : '<i></i>'}<h1>${esc(title)}</h1><i></i></header><div class="body">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}`;
  }
}
