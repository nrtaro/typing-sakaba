/** 描画と入店判定が同じ経路・速さを使う。座標は480×270基準。 */
export const TAVERN_SEATS = [110, 190].flatMap((ty) => [196, 260, 324, 388].map((x) => ({ x, ty })));
/** 客の入退店。以前の68から約24%速くする。 */
export const WALK_SPEED = 84;
/** 配膳は客より速く、往復で営業のテンポを止めない。 */
export const SERVER_WALK_SPEED = 112;
/** 店内の客数に応じて配膳を急ぐ。２人までは通常、６人で２倍、満席で2.5倍。 */
export function serverWalkSpeed(guests: number) {
  return SERVER_WALK_SPEED * (1 + Math.min(6, Math.max(0, guests - 2)) * 0.25);
}
export const TAVERN_DOOR = { x: 452, y: 202 };
export let TAVERN_AISLE = 156;
/** 入り口から通路へ入る角の横の位置 */
export let TAVERN_ENTRY_X = 430;

export interface TavernLayout { seats: { x: number; ty: number }[]; door: { x: number; y: number }; aisle: number; entryX: number }
/** 席と通路の配置を入れ替える（スマホ版の縦の店内）。今の配置を返すので、同じ関数で戻せる */
export function setTavernLayout(l: TavernLayout): TavernLayout {
  const old = { seats: [...TAVERN_SEATS], door: { ...TAVERN_DOOR }, aisle: TAVERN_AISLE, entryX: TAVERN_ENTRY_X };
  TAVERN_SEATS.splice(0, TAVERN_SEATS.length, ...l.seats);
  Object.assign(TAVERN_DOOR, l.door);
  TAVERN_AISLE = l.aisle;
  TAVERN_ENTRY_X = l.entryX;
  return old;
}

export function entryPath(seat: { x: number; ty: number }) {
  return [TAVERN_DOOR, { x: TAVERN_ENTRY_X, y: TAVERN_AISLE }, { x: seat.x - 26, y: TAVERN_AISLE },
    { x: seat.x - 26, y: seat.ty - 2 }, { x: seat.x, y: seat.ty - 2 }];
}

export function entryDistance(seat: { x: number; ty: number }) {
  const points = entryPath(seat);
  return points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0);
}

export function entryPose(seat: { x: number; ty: number }, progress: number) {
  const points = entryPath(seat);
  const travelled = Math.max(0, Math.min(1, progress)) * entryDistance(seat);
  let remaining = travelled;
  let right = false; // 客の素材は左向き。縦の区間では直前の向きを保つ。
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1], to = points[i];
    const dx = to.x - from.x, dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (dx) right = dx > 0;
    if (remaining <= length || i === points.length - 1) {
      const p = Math.min(1, remaining / length);
      return { x: from.x + dx * p, y: from.y + dy * p, flip: right, distance: travelled };
    }
    remaining -= length;
  }
  return { x: seat.x, y: seat.ty - 2, flip: true, distance: travelled };
}

export function entryPosition(seat: { x: number; ty: number }, progress: number) {
  const { x, y } = entryPose(seat, progress);
  return { x, y };
}
