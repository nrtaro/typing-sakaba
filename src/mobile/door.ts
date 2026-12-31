// 最初のロード画面：開店前の店先。題名の7文字を書いたちょうちんが、読み込みに合わせて1つずつともり、終わると戸が開く。
// 本体より先に出すので、画像も書体も使わない（字は 16×16 のドット絵）。
import './door.css';

const GLYPH: Record<string, string> = {
  タ: 'M7 0h2v1h-2zM7 1h2v1h-2zM6 2h2v1h-2zM6 3h8v1h-8zM5 4h2v1h-2zM13 4h1v1h-1zM4 5h2v1h-2zM13 5h1v1h-1zM3 6h2v1h-2zM13 6h1v1h-1zM2 7h2v1h-2zM5 7h2v1h-2zM12 7h1v1h-1zM1 8h2v1h-2zM6 8h3v1h-3zM12 8h1v1h-1zM8 9h2v1h-2zM11 9h1v1h-1zM9 10h2v1h-2zM9 11h2v1h-2zM8 12h2v1h-2zM5 13h4v1h-4zM2 14h4v1h-4z',
  イ: 'M13 0h1v1h-1zM12 1h1v1h-1zM11 2h1v1h-1zM10 3h1v1h-1zM9 4h2v1h-2zM8 5h3v1h-3zM7 6h4v1h-4zM5 7h3v1h-3zM9 7h2v1h-2zM3 8h3v1h-3zM9 8h2v1h-2zM1 9h3v1h-3zM9 9h2v1h-2zM9 10h2v1h-2zM9 11h2v1h-2zM9 12h2v1h-2zM9 13h2v1h-2zM9 14h2v1h-2z',
  ピ: 'M11 0h2v1h-2zM1 1h2v1h-2zM10 1h1v1h-1zM13 1h1v1h-1zM1 2h2v1h-2zM10 2h1v1h-1zM13 2h1v1h-1zM1 3h2v1h-2zM11 3h2v1h-2zM1 4h2v1h-2zM9 4h1v1h-1zM1 5h2v1h-2zM7 5h2v1h-2zM1 6h2v1h-2zM4 6h4v1h-4zM1 7h4v1h-4zM1 8h2v1h-2zM1 9h2v1h-2zM1 10h2v1h-2zM1 11h2v1h-2zM1 12h2v1h-2zM2 13h10v1h-10z',
  ン: 'M2 2h1v1h-1zM3 3h2v1h-2zM13 3h1v1h-1zM5 4h2v1h-2zM13 4h1v1h-1zM7 5h1v1h-1zM13 5h1v1h-1zM12 6h1v1h-1zM12 7h1v1h-1zM11 8h1v1h-1zM10 9h1v1h-1zM9 10h1v1h-1zM7 11h2v1h-2zM5 12h2v1h-2zM2 13h3v1h-3z',
  グ: 'M6 0h1v1h-1zM10 0h1v1h-1zM12 0h1v1h-1zM6 1h1v1h-1zM11 1h1v1h-1zM13 1h1v1h-1zM5 2h1v1h-1zM12 2h1v1h-1zM14 2h1v1h-1zM5 3h8v1h-8zM4 4h1v1h-1zM12 4h1v1h-1zM4 5h1v1h-1zM12 5h1v1h-1zM3 6h1v1h-1zM11 6h1v1h-1zM2 7h1v1h-1zM11 7h1v1h-1zM1 8h1v1h-1zM10 8h1v1h-1zM10 9h1v1h-1zM9 10h1v1h-1zM8 11h1v1h-1zM6 12h2v1h-2zM4 13h2v1h-2zM1 14h3v1h-3z',
  酒: 'M0 0h2v1h-2zM1 1h2v1h-2zM4 1h11v1h-11zM2 2h2v1h-2zM8 2h3v1h-3zM8 3h3v1h-3zM0 4h2v1h-2zM5 4h9v1h-9zM1 5h2v1h-2zM5 5h2v1h-2zM8 5h3v1h-3zM13 5h1v1h-1zM2 6h2v1h-2zM5 6h2v1h-2zM8 6h3v1h-3zM13 6h1v1h-1zM5 7h4v1h-4zM10 7h1v1h-1zM13 7h1v1h-1zM3 8h5v1h-5zM11 8h3v1h-3zM3 9h4v1h-4zM13 9h1v1h-1zM2 10h2v1h-2zM5 10h9v1h-9zM2 11h2v1h-2zM5 11h2v1h-2zM13 11h1v1h-1zM1 12h2v1h-2zM5 12h2v1h-2zM13 12h1v1h-1zM1 13h2v1h-2zM5 13h9v1h-9zM0 14h2v1h-2zM5 14h2v1h-2zM13 14h1v1h-1z',
  場: 'M2 0h2v1h-2zM2 1h2v1h-2zM6 1h7v1h-7zM2 2h2v1h-2zM6 2h2v1h-2zM12 2h1v1h-1zM2 3h2v1h-2zM6 3h7v1h-7zM2 4h2v1h-2zM6 4h2v1h-2zM12 4h1v1h-1zM0 5h13v1h-13zM2 6h2v1h-2zM2 7h2v1h-2zM5 7h10v1h-10zM2 8h2v1h-2zM7 8h2v1h-2zM2 9h2v1h-2zM6 9h8v1h-8zM2 10h2v1h-2zM6 10h4v1h-4zM11 10h1v1h-1zM13 10h1v1h-1zM2 11h5v1h-5zM8 11h3v1h-3zM13 11h1v1h-1zM0 12h3v1h-3zM7 12h2v1h-2zM10 12h1v1h-1zM13 12h1v1h-1zM6 13h2v1h-2zM9 13h2v1h-2zM13 13h1v1h-1zM8 14h2v1h-2zM11 14h2v1h-2z',
  準: 'M1 0h2v1h-2zM6 0h2v1h-2zM11 0h1v1h-1zM2 1h2v1h-2zM6 1h2v1h-2zM10 1h1v1h-1zM0 2h2v1h-2zM5 2h9v1h-9zM1 3h2v1h-2zM4 3h3v1h-3zM9 3h2v1h-2zM3 4h10v1h-10zM5 5h2v1h-2zM9 5h2v1h-2zM2 6h2v1h-2zM5 6h8v1h-8zM1 7h2v1h-2zM5 7h2v1h-2zM9 7h2v1h-2zM0 8h2v1h-2zM5 8h9v1h-9zM7 9h2v1h-2zM7 10h2v1h-2zM1 11h14v1h-14zM7 12h2v1h-2zM7 13h2v1h-2zM7 14h2v1h-2z',
  備: 'M3 0h2v1h-2zM8 0h2v1h-2zM12 0h1v1h-1zM3 1h2v1h-2zM8 1h2v1h-2zM12 1h1v1h-1zM3 2h2v1h-2zM6 2h9v1h-9zM2 3h2v1h-2zM8 3h2v1h-2zM12 3h1v1h-1zM2 4h2v1h-2zM8 4h2v1h-2zM12 4h1v1h-1zM2 5h2v1h-2zM5 5h10v1h-10zM1 6h3v1h-3zM6 6h2v1h-2zM1 7h3v1h-3zM6 7h9v1h-9zM0 8h4v1h-4zM6 8h4v1h-4zM11 8h1v1h-1zM14 8h1v1h-1zM2 9h2v1h-2zM6 9h9v1h-9zM2 10h2v1h-2zM6 10h4v1h-4zM11 10h1v1h-1zM14 10h1v1h-1zM2 11h2v1h-2zM5 11h2v1h-2zM8 11h7v1h-7zM2 12h2v1h-2zM5 12h2v1h-2zM8 12h2v1h-2zM11 12h1v1h-1zM14 12h1v1h-1zM2 13h2v1h-2zM5 13h2v1h-2zM8 13h2v1h-2zM11 13h1v1h-1zM14 13h1v1h-1zM2 14h4v1h-4zM8 14h2v1h-2zM12 14h2v1h-2z',
  中: 'M7 0h2v1h-2zM7 1h2v1h-2zM7 2h2v1h-2zM1 3h13v1h-13zM1 4h2v1h-2zM7 4h2v1h-2zM13 4h1v1h-1zM1 5h2v1h-2zM7 5h2v1h-2zM13 5h1v1h-1zM1 6h2v1h-2zM7 6h2v1h-2zM13 6h1v1h-1zM1 7h2v1h-2zM7 7h2v1h-2zM13 7h1v1h-1zM1 8h2v1h-2zM7 8h2v1h-2zM13 8h1v1h-1zM1 9h13v1h-13zM1 10h2v1h-2zM7 10h2v1h-2zM13 10h1v1h-1zM7 11h2v1h-2zM7 12h2v1h-2zM7 13h2v1h-2zM7 14h2v1h-2z',
  営: 'M2 0h1v1h-1zM6 0h1v1h-1zM12 0h1v1h-1zM3 1h1v1h-1zM7 1h1v1h-1zM12 1h1v1h-1zM4 2h1v1h-1zM8 2h1v1h-1zM11 2h1v1h-1zM1 3h14v1h-14zM1 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM3 5h10v1h-10zM14 5h1v1h-1zM1 6h1v1h-1zM3 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM3 7h1v1h-1zM12 7h1v1h-1zM3 8h10v1h-10zM6 9h1v1h-1zM2 10h12v1h-12zM2 11h1v1h-1zM13 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM2 13h12v1h-12zM2 14h1v1h-1zM13 14h1v1h-1z',
  業: 'M2 0h2v1h-2zM6 0h4v1h-4zM12 0h1v1h-1zM3 1h2v1h-2zM6 1h4v1h-4zM11 1h1v1h-1zM4 2h7v1h-7zM0 3h15v1h-15zM4 4h2v1h-2zM10 4h1v1h-1zM5 5h2v1h-2zM9 5h2v1h-2zM1 6h13v1h-13zM7 7h2v1h-2zM3 8h9v1h-9zM7 9h2v1h-2zM0 10h15v1h-15zM5 11h6v1h-6zM3 12h3v1h-3zM7 12h2v1h-2zM10 12h2v1h-2zM0 13h4v1h-4zM7 13h2v1h-2zM12 13h3v1h-3zM7 14h2v1h-2z',
};
const TITLE = [...'タイピング酒場'];
/** 【戸が開ききるまでの時間（ミリ秒）】 */
const OPEN_MS = 520;

