// 指らしいずれを入れてフリックし、狙った字が入る割合を測る：node scripts/mobile/finger.mjs 幅 高さ [URL] [回数] [はじく長さの下限] [タップのぶれの上限] [位置のずれの倍率]
// 想定（仮の値。実際の人では測っていない）：触れる位置のずれ 標準偏差 横9・縦10px、はじく長さ 下限〜45px（短め寄り）、タップのぶれ 0〜上限px、
// 向きのずれ 標準偏差14度、離すときの戻り 0〜60%。4回に1回は、前の指が離れる前に次の指が触れる
// 指の動きはページの中で pointer イベントとして送る（本物のタッチの確認は playall.mjs で行う）
import { start } from './drive.mjs';
const [w = 375, h = 812, base = 'http://localhost:5292', N = 4000, MIN = 8, WOB = 12, POS = 1] = process.argv.slice(2);
setTimeout(() => { console.log('時間切れ'); process.exit(1); }, 55000).unref();
const p = await start({ width: +w, height: +h, base });
await p.press('はじめる'); await p.press('通常営業'); await p.press('ふつう'); await p.until('__game.countdown<=0', 15000);
const r = JSON.parse(await p.js(`(()=>{
  const got=[], on=__game.pad.on; on.onKey=(k)=>{got.push(k)}; on.onBack=()=>got.push('⌫'); on.onClear=()=>got.push('全消し'); on.onTouch=()=>{};
  Element.prototype.setPointerCapture=()=>{};
  let a=20270101; const rnd=()=>{a=(a*1664525+1013904223)%4294967296;return a/4294967296};
  const gauss=(sd)=>sd*Math.sqrt(-2*Math.log(rnd()+1e-9))*Math.cos(2*Math.PI*rnd());
  const keys=[...document.querySelectorAll('.pad .key[data-key]')].map(e=>{const r=e.getBoundingClientRect();return {c:[e.dataset.key,...[...e.querySelectorAll('s')].map(s=>s.textContent)],x:r.x+r.width/2,y:r.y+r.height/2}}).filter(k=>k.c.length===5&&k.c.every(Boolean));
  const row=(c)=>keys.findIndex(k=>k.c.includes(c));
  const held={};
  const send=(t,id,q)=>{ if(t==='pointerdown') held[id]=document.elementFromPoint(q.x,q.y)??document.body; held[id].dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:id,clientX:q.x,clientY:q.y,pointerType:'touch'})); };
  const plan=()=>{const k=keys[Math.floor(rnd()*keys.length)],d=Math.floor(rnd()*5),x=k.x+gauss(9*${+POS}),y=k.y+gauss(10*${+POS});
    const len=d?${+MIN}+(45-${+MIN})*rnd()**1.4:${+WOB}*rnd(),ang=d?[0,Math.PI,-Math.PI/2,0,Math.PI/2][d]+gauss(14*Math.PI/180):2*Math.PI*rnd();
    return {want:k.c[d],back:d?1-0.6*rnd()**2:1,at:(f)=>({x:x+Math.cos(ang)*len*f,y:y+Math.sin(ang)*len*f})}};
  let tap=[0,0];const n={正しい:0,反応なし:0,違うキー:0,向き違い:0,消えた:0}; let all=0;
  const score=(want)=>{all+=want.length;want.forEach((c,i)=>{const g=got[i];n[g===c?'正しい':!g?'反応なし':g==='⌫'||g==='全消し'?'消えた':row(g)!==row(c)?'違うキー':'向き違い']++});got.length=0};
  const tapScore=(A)=>{if(A.want===keys.find(k=>k.c.includes(A.want)).c[0]){tap[1]++;if(got[0]===A.want)tap[0]++}};
  while(all<${+N}){const A=plan();
    if(rnd()<.25){const B=plan();send('pointerdown',1,A.at(0));send('pointermove',1,A.at(.4));send('pointerdown',2,B.at(0));send('pointermove',1,A.at(1));send('pointermove',2,B.at(.3));send('pointerup',1,A.at(A.back));send('pointermove',2,B.at(1));send('pointerup',2,B.at(B.back));score([A.want,B.want])}
    else{send('pointerdown',1,A.at(0));for(const f of[.5,1])send('pointermove',1,A.at(f));send('pointerup',1,A.at(A.back));tapScore(A);score([A.want])}}
  return JSON.stringify({all,n,tap:tap[0]/tap[1],key:Math.round(keys[3].y-keys[0].y)})})()`));
console.log(`${w}×${h} ${base.slice(-4)} 段の高さ${r.key}  ` + Object.entries(r.n).map(([k, v]) => `${k} ${(v / r.all * 100).toFixed(1)}%`).join('  ') + `  うちタップの正しさ ${(r.tap * 100).toFixed(1)}%  エラー ${p.errors.length}`);
await p.close(); process.exit(0);
