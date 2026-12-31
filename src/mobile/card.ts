// 打つ言葉の札（注文・つり・かり・さいしゅ・しいれで共通の見た目）。
// 隅を落とした紙の札を、濃い木のふちと、細い真ちゅうの線で縁取る。
import { C, type Color } from '../ui/palette';
import type { Screen } from '../ui/screen';

export const BRASS = '#c3954a';
const WOOD = '#3a2012';

/** 隅を2段に落とした四角 */
function plate(sc: Screen, x: number, y: number, w: number, h: number, c: number, col: Color, a = 1) {
  sc.PR(x + c, y, w - c * 2, h, col, a);
  sc.PR(x + c / 2, y + c / 2, w - c, h - c, col, a);
  sc.PR(x, y + c, w, h - c * 2, col, a);
}

export interface CardLook { edge?: Color; paper?: Color; live?: boolean; /** 下の段（素材など）の高さ */ foot?: number; footCol?: Color }

export function drawCard(sc: Screen, x: number, y: number, w: number, h: number, o: CardLook = {}) {
  const paper = o.paper ?? (o.live ? '#fffaea' : '#f7e9c8');
  const edge = o.live ? C.gold : o.edge ?? BRASS;
  plate(sc, x + 0.8, y + 2, w, h, 2.6, '#0c0604', 0.42);
  if (o.live) sc.glow(x, y, w, h, C.gold);
  plate(sc, x, y, w, h, 2.6, WOOD);
  plate(sc, x + 0.9, y + 0.9, w - 1.8, h - 1.8, 2.2, edge);
  plate(sc, x + 1.9, y + 1.9, w - 3.8, h - 3.8, 1.8, paper);
  if (o.foot) {
    sc.PR(x + 1.9, y + h - o.foot, w - 3.8, o.foot - 3.8, o.footCol ?? '#e8d2a0');
    sc.PR(x + 5, y + h - o.foot - 0.3, w - 10, 0.7, '#b58a4c');
  }
}

/** 札の肩に付ける小さな印 */
export function drawSeal(sc: Screen, x: number, y: number, w: number, h: number, fill: Color, line: Color, a = 1) {
  plate(sc, x, y, w, h, 1.6, line, a);
  plate(sc, x + 0.8, y + 0.8, w - 1.6, h - 1.6, 1.2, fill, a);
}

/** 札の下から相手を指す三角 */
export function drawTail(sc: Screen, x: number, y: number, n: number, col: Color) {
  for (let k = 0; k < n; k++) sc.PR(x - (n - k) + 0.5, y + k, (n - k) * 2 - 1, 1, col);
}
