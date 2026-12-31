// ロード画面用の小さな絵（assets/mobile/door-crew.webp）を、本編の絵から切り出して作る。
// 使い方：開発サーバー（5292）を起動して node scripts/mobile/door-art.mjs
// 並び：4列×5行。1行目＝おやじの待機、2行目＝女将の歩き、3行目＝看板娘の歩き、4行目＝暖炉の火、5行目＝席（椅子とテーブル）。
import { writeFileSync } from 'node:fs';
import { start } from './drive.mjs';

const p = await start({ width: 390, height: 760, base: process.argv[2] ?? 'http://localhost:5292' });
const out = await p.js(`await (async () => {
  const art = __game.art, C = 168, K = 1671 / 480;
  const c = document.createElement('canvas'); c.width = C * 4; c.height = C * 5;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  const rows = [['family-master', '待機', 44], ['family-wife-walk', '歩行', 42], ['family-daughter-walk', '歩行', 36], ['fx', '炎', 11]];
  const info = [];
  rows.forEach(([id, name, h], y) => {
    const a = art.anim(id, name), s = art.sheet(id), f0 = art.frame(id, a.frames[0]);
    const scale = (h * K) / (f0.visibleBounds[3] - f0.visibleBounds[1]);
    info.push([id, a.frames, a.fps]);
    for (let x = 0; x < 4; x++) {
      const f = art.frame(id, a.frames[x % a.frames.length]), [l, t, r, b] = f.visibleBounds, rx = f.registration[0], ry = f.registration[1];
      g.drawImage(s.img, f.rect[0] + l, f.rect[1] + t, r - l, b - t, x * C + C / 2 + (l - rx) * scale, y * C + C - 4 + (t - ry) * scale, (r - l) * scale, (b - t) * scale);
    }
  });
  // 席：椅子の手前にテーブル。見えている部分の左右中央をそろえる（ゲームと同じ重ね方）
  for (const [i, h, up] of [[9, 30, 20 - 11], [8, 25, 0]]) {
    const s = art.sheet('props-actions'), f = art.frame('props-actions', i), [l, t, r, b] = f.visibleBounds, k = (h * K) / (b - t);
    g.drawImage(s.img, f.rect[0] + l, f.rect[1] + t, r - l, b - t, C / 2 - ((r - l) * k) / 2, C * 5 - 4 - up * K - h * K, (r - l) * k, h * K);
  }
  const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.86));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = ''; for (const b of bytes) s += String.fromCharCode(b);
  return { info, png: c.toDataURL('image/png').split(',')[1], webp: btoa(s) };
})()`);
writeFileSync('assets/mobile/door-crew.webp', Buffer.from(out.webp, 'base64'));
if (process.argv[3]) writeFileSync(process.argv[3], Buffer.from(out.png, 'base64'));
console.log(JSON.stringify(out.info));
await p.close();
