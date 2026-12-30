export type InputMode = 'flick' | 'keyboard';
const KEY = 'lastorder2.input';

/**
 * どちらの版を開くか。優先順は、URL の ?input= ＞ 前に手動で選んだ版 ＞ 端末（指だけの端末ならフリック版）。
 */
export function inputMode(search: string, touchOnly: boolean, saved: string | null = null): InputMode {
  const ok = (v: string | null): v is InputMode => v === 'flick' || v === 'keyboard';
  const want = new URLSearchParams(search).get('input');
  return ok(want) ? want : ok(saved) ? saved : touchOnly ? 'flick' : 'keyboard';
}

export function savedInput(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

/** 手動の切り替え：選んだ版を覚えて開き直す（ほかの指定は残す） */
export function switchInput(to: InputMode) {
  const url = new URL(location.href);
  url.searchParams.delete('input');
  try { localStorage.setItem(KEY, to); } catch { url.searchParams.set('input', to); }
  location.assign(url.href);
}

/** PC版のタイトルに出す、スマホ版への小さな切り替え。利用規約のリンクと同じときだけ見せる（Game には手を入れない） */
export function flickLink(doc: Document = document) {
  const legal = doc.getElementById('legal-link');
  if (!legal) return;
  const a = doc.createElement('a');
  a.id = 'flick-link';
  a.href = '?input=flick';
  a.textContent = 'スマホ版（フリック入力）で開く';
  a.style.cssText = 'position:fixed;left:8px;bottom:6px;z-index:5;font:12px/1.4 system-ui,sans-serif;color:#f3dcb0;opacity:.7;text-decoration:underline';
  a.addEventListener('click', (e) => { e.preventDefault(); switchInput('flick'); });
  const sync = () => { a.style.display = legal.hidden ? 'none' : ''; };
  sync();
  new MutationObserver(sync).observe(legal, { attributes: true, attributeFilter: ['hidden'] });
  legal.after(a);
}
