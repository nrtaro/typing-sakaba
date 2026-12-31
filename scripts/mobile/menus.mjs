// 案内・タイトル・あそびかた・きろくなど、営業以外の画面を撮り、方針の誤タップが起きないことも確かめる。
// 使い方：node scripts/mobile/menus.mjs 幅 高さ 撮影先の頭 [元のURL]
import { start, sleep } from './drive.mjs';
const [w, h, out, base = 'http://localhost:8787'] = process.argv.slice(2);
setTimeout(() => { console.log('時間切れ'); process.exit(1); }, 80000).unref();
let n = 0;
const snapper = (p) => async (name) => { await sleep(200); await p.shot(`${out}-m${String(++n).padStart(2, '0')}-${name}.png`); };
let p = await start({ width: +w, height: +h, base, intro: true });
let shot = snapper(p);
await p.until('__game.mode==="intro"', 9000);
await sleep(400); await shot('案内1');
await p.kana('ぬ'); await shot('案内1まちがい');
await p.type(['は', 'い']); await sleep(1500); await shot('案内2');
await p.type(['え', 'ー', 'る']); await sleep(250); await shot('案内2食べる');
const errors = [...p.errors];
await p.close();
p = await start({ width: +w, height: +h, base });
shot = snapper(p);
await shot('タイトル');
await p.press('あそびかた'); await shot('基本');
await p.type(['や', 'き', 'さ', '゛', 'か', 'な']); await sleep(250); await shot('できた');
for (const t of ['調達', '営業の種類', '繁盛記']) { await p.press(t).catch((e) => console.log(t, e.message.slice(0, 120))); await shot(t); }
await p.press('もどる'); await p.press('はじめる'); await shot('営業えらび');
await p.press('ひがわり'); await p.press('ふつう'); await sleep(400); await shot('お題');
// 方針の窓：開いた直後の指では決まらず、0.6秒たってから触れた指で決まる
await p.js('__game.mode="title"'); await sleep(200);
await p.press('はじめる'); await p.press('繁盛記'); await sleep(300);
await p.press('はじめる'); await p.until('!!__game.runUI.pick', 5000);
const at = await p.js('(()=>{const r=document.querySelector(".policy").getBoundingClientRect();return [r.x+r.width/2,r.y+20]})()');
await p.tap(...at); await sleep(100);
const early = await p.js('!!__game.runUI.pick?.chosen');
await sleep(800); await p.tap(...at); await sleep(100);
console.log(w, h, '開いた直後に決まった', early, '／待ってから決まった', await p.js('!__game.runUI.pick||!!__game.runUI.pick.chosen'));
console.log('例外', errors.length + p.errors.length, [...errors, ...p.errors].slice(0, 2));
await p.close();
process.exit(0);
