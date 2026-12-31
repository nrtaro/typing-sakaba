// 細かいドット絵を、形と光の当て方から組み立てる（左上から光。濃い茶の輪郭と、明・中・暗の3段の影）。
// 大きな升目の絵（pixels.ts）では粗く見える、棚の道具・ちょうちん・繁盛記の店の飾りに使う。
import type { ConditionId } from '../core/daily';

const LINE = '#2a160a';
type Pt = readonly [number, number];
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** 明るく（+）・暗く（−）した色。暗いほうは少し赤茶に寄せ、灯りの下の色に見せる */
function tone(c: string, k: number) {
  const to = k > 0 ? [255, 240, 190] : [40, 14, 10];
  return `#${hex(c).map((v, i) => Math.round(v + (to[i] - v) * Math.abs(k)).toString(16).padStart(2, '0')).join('')}`;
}

export class Craft {
  readonly px: (string | null)[];
  constructor(readonly w: number, readonly h: number) { this.px = new Array(w * h).fill(null); }
  set(x: number, y: number, c: string | null) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[(y | 0) * this.w + (x | 0)] = c; }
  get(x: number, y: number) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.px[y * this.w + x] : null; }
  /** 影をつけない塗り */
  flat(x: number, y: number, w: number, h: number, c: string) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c); return this; }
  /** 板：上と左が明るく、下と右が暗い */
  box(x: number, y: number, w: number, h: number, c: string) {
    this.flat(x, y, w, h, c);
    this.flat(x, y, w, 1, tone(c, 0.45)).flat(x, y, 1, h, tone(c, 0.25));
    return this.flat(x + 1, y + h - 2, w - 1, 2, tone(c, -0.35)).flat(x + w - 1, y + 1, 1, h - 1, tone(c, -0.35));
  }
  /** 丸み：光の向きに合わせて4段に塗り分ける */
  ball(cx: number, cy: number, rx: number, ry: number, c: string) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const u = (x + 0.5 - cx) / rx;
      const v = (y + 0.5 - cy) / ry;
      if (u * u + v * v > 1) continue;
      const l = -u * 0.6 - v * 0.75;
      this.set(x, y, l > 0.62 ? tone(c, 0.5) : l > 0.1 ? tone(c, 0.15) : l > -0.45 ? c : tone(c, -0.35));
    }
    return this;
  }
  /** 多角形。横の位置で明・中・暗に塗り分ける */
  poly(pts: Pt[], c: string, shade = true) {
    const ys = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y < Math.max(...ys); y++) {
      const xs: number[] = [];
      pts.forEach(([x1, y1], i) => {
        const [x2, y2] = pts[(i + 1) % pts.length];
        if ((y1 <= y + 0.5) !== (y2 <= y + 0.5)) xs.push(x1 + ((y + 0.5 - y1) / (y2 - y1)) * (x2 - x1));
      });
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const a = Math.round(xs[i]);
        const b = Math.round(xs[i + 1]);
        for (let x = a; x < b; x++) { const k = (x - a) / Math.max(1, b - a); this.set(x, y, !shade ? c : k < 0.16 ? tone(c, 0.4) : k > 0.74 ? tone(c, -0.32) : c); }
      }
    }
    return this;
  }
  line(a: Pt, b: Pt, c: string, t = 2) {
    const n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) * 1.5) || 1;
    for (let i = 0; i <= n; i++) this.flat(Math.round(a[0] + ((b[0] - a[0]) * i) / n - t / 2), Math.round(a[1] + ((b[1] - a[1]) * i) / n - t / 2), t, t, c);
    return this;
  }
  /** 絵のまわりを濃い茶で縁取る */
  outline(c = LINE) {
    const at: Pt[] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!this.get(x, y) && (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1))) at.push([x, y]);
    at.forEach(([x, y]) => this.set(x, y, c));
    return this;
  }
  url(): string {
    const e = document.createElement('canvas');
    e.width = this.w;
    e.height = this.h;
    const g = e.getContext('2d');
    if (!g) return '';
    this.px.forEach((c, i) => { if (c) { g.fillStyle = c; g.fillRect(i % this.w, (i / this.w) | 0, 1, 1); } });
    return e.toDataURL();
  }
}

