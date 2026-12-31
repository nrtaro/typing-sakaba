// 文を、言葉のまとまり（文節）でだけ折り返す。
// 文節での自動改行（word-break: auto-phrase）は使えないブラウザーが多いので、折り返してよい所に <wbr> を入れ、
// CSS の word-break: keep-all で、それ以外の所では折り返さないようにする。

const HIRA = /[ぁ-ゖ]/;
/** かなの前で切ると、次の文節の頭が分かれてしまう字（お客・ご祝儀） */
const POLITE = /[おご]/;
/** 送りがな1字をはさんだ、ひと続きの言葉（切り盛り・巻き上げ・入れ替え） */
const JOINT = /[一-龠][りきちみしれけえべせぎ]$/;
/** かなと漢字が混じっていても、1つの言葉として扱うもの */
const WORDS = ['おまけ札', 'ひがわり営業', 'やり直し', 'やり直す', 'もう一度', 'しめは別腹'];
const inWord = (t: string, i: number) => WORDS.some((w) => { for (let at = t.indexOf(w); at >= 0; at = t.indexOf(w, at + 1)) if (i > at && i < at + w.length) return true; return false; });
/** 折り返さないひと続きの最短（これより短い前半は、次の言葉と一緒に送る） */
const MIN = 3;

/** 文を、折り返してよい所で分ける */
export function phrasesOf(text: string): string[] {
  const out: string[] = [];
  let from = 0;
  const cut = (at: number) => { if (at - from >= MIN) { out.push(text.slice(from, at)); from = at; } };
  for (let i = 1; i < text.length; i++) {
    const a = text[i - 1];
    const b = text[i];
    if (!HIRA.test(a) || HIRA.test(b)) continue; // かな → 漢字・カタカナ・数字 の変わり目だけを見る
    if (!/[一-龠々ァ-ヺ0-9A-Za-z「『【×+]/.test(b)) continue;
    if (inWord(text, i)) continue;
    if (/[一-龠]/.test(b) && JOINT.test(text.slice(0, i))) continue;
    cut(POLITE.test(a) && /[一-龠]/.test(b) && i >= 2 && HIRA.test(text[i - 2]) ? i - 1 : POLITE.test(a) && i - 1 === from ? from : i);
  }
  out.push(text.slice(from));
  return out;
}

/** 画面の文に、折り返してよい所の印を入れる */
export function wrapPhrases(root: HTMLElement) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const list: Text[] = [];
  while (walk.nextNode()) if ((walk.currentNode as Text).data.trim().length > 6) list.push(walk.currentNode as Text);
  for (const node of list) {
    const parts = phrasesOf(node.data);
    // 「」の直後の助詞だけが次の行に送られないようにする
    const tie = /([」』）])(?=[ぁ-ゖ])/g;
    if (tie.test(node.data)) parts.forEach((p, i) => { parts[i] = p.replace(tie, '$1\u2060'); });
    else if (parts.length < 2) continue;
    // 横並びの箱の中の文は、分けると別々の品になってしまうので、1つにくるむ
    const box = document.createElement('span');
    parts.forEach((p, i) => { if (i) box.append(document.createElement('wbr')); box.append(p); });
    if (/flex|grid/.test(getComputedStyle(node.parentElement!).display)) node.replaceWith(box);
    else node.replaceWith(...box.childNodes);
  }
}
