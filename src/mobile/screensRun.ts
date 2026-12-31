// 繁盛記の画面：入口・方針えらび・日の結果・負けた日・明日の営業・最終結果・ずかん。
// 進行・保存・抽選は PC版の RunUI のまま。ここは表示と、押したときの呼び出しだけ。
import {
  FAMILY_COLOR, FAMILY_NAME, MAX_LEVEL, MAX_SLOTS, PAIRS, POLICIES, POLICY_SEAL, SETS, descAll, descDiff, descOf, pairKey, pairOf, pairText, policyOf, setKey, setOf, setText,
  type Owned, type PolicyId,
} from '../core/build';
import {
  AIDS, PERKS, RUN_ACHIEVEMENTS, RUN_DAYS, RUN_NAME, TRIALS, aidFor, availablePolicies, bestCleared, estimateFor, firstClearGift, goalFor, loopGoalMult, nextNorenRank, norenRank, roadOf, roadOffers, runTotal, trialsFor,
  type RunMeta,
} from '../core/run';
import { MULT_CAP } from '../core/dishPrice';
import { achievementItem } from '../core/collection';
import { BOOK_TABS, RUN_KIND_NAME, helpLine, lossHint, type LossCause } from '../ui/runMode';
import { esc, mark, yen, type Sheet } from './dom';
import type { MobileUI } from './ui';
import { flickWords, tap } from './screens';
import { plate } from './screensRecords';
import { FAMILY_CLOTH, crew, growth, noren, seal } from './festive';

const SLOT = ['朝', '昼', '夜'];
const rich = (segs: { t: string; hot: boolean }[]) => segs.map((s) => (s.hot ? `<mark>${esc(flickWords(s.t))}</mark>` : esc(flickWords(s.t)))).join('');
const T = (s: string) => esc(flickWords(s));

/** 方針の判子の並び。押すと効果が開く */
function build(owned: Owned[], open = false) {
  if (!owned.length) return '<p class="note">いまの方針：まだなし</p>';
  const seals = owned.map((o) => `<i style="--c:${FAMILY_CLOTH[policyOf(o.id).family]}">${POLICY_SEAL[o.id]}<sub>${o.lv}</sub></i>`).join('');
  return `<details class="build"${open ? ' open' : ''}><summary>方針 ${owned.length}/${MAX_SLOTS}<span class="seals">${seals}</span><em>効果を見る</em></summary>${owned.map((o) => `<p><b style="color:${FAMILY_COLOR[policyOf(o.id).family]}">${policyOf(o.id).name} Lv${o.lv}</b>　${T(descOf(o.id, o.lv))}</p>`).join('')}</details>`;
}

function rewards(ids: string[]) {
  return ids.map((id) => {
    const a = RUN_ACHIEVEMENTS.find((x) => x.id === id);
    const it = achievementItem(id);
    return a ? `<div class="unlock">${mark('medal')} 実績「${esc(a.title)}」${it ? `<small>ごほうび：${RUN_KIND_NAME[it.kind].replace('打鍵音', '入力の音')}「${esc(it.name.replace(/（.*）/, ''))}」</small>` : ''}</div>` : '';
  }).join('');
}

