// 料理を96品にしたときの売上の変化（npx vitest run tests/dishes.sim.test.ts --silent=false）。OLD=1 で、もとの48品だけで測る
import { it, vi } from 'vitest';
vi.mock('../src/core/shopConfig', async (orig) => {
  const m = await orig<typeof import('../src/core/shopConfig')>();
  if (!process.env.OLD) return m;
  const OLD = new Set(['grilledFish','driedFish','searedFish','vegSoup','minestrone','gazpacho','ale','lager','localBeer','mushSaute','namekoSoup','maitakeTen','jerky','smokedMeat','sausage','stirFry','cabbageRoll','hamburg','mushStew','risotto','pilaf','karaage','spiceSkewer','pepperSteak','fishFry','tatsuta','pepperFry','herbFish','bouillabaisse','chanchan','hunterStew','beefStew','hunterPot','spicyPot','paella','yuzuPot','sakeFish','tipsyFish','umeFish','aleBeef','baconStew','beefPot','spiceAle','negroni','lemonSour','feast','banquet','everything']);
  const kept = m.DISHES.filter((d) => OLD.has(d.id));
  m.DISHES.length = 0;
  m.DISHES.push(...kept);
  return m;
});
import { botPlay } from './bot';
import { NORMAL_RULES } from '../src/core/daily';
import type { DifficultyId } from '../src/core/shopConfig';

it('料理の数と売上', () => {
  const rows: string[] = [];
  for (const diff of ['normal', 'hard'] as DifficultyId[]) for (const kps of [5, 7, 9]) {
    let score = 0, served = 0;
    const N = 48;
    for (let seed = 1; seed <= N; seed++) { const s = botPlay(seed, diff, NORMAL_RULES, kps); score += s.shop.score; served += s.shop.stats.served; }
    rows.push(`${process.env.OLD ? '48品' : '96品'} ${diff} ${kps} | ${Math.round(score / N)} | ${(served / N).toFixed(1)}`);
  }
  console.log(rows.join('\n'));
}, 1_200_000);
