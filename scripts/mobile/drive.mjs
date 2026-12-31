// スマホ版を、画面のボタンとキーだけで操作する道具（cdp.mjs の上に作る）
import { open, sleep } from './cdp.mjs';

export async function start(opts = {}) {
  const { base = 'http://localhost:5292', slot = 't' + Date.now(), intro = false, seed = {}, ...rest } = opts;
  const p = await open('about:blank', rest);
  const url = `${base}/?input=flick&debug&slot=${slot}`;
  await p.goto(url);
  await p.until('!!window.__game');
  if (!intro) {
    // 初回の案内を済ませた状態から始める
    await p.js(`(()=>{const g=__game;g.settings.introDone=true;g.settings.tutorialDone=${seed.tutorialDone !== false};g.store.saveSettings(g.settings);location.reload()})()`);
    await sleep(500);
    await p.until('!!window.__game');
  }
  await p.until('__game.artState!=="loading"', 40000);
  await sleep(300);
  return Object.assign(p, {
    /** 見えているボタンを、書いてある文字で探して指で押す */
    async press(text) {
      // 降りてくる札・ふくらむボタンが止まってから、位置を測って押す
      await p.js(`Promise.race([Promise.all(document.getAnimations().filter(a=>a.playState==='running'&&a.effect?.getComputedTiming().iterations!==Infinity&&a.effect.target?.closest?.('.sheet, .dialog')).map(a=>a.finished.catch(()=>{}))),new Promise(r=>setTimeout(r,1500))]).then(()=>1)`);
      const r = await p.js(`(()=>{const e=[...document.querySelectorAll('.mb button, .mb a, .mb summary')].filter(b=>b.offsetParent&&b.textContent.replaceAll('\\u2060','').includes(${JSON.stringify(text)})).at(0);if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
      if (!r) throw new Error('ボタンがない: ' + text + '／今ある: ' + await p.js(`[...document.querySelectorAll('.mb button')].filter(b=>b.offsetParent).map(b=>b.textContent).join('|')`));
      await sleep(30);
      await p.tap(...r);
      await sleep(120);
    },
    /** かな1つ（または゛）を、キーの上で本当にはじく */
    async kana(ch) {
      const k = await p.js(`(()=>{for(const e of [...document.querySelectorAll('.pad .key')].reverse()){const c=[e.dataset.key,...[...e.querySelectorAll('s')].map(s=>s.textContent)];const i=c.indexOf(${JSON.stringify(ch)});if(i>=0){const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,i]}}return null})()`);
      if (!k) throw new Error('キーがない: ' + ch);
      const [x, y, d] = k;
      await p.flick(x, y, ...[[0, 0], [-32, 0], [0, -32], [32, 0], [0, 32]][d]);
    },
    async type(keys, gap = 60) { for (const c of keys) { await p.kana(c); await sleep(gap); } },
    mode: () => p.js('__game.mode'),
  });
}
export { sleep };