const glyph = (c: string) => `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><path d="${GLYPH[c]}"/></svg>`;
const word = (s: string) => [...s].map(glyph).join('');

let el: HTMLElement | null = null;
let shown = -1;

/** ともっているちょうちんの数（全部読み終えるまで、最後の1つはともさない） */
export const litCount = (p: number) => (p >= 1 ? TITLE.length : Math.min(TITLE.length - 1, Math.floor(Math.max(0, p) * TITLE.length)));

export function showDoor() {
  if (el) return;
  el = document.createElement('div');
  el.className = 'door';
  el.setAttribute('role', 'progressbar');
  el.setAttribute('aria-label', 'タイピング酒場。お店の準備中');
  el.innerHTML = `
    <div class="door-sky"></div>
    <div class="door-eave"></div>
    <div class="door-lamps">${TITLE.map((c) => `<i>${glyph(c)}</i>`).join('')}</div>
    <div class="door-front">
      <div class="door-way"><div class="door-in"></div><b></b><b></b><div class="door-noren"><i></i><i></i><i></i><i></i></div><div class="door-tag"><span>${word('準備中')}</span><span>${word('営業中')}</span></div></div>
    </div>
    <div class="door-floor"></div>`;
  document.body.append(el);
  doorProgress(0);
}

export function doorProgress(p: number) {
  if (!el) return;
  const pct = Math.round(p * 100);
  if (pct === shown) return;
  shown = pct;
  const n = litCount(p);
  el.setAttribute('aria-valuenow', String(pct));
  el.style.setProperty('--p', String(p));
  el.querySelectorAll('.door-lamps i').forEach((x, i) => { x.className = i < n ? 'lit' : i === n ? 'next' : ''; });
}

/** 札が「営業中」に返り、戸が左右に開いて消える。待たせないよう、開いている間も後ろの画面は触れる */
export function openDoor() {
  const x = el;
  if (!x) return;
  doorProgress(1);
  el = null;
  shown = -1;
  x.classList.add('open');
  setTimeout(() => x.remove(), OPEN_MS);
}
