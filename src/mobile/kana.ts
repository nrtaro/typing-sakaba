// 読みの描き方：打ち終えた字はうすく、次に打つ字は色の地で示す（注文札と調達の札で共通）
import type { FlickMatcher } from '../core/flick';
import type { Screen } from '../ui/screen';

export interface KanaStyle { ink?: string; done?: string; alpha?: number }

/** 1行分を中央そろえで描く。from は、この行の先頭が読みの何文字目か */
export function drawKana(sc: Screen, line: string, from: number, m: FlickMatcher | undefined, cx: number, y: number, size: number, o: KanaStyle = {}) {
  const at = m?.kanaPos ?? 0;
  let x = cx - sc.W(line, size) / 2;
  [...line].forEach((ch, k) => {
    const w = sc.W(ch, size);
    const i = from + k;
    if (m && i === at) {
      sc.PR(x - 0.4, y - 0.6, w + 0.8, size + 1.2, m.needsMod ? '#c5402a' : '#b4502c', o.alpha ?? 1);
      sc.T(ch, x, y, size, '#ffffff', 'left', o.alpha ?? 1);
    } else sc.T(ch, x, y, size, m && i < at ? o.done ?? '#a08a62' : o.ink ?? '#2f1c10', 'left', o.alpha ?? 1);
    x += w;
  });
}

/** 【読みの字の大きさ】画面の上で14px前後より小さくならないように、小さい画面では大きく描く */
export function kanaSize(sc: Screen, base = 11) {
  const css = sc.S / Math.min(3, window.devicePixelRatio || 1);
  return Math.max(base, Math.min(base * 1.22, 14.5 / css));
}

/** 添え書きの字の大きさ：画面の上で11px相当より小さくしない */
export function minSize(sc: Screen, base: number, px = 11) {
  return Math.max(base, px / (sc.S / Math.min(3, window.devicePixelRatio || 1)));
}

/** 長い読みを2行に分ける。小さい字や「ー」が行の頭に来ないようにする */
export function splitKana(kana: string, max = 6): string[] {
  if (kana.length <= max) return [kana];
  // 真ん中に近い所から探す。どちらの行も2字以上にする（1字だけ残さない）
  const mid = Math.ceil(kana.length / 2);
  const ok = (at: number) => at >= 2 && at <= kana.length - 2 && at <= max && !/[ぁぃぅぇぉゃゅょっーん]/.test(kana[at]);
  let at = mid;
  for (let d = 0; d < mid; d++) {
    if (ok(mid + d)) { at = mid + d; break; }
    if (ok(mid - d)) { at = mid - d; break; }
  }
  return [kana.slice(0, at), kana.slice(at)];
}
