// 釣り（スマホ版）：どの画面の大きさでも、女将が桟橋の板の上に立つこと
import { describe, expect, it } from 'vitest';
import { FLOOR_BOTTOM, MW } from '../src/mobile/screen';
import { PIER, fishingFit, tripCrop } from '../src/mobile/tripRoom';

// [名前, 上端, 見える幅, 下端]。縦長・低い画面・横に広い画面と、下に余りが出る画面
const SCREENS: [string, number, number, number][] = [
  ['縦長', 20, 240, 290], ['少し低い', 84, 290, 290], ['低い', 84, 316, 290], ['とても低い', 86, 420, 290], ['下に余り', 40, 260, 304],
];

describe('釣りの立ち位置（スマホ版）', () => {
  it.each(SCREENS)('%s：背景の絵の、桟橋の同じ板の上に立つ', (_, y0, w, y1) => {
    const { k, ...wife } = fishingFit(y0, w, y1);
    // 場面を縮めたあとに実際に描かれる背景のずらし
    const at = tripCrop('fishing', (MW - w / k) / 2, (MW + w / k) / 2, y1);
    expect(wife.x + at.x).toBeCloseTo(PIER.x);
    expect(wife.y - at.y).toBeCloseTo(PIER.y);
    // 体が画面の左端で切れない
    expect(wife.x - 24).toBeGreaterThanOrEqual((MW - w / k) / 2);
    expect(FLOOR_BOTTOM - wife.y).toBeGreaterThan(0);
  });
});
