# スマホ版の進み具合（再開用）

作業場所：`typing-sakaba-mobile`（ブランチ `mobile-flick`）。push・main統合・公開・本番DBの変更はしない。
文書：[PC版の一覧](mobile/pc-inventory.md)・[設計書](mobile/design.md)・[計画](mobile/plan.md)・[採点表](mobile/scorecard.md)・[バランス](mobile/balance.md)・[ランキング](mobile/ranking.md)・[採点者の手引き](mobile-review-guide.md)

## 状態：未完成（採点と修正の繰り返し中）
| 段階 | 状態 |
|---|---|
| PC版の一覧・設計書・採点表 | 済み |
| 1 土台〜7 順位表 | 済み |
| 8 バランス | 済み（自動プレイで測定。実際の人では未確認） |
| 9 全テスト・ビルド・通しプレイ | 通しプレイ6種（通常・ひがわり・繁盛記の勝ちと負け・れんしゅう・ふくびき）は例外0件 |
| 10 採点 → 修正 | これから |

## 通しプレイで見つけて直した不具合
- 繁盛記の営業中の「方針えらび」で、札がつぶれて選べなかった（重大）→ 窓の高さを直した。
- 方針の説明が「8席」になっていた → 読み込み順を直し、`tests/mobile-boot.test.ts` で再発を防ぐ。
- 結果画面に営業中の目標帯が残っていた → 営業以外では出さない。

## 作り直しで外したもの
- 自分が作った試作 `src/mobile/trial.ts` と、その専用テスト3件。完成版が PC版の `Game` を継承する形になり、対象がなくなったため。
  代わりに `tests/mobile-input.test.ts`（12件）・`tests/mobile-boot.test.ts`・`tests/pc-same.test.ts` を足した。

## 採点結果
まだない。

## 実機で未確認
- フリックの感触としきい値（18px）、振動、発熱と電池
- iOS Safari での音（OGG。18.4から完全対応、それより前は部分対応）、アドレスバーの出入り、切り欠き
- 実際の人の入力速度とミス率（バランスの前提）

## 注意
- 全テストのあとは `docs/balance/2026-11-24-policy-multiply-swap.json` を `git restore` する（テストが上書きするため）。
- テストは `npx vitest run --shard=n/3 --maxWorkers=5` を3つ同時に流す。16並列で3つ流すと、負荷で時間切れになる。
- `commitRun` は `navigator.locks` を使う。http のLANアドレスでは使えないことがある。
