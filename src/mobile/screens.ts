// 営業以外の画面（タイトル・営業えらび・結果・設定・順位表など）。動きは Game の公開メソッドを呼ぶ。
import { DAY_LENGTH, DIFFICULTIES, DISHES, RANKS, rankMin, type Difficulty, INGREDIENT_NAME, INGREDIENT_ORDER, PHASES, TRIPS, difficultyOf, nextRank, rankFor, type DifficultyId, type IngredientId } from '../core/shopConfig';
import { dailyConditions, dateLabel, jstDate, prepCap, rulesFor, type Condition } from '../core/daily';
import { dailyRanks } from '../core/flickStyle';
import { goalFor } from '../core/run';
import { ACHIEVEMENTS } from '../core/achievements';
import { PULL_PRICE } from '../core/collection';
import type { DailyBoard, RankedScore } from '../core/ranking';
import { titleOf } from '../ui/nameplate';
import { VOLUME_NAMES } from '../ui/audio';
import { ICON_INDEX, dishIcon } from '../ui/amber/layout';
import { SETTING_ROWS } from '../ui/screens/settings';
import { RESULT_READY } from '../ui/screens/shared';
import { finishIntro, introSteps } from '../ui/screens/intro';
import { fukubikiUrl } from '../ui/screens/fukubiki';
import { condIcon, esc, mark, yen } from './dom';
import { switchInput } from './inputMode';
import { MENU_NAME, fxPic, soundPic, type MobileUI } from './ui';
import { pixel } from './pixels';
import { crownUrl } from './craft';
import { crew, seal } from './festive';
import { buildHelp, tryBox, tryMissed } from './screensHelp';
import { buildRecords } from './screensRecords';
import { ANGRY_HINT, MISS_HINT, STUCK_HINT, type LossCause } from '../ui/runMode';
import { FUKU_ART, buildFukubiki } from './screensFukubiki';
import { buildRun } from './screensRun';

type G = MobileUI['g'];
const day = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function buildScreen(ui: MobileUI) {
  const { g, sheet } = ui;
  switch (g.mode) {
    case 'intro': return intro(ui);
    case 'title': return title(ui);
    case 'modeSelect': return modeSelect(ui);
    case 'difficulty': return difficulty(ui);
    case 'daily': return daily(ui);
    case 'prep': return prep(ui);
    case 'result': return result(ui);
    case 'ranking': return ranking(ui);
    case 'settings': return settings(ui);
    case 'help': return buildHelp(ui);
    case 'records': return buildRecords(ui);
    case 'fukubiki': return buildFukubiki(ui);
    case 'run': return buildRun(ui);
    default: sheet.hide();
  }
}

/** 押した音を付けて動かす */
export const tap = (g: G, f: () => void) => () => { g.sound.select(); f(); };

// ---------- はじめの案内 ----------

/** 改行の位置を決めた文。「/」で必ず改行し、狭いときは「|」の所だけで折り返す（文節での自動改行を使えない端末でも、言葉の途中で切れない） */
const phrases = (t: string) => t.split('/').map((l) => `<p>${l.split('|').map((w) => `<span class="ph">${w}</span>`).join('')}</p>`).join('');

function intro({ g, sheet, icons }: MobileUI) {
  const s = g.intro;
  if (!s) return;
  const say = [
    ['いらっしゃいませ！', 'ここは、|文字を打って|切り盛りする|酒場です。/まずは|お返事を！'],
    ['お客さんが来ました！', '注文の札の|読みを打つと、|料理を|出せます。'],
    ['その調子！', '足りない素材は、|家族が|取りに行きます。'],
  ][s.step];
  const item = g.menuItems()[0];
  const word = ['はい', 'えーる', 'はじめる'][s.step];
  const total = introSteps(s).length;
  sheet.show(`intro${s.step}`, [g.menu.typed, !!item, tryMissed(g)], (u) => `
    <div class="intro">
      <div class="top"><span class="steps" aria-label="${total}段のうち${s.step + 1}段め">${Array.from({ length: total }, (_, i) => `<i class="${i <= s.step ? 'on' : ''}"></i>`).join('')}${s.step + 1}/${total}</span>${u.btn('とばす ›', tap(g, () => finishIntro(g)), { cls: 'skip' })}</div>
      <div class="talk">${icons.img('family-daughter', 0, 'who')}<div class="say"><b>${say[0]}</b>${phrases(say[1])}</div></div>
      ${tryBox(g, item ? word : null, s.step === 1 ? '注文が入った！' : '打ってみよう', s.step === 1 ? 'エールを出した！' : '♪ そのとおり！')}
      ${s.step === 1 ? introGuest(g, icons, !item) : ''}
    </div>`);
}

