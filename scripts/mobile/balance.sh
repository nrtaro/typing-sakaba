#!/bin/sh
# 使い方：sh scripts/mobile/balance.sh [回数]   PC=1 でPC版、TUNE='{"easy":{...}}' で仮の値
export OUT=${OUT:-node_modules/.balance} N=${1:-30}
npx vitest run --config scripts/mobile/vitest.balance.ts scripts/mobile/balance.sim.ts >/dev/null 2>&1 || echo 失敗
node -e "console.table(['easy','normal','hard'].flatMap((d)=>JSON.parse(require('fs').readFileSync('$OUT.'+d+'.json'))))"
