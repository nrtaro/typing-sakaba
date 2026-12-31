// フリック版の自動プレイ。人の遊び方に近づけるため、言葉を見つける時間・ミス・打ち直しを入れる。
// useFlick() / withFlick() の中で使う。
import { PlaySession } from '../src/core/session';
import type { DayRules } from '../src/core/daily';
import type { BuildMods } from '../src/core/build';
import { Rng } from '../src/core/rng';
import { FlickMatcher } from '../src/core/flick';
import { GatheringGame } from '../src/core/minigames';
import { SOURCE, difficultyOf, type DifficultyId, type IngredientId } from '../src/core/shopConfig';

export interface FlickPlayer {
  /** 1秒の操作数 */
  sps: number;
  /** ミス率 */
  miss: number;
  /** 言葉を見つけて打ち始めるまでの秒数 */
  think: number;
}
/** 【想定する人】設計書の速さ（仮の値。実際の人では測っていない） */
export const PLAYERS: Record<'slow' | 'mid' | 'fast' | 'expert', FlickPlayer> = {
  slow: { sps: 1.2, miss: 0.05, think: 0.9 },
  mid: { sps: 2.2, miss: 0.05, think: 0.6 },
  fast: { sps: 3.5, miss: 0.05, think: 0.4 },
  expert: { sps: 5, miss: 0.03, think: 0.3 },
};

export function flickPlay(seed: number, diff: DifficultyId, rules: DayRules, p: FlickPlayer, o: { prep?: Record<IngredientId, number> | null; build?: BuildMods | null; order?: 'urgent' | 'late' | 'random'; onTick?: (s: PlaySession) => void } = {}) {
  const s = new PlaySession(seed, difficultyOf(diff), rules, o.prep ?? null, o.build ?? null);
  const rng = new Rng(seed * 31 + 7);
  let wait = p.think;
  let aim = '';
  // 出す順：急ぐ順（既定）・余裕のある客から・でたらめ
  const key = (g: { wait: number }) => (o.order === 'late' ? -g.wait : o.order === 'random' ? rng.next() : g.wait);
  while (!s.finished) {
    s.tick();
    s.drain();
    o.onTick?.(s);
    wait -= 1 / 60;
    if (wait > 0 || s.finished) continue;
    const loose = diff === 'easy';
    const start = (id: string, kana: string) => {
      aim = id;
      s.input(new FlickMatcher(kana, loose).strokes[0]);
      wait = 1 / p.sps;
    };
    const go = (rest: string) => {
      s.input(rng.next() < p.miss ? 'ぬ' : rest[0]);
      wait = 1 / p.sps;
      const input = (s.trip ? s.trip.game : s.shop).input;
      if (!input.active.length) wait += p.think;
    };
    // 同じ字で始まる言葉が並んでいても、狙った相手の続きを打つ（狙いが消えたら、残った候補の続き）
    const rest = (list: readonly { target: { id: string }; matcher: unknown }[]) => ((list.find((a) => a.target.id === aim) ?? list[0]).matcher as FlickMatcher).strokes;
    if (s.trip) {
      if (s.trip.phase !== 'game') { wait = 0.1; continue; }
      const g = s.trip.game;
      if (g.input.active[0]) { go(rest(g.input.active)); continue; }
      const t = (g.targets() as { id: string; kana: string }[]).find((x) => !(g instanceof GatheringGame) || !!g.sprouts.find((sp) => sp.id === x.id)?.ing);
      if (t) start(t.id, t.kana); else wait = 0.1;
      continue;
    }
    const shop = s.shop;
    if (shop.input.active[0]) { go(rest(shop.input.active)); continue; }
    const waiting = shop.seats.map((g, i) => ({ g, i })).filter((x) => x.g?.state === 'wait');
    const ok = waiting.filter((x) => !shop.canMake(x.g!.dish).length).map((x) => ({ ...x, k: key(x.g!) })).sort((a, b) => a.k - b.k)[0];
    const blocked = waiting.filter((x) => shop.canMake(x.g!.dish).length);
    // 作れる注文がないか、作れない注文が2つ以上たまったら取りに行く
    const want = ok && blocked.length < 2 ? `seat:${ok.i}` : blocked.length ? `trip:${SOURCE[shop.canMake(blocked[0].g!.dish)[0]]}` : ok ? `seat:${ok.i}` : null;
    const target = shop.targets().find((t) => t.id === want);
    if (target) start(target.id, target.kana); else wait = 0.1;
  }
  return s;
}
