// 周辺画面の部品。HTML を文字列で組み、押されたときの動きを番号で結ぶ。
import type { Art } from '../ui/amber/art';
import { sourceRect } from '../ui/amber/manifest';
import type { ConditionId } from '../core/daily';
import type { Screen } from '../ui/screen';
import { RISE } from './screen';
import { drawCondIcon } from '../ui/screens/conditions';

export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const yen = (n: number) => `${Math.round(n).toLocaleString()}円`;

/** 印の絵（升目の文字を1点ずつ描く）。色つきの絵文字は、ドット絵の画面から浮くので使わない */
const MARK = {
  crown: { rows: ['r....y....r', 'y...yyy...y', 'yy.yyyyy.yy', 'yyyyyyyyyyy', 'yyyyyyyyyyy', '.ooooooooo.', '.yyryyyryy.'], label: '1位' },
  medal: { rows: ['rr.....rr', '.rr...rr.', '..rr.rr..', '...yyy...', '.yyyyyyy.', '.yywwyoy.', 'yywyyyooy', 'yywyyyooy', '.yyyyyoy.', '.yoooooy.', '...yyy...'], label: '実績' },
};
const INK: Record<string, string> = { y: '#ffd25c', o: '#c98a16', r: '#d9632f', w: '#fff6d8' };
export function mark(name: keyof typeof MARK) {
  const { rows, label } = MARK[name];
  const dots = rows.flatMap((row, y) => [...row].map((c, x) => (INK[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${INK[c]}"/>` : ''))).join('');
  return `<svg class="mark-ic" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges" role="img" aria-label="${label}">${dots}</svg>`;
}

const condMade = new Map<string, string>();
/** ひがわりのお題の絵（PC版と同じ絵を、そのまま描く） */
export function condIcon(id: ConditionId) {
  let url = condMade.get(id);
  if (url === undefined) {
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const g = c.getContext('2d');
    if (!g) return '';
    const PR = (x: number, y: number, w: number, h: number, col: string, a = 1) => { g.globalAlpha = a; g.fillStyle = col; g.fillRect(x, y, w, h); };
    const panel = (x: number, y: number, w: number, h: number, fill: string, edge: string) => { PR(x, y, w, h, edge); PR(x + 4, y + 4, w - 8, h - 8, fill); };
    const T = (t: string, x: number, y: number, size: number, col: string, align: CanvasTextAlign = 'left') => { g.globalAlpha = 1; g.fillStyle = col; g.font = `${size}px 'DotGothic16', monospace`; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(t, x, y + size * RISE); };
    drawCondIcon({ PR, panel, T, TB: T } as unknown as Screen, null, id, 0, 0, 96);
    condMade.set(id, url = c.toDataURL());
  }
  return `<img class="cond-ic" src="${url}" alt="" draggable="false">`;
}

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
  /** この時刻より前に触れた指は受け付けない（営業中に開く窓で、打っていた指が札を押すのを防ぐ） */
  private openAt = 0;
  private downAt = 0;

  constructor(cls: string, private readonly after: () => void) {
    this.el.className = cls;
    this.el.hidden = true;
    this.el.addEventListener('pointerdown', () => { this.downAt = performance.now(); }, true);
    this.el.addEventListener('click', (e) => {
      // detail が 0 なのは、指ではなくキーボードや読み上げの操作
      if ((e.detail ? this.downAt : performance.now()) < this.openAt) return;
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

  /** hold：開いてから押せるようになるまでの秒数 */
  show(id: string, state: unknown, build: (u: Sheet) => string, hold = 0) {
    const sig = `${id}|${JSON.stringify(state)}`;
    if (sig === this.sig) return;
    const same = this.id === id;
    const body = this.el.querySelector('.body');
    const top = same ? body?.scrollTop ?? 0 : 0;
    // 中身を作れたときだけ入れ替える（失敗しても、前の画面のボタンが生きているように）
    const old = this.acts;
    this.acts = [];
    let html: string;
    try { html = build(this); } catch (e) { this.acts = old; throw e; }
    this.sig = sig;
    this.id = id;
    this.el.dataset.id = id;
    this.el.innerHTML = html;
    this.el.classList.toggle('enter', !same);
    if (!same) {
      this.openAt = hold ? performance.now() + hold * 1000 : 0;
      this.el.classList.toggle('hold', hold > 0);
      this.el.style.setProperty('--hold', `${hold}s`);
    }
    this.el.hidden = false;
    const now = this.el.querySelector('.body');
    if (now) now.scrollTop = top;
  }

  /** 見出しと戻るボタンのある画面の形 */
  page(title: string, back: (() => void) | null, body: string, foot = '') {
    return `<header>${back ? this.btn('<i>◀</i>もどる', back, { cls: 'back' }) : '<i></i>'}<h1><span>${esc(title)}</span></h1><i></i></header><div class="body">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}`;
  }
}
