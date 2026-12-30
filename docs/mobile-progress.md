# スマホ版の進み具合（再開用）

作業場所：`typing-sakaba-mobile`（ブランチ `mobile-flick`）。push・main統合・公開・本番DBの変更はしない。
文書：[PC版の一覧](mobile/pc-inventory.md)・[設計書](mobile/design.md)・[計画](mobile/plan.md)・[採点表](mobile/scorecard.md)

## 状態：未完成
| 段階 | 状態 |
|---|---|
| PC版の一覧・設計書・採点表 | 済み |
| 1 土台 | 作業中 |
| 2〜10 | 未着手 |

## 採点結果
まだない。

## 実機で未確認
- フリックの感触としきい値、振動、発熱と電池、iOS Safari での音（OGG）、アドレスバーの出入り

## 注意
- 全テストのあとは `docs/balance/2026-11-24-policy-multiply-swap.json` を `git restore` する（テストが上書きするため）。
- `commitRun` は `navigator.locks` を使う。http のLANアドレスでは使えないことがある。
