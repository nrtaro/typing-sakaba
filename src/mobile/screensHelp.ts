// あそびかた：試し打ち・調達のしかた・営業の種類・繁盛記
import { DIFFICULTIES, FAMILY_NAME, INGREDIENT_NAME, RANKS, TRIPS, rankMin } from '../core/shopConfig';
import { dailyConditions, jstDate } from '../core/daily';
import { RUN_DAYS, RUN_NAME } from '../core/run';
import type { FlickMatcher } from '../core/flick';
import { FlickMatcher as Matcher, MOD, strokesFor } from '../core/flick';
import { ICON_INDEX } from '../ui/amber/layout';
import { DISHES } from '../core/shopConfig';
import { dishIcon } from '../ui/amber/layout';
import { startIntro } from '../ui/screens/intro';
import { esc } from './dom';
import { pixel } from './pixels';
import type { MobileUI } from './ui';
import { condCard, tap } from './screens';

/** 大きな字の試し打ちの札。word が null なら、できたあとの一言を出す */
/** ちがうキーを押したあと、次に押すキーを知らせている間か */
export const tryMissed = (g: MobileUI['g']) => g.t - g.tryMissAt < 1.6;

export function tryBox(g: MobileUI['g'], word: string | null, label: string, done: string) {
  if (!word) { g.pad.guide(null); g.pad.mark(null); return `<div class="try ok"><b>${done}</b></div>`; }
  const live = g.menu.active.find((l) => l.target.id === word || l.target.kana === word);
  const m = (live?.matcher ?? new Matcher(word)) as unknown as FlickMatcher;
  const pos = m.kanaPos;
  const next = word[pos] ?? '';
  g.pad.mark(m.mod);
  g.pad.guide(m.strokes[0] ?? null, true);
  const missed = tryMissed(g);
  const name = DISHES.find((d) => d.kana === word)?.text ?? TRIPS.find((t) => t.kana === word)?.act;
  const key = m.strokes[0] === MOD ? '小゛゜' : m.strokes[0];
  return `<div class="try${missed ? ' miss' : ''}"><small>${esc(label)}</small><b${name ? ' class="yomi-s"' : ''}><i>${word.slice(0, pos)}</i><u${m.mod ? ` class="mod"` : ''}>${next}</u>${word.slice(pos + 1)}</b>${name ? `<em>${esc(name)}</em>` : ''}<p>${missed ? `次は「${key}」` : m.needsMod ? '光るキーを押す' : m.strokes[0] && strokesFor(m.strokes[0]) && 'あかさたなはまやらわー'.includes(m.strokes[0]) ? '光るキーを押す' : '光るキーを、しるしの向きへはじく'}</p></div>`;
}

const PAGES = ['基本', '調達', '営業の種類', RUN_NAME];
const TRY = ['やきざかな', 'つり', 'かり'];
const TRY_KIND = { dish: 'やきざかな', fishing: 'つり', hunting: 'かり' } as const;
let tryAt = 0;
/** 【できた！の表示】試し打ちを終えてから、次の言葉に替わるまで（秒） */
const TRY_CHEER = 1.1;

