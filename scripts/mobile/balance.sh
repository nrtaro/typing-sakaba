#!/bin/sh
# 使い方：sh scripts/mobile/balance.sh [回数]
OUT=${OUT:-node_modules/.balance.json}
N=${1:-30} OUT=$OUT npx vitest run --config scripts/mobile/vitest.balance.ts >/dev/null 2>&1 || echo 失敗
node -e "console.table(JSON.parse(require('fs').readFileSync('$OUT')))"