const GOLD = '#e9ad38', RED = '#b8392a', WOOD = '#8a5a2c', DARK = '#5a3518', PAPER = '#ecd9ac', STEEL = '#a9b3bb', INKC = '#6b4a2c';
const arc = (cx: number, cy: number, r: number, from: number, to: number, n = 14): Pt[] => Array.from({ length: n + 1 }, (_, i) => { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const; });
const path = (c: Craft, pts: Pt[], col: string, t: number) => { for (let i = 1; i < pts.length; i++) c.line(pts[i - 1], pts[i], col, t); };

function speaker(c: Craft, on: number) {
  c.box(6, 18, 9, 13, on ? '#8a6a44' : '#6f6a68');
  c.poly([[15, 18], [27, 8], [27, 41], [15, 31]], on ? PAPER : STEEL);
  c.flat(17, 21, 1, 7, on ? '#a98a5a' : '#6d757c');
  if (!on) { path(c, [[32, 19], [42, 30]], RED, 3); path(c, [[42, 19], [32, 30]], RED, 3); }
  for (let i = 0; i < on; i++) path(c, arc(26, 24.5, 7 + i * 5, -42, 42, 8), GOLD, 2);
}
function mug(c: Craft) {
  path(c, arc(33, 27, 8, -80, 80), '#d9b98a', 4);
  c.box(9, 14, 25, 28, '#e8a02c');
  for (const x of [14, 20, 26]) c.flat(x, 17, 2, 21, '#ffd068');
  c.flat(8, 36, 27, 3, '#8a5a2c').flat(8, 36, 27, 1, '#c79a52');
  for (const [x, y, r] of [[13, 13, 6], [21, 10, 7], [30, 13, 6], [10, 17, 4]] as const) c.ball(x, y, r, r * 0.85, '#fff0d0');
  c.flat(16, 22, 2, 2, '#fff0b0').flat(23, 28, 2, 2, '#fff0b0').flat(28, 24, 1, 2, '#fff0b0');
}
const MADE = {
  book(c: Craft) {
    c.poly([[3, 11], [24, 14], [24, 42], [3, 38]], WOOD).poly([[24, 14], [45, 11], [45, 38], [24, 42]], '#754721');
    c.poly([[6, 8], [24, 12], [24, 38], [6, 34]], '#f6e6bd', false).poly([[24, 12], [42, 8], [42, 34], [24, 38]], PAPER, false);
    c.flat(21, 12, 3, 26, '#d3b67c').flat(24, 12, 1, 27, INKC);
    path(c, arc(14, 17, 4, -170, 60), RED, 2); c.line([15, 21], [14, 25], RED, 2).flat(13, 28, 3, 3, RED);
    for (const [y, w] of [[16, 12], [20, 13], [24, 9], [28, 12]]) c.flat(28, y, w, 1, INKC);
    c.poly([[36, 8], [40, 7], [40, 20], [38, 17], [36, 20]], RED);
  },
  trophy(c: Craft) {
    path(c, arc(12, 14, 7, 80, 280), '#c98a1e', 3); path(c, arc(36, 14, 7, -100, 100), '#c98a1e', 3);
    c.poly([[11, 5], [37, 5], [36, 18], [30, 27], [18, 27], [12, 18]], GOLD);
    c.flat(10, 4, 28, 3, '#ffdf86').flat(10, 7, 28, 1, '#a86c14').flat(16, 10, 2, 11, '#fff0b8');
    c.poly([[24, 10], [26, 15], [31, 15], [27, 18], [28, 23], [24, 20], [20, 23], [21, 18], [17, 15], [22, 15]], RED, false);
    c.box(21, 27, 6, 7, '#c98a1e').box(16, 33, 16, 4, GOLD).box(12, 37, 24, 7, DARK).flat(19, 39, 10, 3, '#e9c77a');
  },
  ledger(c: Craft) {
    c.box(11, 7, 29, 36, '#d9c08a').flat(37, 10, 2, 31, '#fff0cc').box(8, 5, 29, 37, RED);
    c.box(8, 5, 6, 37, '#7d2119');
    for (const y of [11, 21, 31]) c.flat(8, y, 6, 2, GOLD);
    c.box(18, 11, 14, 19, PAPER);
    for (const y of [15, 19, 23]) c.flat(21, y, 8, 1, INKC);
    c.poly([[31, 30], [40, 30], [40, 46], [35.5, 42], [31, 46]], '#2f6f9a').ball(35.5, 32, 5.5, 5.5, GOLD);
  },
  gear(c: Craft) {
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; c.line([24 + Math.cos(a) * 12, 24 + Math.sin(a) * 12], [24 + Math.cos(a) * 18, 24 + Math.sin(a) * 18], i > 0 && i < 5 ? '#7d8890' : '#c3ccd2', 8); }
    c.ball(24, 24, 15, 15, STEEL).ball(24, 24, 9, 9, '#87929a').ball(24, 24, 5, 5, '#c98a1e').flat(22, 22, 4, 4, LINE);
  },
  keys(c: Craft) {
    c.box(2, 13, 44, 25, '#a98a5a');
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) c.box(5 + i * 6.5 + r, 16 + r * 6, 5, 5, PAPER);
    c.box(13, 34, 22, 3, PAPER);
  },
  door(c: Craft) {
    c.box(5, 4, 27, 40, DARK).box(8, 7, 21, 35, WOOD);
    c.flat(15, 8, 1, 33, '#6b4422').flat(22, 8, 1, 33, '#6b4422');
    c.box(11, 11, 15, 10, '#ffcf6a').flat(18, 11, 1, 10, DARK).flat(11, 16, 15, 1, DARK).ball(26, 28, 2, 2, GOLD);
    c.poly([[29, 22], [37, 22], [37, 16], [46, 25.5], [37, 35], [37, 29], [29, 29]], GOLD);
  },
  redo(c: Craft) {
    path(c, arc(24, 25, 14, -20, 245, 22), '#c98a1e', 6); path(c, arc(24, 24.5, 14, 20, 245, 22), '#ffd25c', 3);
    c.poly([[27, 9], [43, 6], [42, 24]], GOLD);
  },
  sound0: (c: Craft) => speaker(c, 0), sound1: (c: Craft) => speaker(c, 1), sound2: (c: Craft) => speaker(c, 2), sound3: (c: Craft) => speaker(c, 3),
  mug,
  lamp(c: Craft) {
    path(c, arc(24, 6, 4, 180, 360), STEEL, 2);
    c.ball(24, 25, 15, 14, '#f0882c').ball(24, 25, 10, 11, '#ffc04a').ball(24, 26, 5, 7, '#fff2b8');
    for (const y of [16, 21, 26, 31]) c.flat(11, y, 26, 1, '#c8641c');
    c.box(16, 8, 16, 5, DARK).box(16, 37, 16, 5, DARK).flat(23, 42, 2, 5, RED);
  },
  coin(c: Craft) {
    c.ball(25, 25, 18, 19, '#a86c14').ball(23, 23, 18, 19, GOLD).ball(23, 23, 13, 14, '#ffcf56');
    c.box(19, 17, 9, 13, '#a86c14').flat(21, 20, 5, 7, '#ffe9a0');
  },
  crown(c: Craft) {
    c.poly([[5, 14], [15, 24], [24, 7], [33, 24], [43, 14], [39, 37], [9, 37]], GOLD).box(8, 35, 32, 7, '#c98a1e');
    for (const [x, y] of [[5, 13], [24, 7], [43, 13]]) c.ball(x, y, 3.5, 3.5, '#ffe08a');
    c.ball(24, 38.5, 3, 3, RED).ball(14, 38.5, 2, 2, '#3f7fb0').ball(34, 38.5, 2, 2, '#3f7fb0').ball(24, 27, 3, 4, RED);
  },
} satisfies Record<string, (c: Craft) => void>;
export type CraftName = keyof typeof MADE;
export const isCraft = (n: string): n is CraftName => n in MADE;

