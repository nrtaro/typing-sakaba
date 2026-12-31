# 採点者の手引き（スマホ版）

採点表は [mobile/scorecard.md](mobile/scorecard.md)、比較の基準は [mobile/pc-inventory.md](mobile/pc-inventory.md) と PC版の実際の画面。
**ファイルは書き換えない。** 途中で作る物は、指定されたスクラッチのフォルダーに置く。

## 起動済みのもの（止めない・起動し直さない）
| 場所 | 中身 |
|---|---|
| `http://localhost:8787/` | 本番ビルド＋ランキングのローカルサーバー（ローカルD1）。`?input=flick` でスマホ版、`?input=keyboard` でPC版 |
| `http://localhost:5292/` | 開発サーバー（変更がすぐ映る）。**動作の判定は必ず 8787 の本番ビルドで行う** |

`&debug` を付けると、本番ビルドでも `window.__game` を使える。`&slot=名前` で保存を分けられる。

## 画面を動かす道具（Chrome を画面なしで起動する。Node 24）
- `node scripts/mobile/playall.mjs <normal|daily|run|lost|practice|fuku> [幅 高さ 撮影先の頭 元のURL]`
  ボタンは本物のタップ。長い営業は早送り。各場面を撮影し、はみ出し・小さい字・小さいボタンも調べる。
- `scripts/mobile/drive.mjs`：`start({width,height,base,intro})` で開き、`press('ボタンの文字')`・`kana('え')`（本物のフリック）・`type([...])`・`shot(ファイル)`・`js(式)`・`flick(x,y,dx,dy)`・`size(幅,高さ)`・`errors` を使って自分の手順を書ける。
- `node scripts/mobile/scenes.mjs 幅 高さ 撮影先の頭 [元のURL]`：営業・怒り・行列・夜・調達4種の場面を作って撮る。
- `node scripts/mobile/menus.mjs 幅 高さ 撮影先の頭 [元のURL]`：初回の案内・タイトル・あそびかた・営業えらび・お題を撮り、方針の窓が開いた直後の指で決まらないことも確かめる。
- `node scripts/mobile/perf.mjs [元のURL]`：CPUを4倍遅くした夜の満席で、1秒のコマ数を測る。
- `node scripts/mobile/sheet.mjs 出力.png 列数 1枚の幅 画像…`：画像を1枚に並べる。
- 早送り：`__game.step(1/60)` を繰り返す。次に打つキーは `__game.nextKey()`、打つのは `__game.press(キー)`。

注意：繁盛記の方針えらびと、練習の終わりの窓は、開いてから0.6秒は押せない（営業中に打っていた指で決まるのを防ぐため）。自分の手順では少し待ってから押す。
同時に動かす画面は2つまでにする（多いと負荷で遅くなり、待ち時間切れになる）。

例（スクラッチに置いて実行する）：
```js
import { start, sleep } from 'file:///C:/Users/khrrn/Desktop/My_App/Last-Order/typing-sakaba-mobile/scripts/mobile/drive.mjs';
const p = await start({ width: 375, height: 812, base: 'http://localhost:8787' });
await p.press('はじめる'); await p.press('通常営業'); await p.press('ふつう');
await p.until('__game.countdown<=0', 9000);
await p.shot('C:/…/a.png'); console.log(p.errors); await p.close();
```

## 計算と記録の確認
- 型：`npx tsc --noEmit`　テスト：`npx vitest run --dir tests tests/名前`
- PC版が変わっていないこと：`tests/pc-same.test.ts`（`origin/main` のコードで作った値と、営業24回分の計算・4回分の描画命令 約75万回が同じ）
- バランス：[mobile/balance.md](mobile/balance.md)（測り方つき）
- ランキングの分離：[mobile/ranking.md](mobile/ranking.md)、`tests/flick-ranking.test.ts`

## 採点の決まり
1. A〜H の各10項目を0〜10点でつける。0.5点刻み可。
2. 満点でない項目には、必ず「根拠（画像・コードの場所・再現手順）」と「改善案」を付ける。根拠を示せない減点はしない。
3. 重大な不具合（進行不能・記録の消失・PC版への影響・主要な操作ができない・読めない）は別に書く。
4. 実機でしか分からない点は減点せず、「実機で未確認」に分ける。
5. 文書の説明をそのまま信じず、画面と動作で確かめる。
