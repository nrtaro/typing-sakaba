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
