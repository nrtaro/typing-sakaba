#!/bin/sh
# 繁盛記を4つに分けて同時に測る：sh scripts/mobile/run.sh   PC=1 でPC版、RUN='{"goal":[0.5,0.7,0.8,0.8]}' で仮の値
export OUT=${OUT:-node_modules/.run} PARTS=4
for PART in 0 1 2 3; do PART=$PART npx vitest run --config scripts/mobile/vitest.balance.ts scripts/mobile/run.sim.ts >"$OUT.$PART.log" 2>&1 & done; wait
node -e "console.table([0,1,2,3].flatMap((p)=>JSON.parse(require('fs').readFileSync('$OUT.'+p+'.json'))).sort((a,b)=>a.i-b.i).map(({i,...r})=>r))"
