# ランキングの分離（2027-01-01 に本番の表を追加）

| 項目 | PC版 | スマホ版 |
|---|---|---|
| 宛先 | 今までどおり（指定なし） | すべての通信に `?platform=flick` |
| 表 | `scores`・`score_requests` | `scores_flick`・`score_requests_flick`（`migrations/0004_flick_ranking.sql`） |
| 版の番号（ruleset） | 今までどおり | 1001 |
| 知らない宛先 | — | 400 で断る（PC版の表には入れない） |

## ローカルで確認したこと（2026-12-31）
本番ビルドをローカルのサーバー（`wrangler dev --local`、記録の再計算あり）で配信し、スマホ版で「ひがわり」を2回遊んで送信した。
- 送信 → 1位・2位の受領 → 結果画面・タイトル・順位表に表示された。
- 同じ日・同じ難易度のPC版の順位表は空のまま。知らない宛先は400になった。
- サーバーが入力の記録からもう一度計算し、売上が一致した。

確かめ方：
```powershell
npm run build
npm run db:local
npx wrangler dev --local --port 8787 --var RANKING_IP_SALT:local-check --var RANKING_REPLAY:on
```
別の画面で `node scripts/mobile/playall.mjs daily 375 812 "" http://localhost:8787`

## 本番へ適用した手順（2027-01-01、ユーザーの承認を得て1・2・4を実施）
1. 先に表を増やす：`npx wrangler d1 migrations apply typing-sakaba --remote`（増えるのはスマホ版の2つの表だけで、PC版の表には触らない）
2. そのあとで `main` へ統合して公開する。順番を逆にすると、表ができるまでスマホ版の順位表だけが「つながりません」になる（営業は遊べる）。
3. 戻すとき：公開を前の版に戻せばよい。増えた表は残っていても影響しない。
4. 公開日が決まったら、`worker/audit.ts` の `FLICK_RULESET_SINCE` にその日付を入れる。

本番は無料プランの計算時間に収めるため `RANKING_REPLAY` が `off` のまま（PC版と同じ）。手元の点検は `npm run audit -- --flick`。
