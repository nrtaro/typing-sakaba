// 全モードの通しプレイ。ボタンは本物のタップ、言葉ははじめだけ本物のフリックで打ち、長い営業は早送りする。
// 使い方：node scripts/mobile/playall.mjs <normal|daily|run|lost|practice|fuku> [幅 高さ 撮影先の頭 元のURL]
// 既定は本番ビルド（npm run build のあと npx wrangler dev --local --port 8787）。開発サーバーだけで確かめない
import { start, sleep } from './drive.mjs';

const [mode, w = '375', h = '812', out = '', base = 'http://localhost:8787'] = process.argv.slice(2);
setTimeout(() => { console.log(mode, '時間切れ'); process.exit(1); }, mode === 'run' ? 110000 : 75000).unref();
const p = await start({ width: +w, height: +h, base, seed: { tutorialDone: mode !== 'practice' } });
let n = 0;
const lint = () => p.js(`(()=>{const W=innerWidth,H=innerHeight,bad=[];if(document.documentElement.scrollWidth>W)bad.push('横スクロール');
const vis=e=>e.offsetParent&&getComputedStyle(e).visibility!=='hidden';
for(const e of document.querySelectorAll('.mb *')){if(!vis(e)||e.closest('.confetti')||e.closest('canvas'))continue;const r=e.getBoundingClientRect(),s=getComputedStyle(e);if(r.width&&(r.right>W+1||r.left<-1))bad.push('横はみ出し '+e.className+' '+e.textContent.slice(0,14));
if(!e.children.length&&e.textContent.trim()){if(e.scrollWidth>e.clientWidth+1&&s.display!=='inline'&&s.overflowX!=='visible')bad.push('切れ '+e.textContent.slice(0,14));if(!e.closest('.pad')&&parseFloat(s.fontSize)<11)bad.push('小さい字 '+s.fontSize+' '+e.textContent.slice(0,14))}}
for(const e of document.querySelectorAll('.mb button')){if(!vis(e))continue;const r=e.getBoundingClientRect();if(r.height<43.5||r.width<43.5)bad.push('小さいボタン '+Math.round(r.width)+'x'+Math.round(r.height)+' '+e.textContent.slice(0,10))}
return [...new Set(bad)].slice(0,8)})()`);
const snap = async (name) => {
  await sleep(200);
  if (out) await p.shot(`${out}-${mode}-${String(++n).padStart(2, '0')}-${name}.png`);
  const bad = await lint();
  if (bad.length) console.log(mode, w, name, JSON.stringify(bad));
};
/** 営業を早送りする（1秒に sps 回打つ）。閉店・方針えらび・条件が成り立ったところで止まる */
let failed = 0;
const fast = (sps, stop = 'false', seconds = 400) => p.js(`await (async()=>{const g=__game;let a=0;for(let i=0;i<${seconds}*60;i++){if(g.mode!=='play'||g.runUI.pick||(${stop}))return i;
  g.step(1/60);a+=${sps}/60;if(a>=1){a-=1;const k=g.nextKey();if(k)g.press(k);else if(g.playing&&!g.trip){const s=g.shop,b=s.seats.find(q=>q&&q.state==='wait'&&s.canMake(q.dish).length);if(b){const id={fish:'fishing',meat:'hunting',veg:'gathering',mush:'gathering',ale:'trading',spice:'trading'}[s.canMake(b.dish)[0]];g.tapTrip(id)}}}
  if(i%1200===0||(g.trip?.phase==='intro'&&g.trip.t<=1/60&&g.tripView.art&&!g.tripView.art.hasTrip(g.trip.game.kind)&&(--i,1)))await new Promise(r=>setTimeout(r))}return -1})()`);