/** 案内の2段目：注文の札の下に座っているお客。出すと食べて、お代を払う（PC版の案内と同じ客） */
function introGuest(g: G, icons: MobileUI['icons'], eating: boolean) {
  const states = g.art?.sheet('guests-seated').asset.animations?.[2]?.states;
  if (!states) return '';
  return `<div class="guest${eating ? ' eat' : ''}">${icons.img('guests-seated', states[eating ? 'eat' : 'smile'], 'sit')}${icons.img('props-actions', 8, 'table')}${eating ? `${icons.img('icons-dishes', dishIcon('ale'), 'dish')}<b>+80円<br>ごちそうさま！</b>` : ''}</div>`;
}

// ---------- タイトル ----------

function boardTop(b: DailyBoard | null | undefined) {
  const t = b?.top[0];
  return t ? `${mark('crown')} <i>${esc(t.name)}</i>&nbsp;${yen(t.score)}` : b ? 'まだ1位がいません' : '';
}

/** ふくびきの絵を先に読む（開いた直後に枠が空にならないように） */
let loaded = false;
function preload(icons: MobileUI['icons'], art: MobileUI['g']['art']) {
  if (loaded) return;
  loaded = true;
  const smile = (n: number) => art?.sheet('guests-seated').asset.animations?.[n]?.states?.smile ?? n * 4;
  icons.warm([...(['family-wife', 'family-master', 'family-daughter'] as const).flatMap((id): [string, number, number?][] => [[id, 0], [id, 0, 0.5]]), ...[0, 3, 4].map((n): [string, number] => ['guests-seated', smile(n)]), ...INGREDIENT_ORDER.map((id): [string, number] => ['icons-dishes', ICON_INDEX[id]])]);
  setTimeout(() => { for (const f of FUKU_ART) new Image().src = fukubikiUrl(f); }, 1500);
}

function title({ g, sheet, icons }: MobileUI) {
  const [start, help, rank, rec, fuku, conf] = g.menuItems();
  if (g.art) preload(icons, g.art);
  const best = DIFFICULTIES.map((d) => ({ d, b: g.store.loadBest(d.id) }));
  const top = g.boards?.state === 'ready' ? boardTop(g.boards.value?.[g.settings.difficulty]) : '';
  const state = [best.map((x) => x.b?.score), top, g.coinsNow(), g.unreadRecords(), g.canPullNow(), g.settings.difficulty];
  sheet.show('title', state, (u) => `
    <div class="title">
      <div class="front"><div class="sign wood"><h1 class="logo">タイピング酒場</h1><p>～おやじと女将と看板娘～</p></div>
      <div class="board"><b>自己ベスト</b>${best.map(({ d, b }) => `<div class="${d.id === g.settings.difficulty ? 'cur' : ''}"><span>${d.name}</span><span>${b ? b.score.toLocaleString() : '―'}</span><em>${b ? rankFor(b.score, d).name : ''}</em></div>`).join('')}</div>
      <div class="gap"></div>
      <div class="info">${top ? `<span class="first"><b>今日の1位 </b>${top}</span>` : ''}<span class="purse-s">${pixel('coin', 'coin')}貯金箱 ${yen(g.coinsNow())}</span></div>
      </div><div class="counter">
        ${u.btn(`${pixel('mug')}<span>はじめる</span><i></i>`, tap(g, start.act), { cls: 'enter-sign', label: 'はじめる' })}
        <div class="shelf">
          ${u.btn(`${pixel('book')}<span>遊び方</span>`, tap(g, help.act), { cls: 'item' })}
          ${u.btn(`${pixel('trophy')}<span>ランキング</span>`, tap(g, rank.act), { cls: 'item' })}
          ${u.btn(`${pixel('ledger')}<span>記録</span>${g.unreadRecords() ? '<sup>NEW</sup>' : ''}`, tap(g, rec.act), { cls: 'item' })}
          ${u.btn(`<img class="px" src="${fukubikiUrl('drum-0')}" alt="" draggable="false"><span>福引</span>${g.canPullNow() ? '<sup class="ok">引ける！</sup>' : ''}`, tap(g, fuku.act), { cls: 'item' })}
          ${u.btn(`${pixel('gear')}<span>設定</span>`, tap(g, conf.act), { cls: 'item' })}
        </div>
        <div class="links">${u.btn(`${pixel('keys')}PC版で開く`, () => switchInput('keyboard'), { cls: 'legal' })}<a class="legal" href="./about.html" target="_blank" rel="noopener">利用規約・プライバシー</a></div>
      </div>
    </div>`);
}