const confetti = () => `<div class="confetti">${Array.from({ length: 32 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:${1 + (i % 9) * 0.17}s;background:${['#ffd25c', '#d9553a', '#7fb0a8', '#f3dcb0', '#fff7ea'][i % 5]}"></i>`).join('')}</div>`;

const names = (keys: string[], f: (k: string) => string | undefined) => keys.map((k) => `『${esc(f(k) ?? '')}』`).join(' ');

/** 【方針を選べるまでの時間】営業の途中で開くので、打っていた指で決まらないように待つ（秒） */
const PICK_HOLD = 0.6;

/** 方針えらび（営業の途中では窓、開店前は1枚の画面） */
export function buildRunPick(ui: MobileUI, target: Sheet) {
  const { g } = ui;
  const r = g.runUI;
  const p = r.pick;
  const run = r.run;
  if (!p || !run) return;
  const shop = p.inPlay ? g.shop : null;
  const goal = g.view.run?.goal ?? 0;
  target.show(`runpick${p.slot}${p.swap ? 'swap' : ''}`, [p.offers, p.rerolled, p.swap?.id, p.chosen?.offer.id, run.rerolls, run.owned], (u) => {
    const items = r.menuItems();
    const head = p.swap ? `「${policyOf(p.swap.id).name}」を入れるために外す方針` : `${run.day + 1}日目・${SLOT[p.slot]}の方針`;
    const lead = p.swap ? '外す方針を押す' : shop ? `いま ${yen(shop.score)}／目標 ${yen(goal)}`
      : p.slot === 0 && run.boost ? `${run.day === 0 && run.aid > 0 ? '常連の見舞い' : 'ごほうび'}：今朝の方針は、Lvが1つおまけ` : '1つ選ぶ';
    const cards = p.swap ? run.owned.map((o, i) => {
      const pol = policyOf(o.id);
      return u.btn(`<i class="hanko" style="--c:${FAMILY_CLOTH[pol.family]}">${POLICY_SEAL[o.id]}</i><b style="color:${FAMILY_COLOR[pol.family]}">${pol.name} <small>Lv${o.lv}</small></b><p>${T(descOf(o.id, o.lv))}</p><em class="bad">これを外す</em>`, tap(g, items[i].act), { cls: 'policy' });
    }) : p.offers.map((o, i) => {
      const pol = policyOf(o.id);
      const from = p.before[o.id] ?? 0;
      const est = o.kind === 'up' ? null : estimateFor(o.id, o.lv, run.lastSeen);
      const chosen = p.chosen?.offer === o;
      return u.btn(`<span class="tagline" style="background:${FAMILY_CLOTH[pol.family]}"><i>${FAMILY_NAME[pol.family]}</i><i>${o.kind === 'up' ? `強化 Lv${from}→${o.lv}` : o.kind === 'swap' ? `入れ替え Lv${o.lv}` : `新しく Lv${o.lv}`}</i></span>
        <i class="hanko" style="--c:${FAMILY_CLOTH[pol.family]}">${POLICY_SEAL[o.id]}</i><b>${pol.name}<s>${'◆'.repeat(o.lv)}${'◇'.repeat(MAX_LEVEL - o.lv)}</s></b><p>${o.kind === 'up' ? rich(descDiff(o.id, from, o.lv)) : T(descOf(o.id, o.lv))}</p>${est ? `<p class="est">${T(est)}</p>` : ''}${o.link ? `<em class="${o.glow ? 'glow' : ''}">${o.glow ? '★' : ''}${T(o.link)}</em>` : ''}${chosen ? `<strong>${o.kind === 'up' ? '強化！' : 'いただき！'}</strong>` : ''}`,
      () => { items[i]?.act(); }, { cls: `policy${chosen ? ' chosen' : p.chosen ? ' gone' : ''}`, off: !!p.chosen });
    });
    const extra = p.swap ? u.btn('やめる', tap(g, () => { r.cancelSwap(); })) : p.chosen ? '' : run.rerolls > 0 ? u.btn(`引き直す<small>今日はあと${run.rerolls}回</small>`, () => items[items.length - 1].act()) : '<small class="note">今日の引き直しは使い切り</small>';
    return `<div class="${p.inPlay ? 'box wide' : 'full'}"><h2>${head}</h2><p class="lead">${lead}</p><div class="body cards">${cards.join('')}${build(run.owned)}</div><footer>${p.inPlay ? '' : u.btn('中断', tap(g, () => r.escape()))}${extra}</footer></div>`;
  }, PICK_HOLD);
}

export function buildRun(ui: MobileUI) {
  const { g, sheet } = ui;
  const r = g.runUI;
  const m = r.meta;
  const run = r.run;
  if (r.saving) { sheet.show('runsave', 1, () => '<div class="body load"><p>保存中…</p></div>'); return; }
  if (r.retrySave) {
    sheet.show('runretry', r.saveNote, (u) => `<div class="body load"><h1>保存できませんでした</h1><p>${esc(r.saveNote)}</p>${r.menuItems().map((i) => u.btn(i.text, tap(g, i.act), { cls: 'b' })).join('')}</div>`);
    return;
  }
  const items = r.menuItems();
  const act = (kana: string) => items.find((i) => i.kana === kana)?.act ?? (() => {});
  const ready = r.resultReady() === null;
  const skip = (u: Sheet) => u.btn('結果を見る', () => r.holdResultKey());
  const age = g.t - r.at;

  if (r.screen === 'pick') { buildRunPick(ui, sheet); return; }

  if (r.screen === 'hub') {
    const loop = run?.loop ?? m.pick;
    const rank = norenRank(bestCleared(m));
    const next = nextNorenRank(bestCleared(m));
    const aid = run ? run.aid : m.pick === m.loop ? aidFor(m.losses) : 0;
    const trials = trialsFor(loop);
    const perk = PERKS.find((p) => m.daysCleared < p.at);
    const notice = r.notice?.ids ?? [];
    sheet.show('hub', [run?.id, run?.stage, run?.day, m.pick, m.loop, m.runs, m.daysCleared, r.saveNote, notice], (u) => u.page(RUN_NAME, tap(g, act('もどる')), `
      ${noren(rank)}
      <p class="lead">方針を選んで店を育てる4日間</p>
      ${r.saveNote ? `<p class="lead warn">${esc(r.saveNote)}</p>` : ''}${rewards(notice)}
      ${run ? `<div class="panel hot"><b>挑戦の途中：のれん${run.loop}枚目・${run.day + 1}日目</b><p>ここまでの売上 ${yen(runTotal(run))}${run.aid > 0 ? '・常連の見舞いつき' : ''}</p>${build(run.owned)}</div>`
        : `<div class="panel"><b>つぎの挑戦</b><div class="turnpage">${u.btn('‹', () => r.pickKey('ArrowLeft'), { cls: 'step', off: m.pick <= 1, label: '下ののれん' })}<b>のれん${m.pick}枚目<small>${m.pick === m.loop ? `初クリアのご祝儀 +${yen(firstClearGift(m.pick))}` : 'ご祝儀なし'}</small></b>${u.btn('›', () => r.pickKey('ArrowRight'), { cls: 'step', off: m.pick >= m.loop, label: '上ののれん' })}</div>
          <div class="goals">${Array.from({ length: RUN_DAYS }, (_, d) => `<span><small>${d + 1}日目</small>${goalFor(d, m.pick, 'joren').toLocaleString()}</span>`).join('')}</div>${aid ? `<p class="ok">常連の見舞い：${AIDS.slice(0, aid).map((a) => esc(a.text)).join('／')}</p>` : ''}</div>`}
      ${m.runs ? '' : `<div class="panel"><b>遊び方</b><ul><li>毎日の売上目標に届かないと、そこで店じまい</li><li>朝・昼・夜に「方針」を1つずつ選ぶ</li><li>同じ皿に効く方針は、倍率が掛け算（×${MULT_CAP}まで）</li></ul></div>`}
      ${run ? u.btn('この挑戦をやめて、さいしょから', tap(g, () => ui.ask('さいしょから始める？', `のれん${run.loop}枚目・${run.day + 1}日目までの挑戦と、集めた方針が消えます。元には戻せません。`, 'さいしょから', act('さいしょから'))), { cls: 'b small wide' }) : ''}
      ${trials.length ? `<div class="panel"><b class="bad">のれん${loop}枚目の試練</b>${trials.map((t) => `<p><b>${t.name}</b>　${T(t.text(loop))}</p>`).join('')}</div>` : ''}
      <div class="panel"><b>これまでの記録</b><dl>${[
        ['届いたのれん', `${m.loop}枚目`], ['クリア', `${m.clears}回`], ['挑戦', `${m.runs}回`],
        ['のれんの格', `${rank.name}${next ? `（あと${next.at - bestCleared(m)}枚で${next.name}）` : ''}`],
        ['常連のおまけ', `${PERKS.filter((p) => m.daysCleared >= p.at).length}/${PERKS.length}${perk ? `（あと${perk.at - m.daysCleared}日）` : ''}`],
        ['4日間の最高', m.best.total ? yen(m.best.total) : '―'], ['1日の最高', m.best.day ? yen(m.best.day) : '―'],
        ['一皿の最高', m.best.serve ? yen(m.best.serve) : '―'], ['最大コンボ', m.best.combo || '―'],
        ['同時の皿', m.best.chain > 1 ? `${m.best.chain}皿` : '―'], ['かけ合わせ・型', `${m.discovered.length}/${PAIRS.length}・${m.sets.length}/${SETS.length}`],
      ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></div>`,
    `${u.btn('ずかん', tap(g, act('ずかん')))}${u.btn(run ? 'つづきから' : 'はじめる', tap(g, run ? act('つづき') : act('はじめる')), { cls: 'b main' })}`));
    return;
  }

  if (r.screen === 'day' && r.outcome && run) {
    const o = r.outcome;
    const d = o.result;
    const t = o.resumed ? 9 : age;
    const fx = r.fxDone;
    if (!fx.stamp && t > 1.5) { fx.stamp = true; g.sound.stamp(); g.sound.dayClear(); }
    if (t > 0.25 && t < 1.4 && t - fx.tick > 0.06) { fx.tick = t; g.sound.tick(); }
    if (!fx.reward && t > 2.1 && (o.achievements.length || o.newPairs.length || o.newSets.length)) { fx.reward = true; g.sound.reward(); }
    const k = 1 - (1 - Math.max(0, Math.min(1, (t - 0.25) / 1.15))) ** 3;
    const step = t > 1.7 ? 2 : t > 1.5 ? 1 : 0;
    const top = (Object.entries(o.yen) as [PolicyId, number][]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const help = helpLine(o.help);
    sheet.show('day', [run.day, step, ready], (u) => `<div class="body result s${step}">${step ? '<i class="rays"></i>' : ''}<h1><small>のれん${run.loop}枚目</small>${run.day + 1}日目の閉店</h1>
      <div class="sum"><b id="count">0</b><small>円</small></div>
      <div class="meter"><i style="width:${Math.min(100, (d.sales / Math.max(1, d.goal)) * 100)}%"></i><span>目標 ${yen(d.goal)}</span><span>${Math.round((d.sales / Math.max(1, d.goal)) * 100)}%</span></div>
      ${crew(ui.icons, step >= 1, step ? seal('目標<br>突破') : '')}
      <div class="stats four">${[[`${d.served}皿`, '出した皿'], [d.maxCombo, '最大コンボ'], [d.maxChain > 1 ? `${d.maxChain}皿` : '―', '同時の皿'], [d.bestServe.toLocaleString(), '一皿の最高']].map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`).join('')}</div>
      ${o.newSets.length ? `<p class="found">型を見つけた！ ${names(o.newSets, (x) => setOf(x)?.name)}</p>` : ''}${o.newPairs.length ? `<p class="found">かけ合わせを見つけた！ ${names(o.newPairs, (x) => pairOf(x)?.name)}</p>` : ''}
      ${o.newPolicies.length ? `<p class="found">新しい方針が選べるように ${o.newPolicies.map((p) => `「${policyOf(p).name}」`).join('')}</p>` : ''}${rewards(o.achievements)}
      <div class="panel"><b>方針が上乗せした売上</b>${top.length ? `<dl>${top.map(([id, v]) => `<dt style="color:${FAMILY_COLOR[policyOf(id).family]}">${policyOf(id).name}</dt><dd>+${yen(v)}</dd>`).join('')}</dl>` : '<p>上乗せした売上はなし</p>'}${help ? `<p>${help}</p>` : ''}</div></div>
      <footer class="acts">${ready ? `<div class="grid2">${u.btn('中断', tap(g, act('ちゅうだん')))}${u.btn('つぎへ', tap(g, act('つぎへ')), { cls: 'b main' })}</div>` : skip(u)}</footer>`);
    const c = document.getElementById('count');
    const n = Math.round(d.sales * k).toLocaleString();
    if (c && c.textContent !== n) c.textContent = n;
    return;
  }

  if (r.screen === 'lost' && r.lost && run) {
    const l = r.lost;
    const hint = runHint(false, run.owned, r.cause, m);
    sheet.show('lost', [run.day, ready], (u) => `<div class="body result s2"><h1><small>のれん${run.loop}枚目・${run.day + 1}日目</small>目標に届かなかった</h1><div class="sum"><b>${Math.floor(l.facts.sales).toLocaleString()}</b><small>円</small></div>
      <div class="meter"><i style="width:${Math.min(100, (l.facts.sales / Math.max(1, l.goal)) * 100)}%"></i><span>目標 ${yen(l.goal)}</span><span>あと${yen(l.goal - Math.floor(l.facts.sales))}</span></div>
      <div class="panel"><b>この日をやり直す</b><p>開店からもう一度（あと${run.retry}回）。昼・夜の方針と売上は消えます</p></div>
      <div class="panel"><b>店じまい</b><p>挑戦を終えて、ごほうびを受け取ります</p></div>${hint ? `<p class="ok">${T(hint)}</p>` : ''}</div>
      <footer class="acts">${ready ? `<div class="grid2">${u.btn('店じまい', tap(g, () => ui.ask('店じまいにする？', `この挑戦を終えます。やり直しは あと${run.retry}回 残っています。`, '店じまい', act('みせじまい'))))}${u.btn('この日をやり直す', tap(g, act('やりなおす')), { cls: 'b main' })}</div>` : ''}</footer>`);
    return;
  }

  if (r.screen === 'road' && run) {
    sheet.show('road', [run.id, run.day], (u) => u.page(`${run.day + 2}日目の営業をえらぶ`, tap(g, () => r.escape()), `${growth(ui.icons, run.day + 1, RUN_DAYS, Array.from({ length: RUN_DAYS }, (_, d) => (d <= run.day ? '突破' : `${goalFor(d, run.loop, 'joren').toLocaleString()}円`)), (n) => g.art?.sheet('guests-seated').asset.animations?.[n]?.states?.smile ?? n * 4)}
      ${roadOffers(run.seed, run.day).map((o, i) => {
        const good = o.good.filter((p) => run.owned.some((q) => q.id === p));
        return u.btn(`<span><b>${o.name}</b><small>${o.lines.map(T).join('<br>')}</small><em>目標 ${yen(goalFor(run.day + 1, run.loop, o.id))}${good.length ? `　相性◎ ${good.map((p) => policyOf(p).name).join('・')}` : ''}</em></span>`, tap(g, items[i].act), { cls: `card sign${o.goalMult > 1.12 ? ' hard' : o.goalMult < 1 ? ' easy' : ''}` });
      }).join('')}${build(run.owned)}<p class="note">ここまでの売上 ${yen(runTotal(run))}</p>`));
    return;
  }

  if (r.screen === 'end' && r.outcome?.summary) {
    const o = r.outcome;
    const s = r.outcome.summary;
    const fx = r.fxDone;
    if (!fx.stamp && age > 0.5) { fx.stamp = true; if (s.cleared) g.sound.runClear(); else g.sound.dayFail(); }
    if (!fx.gift && s.first && age > 1) { fx.gift = true; g.sound.coin(); }
    if (!fx.reward && age > 1.6 && o.achievements.length) { fx.reward = true; g.sound.reward(); }
    const rank = norenRank(s.loop);
    const up = s.first && rank.at === s.loop;
    if (!fx.rank && up && age > 0.8) { fx.rank = true; g.sound.bell(); }
    const last = s.days[s.days.length - 1];
    const fresh = TRIALS.filter((t) => t.from === s.loop + 1).map((t) => t.name);
    const aided = s.loop === m.loop && aidFor(m.losses) > 0;
    const hint = runHint(s.cleared, s.owned, r.cause, m) ?? r.hint(s.cleared, s.owned, s.pairs);
    sheet.show('end', [s.at, ready], (u) => `<div class="body result s2${s.cleared ? ' seq' : ''}">
      ${s.cleared ? `<i class="rays"></i>${confetti()}${noren(rank, ready ? 'big' : 'big drop')}` : ''}
      <h1><small>のれん${s.loop}枚目${s.cleared && s.first ? '・初めて' : ''}</small>${s.cleared ? '4日間の営業、完走' : `${s.day + 1}日目で店じまい`}</h1>${s.cleared ? '<b class="hail">走りきった！</b>' : ''}
      <div class="sum small"><small>合計</small><b>${s.total.toLocaleString()}</b><small>円</small></div>
      ${crew(ui.icons, s.cleared)}
      <p class="lead ok">${s.cleared ? `${up ? `店ののれんが「${rank.name}」になった！ ` : ''}つぎは のれん${s.loop + 1}枚目（目標${loopGoalMult(s.loop + 1).toFixed(2)}倍${fresh.length ? `・新しい試練「${fresh.join('」「')}」` : ''}）` : `目標まで あと${yen(last.goal - last.sales)}。${aided ? '心配した常連が、次の挑戦に差し入れてくれる' : '方針を変えて、もういちど'}`}</p>
      <div class="days">${s.days.map((d, i) => `<div class="${d.sales >= d.goal ? 'ok' : 'bad'}"><span>${i + 1}日目<small>${roadOf(d.road).name}</small></span><div class="meter"><i style="width:${Math.min(100, (d.sales / Math.max(1, d.goal)) * 100)}%"></i></div><b>${yen(d.sales)}</b></div>`).join('')}</div>
      ${s.first ? `<p class="found">ご祝儀 +${yen(firstClearGift(s.loop))}</p>` : ''}${o.coins > 0 ? `<p class="note">ごほうび：貯金箱に +${yen(o.coins)}</p>` : ''}${rewards(o.achievements)}
      ${s.sig ? `<p>主力：<b style="color:${FAMILY_COLOR[policyOf(s.sig).family]}">${policyOf(s.sig).name}</b></p>` : ''}${build(s.owned)}${s.pairs.length ? `<p class="found">${names(s.pairs, (x) => pairOf(x)?.name)}</p>` : ''}
      <p class="ok">${T(hint)}</p></div>
      <footer class="acts">${ready ? `${u.btn(items[0].text, tap(g, items[0].act), { cls: 'b main big' })}<div class="grid2">${items.slice(1).map((i) => u.btn(i.kana === 'たいとる' ? 'タイトルへ' : i.kana === 'ぽすと' ? 'X にポスト' : i.text, tap(g, i.act))).join('')}</div>` : skip(u)}</footer>`);
    return;
  }

  if (r.screen === 'book') { book(ui); return; }
  sheet.show('runwait', 1, () => '<div class="body load"><p>…</p></div>');
}

