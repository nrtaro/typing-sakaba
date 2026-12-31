// ふくびき：回す・景品・おまけ札の交換
import { EXCHANGE_COST, PULL_PRICE, itemById, type Item } from '../core/collection';
import { BURST_END, FUKUBIKI_ANIM, KIND_NAME, RISE_END, ROLL_END, SPIN_END, STAR_COLOR, fukubikiUrl } from '../ui/screens/fukubiki';
import { stickerUrl } from '../ui/stickerArt';
import { esc, yen } from './dom';
import type { MobileUI } from './ui';
import { tap } from './screens';
import { plate } from './screensRecords';

/** 開いた直後に見える絵 */
export const FUKU_ART = ['bg', 'girl-0', 'girl-1', 'drum-0', 'drum-1', 'drum-2'];

const kind = (it: Item) => KIND_NAME[it.kind].replace('打鍵音', '入力の音');
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

export function buildFukubiki({ g, sheet }: MobileUI) {
  const f = g.fukubiki;
  const c = g.collection;
  if (!f || !c) return;
  const purse = `<div class="purse"><span>貯金箱<b>${yen(c.coins)}</b></span><span>おまけ札<b>${c.tickets}枚</b></span></div>`;
  if (f.exchange) {
    const list = g.exchangeList();
    sheet.show('exchange', [c.tickets, list.length, f.message], (u) => u.page('おまけ札で交換', tap(g, () => { f.exchange = null; f.message = ''; }), `${purse}${f.message ? `<p class="lead ok">${esc(f.message)}</p>` : ''}
      <div class="opts one">${list.length ? list.map((it) => u.btn(`<small style="color:${STAR_COLOR[it.star]}">${stars(it.star)}</small><span><small>${kind(it)}</small>${esc(it.name)}</span><b>${EXCHANGE_COST[it.star]}枚</b>`, () => g.exchangeItem(it.id), { cls: 'line-btn', off: c.tickets < EXCHANGE_COST[it.star] })).join('') : '<p class="empty">ぜんぶそろっています！</p>'}</div>`));
    return;
  }
  const last = f.last;
  const a = f.anim;
  const run = !!last && a < FUKUBIKI_ANIM;
  const step = !last ? 'idle' : a < SPIN_END ? 'spin' : a < ROLL_END ? 'roll' : a < RISE_END ? 'rise' : a < BURST_END ? 'burst' : 'cards';
  const star = last?.star ?? 1;
  const drum = step === 'spin' ? Math.floor(a * 14) % 4 : 0;
  sheet.show('fukubiki', [step, run, last?.items.map((i) => i.id), c.coins, c.tickets, f.message], (u) => {
    const prizes = step === 'cards' ? last!.items.map((got) => {
      const it = itemById(got.id)!;
      const art = it.kind === 'sticker' ? `<img src="${stickerUrl(it.id)}" alt="">` : it.kind === 'plate' ? plate(it.id, g.settings.rankingName || '店主') : '';
      return `<div class="prize s${it.star}" style="background-image:url(${fukubikiUrl(`card-${it.star}`)})"><i style="color:${STAR_COLOR[it.star]}">${stars(it.star)}</i>
        <small>${kind(it)}</small>${art}<b>${esc(it.name)}</b>${it.kind === 'sound' ? u.btn('♪ 音を試す', () => { g.previewPulledSound(); }, { cls: 'b small' }) : ''}<em>${got.isNew ? 'NEW!' : `かぶり → おまけ札+${got.tickets}`}</em></div>`;
    }).join('') : '';
    return u.page('福引', tap(g, () => { g.mode = 'title'; }), `${purse}
      <div class="stage-f ${step} star${star}" style="background-image:url(${fukubikiUrl('bg')})">
        <img class="girl" src="${fukubikiUrl('girl-0')}" alt=""><img class="drum" src="${fukubikiUrl('drum-0')}" alt="">
        ${last && ['roll', 'rise', 'burst'].includes(step) ? `<img class="ball" src="${fukubikiUrl(`ball-${star}`)}" alt="">` : ''}
        ${step === 'burst' || (step === 'cards' && run) ? `<i class="flash${g.settings.fxLevel === 0 ? ' calm' : ''}" style="--star:${STAR_COLOR[star]}"></i>` : ''}
        ${step === 'idle' && !f.message ? '<p class="tell">営業の売上が、貯金箱にたまるよ。<br>かぶった飾りは、おまけ札になって交換できるよ</p>' : ''}
        ${step === 'cards' ? `<div class="prizes">${prizes}</div>` : ''}
      </div>
      ${f.message ? `<p class="lead warn">${esc(f.message)}</p>` : ''}`,
    run ? u.btn('とばす', () => { f.anim = FUKUBIKI_ANIM; }) : `${u.btn('おまけ札で交換', tap(g, () => { f.exchange = { sel: 0 }; f.message = ''; }))}${u.btn(c.freeUsed ? (g.canPullNow() ? `ひく<small>${PULL_PRICE.toLocaleString()}円</small>` : `ひく<small>あと${yen(PULL_PRICE - c.coins)}</small>`) : 'ひく<small>最初の1回は無料！</small>', () => g.pullOnce(), { cls: g.canPullNow() ? 'b main big' : 'b big' })}`);
  });
  const img = sheet.el.querySelector<HTMLImageElement>('.drum');
  const girl = sheet.el.querySelector<HTMLImageElement>('.girl');
  const set = (e: HTMLImageElement | null, u: string) => { if (e && e.getAttribute('src') !== u) e.src = u; };
  set(img, fukubikiUrl(`drum-${drum}`));
  set(girl, fukubikiUrl(`girl-${step === 'spin' ? Math.floor(a * 7) % 2 : 0}`));
}