// ---------- 営業えらび・難易度 ----------

function modeSelect({ g, sheet, icons }: MobileUI) {
  const [normal, dailyItem, run, practice, back] = g.menuItems();
  const d = difficultyOf(g.settings.difficulty);
  const best = g.store.loadBest(d.id);
  const date = jstDate();
  const conds = dailyConditions(date);
  const first = !g.settings.tutorialDone;
  const m = g.runUI.meta;
  const loop = m.active?.loop ?? m.pick;
  const drill = (cls: string, text: string) => u0.btn(`${icons.img('family-daughter', 0, 'pic', 0.5)}<span><b>練習</b><small>${text}</small></span><em class="go-tag">▶</em>`, tap(g, practice.act), { cls });
  let u0 = sheet;
  sheet.show('modeSelect', [d.id, best?.score, date, first, m.active?.id, m.active?.day, m.pick, m.clears], (u) => { u0 = u; return u.page('営業をえらぶ', tap(g, back.act), `
    ${first ? drill('wood slim hot', 'はじめての人はここから') : ''}
    ${u.btn(`<span class="scene-pic s-normal">${icons.img('family-wife', 0)}${icons.img('family-master', 0)}${icons.img('family-daughter', 0)}</span>
      <b>通常営業</b><small>3分間の売上に挑戦</small>
      <span class="slate"><i>${d.name}のベスト</i><strong>${best ? `${yen(best.score)}　<mark>${rankFor(best.score, d).name}</mark>` : 'まだなし'}</strong></span>`, tap(g, normal.act), { cls: 'wood hang mode' })}
    <div class="pair">
    ${u.btn(`<span class="scene-pic s-daily">${conds.map((c) => condIcon(c.id)).join('')}</span><b>ひがわり<wbr>営業</b><small>毎日変わるお題</small>
      <span class="slate"><i>今日のお題</i>${conds.map((c) => `<strong>${esc(condTitle(c, d.id))}</strong>`).join('')}</span>`, tap(g, dailyItem.act), { cls: 'wood hang mode teal' })}
    ${u.btn(`<span class="scene-pic s-run"><span class="mini-noren"><i>繁</i><i>盛</i><i>記</i></span></span><b>繁盛記</b><i class="tag">中〜上級者向け</i><small>店を育てる4日間</small>
      <span class="slate"><i>${m.active ? '挑戦の途中' : `クリア ${m.clears}回`}</i><strong>のれん${loop}枚目</strong><em>${m.active ? `${m.active.day + 1}日目から` : `目標 ${yen(goalFor(0, loop, 'joren'))}〜`}</em></span>`, tap(g, run.act), { cls: 'wood hang mode crimson' })}
    </div>
    ${first ? '' : drill('wood slim', '時計を止めて試す')}`); });
}