const urls = new Map<string, string>();
const once = (key: string, make: () => Craft) => {
  let u = urls.get(key);
  if (u === undefined) urls.set(key, u = make().url());
  return u;
};
/** 棚の道具などの絵（48×48） */
export const craftUrl = (name: CraftName) => once(name, () => { const c = new Craft(48, 48); MADE[name](c); return c.outline(); });
/** 金・銀・銅の王冠 */
export const crownUrl = (rank: 1 | 2 | 3) => (rank === 1 ? craftUrl('crown') : once(`crown${rank}`, () => {
  const c = new Craft(48, 48);
  MADE.crown(c);
  c.px.forEach((p, i) => { if (!p) return; const [r, g, b] = hex(p); if (r < g + 12 || g < b) return; const l = (r + g) / 2; c.px[i] = `#${(rank === 2 ? [l * 0.96, l, l * 1.04] : [l * 1.02, l * 0.66, l * 0.44]).map((v) => Math.min(255, Math.round(v)).toString(16).padStart(2, '0')).join('')}`; });
  return c.outline();
}));

/** お題の絵（暗い額に入れて、ひと目で中身が分かる道具を描く） */
const LEAF = '#6f9a3a', CLAY = '#9a4a30', WHITE = '#f2e9d0';
const clock = (c: Craft, x: number, y: number, r: number) => { c.ball(x, y, r, r, GOLD).ball(x, y, r - 2.5, r - 2.5, WHITE).line([x, y], [x, y - r + 5], LINE, 2).line([x, y], [x + r - 6, y + 1], LINE, 2); };
const crate = (c: Craft, x: number, y: number, w: number, h: number) => { c.box(x, y, w, h, '#b07a3a').flat(x + 1, y + Math.round(h / 2), w - 2, 1, '#6b4422').flat(x + 3, y + 1, 2, h - 2, '#8a5a2c').flat(x + w - 5, y + 1, 2, h - 2, '#8a5a2c'); };
const COND: Record<ConditionId, (c: Craft) => void> = {
  noMiss(c) { c.box(9, 18, 24, 22, PAPER).box(12, 20, 18, 15, '#fff6d8'); path(c, arc(21, 27.5, 5, 0, 360, 20), RED, 2); path(c, [[29, 16], [33, 21], [42, 8]], '#8fc45c', 4); },
  smallStore(c) { c.box(6, 6, 36, 37, DARK).flat(9, 9, 30, 31, '#2a1710'); crate(c, 9, 27, 15, 13); crate(c, 24, 29, 15, 11); crate(c, 11, 14, 13, 11); crate(c, 25, 11, 13, 15); c.flat(8, 25, 32, 2, WOOD); },
  busyAway(c) { c.poly([[13, 9], [35, 9], [26, 24], [35, 39], [13, 39], [22, 24]], '#b9d6dc'); c.poly([[17, 14], [31, 14], [25, 22], [23, 22]], '#e8b45c', false).poly([[24, 27], [32, 39], [16, 39]], '#e8b45c', false).flat(23, 22, 2, 9, '#e8b45c').box(10, 5, 28, 5, GOLD).box(10, 38, 28, 5, GOLD); },
  luckyTrip(c) { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; c.line([14 + Math.cos(a) * 8, 15 + Math.sin(a) * 8], [14 + Math.cos(a) * 11, 15 + Math.sin(a) * 11], '#ffb94a', 2); } c.ball(14, 15, 6.5, 6.5, '#ff9f3a').ball(35, 15, 8.5, 8.5, '#f0e4b8'); for (let y = 4; y < 26; y++) for (let x = 24; x < 48; x++) if ((x - 39) ** 2 + (y - 12) ** 2 < 58) c.set(x, y, null); c.poly(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 5.5 : 12; return [24 + Math.cos(a) * r, 33 + Math.sin(a) * r] as const; }), '#ffd25c'); },
  spill(c) { c.poly([[5, 18], [30, 9], [35, 20], [30, 31], [16, 33]], CLAY).poly([[28, 8], [33, 7], [38, 20], [34, 22]], '#c9764a'); for (const [x, y, r] of [[38, 26, 3], [35, 33, 3], [41, 34, 2]]) c.ball(x, y, r, r * 1.4, '#6fb4d8'); c.ball(31, 41, 13, 3.4, '#4f93bc'); },
  refill(c) { for (const y of [38, 32, 26]) c.ball(20, y, 16, 4.5, WHITE).ball(20, y - 1, 10, 2.4, '#d3c5a0'); c.ball(20, 20, 9, 6, '#d9763a').ball(15, 17, 3, 3, LEAF).box(36, 9, 4, 14, GOLD).box(31, 14, 14, 4, GOLD); },
  shinagire(c) { path(c, [[14, 13], [24, 4], [34, 13]], '#c9a56a', 2); c.box(7, 13, 34, 27, '#d3a45c').flat(10, 21, 28, 1, '#b07a3a').flat(10, 31, 28, 1, '#b07a3a'); path(c, [[15, 18], [33, 35]], RED, 5); path(c, [[33, 18], [15, 35]], RED, 5); },
  hiden(c) { c.ball(23, 30, 16, 13, CLAY).box(13, 12, 20, 6, '#c9764a').box(15, 8, 16, 5, PAPER).box(15, 25, 16, 11, PAPER); path(c, [[19, 30], [28, 30]], RED, 2); c.flat(22, 27, 2, 7, RED); c.poly([[39, 3], [41, 9], [47, 11], [41, 13], [39, 19], [37, 13], [31, 11], [37, 9]], '#ffe27a', false); },
  delivery(c) { crate(c, 4, 21, 29, 21); c.poly([[4, 21], [9, 15], [37, 15], [33, 21]], '#d3a45c'); clock(c, 34, 15, 11); },
  spoil(c) { c.line([24, 43], [23, 20], '#4f6a2a', 3).poly([[23, 22], [8, 12], [5, 25], [14, 31], [23, 30]], '#8f8a3a').poly([[24, 27], [38, 19], [43, 31], [35, 38], [25, 34]], '#7a6a30'); for (const [x, y] of [[12, 21], [34, 29], [38, 32]]) c.ball(x, y, 2, 2, '#4a3418'); c.ball(35, 10, 3, 2.4, '#3a3438').ball(32, 7, 2.6, 1.7, '#cfe6f0').ball(38, 7, 2.6, 1.7, '#cfe6f0'); },
  banquet(c) { c.ball(20, 36, 17, 5, WHITE).ball(20, 30, 12, 8, '#c9702f').ball(10, 32, 4, 3.5, LEAF).ball(30, 32, 4, 3.5, RED).box(34, 14, 10, 25, '#e6dcc0').box(36, 7, 6, 8, '#e6dcc0').flat(35, 23, 8, 6, RED); c.flat(16, 23, 3, 2, '#ffd9a0'); },
  prep(c) { c.box(4, 29, 40, 12, '#c98f45').flat(6, 34, 36, 1, '#a86c2f').ball(12, 26, 5, 5, '#e8803a').ball(22, 27, 4, 4, LEAF); c.poly([[17, 7], [42, 18], [40, 26], [15, 13]], '#cfd8dc').line([5, 5], [16, 10], DARK, 5); },
};
export const condUrl = (id: ConditionId) => once(`cond:${id}`, () => {
  const c = new Craft(48, 48);
  COND[id](c);
  c.outline();
  const f = new Craft(56, 56);
  f.flat(0, 0, 56, 56, LINE).box(1, 1, 54, 54, '#c79a52').flat(4, 4, 48, 48, '#2f1d14').flat(4, 4, 48, 1, '#150b07');
  c.px.forEach((p, i) => { if (p) f.set(4 + (i % 48), 4 + ((i / 48) | 0), p); });
  return f;
});

