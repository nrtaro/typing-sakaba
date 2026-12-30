// 何枚かの画面を1枚に並べる：node scripts/mobile/sheet.mjs 出力.png 列の数 1枚の幅 画像...
// 一時的なHTMLを出力の横に作る（終わったら消してよい）
import { basename, resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { open } from './cdp.mjs';
const [out, cols, w, ...imgs] = process.argv.slice(2);
const html = resolve(out + '.html');
writeFileSync(html, `<meta charset=utf8><body style="margin:0;background:#444;color:#fff;font:12px sans-serif;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:4px">${imgs.map((i) => `<div>${basename(i)}<br><img src="${pathToFileURL(resolve(i))}" style="width:${w}px;display:block"></div>`).join('')}`);
const p = await open(pathToFileURL(html).href, { width: cols * w + (cols - 1) * 4, height: 600, mobile: false, dpr: 1 });
await p.until('[...document.images].every(i=>i.complete)');
const h = await p.js('document.body.scrollHeight');
await p.size(cols * w + (cols - 1) * 4, Math.max(100, h), false);
await p.shot(out);
await p.close();
