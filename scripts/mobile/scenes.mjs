// 見た目の確認用に、営業・調達のいろいろな場面を作って撮る。
// 使い方：node scripts/mobile/scenes.mjs 幅 高さ 撮影先の頭 [元のURL]
import { start, sleep } from './drive.mjs';
const [w, h, out, base = 'http://localhost:5292'] = process.argv.slice(2);
setTimeout(() => { console.log('時間切れ'); process.exit(1); }, 80000).unref();
const p = await start({ width: +w, height: +h, base });
const shot = async (n) => { await sleep(160); await p.shot(`${out}-${n}.png`); };
const run = (cond, secs, play = 0) => p.js(`await (async()=>{const g=__game;let a=0;for(let i=0;i<${secs}*60;i++){if(${cond})return true;g.step(1/60);a+=${play}/60;if(a>=1){a-=1;const k=g.nextKey();if(k)g.press(k)}if(i%600===0)await new Promise(r=>setTimeout(r))}return false})()`);
await shot('title');
await p.press('はじめる'); await p.press('通常営業'); await p.press('ふつう');
await run('g.countdown<=0', 6);
await run('g.shop.seats.filter(s=>s?.state==="wait").length>=2', 30); await shot('morning');
await run('g.view.pops.some(q=>q.slot==="combo"&&q.t>.15)', 30, 4); await shot('serve');
await run('g.view.exits.length&&g.view.pops.length===0&&g.shop.stats.angry>0', 90); await run('false', .5); await shot('angry');
await run('g.shop.queue.length>=2', 60); await shot('queue');
for (const [id, cond] of [['fishing', 'g.trip.game.word'], ['hunting', 'g.trip.game.prey.length>=2&&g.trip.game.prey.every(q=>q.x<.95)'], ['gathering', 'g.trip.game.sprouts.length>=4'], ['trading', 'g.trip.game.lot.rival>.2']]) {
  await run('!g.trip&&!g.shop.away', 30);
  await p.js(`(()=>{__game.shop.clock=Math.min(__game.shop.clock,100);__game.press(' ');for(const c of '${{ fishing: 'つり', hunting: 'かり', gathering: 'さいしゆ゛', trading: 'しいれ' }[id]}')__game.press(c)})()`);
  await p.until('__game.trip?.phase==="game"', 8000).catch(() => {});
  if (id === 'fishing') { await run('g.trip.game.phase==="wait"', 3); await shot('fishing-wait'); }
  await run(cond, 12); await p.js('(()=>{const k=__game.nextKey();if(k)__game.press(k)})()'); await shot(id);
  await run('g.tripView.pops.length||(g.tripView.shout&&g.trip.game.kind==="fishing")', 12, 5); await run('false', .12); await shot(id + '-gain');
  await p.js('__game.tapHome()');
}
await run('!g.trip&&!g.shop.away', 30);
await p.js('(()=>{__game.shop.clock=130})()'); await run('g.shop.phaseIndex===2&&g.shop.seats.filter(s=>s?.state==="wait").length>=5', 40); await shot('night');
console.log(w, h, '例外', p.errors.length, p.errors.slice(0, 2));
await p.close();
