import { describe, expect, it } from 'vitest';
import { phrasesOf } from '../src/mobile/phrases';

describe('文の折り返し（スマホ版）', () => {
  it.each([
    ['文字を打って切り盛りする酒場です', ['文字を', '打って', '切り盛りする', '酒場です']],
    ['続けて店じまいすると、常連が差し入れてくれる', ['続けて', '店じまいすると、常連が', '差し入れてくれる']],
    ['かぶった飾りは、おまけ札になって交換できるよ', ['かぶった', '飾りは、おまけ札になって', '交換できるよ']],
    ['次々に来店。ミス2回でコンボ切れ', ['次々に', '来店。ミス2回で', 'コンボ切れ']],
  ])('%s', (text, want) => expect(phrasesOf(text)).toEqual(want));

  it('ひと続きの言葉を切らず、字を増やしも減らしもしない', () => {
    for (const t of ['巻き上げの言葉', '強化か入れ替えで育てよう', 'おまけ札で交換', 'ひがわり営業の難しさ', '常連のお客さんが来る', '']) {
      const p = phrasesOf(t);
      expect(p.join('')).toBe(t);
      for (const w of ['巻き上げ', '入れ替え', 'おまけ札', 'ひがわり営業', 'お客']) if (t.includes(w)) expect(p.some((x) => x.includes(w)), `${t} → ${p.join('|')}`).toBe(true);
    }
  });
});