/** 負けた日の助言。片方の方針をもう持っているときは、持っていないほうだけをすすめる */
function runHint(passed: boolean, owned: Owned[], cause: LossCause | null | undefined, m: RunMeta) {
  const t = lossHint(passed, owned, cause, availablePolicies(m));
  const has = (id: PolicyId) => owned.some((o) => o.id === id);
  if (!t || has('yoyaku') === has('matome')) return t;
  return t.replace('お客を絞る「予約のみ」や、まとめて出す「まとめ出し」が強い', has('yoyaku')
    ? '「予約のみ」に、まとめて出す「まとめ出し」を合わせると強い'
    : '「まとめ出し」に、お客を絞る「予約のみ」を合わせると強い');
}

function book({ g, sheet }: MobileUI) {
  const r = g.runUI;
  const m = r.meta;
  const b = r.book;
  const unlocked = g.records?.unlocked ?? {};
  const equip = g.collection?.equip;
  sheet.show('book', [b.tab, b.sel, b.note, equip], (u) => {
    const row = (i: number, head: string, more: () => string, cls = '') => `<div class="ach ${cls}">${u.btn(head, tap(g, () => { b.sel = b.sel === i ? -1 : i; b.note = ''; }), { cls: 'head', pressed: b.sel === i })}${b.sel === i ? `<div class="more">${more()}</div>` : ''}</div>`;
    let body = '';
    if (b.tab === 0) {
      body = RUN_ACHIEVEMENTS.map((a, i) => {
        const got = !!unlocked[a.id];
        const p = a.progress(m);
        const it = achievementItem(a.id);
        return row(i, `<b>${esc(a.title)}</b><small>${got ? '達成' : `${Math.min(p.now, p.goal).toLocaleString()}/${p.goal.toLocaleString()}`}</small>`, () => {
          const worn = !!it && !!equip && Object.values(equip).includes(it.id);
          return `<p>${T(a.condition)}</p>${it ? `<p class="gift">ごほうび：${RUN_KIND_NAME[it.kind].replace('打鍵音', '入力の音')} ☆${it.star}「${esc(it.name)}」</p>${it.kind === 'plate' ? plate(it.id, g.settings.rankingName || 'あなた') : ''}${got ? u.btn(worn ? '付けています' : '付ける', () => r.equipReward(a.id), { cls: 'b main', off: worn }) : ''}` : ''}${b.note ? `<p class="ok">${esc(b.note)}</p>` : ''}`;
        }, got ? 'got' : '');
      }).join('');
    } else if (b.tab === 1) {
      body = `<p class="lead">見つけた型 ${m.sets.length}/${SETS.length}・かけ合わせ ${m.discovered.length}/${PAIRS.length}</p>`
        + SETS.map((s, i) => { const f = m.sets.includes(setKey(s)); return row(i, `<b>型『${f ? s.name : '？？？'}』</b><small>${f ? s.ids.map((q) => POLICY_SEAL[q]).join('＋') : `${POLICY_SEAL[s.ids[0]]}＋？＋？`}</small>`, () => `<p>${f ? T(setText(s)) : `「${policyOf(s.ids[0]).name}」と、まだ見つけていない2つの方針の型`}</p>`, f ? 'got' : ''); }).join('')
        + PAIRS.map((p, i) => { const f = m.discovered.includes(pairKey(p.a, p.b)); return row(SETS.length + i, `<b>『${f ? p.name : '？？？'}』</b><small>${POLICY_SEAL[p.a]}＋${f ? POLICY_SEAL[p.b] : '？'}</small>`, () => `<p>${f ? T(pairText(p)) : `「${policyOf(p.a).name}」と、まだ見つけていない方針の組`}</p>`, f ? 'got' : ''); }).join('');
    } else if (b.tab === 2) {
      const avail = availablePolicies(m);
      body = POLICIES.map((p, i) => {
        const open = avail.includes(p.id);
        const pairs = PAIRS.filter((q) => q.a === p.id || q.b === p.id)
          .map((q) => (m.discovered.includes(pairKey(q.a, q.b)) ? `『${q.name}』` : `${policyOf(q.a === p.id ? q.b : q.a).name}と…`)).join(' ');
        return row(i, `<b style="color:${open ? FAMILY_COLOR[p.family] : ''}">${open ? p.name : '？？？'}</b><small>${FAMILY_NAME[p.family]}</small>`, () => (open ? `<p>${rich(descAll(p.id))}</p><p class="note">色の付いた数字は Lv1→Lv2→Lv3</p><p>かけ合わせ：${pairs}</p>` : `<p>解放の条件：${T(p.unlock ?? '')}</p>`), open ? 'got' : '');
      }).join('');
    } else {
      const loop = r.run?.loop ?? m.pick;
      body = PERKS.map((p, i) => { const on = m.daysCleared >= p.at; return row(i, `<b>おまけ「${p.name}」</b><small>${on ? '有効' : `あと${p.at - m.daysCleared}日`}</small>`, () => `<p>${T(p.text)}</p><p class="note">目標を越えた日が、通算${p.at}日になると付く（いま${m.daysCleared}日）</p>`, on ? 'got' : ''); }).join('')
        + TRIALS.map((t, i) => { const on = loop >= t.from; return row(PERKS.length + i, `<b>試練「${t.name}」</b><small>${t.from}枚目から</small>`, () => `<p>${T(t.text(Math.max(loop, t.from)))}</p>`, on ? 'got' : ''); }).join('');
    }
    return u.page('繁盛記のずかん', tap(g, () => r.escape()), `<div class="tabs four">${BOOK_TABS.map((t, i) => u.btn(['実績', '型・組', '方針', 'おまけ'][i] ?? t, tap(g, () => { b.tab = i; b.sel = -1; b.note = ''; }), { cls: 'tab', pressed: b.tab === i })).join('')}</div><div class="achs">${body}</div>`);
  });
}