/** 消えたちょうちん：コンボが始まるまで看板の列につっておく */
export const darkLanternUrl = () => once('dark', () => {
  const c = new Craft(60, 44);
  c.ball(30, 22, 27, 17, '#6d463c');
  for (let y = 9; y < 37; y += 4) for (let x = 0; x < 60; x++) if (c.get(x, y)) c.set(x, y, '#472a24');
  return c.box(18, 2, 24, 5, '#3a2114').box(18, 37, 24, 5, '#3a2114').outline('#1a0c08');
});

/** 繁盛記：1日突破するごとに店へ増える飾り。1=旗、2=ちょうちん、3=祝いの花（店の絵に重ねる。座標は店の絵と同じ） */
export const decorUrl = (cleared: number) => once(`decor${cleared}`, () => {
  const c = new Craft(480, 172);
  const sag = (x: number, a: number, b: number, d: number) => 4 * d * ((x - a) / (b - a)) * (1 - (x - a) / (b - a));
  // 右の広間の梁に、旗のひもを3つ渡す
  if (cleared >= 1) for (const [a, b] of [[170, 268], [268, 366], [366, 464]]) {
    for (let x = a; x < b; x++) c.set(x, 8 + sag(x, a, b, 11), '#e9cf96');
    for (let k = 0; k < 7; k++) {
      const x = a + 5 + k * 13;
      const y = Math.round(9 + sag(x + 4, a, b, 11));
      const col = ['#c8452e', '#f0c860', '#3f7d78'][k % 3];
      c.poly([[x, y], [x + 9, y], [x + 4.5, y + 12]], col).flat(x, y, 9, 1, tone(col, -0.35));
    }
  }
  // 調理場の梁に、灯の入ったちょうちんを並べる
  if (cleared >= 2) {
    for (let x = 6; x < 156; x++) c.set(x, 4 + sag(x, 6, 156, 7), '#e9cf96');
    for (const x of [24, 62, 100, 138]) {
      const y = Math.round(18 + sag(x, 6, 156, 7));
      for (let v = -9; v <= 9; v++) for (let u = -8; u <= 8; u++) {
        const q = (u / 8) ** 2 + (v / 9) ** 2;
        if (q > 1) continue;
        // 中の灯で明るく、ふちへ行くほど赤い。3本おきに骨の影
        c.set(x + u, y + v, v % 3 === 0 && q > 0.12 ? '#b83a1c' : q < 0.14 ? '#fff0b0' : q < 0.4 ? '#ffb04a' : q < 0.72 ? '#f0702c' : '#c8421e');
      }
      c.flat(x - 4, y - 11, 9, 3, LINE).flat(x - 4, y + 9, 9, 2, LINE).flat(x, y + 11, 1, 4, '#e8b85c');
    }
  }
  // 祝いの花：カウンターの上と、じゅうたんの右奥
  if (cleared >= 3) for (const [x, y] of [[128, 88], [434, 84]]) {
    for (const [dx, dy] of [[-8, 0], [8, 0], [-5, -6], [6, -7], [0, -10]]) c.ball(x + dx, y + dy, 4, 3, '#4f7a35');
    for (const [dx, dy, col] of [[-6, -4, '#f4ead8'], [6, -4, '#f0b840'], [0, -8, '#e0503c'], [-3, -11, '#f0b840'], [5, -11, '#f4ead8'], [0, -2, '#e0503c']] as const) c.ball(x + dx, y + dy, 3, 3, col).set(x + dx, y + dy, '#7a4a18');
    c.poly([[x - 7, y + 1], [x + 7, y + 1], [x + 5, y + 11], [x - 5, y + 11]], '#b8683a').flat(x - 7, y + 1, 14, 2, '#8a4524');
  }
  return c;
});
