// 描画の速さを測る：CPUを4倍遅くした夜の満席の営業で、1秒あたりのコマ数と、1コマの処理時間を出す。
// 使い方：node scripts/mobile/perf.mjs [元のURL] [幅 高さ]
import { start, sleep } from './drive.mjs';
const [base = 'http://localhost:5292', w = '375', h = '812'] = process.argv.slice(2);
setTimeout(() => { console.log('時間切れ'); process.exit(1); }, 70000).unref();
const p = await start({ width: +w, height: +h, base });
await p.press('はじめる'); await p.press('通常営業'); await p.press('ふつう');
await p.js(`await (async()=>{const g=__game;for(let i=0;i<4000&&g.countdown>0;i++)g.step(1/60);g.shop.clock=130;for(let i=0;i<2400;i++){g.step(1/60);if(g.shop.seats.filter(s=>s?.state==='wait').length>=6)break}})()`);
await p.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await sleep(800);
const r = await p.js(`await (async()=>{const g=__game,n=[];const o=g.draw.bind(g);let d=0;g.draw=()=>{const a=performance.now();o();d+=performance.now()-a};let c=0;const t=performance.now();while(performance.now()-t<5000){await new Promise(requestAnimationFrame);c++}delete g.draw;return {fps:+(c/5).toFixed(1),drawMs:+(d/c).toFixed(2),seats:g.shop.seats.filter(s=>s).length,phase:g.shop.phaseIndex}})()`);
console.log(JSON.stringify(r));
if (process.env.PROFILE) {
  await p.send('Profiler.enable'); await p.send('Profiler.start'); await sleep(4000);
  const { profile } = await p.send('Profiler.stop');
  const self = {}; const by = new Map(profile.nodes.map((n) => [n.id, n]));
  profile.samples.forEach((id, i) => { const f = by.get(id).callFrame; const k = f.functionName + ' ' + f.url.split('/').pop().split('?')[0] + ':' + f.lineNumber; self[k] = (self[k] ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000; });
  console.log(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${v.toFixed(0)}ms ${k}`).join('\n'));
}
await p.close();