/** ランクの基準額を並べる（C は基準がないので出さない） */
const rankLine = (d: Difficulty, names: string) => names.split(' ').map((n) => `<span class="nb">${n} ${yen(rankMin(RANKS.find((r) => r.name === n)!, d))}</span>`).join('　');

function difficulty({ g, sheet, icons }: MobileUI) {
  const items = g.menuItems();
  const isDaily = g.settings.playMode === 'daily';
  const text: Record<DifficultyId, string> = {
    easy: 'お客はのんびり。「゛」を省ける',
    normal: '標準の忙しさ',
    hard: '次々に来店。ミス2回でコンボ切れ',
  };
  // まだ記録のない人には「やさしい」を目立たせる
  const fresh = !DIFFICULTIES.some((d) => g.store.loadBest(d.id));
  const pick = fresh ? 'easy' : g.settings.difficulty;
  sheet.show('difficulty', [isDaily, pick], (u) => u.page(isDaily ? 'ひがわり営業の難しさ' : '難しさをえらぶ', tap(g, items[items.length - 1].act), DIFFICULTIES.map((d, i) => {
    const b = isDaily ? g.store.loadDailyBest(jstDate(), d.id) : g.store.loadBest(d.id);
    const rd = isDaily ? dailyRanks(d, dailyConditions(jstDate())) : d;
    const guests = [0, 3, 4].slice(0, i + 1).map((n) => icons.img('guests-seated', g.art?.sheet('guests-seated').asset.animations?.[n]?.states?.smile ?? n * 4, 'seat')).join('');
    return u.btn(`${d.id === 'easy' ? '<i class="tag green">はじめての人に</i>' : ''}<span class="head-row"><b>${d.name}</b><span class="lamps" aria-label="忙しさ${i + 1}">${pixel('lamp').repeat(i + 1)}</span><span class="crowd">${guests}</span></span><small>${text[d.id]}</small>
      <span class="slate row-s">${b ? `<i>${isDaily ? '今日のベスト' : 'ベスト'}</i><strong>${yen(b.score)}　<mark>${rankFor(b.score, rd).name}</mark></strong>${((up) => (up ? `<small class="up">${up.name}まで あと${yen(up.need)}</small>` : ''))(nextRank(b.score, rd))}` : `<i>めざす売上</i><strong>${rankLine(rd, 'B A')}</strong>`}</span>`, tap(g, items[i].act), { cls: `wood hang level ${d.id}${d.id === pick ? ' cur' : ''}` });
  }).join('')));
}

// ---------- ひがわり ----------

/** お題の名前。「ひでんの」は、それだけでは何のことか分からないので、合言葉だと添える */
export const condTitle = (c: Condition, d: DifficultyId) => (c.id === 'hiden' ? '合言葉「ひでんの」' : c.title(d));

export function condCard(c: Condition, d: DifficultyId, date: string) {
  const extra: string[] = [];
  if (c.id === 'luckyTrip') extra.push((rulesFor([c], d, date).luckyTrips ?? []).map((id, k) => `${PHASES[k].name} ${TRIPS.find((t) => t.id === id)!.text}`).join(' → '));
  if (c.id === 'banquet') for (const b of rulesFor([c], d, date).banquets) extra.push(`残り${day(DAY_LENGTH - b.at)}に「${DISHES.find((x) => x.id === b.dish)!.text}」`);
  return `<div class="cond">${condIcon(c.id)}<b>${esc(condTitle(c, d))}</b><p>${c.lines(d).map((l) => esc(flickWords(l))).join('<br>')}</p>${extra.map((x) => `<em>${x}</em>`).join('')}</div>`;
}

/** PC版の文のうち、キーボードを前提にした言い方を直す */
export const flickWords = (s: string) => s.replace(/打鍵/g, '入力').replace(/打ち切/g, '入れき').replace(/打ちまちがい/g, '入れまちがい').replace(/Enter\s*で/g, '「店に戻る」で')
  .replace(/コンボが切れるまでのミス/g, '許されるミスの追加：').replace(/は今のまま/g, 'なし').replace(/^が\+1回|(?<=[：→])が\+1回/g, '+1回');