/** 本物のフリックで打つ */
const real = async (ms) => { const t = Date.now(); while (Date.now() - t < ms) { const c = await p.js('__game.nextKey()'); if (c) await p.kana(c); await sleep(90); } };
const opened = () => p.until('__game.mode==="play"&&__game.countdown<=0', 15000);
const say = (...a) => console.log(mode, ...a);
try {
  if (mode === 'normal') {
    await p.press('はじめる'); await p.press('通常営業'); await snap('難しさ'); await p.press('ふつう'); await sleep(900); await snap('開店前'); await opened();
    await real(6000); await snap('朝');
    say('本物のフリック：正', await p.js('__game.shop.stats.correctKeys'), '誤', await p.js('__game.shop.stats.missKeys'));
    await fast(2.6, 'g.shop.phaseIndex===1&&!g.trip&&g.shop.timeLeft<110'); await snap('昼');
    await fast(2.6, 'g.shop.phaseIndex===2&&!g.trip&&g.shop.timeLeft<45'); await snap('夜');
    await fast(2.6, '!g.trip&&g.shop.timeLeft<9'); await snap('ラストスパート');
    await fast(2.6); await sleep(700); await snap('結果1'); await sleep(2600); await snap('結果2');
    say('売上', await p.js('JSON.stringify([__game.result.score,__game.result.rank,__game.result.best])'));
    await p.press('もういちど'); await opened(); await p.press('Ⅱ').catch(async () => p.js('__game.autoPause()')); await snap('一時停止'); await p.press('営業にもどる'); await sleep(300);
    say('再開', await p.js('__game.paused+" "+__game.mode')); await p.js('__game.autoPause()'); await sleep(200); await p.press('タイトルへ'); await sleep(200); await p.press('やめてタイトルへ'); await sleep(200); say('やめた後', await p.mode());
    await p.js('location.reload()'); await sleep(600); await p.until('window.__game&&__game.artState!=="loading"', 30000);
    say('再読み込み後のベスト', await p.js('JSON.stringify(__game.store.loadBest("normal"))?.slice(0,60)'), '保存名', await p.js('Object.keys(localStorage).join(",")'));
  } else if (mode === 'daily') {
    // 仕込みのある日にそろえる
    await p.js(`(()=>{const R=Date;for(let i=0;i<200;i++){}window.__R=R})()`);
    await p.press('はじめる'); await p.press('ひがわり'); await p.press('ふつう'); await sleep(500); await snap('お題'); await p.press('はじめる'); await sleep(300); await snap('次');
    if (await p.mode() === 'prep') { await p.press('＋').catch(() => {}); await snap('仕込み'); await p.press('開店する'); }
    await opened(); say('早送り', await fast(3, 'false', 900), await p.js('__game.result?.trips??"未了"'), await p.js('JSON.stringify([__game.mode,__game.paused,__game.shop?.timeLeft,__game.nextKey?.(),__game.trip?.phase])')); await sleep(3300); await snap('結果'); say('売上', await p.js('__game.result.score'), 'お題', await p.js('__game.result.daily.date'));
    await p.press('ランキングに'); await sleep(600); await snap('名前');
    await p.js(`(()=>{const f=document.querySelector('[role=dialog] form');f.querySelector('input').value='通し試験';f.requestSubmit()})()`);
    await p.until('["sent","done","success","error"].includes(__game.submission.state)||!!__game.submission.receipt', 9000).catch(() => {}); await sleep(600); await snap('送信後');
    say('送信', await p.js('JSON.stringify(__game.submission)'));
    await p.press('タイトルへ'); await sleep(400); await snap('タイトル'); await p.press('ランキング'); await sleep(900); await snap('順位表');
    say('順位表', await p.js('document.querySelector(".rank")?.innerText.replace(/\\n/g," ")??"なし"'));
  } else if (mode === 'run' || mode === 'lost') {
    const sps = mode === 'run' ? 9 : 0.4;
    await p.press('はじめる'); await p.press('繁盛記'); await sleep(400); await snap('入口'); await p.press('はじめる'); await sleep(700);
    for (let guard = 0; guard < 60; guard++) {
      const st = await p.js(`JSON.stringify({m:__game.mode,s:__game.runUI.screen,p:!!__game.runUI.pick,swap:!!__game.runUI.pick?.swap,c:!!__game.runUI.pick?.chosen,d:__game.runUI.run?.day??-1})`).then(JSON.parse);
      if (st.p) {
        if (st.c) { await sleep(300); continue; }
        await sleep(900); // 開いてすぐは押せない（方針の誤タップを防ぐ）
        if (guard < 14 || st.swap) await snap(st.swap ? '入れ替え' : st.m === 'play' ? '営業中の方針' : '朝の方針');
        await p.js(`(()=>{const e=[...document.querySelectorAll('.policy')].find(b=>b.offsetParent&&!b.disabled);const r=e.getBoundingClientRect();window.__xy=[r.x+r.width/2,Math.max(60,r.y+20)]})()`);
        await p.tap(...await p.js('window.__xy')); await sleep(900); continue;
      }
      if (st.m === 'play') { await p.until('__game.countdown<=0', 9000); if (st.d === 0) { await fast(sps, '!g.trip&&g.shop.timeLeft<100', 100); await snap('営業'); } await fast(sps); await sleep(400); continue; }
      if (st.m !== 'run') { say('途中で別の画面', st.m); break; }
      if (st.s === 'day') { await sleep(3500); await snap(`${st.d + 1}日目の結果`); await p.press('つぎへ'); await sleep(400); continue; }
      if (st.s === 'road') { await snap('道'); await p.js(`(()=>{const e=[...document.querySelectorAll('.mb button.card')].find(b=>b.offsetParent);const r=e.getBoundingClientRect();window.__xy=[r.x+r.width/2,r.y+r.height/2]})()`); await p.tap(...await p.js('window.__xy')); await sleep(700); continue; }
      if (st.s === 'lost') { await sleep(2500); await snap('負けた日'); if (await p.js('__game.runUI.run.retry')) { await p.press('この日をやり直す'); await sleep(500); } else { await p.press('店じまい'); await sleep(200); await p.js("[...document.querySelectorAll('.dialog .danger')].at(-1)?.click()"); } await sleep(500); continue; }
      if (st.s === 'end') { await sleep(2600); await snap('最終結果'); say('結果', await p.js('JSON.stringify(__game.runUI.outcome.summary).slice(0,120)')); break; }
      await sleep(400);
    }
    if (mode === 'lost') { await p.press('タイトルへ').catch((e) => say(e.message.slice(0, 200))); await sleep(300); await p.press('はじめる'); await p.press('繁盛記'); await sleep(300); await p.press('ずかん'); await snap('ずかん1');
    for (const t of ['型・組', '方針', 'おまけ']) { await p.press(t); await p.js(`document.querySelector('.ach .head')?.click()`); await snap('ずかん' + t.replace('・', '')); } }
  } else if (mode === 'practice') {
    await p.press('はじめる'); await snap('初めての営業えらび'); await p.press('練習'); await p.until('__game.mode==="play"', 9000); await sleep(800);
    let last = '';
    for (let i = 0; i < 200; i++) {
      if (await p.js('__game.tutorial?.step==="trip"&&__game.tutorial.gained&&__game.trip?.phase==="game"')) { await snap('店に戻る'); await p.press('店に戻る'); await sleep(1500); continue; }
      const step = await p.js('__game.tutorial?.step??"なし"');
      if (step !== last) { last = step; await snap('手順-' + step); say('手順', step); }
      if (step === 'done' || step === 'なし') break;
      const c = await p.js(`(()=>{const g=__game;const e=document.querySelector('.trips button.hot, .trips button.guide, .trips .on');return g.nextKey()||''})()`);
      if (c) await p.kana(c); else if (await p.js('!__game.trip&&__game.playing')) await p.js(`(()=>{const s=__game.shop,b=s.seats.find(q=>q&&q.state==='wait'&&s.canMake(q.dish).length);const m={fish:'fishing',meat:'hunting',veg:'gathering',mush:'gathering',ale:'trading',spice:'trading'};__game.tapTrip(b?m[s.canMake(b.dish)[0]]:'fishing')})()`);
      await sleep(c ? 90 : 250);
    }
    await sleep(700); await p.press('「やさしい」で開店する').catch((e) => say(e.message.slice(0, 200))); await sleep(500); await snap('練習の後'); say('練習の後', await p.mode(), await p.js('__game.shop?.difficulty.id'));
  } else if (mode === 'fuku') {
    await p.press('福引'); await sleep(400); await snap('前'); await p.press('ひく'); await sleep(900); await snap('回す'); await sleep(1100); await snap('玉'); await sleep(900); await snap('はじける'); await sleep(2500); await snap('景品');
    await p.press('おまけ札で交換'); await snap('交換'); await p.press('もどる').catch(() => {}); say(await p.js('JSON.stringify(__game.fukubiki?.last?.items)'));
  }
} catch (e) { say('失敗', e.message.slice(0, 400)); if (out) await p.shot(`${out}-${mode}-ERR.png`); process.exitCode = 1; }
say('例外', p.errors.length, JSON.stringify(p.errors.slice(0, 4)));
await p.close();
process.exit(process.exitCode ?? 0);