export function buildHelp(ui: MobileUI) {
  const { g, sheet, icons } = ui;
  const page = g.helpPage;
  // 打ち終えたら、出した料理や出発を見せてから、次の言葉へ進める
  const fx = g.helpFx.at(-1);
  const cheer = !!fx && g.t - fx.start < TRY_CHEER;
  if (fx && !cheer) { g.helpFx = []; tryAt = (TRY.indexOf(TRY_KIND[fx.kind]) + 1) % TRY.length; }
  const word = TRY[tryAt % TRY.length];
  const done = !cheer ? '' : fx.kind === 'dish' ? `${icons.img('icons-dishes', dishIcon(DISHES.find((d) => d.kana === 'やきざかな')!.id))}できた！ 焼き魚を出した`
    : fx.kind === 'fishing' ? `${icons.img('family-wife', 0, '', 0.5)}できた！ 女将が釣りへ` : `${icons.img('family-master', 0, '', 0.5)}できた！ おやじが狩りへ`;
  sheet.show(`help${page}`, [page, g.menu.typed, tryAt, cheer, tryMissed(g), g.settings.difficulty], (u) => {
    const tabs = `<div class="tabs">${PAGES.map((t, i) => u.btn(t, tap(g, () => { g.helpPage = i; g.pad.guide(null); }), { cls: 'tab', pressed: i === page })).join('')}</div>`;
    let body = '';
    if (page === 0) {
      const step = (pic: string, title: string) => `<li>${pic}<b>${title}</b></li>`;
      const move = (key: string, text: string) => `<li><i class="mini-key">${key}</i><span>${text}</span></li>`;
      body = `<ol class="steps3">
        ${step(icons.img('icons-dishes', dishIcon(DISHES.find((d) => d.kana === 'やきざかな')!.id)), '注文を打って<br>料理を出す')}
        ${step(icons.img('icons-dishes', ICON_INDEX.fish), '足りない素材を<br>取りに行く')}
        ${step(pixel('coin'), '3分間の<br>売上に挑戦')}</ol>
        ${tryBox(g, cheer ? null : word, '試しに打ってみよう', done)}
        <div class="row">${u.btn('ほかの言葉', () => { tryAt++; g.sound.select(); })}${u.btn('はじめの案内', tap(g, () => startIntro(g, 'help')))}</div>
        <ul class="moves">${move('◀あ', 'はじくと「い」')}${move('ああ', '2回押すと「い」')}${move('あ…', '長押しで4方向')}${move(`◀${pixel('del')}`, 'はじくと全消し')}${move('▶▶', '画面を右へなでると戻る')}</ul>`;
    } else if (page === 1) {
      // すること1行と、覚えておくこと（得・注意）を札で2つまで
      const how: Record<string, [string, string, string]> = {
        fishing: ['浮きが沈んだら、出た言葉を打つ', '大物は3語でどっさり', '3ミスで糸が切れる'],
        hunting: ['獲物の言葉を打って仕留める', '大物のシカは肉どっさり', '柵を越えると逃げる'],
        gathering: ['野菜やきのこの名前を打つ', '急いで摘もう', '紫の毒きのこは打たない'],
        trading: ['品物の名前を、相手より先に打つ', 'ミスなしで1箱おまけ', '先を越されると取れない'],
      };
      body = `<ul class="trip-rules"><li>${pixel('sun')}<span>出かけている間も、店の時計は進む</span></li><li>${pixel('door')}<span>「店に戻る」で、いつでも切り上げられる</span></li></ul>`
        + TRIPS.map((t) => `<div class="card trip-help ${t.id}"><div class="who">${icons.img(`family-${t.who}`, 0, 'pic', 0.5)}<small>${FAMILY_NAME[t.who]}</small></div><div class="what">
          <h3><ruby>${t.act}<rt>${t.kana}</rt></ruby><span>${t.gives.map((id) => `${icons.img('icons-dishes', ICON_INDEX[id])}${INGREDIENT_NAME[id]}`).join(' ')}</span></h3>
          <p>${how[t.id][0]}</p><em class="good">${how[t.id][1]}</em><em class="bad">${how[t.id][2]}</em></div></div>`).join('')
        + '<p class="note">長い言葉ほど、たくさん取れる</p>';
    } else if (page === 2) {
      const kind = (pic: string, name: string, text: string) => `<div class="panel kind">${pic}<span><b>${name}</b><small>${text}</small></span></div>`;
      body = `${kind(pixel('mug'), '通常営業', '3分間で自己ベストに挑戦')}
        ${kind(pixel('sun'), 'ひがわり営業', '毎日0時に変わるお題つき。何度でも挑戦できる')}
        ${kind(pixel('trophy'), RUN_NAME, `${RUN_DAYS}日間を勝ち抜く、中〜上級者向け`)}
        <div class="panel"><b>ランクに届く売上（通常営業）</b><table class="ranks"><tr><th></th>${DIFFICULTIES.map((d) => `<th>${d.name}</th>`).join('')}</tr>${RANKS.filter((r) => r.name !== 'C').reverse().map((r) => `<tr><th>${r.name}</th>${DIFFICULTIES.map((d) => `<td>${rankMin(r, d).toLocaleString()}</td>`).join('')}</tr>`).join('')}</table></div>
        <h3>今日のお題</h3>${dailyConditions(jstDate()).map((c) => condCard(c, g.settings.difficulty, jstDate())).join('')}`;
    } else {
      const fold = (title: string, list: string[]) => `<details class="panel fold"><summary>${title}</summary><ul>${list.map((l) => `<li>${l}</li>`).join('')}</ul></details>`;
      body = `<ol class="flow">
        <li>${pixel('dawn')}<span><b>方針を1つ選ぶ</b><small>朝・昼・夜に1回ずつ</small></span></li>
        <li>${pixel('coin')}<span><b>売上目標をめざす</b><small>届かないと、そこで終了</small></span></li>
        <li>${pixel('trophy')}<span><b>${RUN_DAYS}日間を突破</b><small>次ののれんが届く</small></span></li></ol>
        <p class="note">15〜20分ほど。1日ごとに中断できる</p>
        ${fold('方針の育て方', ['持てるのは5枠まで。強化か入れ替えで育てる', '相性のよい2つで「かけ合わせ」', '決まった3つがそろうと「型」', '効果とごほうびは「ずかん」で見られる'])}
        ${fold('中断したとき', ['営業中に中断すると、その日の開店からやり直し', '昼と夜に選んだ方針と、その日の売上は消える'])}
        ${fold('のれんとごほうび', ['のれんは、初めてクリアした枚数で増える', '届いたのれんは、入口でどれでも選べる', '続けて店じまいすると、常連が差し入れてくれる', '限定の飾りは、普段の営業でも使える'])}`;
    }
    return u.page('遊び方', tap(g, () => { g.pad.guide(null); g.helpPage = 0; g.mode = 'title'; }), tabs + body);
  });
}