export function rows(list: RankedScore[], me?: { rank: number; score: number } | null) {
  return list.map((s) => {
    const t = titleOf(s.decoration);
    const top = s.rank <= 3 ? crownUrl(s.rank as 1 | 2 | 3) : '';
    return `<li class="${me && me.rank === s.rank ? 'me ' : ''}${s.rank <= 3 ? `top r${s.rank}` : ''}"><i>${top ? `<img src="${top}" alt="${s.rank}位">` : s.rank}</i><span>${t ? `<small>${esc(t)}</small>` : ''}${esc(s.name)}</span><b>${yen(s.score)}</b></li>`;
  }).join('');
}

function daily({ g, sheet }: MobileUI) {
  const p = g.daily;
  if (!p) return;
  const d = difficultyOf(g.settings.difficulty);
  const items = g.menuItems();
  const best = g.store.loadDailyBest(p.date, d.id);
  const board = g.board?.key === `${p.date}:${d.id}` ? g.board : null;
  sheet.show('daily', [p.date, d.id, best?.score, board?.state, board?.value?.total], (u) => u.page(`${dateLabel(p.date)}のお題`, tap(g, items[items.length - 1].act), `
    <p class="lead">ひがわり営業・${d.name}</p>
    ${p.conds.map((c) => condCard(c, d.id, p.date)).join('')}
    <p class="note today">今日のランク　${rankLine(dailyRanks(d, p.conds), 'B A S')}</p>
    <div class="panel"><b>今日のランキング${board?.value?.total ? `・${board.value.total}人` : ''}</b>
    ${board?.state === 'ready' && board.value?.top.length ? `<ol class="rank">${rows(board.value.top.slice(0, 5), board.value.me)}</ol>` : `<p>${board?.state === 'error' ? '今はランキングにつながりません。営業は遊べます' : board?.state === 'ready' ? 'まだ記録がありません' : '読み込み中…'}</p>`}</div>
    ${best ? `
    <p class="note">今日のベスト　${yen(best.score)}</p>` : ''}`,
  u.btn('はじめる', tap(g, items[0].act), { cls: 'b main big' })));
}

function prep({ g, sheet, icons }: MobileUI) {
  const p = g.prep;
  if (!p || !g.daily) return;
  const rules = g.prepRules();
  const left = g.prepLeft();
  const cap = prepCap(rules);
  const d = difficultyOf(g.settings.difficulty);
  sheet.show('prep', [p.alloc, left], (u) => u.page('開店前の仕込み', tap(g, () => g.returnToDaily()), `
    <p class="lead ${left ? '' : 'ok'}">残り <b>${left}</b> / ${rules.prepBudget}個　${left ? 'まだ振り分けられます' : '振り分け終わり'}</p>
    <div class="preps">${INGREDIENT_ORDER.map((id: IngredientId) => `<div>${icons.img('icons-dishes', ICON_INDEX[id])}<span>${INGREDIENT_NAME[id]}</span>
      ${u.btn('−', () => g.prepAdd(id, -1), { cls: 'step', off: p.alloc[id] <= 0, label: `${INGREDIENT_NAME[id]}を減らす` })}<b>${p.alloc[id]}</b>
      ${u.btn('＋', () => g.prepAdd(id, 1), { cls: 'step', off: left <= 0 || p.alloc[id] >= cap, label: `${INGREDIENT_NAME[id]}を増やす` })}</div>`).join('')}</div>
    ${g.daily!.conds.map((c) => condCard(c, d.id, g.daily!.date)).join('')}`,
  `${u.btn('おまかせ', tap(g, () => g.prepReset()))}${u.btn('開店する', tap(g, () => g.start()), { cls: 'b main' })}`));
}

// ---------- 結果 ----------

