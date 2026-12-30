// あそびかた：試し打ち・調達のしかた・営業の種類・繁盛記
import { FAMILY_NAME, INGREDIENT_NAME, TRIPS } from '../core/shopConfig';
import { dailyConditions, jstDate } from '../core/daily';
import { RUN_DAYS, RUN_NAME } from '../core/run';
import type { FlickMatcher } from '../core/flick';
import { FlickMatcher as Matcher, MOD, strokesFor } from '../core/flick';
import { ICON_INDEX } from '../ui/amber/layout';
import { helpPlay } from '../ui/screens/help';
import { startIntro } from '../ui/screens/intro';
import { splitHot } from '../ui/screens/shared';
import { esc } from './dom';
import type { MobileUI } from './ui';
import { condCard, tap } from './screens';

/** 大きな字の試し打ちの札。word が null なら、できたあとの一言を出す */
export function tryBox(g: MobileUI['g'], word: string | null, label: string, done: string) {
  if (!word) { g.pad.guide(null); return `<div class="try ok"><b>${done}</b></div>`; }
  const live = g.menu.active.find((l) => l.target.id === word || l.target.kana === word);
  const m = (live?.matcher ?? new Matcher(word)) as unknown as FlickMatcher;
  const pos = m.kanaPos;
  const next = word[pos] ?? '';
  const base = strokesFor(next)?.[0] ?? next;
  g.pad.guide(m.strokes[0] ?? null, true);
  return `<div class="try"><small>${esc(label)}</small><b><i>${word.slice(0, pos)}</i><u>${next}</u>${word.slice(pos + 1)}</b><p>${m.needsMod ? `${base}のあとに「小゛゜」で「${next}」` : m.strokes[0] === MOD ? '「小゛゜」キーを押す' : m.strokes[0] && strokesFor(m.strokes[0]) && 'あかさたなはまやらわー'.includes(m.strokes[0]) ? '光るキーを押す（はじかない）' : '光るキーを、しるしの向きへはじく'}</p></div>`;
}

const PAGES = ['基本', '調達', '営業の種類', RUN_NAME];
const TRY = ['やきざかな', 'つり', 'かり'];
let tryAt = 0;

export function buildHelp(ui: MobileUI) {
  const { g, sheet, icons } = ui;
  const page = g.helpPage;
  const word = TRY[tryAt % TRY.length];
  sheet.show(`help${page}`, [page, g.menu.typed, tryAt, g.helpFx.length, g.settings.difficulty], (u) => {
    const tabs = `<div class="tabs">${PAGES.map((t, i) => u.btn(t, tap(g, () => { g.helpPage = i; g.pad.guide(null); }), { cls: 'tab', pressed: i === page })).join('')}</div>`;
    let body = '';
    if (page === 0) {
      body = `<ol class="how">
        <li>${icons.img('icons-dishes', ICON_INDEX.fish)}<span><b>注文の読みをはじいて、料理を出す</b>続けて出すとコンボで売上アップ</span></li>
        <li>${icons.img('family-wife', 0, '', 0.5)}<span><b>素材が減ったら、下の札を押して調達</b>「つり」と打っても出発できる</span></li>
        <li>${icons.img('family-master', 0, '', 0.5)}<span><b>3分間でどれだけ売り上げるか</b>待たせすぎると、お客は怒って帰る</span></li></ol>
        ${tryBox(g, word, '試しに打ってみよう', '')}
        <div class="row">${u.btn('ほかの言葉', () => { tryAt++; g.sound.select(); })}${u.btn('はじめの案内', tap(g, () => startIntro(g, 'help')))}</div>
        <p class="note">「が」は「か」のあとに「小゛゜」。「ぱ」は2回押す。「っ・ゃ」も同じキー</p>`;
    } else if (page === 1) {
      const text: Record<string, string[]> = {
        fishing: ['浮きが沈んだら【あわせ】の言葉', 'かかったら【巻き上げ】の言葉', '大物は3語。3ミスで糸が切れる'],
        hunting: ['獲物の【言葉】をはじいて仕留める', '大物のシカは3発で肉どっさり', '柵を越えると逃げられる'],
        gathering: ['野菜やきのこの【名前】をはじく', '毒きのこは打たない', '生えている間に摘もう'],
        trading: ['【品物の名前】を最後まで入れる', 'ライバルより先に落札', 'ミスなしで1箱おまけ'],
      };
      body = TRIPS.map((t) => `<div class="card trip-help ${t.id}">${icons.img(`family-${t.who}`, 0, 'pic', 0.5)}<span><b>${t.text}</b>
          <small>${t.place}で${FAMILY_NAME[t.who]}が${t.act}　${t.gives.map((id) => `${icons.img('icons-dishes', ICON_INDEX[id])}${INGREDIENT_NAME[id]}`).join(' ')}</small>
          <em>${text[t.id].map((l) => splitHot(l).map(([p, h]) => (h ? `<mark>${p}</mark>` : p)).join('')).join('<br>')}</em></span></div>`).join('')
        + '<p class="note">長い言葉ほど多く取れます。「店に戻る」でいつでも切り上げられます</p>';
    } else if (page === 2) {
      body = `<div class="panel"><b>通常営業</b><ul><li>3分間で、売上の自己ベストに挑戦</li><li>お客の来かたは、遊ぶたびに変わる</li><li>自己ベストは難易度ごとに残る</li></ul></div>
        <div class="panel"><b>ひがわり営業</b><ul><li>毎日変わる「お題」つきの営業</li><li>お題は毎日0時（日本時間）に変わる</li><li>難易度でお題の強さが変わる</li><li>何度でも挑戦でき、いちばん良い記録が残る</li></ul></div>
        <h3>今日のお題</h3>${dailyConditions(jstDate()).map((c) => condCard(c, g.settings.difficulty, jstDate())).join('')}`;
    } else {
      body = `<p class="lead">中〜上級者向け・${RUN_DAYS}日間の挑戦</p>
        <div class="panel"><b>方針を育てて、目標を突破</b><ul><li>朝・昼・夜に、方針を1つずつ押して選ぶ</li><li>選んでいる間、営業の時計は止まる</li><li>最大5枠。強化か入れ替えで育てよう</li><li>相性のよい2つが同じ皿に効くと「かけ合わせ」、決まった3つなら「型」</li><li>閉店時に目標に届かないと、そこで終了</li><li>${RUN_DAYS}日目を突破すると、次ののれんへ</li></ul></div>
        <div class="panel"><b>周回と、中断のしかた</b><ul><li>のれんは初めてクリアした枚数で増え、ご祝儀つき</li><li>入口で、届いたのれんのどれでも選べる</li><li>続けて店じまいすると、常連が差し入れてくれる</li><li>限定の飾りは、普段の営業でも使える</li><li>営業中に中断すると、その日の開店からになる</li><li>「ずかん」で効果・進み具合・ごほうびが見られる</li></ul></div>`;
    }
    return u.page('あそびかた', tap(g, () => { g.pad.guide(null); g.helpPage = 0; g.mode = 'title'; }), tabs + body);
  });
  void helpPlay;
}
