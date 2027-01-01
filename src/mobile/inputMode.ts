export type InputMode = 'flick' | 'keyboard';
const SWITCH_KEY = 'lastorder2.input.once';

/** 埋め込み先がURL指定を除去しても、切り替え直後の1回だけ選択を渡す。 */
function consumeInputSwitch(): string | null {
  try {
    const value = sessionStorage.getItem(SWITCH_KEY);
    sessionStorage.removeItem(SWITCH_KEY);
    return value;
  } catch { return null; }
}
/**
 * 通常アクセスは端末で判定し、URL指定や切り替え直後の一時指定だけを優先する。
 * フラグメントは埋め込み先でクエリが落ちた場合にも切り替えを維持する。
 */
export function inputMode(search: string, touchOnly: boolean, hash = '', handoff = consumeInputSwitch()): InputMode {
  const ok = (v: string | null): v is InputMode => v === 'flick' || v === 'keyboard';
  const want = new URLSearchParams(search).get('input');
  const fragment = new URLSearchParams(hash.replace(/^#/, '')).get('input');
  return ok(want) ? want : ok(fragment) ? fragment : ok(handoff) ? handoff : touchOnly ? 'flick' : 'keyboard';
}

/** 手動指定をURLに残す。ゲームのセーブ情報には触れない。 */
export function inputSwitchUrl(href: string, to: InputMode): string {
  const url = new URL(href);
  url.searchParams.set('input', to);
  url.hash = `input=${to}`;
  return url.href;
}

export function switchInput(to: InputMode) {
  try { sessionStorage.setItem(SWITCH_KEY, to); } catch { /* URL指定に任せる */ }
  location.assign(inputSwitchUrl(location.href, to));
}

/** PC版のタイトルに出す、スマホ版への小さな切り替え。利用規約のリンクと同じときだけ見せる（Game には手を入れない） */
export function flickLink(doc: Document = document) {
  const legal = doc.getElementById('legal-link');
  if (!legal) return;
  const a = doc.createElement('a');
  a.id = 'flick-link';
  a.href = inputSwitchUrl(doc.location.href, 'flick');
  a.textContent = 'スマホ版（フリック入力）で開く';
  a.style.cssText = 'position:fixed;left:8px;bottom:6px;z-index:5;font:12px/1.4 system-ui,sans-serif;color:#f3dcb0;opacity:.7;text-decoration:underline';
  a.addEventListener('click', (e) => { e.preventDefault(); switchInput('flick'); });
  const sync = () => { a.style.display = legal.hidden ? 'none' : ''; };
  sync();
  new MutationObserver(sync).observe(legal, { attributes: true, attributeFilter: ['hidden'] });
  legal.after(a);
}
