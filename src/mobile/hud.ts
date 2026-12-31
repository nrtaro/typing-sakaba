// 営業中の画面のうち、Canvas ではない部分：上の帯、調達の札、打ちかけの文字、お題と繁盛記の札。
import { FAMILY_COLOR, POLICY_SEAL, policyOf, type PolicyId } from '../core/build';
import { DAY_LENGTH, DISHES, INGREDIENT_NAME, INGREDIENT_ORDER, PHASES, RANKS, TRIPS, nextRank, rankMin, type IngredientId } from '../core/shopConfig';
import type { FlickMatcher } from '../core/flick';
import { MOD } from '../core/flick';
import { SKILL_KANA } from '../core/shop';
import { darkLanternUrl } from './craft';
import { pixel, type PixelName } from './pixels';
import { ICON_INDEX } from '../ui/amber/layout';
import { paceState } from '../core/pace';
import { esc, type Icons } from './dom';
import type { MobileGame } from './game';

const div = (cls: string, tag = 'div') => {
  const e = document.createElement(tag);
  e.className = cls;
  return e;
};
/** 変わったときだけ書き換える（毎コマの作り直しを避ける） */
function put(e: HTMLElement, html: string) {
  const m = e as HTMLElement & { _h?: string };
  if (m._h !== html) { m._h = html; e.innerHTML = html; }
}
function cls(e: HTMLElement, name: string, on: boolean) {
  if (e.classList.contains(name) !== on) e.classList.toggle(name, on);
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** 打ち進んだ量（かなの数＋打ちかけの操作。続けて押している途中は、まだ数えない） */
const score = (m: FlickMatcher) => m.kanaPos + (m.needsMod ? 1 : 0);

/** 時間帯の絵（朝・昼・夜） */
const SKY: PixelName[] = ['dawn', 'sun', 'moon'];
/** 【ちょうちんが明るくなるコンボ数】 */
const LANTERN = [10, 30];

interface Named { text: string; kana: string }

export class Hud {
  readonly bar = div('hud', 'header');
  readonly chips = div('chips');
  readonly voice = div('voice');
  readonly trips = div('trips');
  readonly typed = div('typed');
  /** 残り時間の看板：時間帯の絵・残り時間・1日の進み */
  private readonly clock = div('clock');
  private readonly sky = div('sky');
  private readonly time = div('time');
  private readonly yen = div('yen');
  private readonly combo = div('combo');
  private readonly phases = div('phases');
  private readonly mark = div('mark');
  private readonly cards = new Map<string, HTMLElement>();
  private readonly home = document.createElement('button');
  /** 調達から「店に戻る」ボタン */
  get homeButton() { return this.home; }
  private missAt = -10;
  private markAt = '';
  /** 怒って帰った客の分だけ売上が減ったことを、売上の看板の下に短く出す */
  private lostAt = -10;
  private last: { shop: unknown; score: number } = { shop: null, score: 0 };
  /** 横向きのタブレットだけに出す注文の一覧（右の上の空きを使う） */
  readonly orders = div('orders');

  constructor(private readonly g: MobileGame, private readonly icons: Icons) {
    const pause = document.createElement('button');
    pause.className = 'pause';
    pause.setAttribute('aria-label', '一時停止');
    pause.innerHTML = '<i></i><i></i>';
    pause.addEventListener('click', () => { g.sound.select(); g.autoPause(); });
    let acc = 0;
    this.phases.innerHTML = PHASES.map((p, i) => {
      const s = `<span class="p${i}" style="left:${(acc / DAY_LENGTH) * 100}%;width:${(p.length / DAY_LENGTH) * 100}%"></span>`;
      acc += p.length;
      return s;
    }).join('');
    this.phases.append(this.mark);
    this.clock.append(this.sky, this.time, this.phases);
    this.bar.append(this.clock, this.yen, this.combo, pause);
    for (const t of TRIPS) {
      // 押すボタンではなく、読みを打って出発する札
      const b = div(`trip ${t.id}`);
      this.cards.set(t.id, b);
      this.trips.append(b);
    }
    this.home.className = 'home';
    this.home.addEventListener('click', () => g.tapHome());
    this.trips.append(this.home);
  }

  /** 売上の看板の下端：次のランクまでの進み（繁盛記・練習では出さない） */
  private rankBar(score: number) {
    const d = this.g.rankDiff;
    if (!d) return '';
    const up = nextRank(score, d);
    if (!up) return '<i class="next full"><s style="width:100%"></s><u>SSS</u></i>';
    const goal = score + up.need;
    const from = RANKS.map((r) => rankMin(r, d)).filter((n) => n <= score).reduce((a, b) => Math.max(a, b), 0);
    const p = Math.max(0, Math.min(1, (score - from) / Math.max(1, goal - from)));
    // 【ランク直前の知らせ】次のランクまで残り1割で光らせる
    return `<i class="next${p >= 0.9 ? ' near' : ''}" aria-label="つぎのランク${up.name}"><s style="width:${Math.round(p * 50) * 2}%"></s><u>${up.name}</u></i>`;
  }

  miss() {
    this.missAt = this.g.t;
  }

  update() {
    const g = this.g;
    const shop = g.shop;
    if (!shop) return;
    const trip = g.trip;
    const inTrip = trip?.phase === 'game' || trip?.phase === 'outro';
    const left = shop.timeLeft;
    put(this.time, clock(left));
    cls(this.clock, 'late', left < 20);
    cls(this.clock, 'beat', left <= 10 && left > 0);
    const pace = g.view.run ? null : g.view.pace;
    const st = pace === null ? 'even' : paceState(pace, g.view.paceBest);
    if (this.last.shop === shop && shop.score < this.last.score) {
      this.lostAt = g.t;
      this.yen.dataset.lost = `−${Math.round(this.last.score - shop.score).toLocaleString()}`;
    }
    this.last = { shop, score: shop.score };
    const yen = shop.score.toLocaleString();
    cls(this.yen, 'long', yen.length > 6);
    cls(this.yen, 'lost', g.t - this.lostAt < 0.9);
    put(this.yen, `<span>${pixel('coin')}<b aria-label="売上 ${yen}円">${yen}</b></span>${pace !== null && st !== 'even' ? `<em class="${st}">ベスト${st === 'ahead' ? '+' : '−'}${Math.round(Math.abs(pace)).toLocaleString()}</em>` : ''}${this.rankBar(shop.score)}`);
    const allow = shop.comboMissAllowance;
    put(this.combo, shop.combo > 1
      ? `<b>${shop.combo}</b><em>${shop.multiplier > 1 ? `×${shop.multiplier.toFixed(1)}` : 'コンボ'}</em><span class="life" aria-label="ミス猶予あと${shop.comboMissesLeft}回">${allow <= 6 ? Array.from({ length: allow }, (_, i) => `<i class="${i < shop.comboMissesLeft ? 'on' : ''}"></i>`).join('') : ''}</span>`
      : '<small>コンボ</small>');
    if (!this.combo.style.getPropertyValue('--off')) this.combo.style.setProperty('--off', `url(${darkLanternUrl()})`);
    // コンボが続くほど、ちょうちんが明るくなる（消えている → 灯る → 明るい → まぶしい）
    const lit = String(shop.combo > 1 ? 1 + LANTERN.filter((n) => shop.combo >= n).length : 0);
    if (this.combo.dataset.lit !== lit) this.combo.dataset.lit = lit;
    // 0.5%（約1秒）ごとにだけ動かす（毎コマ動かすと、そのたびに配置の計算が走る）
    const at = `${Math.round(Math.min(100, (shop.clock / DAY_LENGTH) * 100) * 2) / 2}%`;
    if (at !== this.markAt) { this.markAt = at; this.mark.style.left = at; }
    const ph = String(shop.phaseIndex);
    if (this.phases.dataset.ph !== ph) this.phases.dataset.ph = ph;
    put(this.sky, pixel(SKY[shop.phaseIndex] ?? 'moon'));
    const name = PHASES[shop.phaseIndex]?.name ?? '';
    if (this.sky.getAttribute('aria-label') !== name) this.sky.setAttribute('aria-label', name);

    // 調達の札：在庫と、足りない素材
    cls(this.trips, 'out', inTrip);
    if (inTrip && trip) {
      const gains = trip.game.result().gains;
      const got = TRIPS.find((t) => t.id === trip.game.kind)!.gives.map((id) => `${this.icons.img('icons-dishes', ICON_INDEX[id], '', 1, INGREDIENT_NAME[id])}<b>+${gains[id] ?? 0}</b>`).join('');
      // 練習では、1匹釣れるまで戻らせない（戻ると、釣り方を知らないまま先へ進んでしまう）
      const first = !!g.tutorial && !g.tutorial.gained && trip.phase === 'game';
      put(this.home, `<span class="got">${got}</span><span class="go">${first ? 'まず1匹釣ろう' : '店に戻る'}</span>`);
      cls(this.home, 'hot', !!g.tutorial?.gained);
      this.home.disabled = trip.phase !== 'game' || first;
    } else {
      const need = new Set<IngredientId>();
      for (const s of shop.seats) if (s?.state === 'wait') for (const id of shop.canMake(s.dish)) need.add(id);
      const typing = !!shop.input.typed;
      for (const t of TRIPS) {
        const b = this.cards.get(t.id)!;
        const at = shop.input.active.find((l) => l.target.id === `trip:${t.id}`)?.matcher as unknown as FlickMatcher | undefined;
        const live = !!at;
        const lucky = shop.luckyTrip() === t.id;
        const note = this.stockNote(t.gives);
        put(b, `<b><s>${at ? this.word(t.kana, at) : t.kana}</s>${t.act}</b><span>${t.gives.map((id) => {
          const n = shop.stock[id];
          return `<i class="${need.has(id) ? 'need' : n <= 2 ? 'low' : ''}">${this.icons.img('icons-dishes', ICON_INDEX[id], '', 1, INGREDIENT_NAME[id])}${n}</i>`;
        }).join('')}</span>${note ? `<u class="${note[1]}">${note[0]}</u>` : ''}${lucky ? `<em>当たり×${shop.rules.luckyMult}</em>` : ''}`);
        cls(b, 'live', live);
        cls(b, 'dim', (typing && !live) || !!shop.away || shop.noTrips || (!!shop.onlyTrip && shop.onlyTrip !== t.id));
        cls(b, 'need', t.gives.some((id) => need.has(id)));
        const got = g.view.gotTrip?.id === t.id ? g.view.gotTrip : null;
        const plus = got ? t.gives.map((id) => (got.gains[id] ? `+${got.gains[id]}` : '')).join(' ').trim() : '';
        if ((b.dataset.plus ?? '') !== plus) b.dataset.plus = plus;
      }
    }
    this.updateTyped(inTrip);
    this.updateChips();
    this.updateOrders();
    const bn = g.view.banner;
    put(this.voice, bn && !inTrip ? `<span style="color:${bn.col}">${esc(bn.text)}</span>` : '');
  }

  /** 調達の札の上に1行で出す、在庫の知らせ（届くまで ＞ 傷む ＞ 満杯） */
  private stockNote(ids: readonly IngredientId[]): [string, string] | null {
    const shop = this.g.shop!;
    const coming = ids.map((id) => ({ id, p: shop.pendingFor(id) })).filter((x) => x.p);
    if (coming.length) return [`${coming.map((x) => `+${x.p!.n}`).join(' ')} あと${Math.ceil(Math.min(...coming.map((x) => x.p!.in)))}秒`, ''];
    const rots = ids.filter((id) => shop.stock[id] > 0).map((id) => ({ id, s: shop.spoilsIn(id) })).filter((x) => x.s !== null && x.s <= 12).sort((a, b) => a.s! - b.s!)[0];
    if (rots) return [`${INGREDIENT_NAME[rots.id]}が傷む ${Math.ceil(rots.s!)}秒`, 'rot'];
    const cap = shop.rules.storageCap;
    const full = cap === null ? [] : ids.filter((id) => shop.stock[id] >= cap);
    return full.length ? [full.length === ids.length ? '満杯' : `${INGREDIENT_NAME[full[0]]}が満杯`, 'rot'] : null;
  }

  private updateOrders() {
    if (!this.orders.offsetParent) return;
    const shop = this.g.shop!;
    const list = shop.seats.filter((s) => s?.state === 'wait').sort((a, b) => a!.wait - b!.wait);
    put(this.orders, `<b>注文 ${list.length}件${shop.queue.length ? `・外で${shop.queue.length}人待ち` : ''}</b>${list.map((s) => {
      const p = Math.max(0, Math.round((s!.wait / s!.maxWait) * 20) * 5);
      return `<p class="${p <= 30 ? 'red' : ''}"><span><small>${s!.dish.kana}</small>${esc(s!.dish.text)}</span><i>${INGREDIENT_ORDER.filter((id) => s!.dish.need[id]).map((id) => `<em class="${shop.stock[id] < s!.dish.need[id]! ? 'need' : ''}">${this.icons.img('icons-dishes', ICON_INDEX[id])}×${s!.dish.need[id]}</em>`).join('')}</i><s style="width:${p}%"></s></p>`;
    }).join('')}`);
  }

  /** 打ちかけの言葉。候補が1つに決まったら、読みを大きく出して次の字を示す */
  private updateTyped(inTrip: boolean) {
    const g = this.g;
    const input = inTrip ? g.trip!.game.input : g.shop!.input;
    const act = input.active as { target: { id: string; kana: string }; matcher: unknown }[];
    cls(this.typed, 'miss', g.t - this.missAt < 0.25);
    if (act.length) cls(this.typed, 'first', false);
    if (!act.length) {
      // れんしゅうでは、打ち始めのキーも光らせる（素材が足りない手順では「つり」）
      const t = g.tutorial;
      g.pad.guide(t && !t.gained ? (t.step === 'lack' && g.shop!.seats.some((x) => x?.state === 'wait') ? 'つ' : g.nextKey()) : t?.step === 'serve2' ? g.nextKey() : null, !!t);
      const s = g.shop!;
      const waiting = s.seats.some((x) => x?.state === 'wait');
      // 出せる注文が1つもないときは、打つことではなく調達を案内する
      const canServe = s.seats.some((x) => x?.state === 'wait' && !s.canMake(x.dish).length);
      const first = !inTrip && g.view.guide === 'order' && canServe;
      // 手が止まる場面だけ、することを短く出す
      const idle = t?.step === 'lack' ? '「つり」と打とう' : !waiting || canServe || s.noTrips ? '' : this.lackText();
      cls(this.typed, 'lack', !first && !!idle && !inTrip && !s.away);
      g.pad.mark(null);
      cls(this.typed, 'first', first);
      put(this.typed, `<small>${inTrip || s.away ? '' : first ? '札の読みを打って、料理を出そう！' : idle}</small>`);
      return;
    }
    // 同じキーから始まる言葉が並ぶときは、いちばん進んだものだけを見せる
    const far = Math.max(...act.map((x) => score(x.matcher as FlickMatcher)));
    const shown = act.filter((x) => score(x.matcher as FlickMatcher) === far);
    const top = shown[0];
    const m = top.matcher as FlickMatcher;
    const one = shown.length === 1;
    g.pad.mark(shown.map((x) => (x.matcher as FlickMatcher).mod).find((x) => x) ?? null);
    const kana = top.target.kana;
    put(this.typed, one
      ? `${this.nameOf(top.target.id, inTrip) ? `<em>${esc(this.nameOf(top.target.id, inTrip))}</em>` : ''}<span class="${kana.length > 9 ? 'long' : ''}">${this.word(kana, m)}</span>`
      : `<span class="multi">${shown.slice(0, 3).map((x) => `<b>${this.word(x.target.kana, x.matcher as FlickMatcher)}</b>`).join('')}</span>`);
    // 候補が分かれている間は、次のキーが同じときだけ光らせる（片方だけを光らせると、もう片方を打つ人を迷わせる）
    const same = shown.every((x) => (x.matcher as FlickMatcher).strokes[0] === m.strokes[0]);
    g.pad.guide(same ? m.strokes[0] : null, g.tutorial !== null || g.shop!.difficulty.id === 'easy' || m.strokes[0] === MOD);
  }

  /** 出せる注文がないとき：いちばん急ぐ注文に足りない素材と、取りに行く先を1つだけ示す */
  private lackText() {
    const s = this.g.shop!;
    const go = (id: IngredientId) => TRIPS.find((t) => t.gives.includes(id) && (!s.onlyTrip || s.onlyTrip === t.id));
    const list = s.seats.filter((x) => x?.state === 'wait').sort((a, b) => a!.wait - b!.wait).flatMap((x) => s.canMake(x!.dish));
    // 届くのを待っている素材は、取りに行かせない
    const id = list.find((x) => go(x) && !s.pendingFor(x));
    return id ? `<span class="ph">${INGREDIENT_NAME[id]}がない！</span><span class="ph"><mark>${go(id)!.kana}</mark>と打とう</span>` : '';
  }

  /** 打ち終えた字・次の字・残りの字。濁点などを待つ字は、金色に光らせる */
  private word(kana: string, m: FlickMatcher) {
    const n = m.kanaPos;
    return `<i>${kana.slice(0, n)}</i><u${m.mod ? ` class="mod"` : ''}>${kana[n] ?? ''}</u>${kana.slice(n + 1)}`;
  }

  /** 打っている言葉の漢字の名前（読みと同じなら出さない） */
  private nameOf(id: string, inTrip: boolean): string {
    const g = this.g;
    const game = inTrip ? g.trip!.game as unknown as { word?: Named | null; lot?: { word: Named }; prey?: { id: string; word: Named }[]; sprouts?: { id: string; word: Named }[] } : null;
    const w: Named | null | undefined = game ? game.prey?.find((p) => p.id === id)?.word ?? game.sprouts?.find((s) => s.id === id)?.word ?? game.lot?.word ?? game.word
      : id.startsWith('seat:') ? g.shop!.seats[Number(id.slice(5))]?.dish
        : id.startsWith('trip:') ? { text: TRIPS.find((t) => `trip:${t.id}` === id)?.act ?? '', kana: '' } : null;
    return w && w.text.replace(/！/g, '') !== w.kana ? w.text : '';
  }

  /** お題の札・繁盛記の目標と方針 */
  private updateChips() {
    const g = this.g;
    const shop = g.shop!;
    const r = shop.rules;
    const out: string[] = [];
    const chip = (t: string, c = '') => out.push(`<span class="${c}">${t}</span>`);
    const run = g.view.run;
    if (run) {
      const done = shop.score >= run.goal;
      out.push(`<div class="goal ${done ? 'done' : ''}"><s style="width:${Math.min(100, (shop.score / Math.max(1, run.goal)) * 100)}%"></s><b>${run.day + 1}日目</b>${done ? `<span class="wide">目標</span>突破！ +${(shop.score - run.goal).toLocaleString()}` : `<span>目標まで&nbsp;</span><u>あと${(run.goal - shop.score).toLocaleString()}円</u>`}</div>`);
      if (run.owned.length) {
        out.push(`<div class="seals">${run.owned.map((o) => {
          const hot = g.view.time - (run.fired[o.id as PolicyId] ?? -10) < 0.5;
          const p = policyOf(o.id);
          return `<span class="${hot ? 'hot' : ''}" style="--c:${FAMILY_COLOR[p.family]}">${POLICY_SEAL[o.id]}<sub>${o.lv}</sub></span>`;
        }).join('')}</div>`);
      }
      if (shop.fever) chip(`大入り ${Math.ceil(shop.feverUntil - shop.clock)}秒`, 'gold');
      if (shop.fresh > 0) chip(`とれたて あと${Math.ceil(shop.fresh)}秒`, 'gold');
      if (shop.extra > 0 && shop.clock >= DAY_LENGTH) chip('延長営業中', 'gold');
      const b = shop.build;
      if (b && b.heatCap > 1 && shop.heat > 0) chip(`熱 ×${(1 + shop.heat).toFixed(1)}`, 'red');
      if (b && b.ippatsuMult > 1 && shop.input.typed) chip(shop.wordMisses ? '一発 ×0.8' : `一発 ×${b.ippatsuMult}`, shop.wordMisses ? 'red' : 'gold');
      if (b && b.lowMult > 1) chip(`見栄×${b.lowMult}：${shop.scarcest().map((id) => INGREDIENT_NAME[id]).join('・')}`);
    }
    // 調達中は、場面を隠さないように店の知らせだけにする
    if (g.trip?.phase === 'game' || g.trip?.phase === 'outro') {
      const waiting = r.awayWaitRate > 0 ? shop.seats.filter((x) => x?.state === 'wait') : [];
      const worst = Math.min(1, ...waiting.map((x) => x!.wait / x!.maxWait));
      put(this.chips, waiting.length ? `<span class="${worst < 0.3 ? 'red' : ''}">店で${waiting.length}人が待っている${worst < 0.3 ? '！' : ''}</span>` : '');
      return;
    }
    if (shop.queue.length) chip(`待ち ${shop.queue.length}人`, shop.queue.length > 1 ? 'wait red' : 'wait');
    if (g.tutorial) chip('練習中', 'gold');
    if (r.storageCap !== null) chip(`倉庫は${r.storageCap}個まで`);
    if (r.awayWaitRate > 0) chip('調達中も待ち時間が減る', 'red');
    if (r.spillEvery !== null) chip(`こぼすまで あと${r.spillEvery - shop.missSinceSpill}ミス`);
    if (r.deliveryDelay > 0) chip(`素材が届くまで${r.deliveryDelay}秒`);
    if (r.spoilAfter !== null) chip(`素材は${r.spoilAfter}秒で傷む`);
    if (r.banquets.length) {
      const next = shop.banquetsLeft[0];
      if ([...shop.seats, ...shop.queue].some((x) => x?.banquet && x.state !== 'eat')) chip('宴会のお客が来店中！ 売上2倍', 'gold');
      else if (next) {
        const d = DISHES.find((x) => x.id === next.dish)!;
        chip(`宴会まで ${clock(Math.max(0, next.at - shop.clock))}「${d.text}」${INGREDIENT_ORDER.filter((id) => d.need[id]).map((id) => `${this.icons.img('icons-dishes', ICON_INDEX[id])}${d.need[id]}`).join('')}`);
      }
    }
    for (const s of ['shinagire', 'hiden'] as const) {
      if (r[s] <= 0) continue;
      if (s === 'hiden' && shop.hidenArmed) chip('秘伝の味：次の1皿が2倍！', 'gold');
      else chip(`「${SKILL_KANA[s]}」${s === 'hiden' ? 'で次の1皿2倍' : 'で注文を断る'} あと${shop.skillLeft(s)}`, shop.canUseSkill(s) ? 'use' : 'off');
    }
    if (r.comboMissAllowance !== null) chip(g.view.time - g.view.breakAt < 1.2 ? 'コンボが切れた！' : 'ノーミスの日', g.view.time - g.view.breakAt < 1.2 ? 'red' : '');
    put(this.chips, out.join(''));
  }
}
