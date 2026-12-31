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
      // 濁点・半濁点・小さい字を待つ間は、朱から金に変えて縁を付ける
      if (m.needsMod) sc.PR(x - 1.2, y - 1.4, w + 2.4, size + 2.8, '#7a2a10', o.alpha ?? 1);
      sc.PR(x - 0.4, y - 0.6, w + 0.8, size + 1.2, m.needsMod ? '#ffcf3a' : '#b4502c', o.alpha ?? 1);
      sc.T(ch, x, y, size, m.needsMod ? '#5a1408' : '#ffffff', 'left', o.alpha ?? 1);
    } else sc.T(ch, x, y, size, m && i < at ? o.done ?? '#7d6843' : o.ink ?? '#2f1c10', 'left', o.alpha ?? 1);
    x += w;
  });
}

/**
 * 【打つ言葉の字の大きさ】どの札でも「正式な表記を大きく、その上に読みを小さく」にそろえる。
 * card=いくつも並ぶ札（注文・かり・さいしゅ）／solo=1枚だけの札（つり・しいれ）
 */
export const WORD = { card: { main: 12.5, read: 8.6 }, solo: { main: 21, read: 12 } } as const;

/** 言葉1つぶんの寸法。かなだけの言葉（「いま！」など）は、読みを付けずに1段で大きく出す */
export interface WordBox { text: string; kana: string; lines: string[]; k: number; t: number; h: number }
/** one：読みを1行のまま縮めてよい下限（これより小さくなるなら2行に分ける） */
export function wordBox(sc: Screen, text: string, kana: string, width: number, size: { main: number; read: number }, one = minSize(sc, 7)): WordBox {
  const { main: big, read: reading } = size;
  if (text.replace(/[！!]/g, '') === kana) {
    const k = Math.min(Math.max(big, reading), width / kana.length);
    return { text: '', kana, lines: [kana], k, t: 0, h: k + 2 };
  }
  const least = minSize(sc, 7);
  const want = Math.max(least, reading);
  const lines = width / kana.length >= one ? [kana] : splitKana(kana, Math.max(5, Math.floor(width / one)));
  const t = Math.min(big, (big * width) / sc.W(text, big));
  // 長い名前で本文が縮んだときは、読みも一緒に縮めて、大小の差を保つ
  const k = Math.min(fitKana(lines, want, width), Math.max(least, t * 0.74));
  return { text, kana, lines, k, t, h: lines.length * (k + 1.6) + t + 1.4 };
}

/** wordBox の寸法で描く。y は読みの上端 */
export function drawWord(sc: Screen, b: WordBox, m: FlickMatcher | undefined, cx: number, y: number, o: KanaStyle = {}) {
  b.lines.forEach((l, n) => drawKana(sc, l, n ? b.lines[0].length : 0, m, cx, y + 0.6 + n * (b.k + 1.6), b.k, o));
  if (b.text) sc.T(b.text, cx, y + b.lines.length * (b.k + 1.6) + 0.6, b.t, o.ink ?? '#2f1c10', 'center', o.alpha ?? 1);
}

/** いちばん長い行が、札の幅に収まる字の大きさ */
export const fitKana = (lines: string[], size: number, width: number) => Math.min(size, width / Math.max(...lines.map((l) => l.length)));

/** 添え書きの字の大きさ：画面の上で11px相当より小さくしない */
export function minSize(sc: Screen, base: number, px = 11) {
  return Math.max(base, px / (sc.S / Math.min(3, window.devicePixelRatio || 1)));
}

/** 2行に分けるときの、意味の切れ目（「とりのか／らあげ」のように言葉の途中で切らない） */
const CUTS = new Map(`
  あぶり|ざかな にしんの|しおやき おんやさい|もり みねすと|ろーね やさい|すーぷ こんさいの|にもの きのこ|そてー
  まいたけ|てん えのき|ばたー ひらたけ|いため くんせい|にく はむ|すてーき にくやさい|いため ろーる|きゃべつ
  ぴーまん|にくづめ ぶたの|しょうがやき ぐりる|きのこ ぴらふ|おおもり きのこ|ぐらたん とりの|からあげ
  すぱいす|やき ぺっぱー|すてーき たんどりー|ちきん けばぶ|さんど じんぎす|かん てんぷら|もり こしょう|あげ
  なんばん|づけ ぶいや|べーす ちゃんちゃん|やき こうそう|やき ぽとふの|おおなべ びーふ|しちゅー
  りょうしの|てつなべ ぼたんの|おおなべ くりーむ|しちゅー じびえ|にこみ ちげなべ|おおもり ぱえりあ|なべ
  ゆずこしょう|なべ きむちなべ|おおもり とむやむ|なべ あんこう|なべ わいん|むしやき ほろよい|やき
  うめしゅの|につけ いわしの|みそに ぶりの|さかむし きんめの|につけ どてにの|おおなべ べーこんの|えーるに
  ぎゅうすじ|にこみ もつの|みそにこみ びーふの|びーるに ぶたの|かくに もすこ|みゅーる ねぎしお|さわー
  れもん|さわー じんじゃー|はい ほっと|わいん ゆず|はちみつはい ふるこーす|りょうり ごちそう|おおざら
  ぜんぶのせ|おおざら おまかせ|おおざら まんかん|ぜんせき うたげの|おおざら しょう|じゅん そうがん|きょう
  ほうれん|そう まっしゅ|るーむ ぶろっ|こりー とう|もろこし はなびら|たけ ちんげん|さい やまぶし|たけ
  べにてんぐ|たけ どくつる|たけ にがくり|たけ にせ|くろはつ ひかげ|しびれたけ どくささこ|もどき くさうら|べにたけ
  にがくり|もどき ふくろ|つるたけ どく|べにたけ
`.trim().split(/\s+/).map((w) => [w.replace('|', ''), w.split('|')]));

/** 長い読みを2行に分ける。切れ目の表にない言葉は、小さい字や「ー」が行の頭に来ない所で分ける */
export function splitKana(kana: string, max = 6): string[] {
  if (kana.length <= max) return [kana];
  const cut = CUTS.get(kana);
  if (cut) return [...cut];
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