/** 【素材切れを先に伝える秒数】 */
const STUCK_FIRST = 20;
/** いちばん大きな原因を1つだけ伝える。Cより上では、はっきりした原因があるときだけ */
function rankTip(c: LossCause, always: boolean) {
  const over = [
    // 素材切れで長く止まった日は、怒りより先に伝える（怒りは、止まった結果であることが多い）
    { k: c.stuck / STUCK_HINT + (c.stuck >= STUCK_FIRST ? c.angry / ANGRY_HINT : 0), t: `素材切れで${c.stuck}秒止まった。残りが2〜3個になったら調達へ` },
    { k: c.angry / ANGRY_HINT, t: `お客が${c.angry}人、怒って帰った。「いそいで！」の札から先に出そう` },
    { k: c.missRate / MISS_HINT, t: `ミスが${Math.round(c.missRate * 100)}%。少しゆっくり正確に打つと、コンボが続いて伸びる` },
  ].sort((a, b) => b.k - a.k)[0];
  if (!always && over.k < 1) return '';
  return `こつ：${over.k >= 1 ? over.t : 'たくさん出すほど伸びる。打つ前に、次の札の読みも見ておこう'}`;
}

/** 結果の画面のボタンに付ける絵 */
const icon = (kana: string) => (kana === 'ふくびき' ? `<img class="px" src="${fukubikiUrl('drum-0')}" alt="">` : kana === 'らんきんぐ' ? pixel('trophy') : kana === 'もういちど' ? pixel('redo') : kana === 'たいとる' ? pixel('door') : '');

function result({ g, sheet, icons }: MobileUI) {
  const r = g.result;
  if (!r) return;
  const age = g.t - g.resultAt;
  const ready = age >= RESULT_READY;
  const ease = 1 - (1 - Math.max(0, Math.min(1, (age - 0.3) / 1.3))) ** 3;
  const items = ready ? g.menuItems() : [];
  const d = difficultyOf(r.difficultyId);
  const up = nextRank(r.score, r.daily ? dailyRanks(d, r.daily.conds) : d);
  const s = g.submission;
  const boards = r.daily && g.boards?.date === r.daily.date && g.boards.state === 'ready' ? g.boards.value?.[r.difficultyId] : null;
  const old = r.daily ? g.store.loadDailyBest(r.daily.date, r.difficultyId) : g.store.loadBest(r.difficultyId);
  // Cなら1段やさしい営業へ、SS以上なら1段むずかしい営業への近道を出す（下げるのを、負けと感じさせない言い方で）
  const tier = DIFFICULTIES.findIndex((x) => x.id === r.difficultyId);
  const jump = !ready ? null : r.rank === 'C' ? DIFFICULTIES[tier - 1] : r.rank.startsWith('SS') ? DIFFICULTIES[tier + 1] : null;
  const drill = ready && r.rank === 'C' && tier === 0;
  const step = age > 2.6 ? 3 : age > 2 ? 2 : age > 1.65 ? 1 : 0;
  sheet.show('result', [r.finishedAt, step, s.state, s.message, s.receipt, items.map((i) => i.text), boards?.total], (u) => {
    const main = items[0];
    const rest = items.slice(1);
    const first = ACHIEVEMENTS.find((a) => a.id === r.unlocked?.[0]);
    const short = PULL_PRICE - (r.coins ?? 0);
    const tip = g.cause && ['C', 'B', 'A'].includes(r.rank) ? rankTip(g.cause, r.rank === 'C') : '';
    return `<div class="body result s${step}" data-rank="${r.rank}">
      ${r.best && step >= 3 ? `<div class="confetti">${Array.from({ length: 28 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:${(i % 9) * 0.17}s;background:${['#ffd25c', '#ff7fb0', '#7fc8ff', '#7ff0d8', '#fff7ea'][i % 5]}"></i>`).join('')}</div>` : ''}
      ${r.best && step >= 1 ? '<i class="rays"></i>' : ''}<h1>${r.daily ? `ひがわり営業<small>${dateLabel(r.daily.date)}のお題</small>` : '本日の営業終了'}</h1>${r.daily ? `<p class="themes">${r.daily.conds.map((c) => `<span>${condIcon(c.id)}${esc(condTitle(c, r.difficultyId))}</span>`).join('')}</p>` : ''}
      <div class="sum"><b id="count">0</b><small>円</small></div>
      <div class="stamp">${seal(r.rank, `w${r.rank.length}`)}<span><small>${r.difficulty}</small>${esc(r.title)}<em>${up ? `${up.name}まで あと${yen(up.need)}` : 'いちばん上のランク！'}</em></span></div>
      <p class="best ${r.best ? 'new' : ''}">${r.best ? (g.firstRecord ? `<span>はじめての記録！</span>${up ? `<span>つぎは${up.name}をめざそう</span>` : ''}` : r.daily ? '今日のベスト更新！' : '自己ベスト更新！') : old && r.score < old.score ? `${r.daily ? '今日のベスト' : '自己ベスト'} ${yen(old.score)}まで あと${yen(old.score - r.score)}` : ''}</p>
      ${first ? `<div class="unlock"><span>${mark('medal')} 実績が開いた！</span> <span>「${esc(first.title)}」</span>${r.unlocked.length > 1 ? `<span>ほか${r.unlocked.length - 1}件</span>` : ''}</div>` : ''}
      ${r.credited ? `<p class="note">貯金箱 +${yen(r.credited)}${r.canPull ? '' : short > 0 ? `（福引まで あと${yen(short)}）` : ''}</p>` : ''}
      ${crew(icons, step >= 1 && (r.best || r.rank !== 'C'))}
      ${tip ? `<p class="note tip">${tip}</p>` : ''}
      <div class="stats">${[[`${r.served}皿`, '出した料理'], [r.maxCombo, '最大コンボ'], [`${r.angry}人`, '怒って帰った'], [r.kps.toFixed(2), '入力/秒'], [`${(r.accuracy * 100).toFixed(1)}%`, '正確さ'], [`${r.trips}回`, '調達']].map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`).join('')}</div>
      ${r.daily ? `<p class="send ${s.state}">${s.receipt ? `今日${s.receipt.rank}位 ／ ${s.receipt.total}人中` : s.state === 'sending' ? 'ランキングに送信中…' : s.state === 'error' ? `${esc(s.message)}（端末の記録は保存済み）` : ''}</p>${boards?.top.length ? `<ol class="rank">${rows(boards.top.slice(0, 5), boards.me)}</ol>` : ''}` : ''}
    </div>
    <footer class="acts">${main ? u.btn(main.kana === 'のせる' ? `ランキングに${esc(main.text)}` : esc(MENU_NAME[main.kana] ?? main.text), tap(g, main.act), { cls: 'b main big' }) : u.btn('結果を見る', () => { if (g.t - g.resultAt > 0.5) g.resultAt = g.t - RESULT_READY; }, { cls: 'b' })}
      ${jump ? u.btn(r.rank === 'C' ? `「${jump.name}」でゆっくり営業する` : `つぎは「${jump.name}」に挑戦`, tap(g, () => (r.daily ? g.openDaily(jump.id) : g.start(jump.id))), { cls: 'b small wide' }) : ''}
      ${drill ? u.btn('練習で指を慣らす', tap(g, () => g.startTutorial()), { cls: 'b small wide' }) : ''}
      ${rest.length ? `<div class="grid${rest.length === 4 ? 2 : Math.min(3, rest.length)} acts-grid">${rest.map((it) => u.btn(`${icon(it.kana)}<span>${esc(MENU_NAME[it.kana] ?? it.text)}</span>${it.kana === 'ふくびき' && g.canPullNow() ? '<sup class="ok">引ける！</sup>' : ''}`, tap(g, it.act), { cls: 'b with-ic' })).join('')}</div>` : ''}</footer>`;
  });
  const c = document.getElementById('count');
  const n = Math.round(r.score * ease).toLocaleString();
  if (c && c.textContent !== n) c.textContent = n;
}

// ---------- 順位表・設定 ----------

let rankTab: DifficultyId | null = null;

function ranking({ g, sheet }: MobileUI) {
  const b = g.boards;
  const id = rankTab ?? g.settings.difficulty;
  const board = b?.state === 'ready' ? b.value?.[id] : null;
  sheet.show('ranking', [id, b?.date, b?.state, board?.total, board?.top], (u) => u.page('今日のランキング', tap(g, () => { rankTab = null; g.closeRanking(); }), `
    <div class="tabs">${DIFFICULTIES.map((d) => u.btn(d.name, tap(g, () => { rankTab = d.id; }), { cls: 'tab', pressed: d.id === id })).join('')}</div>
    <p class="lead"><span class="ph">${dateLabel(b?.date ?? jstDate())}のお題</span><br>${dailyConditions(b?.date ?? jstDate()).map((c) => `<span class="ph theme">${esc(condTitle(c, id))}</span>`).join('')}</p>
    ${board ? board.top.length ? `<ol class="rank">${rows(board.top, board.me)}</ol><p class="note">${board.me ? `あなた：${board.me.rank}位（${yen(board.me.score)}）／ ${board.total}人中` : `${board.total}人が参加中`}</p>` : '<p class="empty">まだ記録がありません。<br>一番乗りになろう！</p>' : `<p class="empty">${b?.state === 'error' ? '今はランキングにつながりません' : '読み込み中…'}</p>${b?.state === 'error' ? u.btn('もう一度つなぐ', tap(g, () => { g.boards = null; void g.loadBoards(jstDate()); }), { cls: 'b wide' }) : ''}`}
    <p class="note">スマホ版の順位</p>`));
}

function settings({ g, sheet }: MobileUI) {
  const s = g.settings;
  const save = () => { g.store.saveSettings(s); g.sound.apply(s); };
  sheet.show('settings', [s.volume, s.muted, s.bgmLevel, s.seLevel, s.keyLevel, s.fxLevel, s.keyAid], (u) => u.page('設定', tap(g, () => { g.mode = 'title'; }), `
    ${SETTING_ROWS.map((row) => {
      if (row.key === 'volume') {
        return `<div class="set"><b>${row.label}</b><div class="seg">${VOLUME_NAMES.map((n, k) => u.btn(`${pixel(soundPic(k))}<span>${n}</span>`, () => g.setVolume(k), { cls: 'tab pic-tab', pressed: k === g.volume })).join('')}</div></div>`;
      }
      const key = row.key;
      const n = s[key] ?? 8;
      const change = (d: number) => () => {
        s[key] = Math.max(0, Math.min(10, n + d));
        save();
        if (key === 'keyLevel') g.sound.key(3);
        else if (key === 'seLevel') g.sound.select();
      };
      const label = key === 'keyLevel' ? '入力の音' : row.label;
      return `<div class="set"><b>${label}</b><div class="level">${u.btn('−', change(-1), { cls: 'step', off: n <= 0, label: `${label}を小さく` })}<span class="dots">${Array.from({ length: 10 }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('')}</span>${u.btn('＋', change(1), { cls: 'step', off: n >= 10, label: `${label}を大きく` })}</div></div>`;
    }).join('')}
    <div class="set"><b>演出</b><div class="seg">${['ふつう', 'ひかえめ'].map((n, k) => u.btn(`${pixel(fxPic(1 - k))}<span>${n}</span>`, () => { if ((s.fxLevel === 0) !== (k === 1)) g.toggleFx(); g.sound.select(); }, { cls: 'tab pic-tab', pressed: (s.fxLevel === 0) === (k === 1) })).join('')}</div></div>
    <div class="set"><b>キーの補助の字</b><div class="seg">${['長押しで出す', 'いつも出す'].map((n, k) => u.btn(`<i class="mini-key${k ? ' full' : ''}">あ</i><span>${n}</span>`, () => { s.keyAid = k === 1; save(); g.sound.select(); }, { cls: 'tab pic-tab', pressed: !!s.keyAid === (k === 1) })).join('')}</div></div>
    <div class="set"><b>遊び方の切り替え</b>${u.btn('PC版（キーボード）で開く', () => switchInput('keyboard'))}</div>`));
}
