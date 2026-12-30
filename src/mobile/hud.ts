// 営業中の画面のうち、Canvas ではない部分：上の帯、調達の札、打ちかけの文字、お題と繁盛記の札。
import { FAMILY_COLOR, policyOf, type PolicyId } from '../core/build';
import { DAY_LENGTH, DISHES, INGREDIENT_NAME, INGREDIENT_ORDER, PHASES, TRIPS, type IngredientId } from '../core/shopConfig';
import type { FlickMatcher } from '../core/flick';
import { MOD, strokesFor } from '../core/flick';
import { SKILL_KANA } from '../core/shop';
import { ICON_INDEX } from '../ui/amber/layout';
import { paceState } from '../core/pace';
import { POLICY_SEAL } from '../core/build';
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

export class Hud {
  readonly bar = div('hud', 'header');
  readonly chips = div('chips');
  readonly voice = div('voice');
  readonly trips = div('trips');
  readonly typed = div('typed');
  private readonly time = div('time');
  private readonly yen = div('yen');
  private readonly combo = div('combo');
  private readonly phases = div('phases');
  private readonly mark = div('mark');
  private readonly cards = new Map<string, HTMLButtonElement>();
  private readonly home = document.createElement('button');
  private missAt = -10;

  constructor(private readonly g: MobileGame, private readonly icons: Icons) {
    const pause = document.createElement('button');
    pause.className = 'pause';
    pause.setAttribute('aria-label', '一時停止');
    pause.innerHTML = '<i></i><i></i>';
    pause.addEventListener('click', () => { g.sound.select(); g.autoPause(); });
    let acc = 0;
    this.phases.innerHTML = PHASES.map((p, i) => {
      const s = `<span class="p${i}" style="left:${(acc / DAY_LENGTH) * 100}%;width:${(p.length / DAY_LENGTH) * 100}%">${p.name}</span>`;
      acc += p.length;
      return s;
    }).join('');
    this.phases.append(this.mark);
    this.bar.append(this.time, this.yen, this.combo, pause, this.phases);
    for (const t of TRIPS) {
      const b = document.createElement('button');
      b.className = `trip ${t.id}`;
      b.addEventListener('click', () => g.tapTrip(t.id));
      this.cards.set(t.id, b);
      this.trips.append(b);
    }
    this.home.className = 'home';
    this.home.addEventListener('click', () => g.tapHome());
    this.trips.append(this.home);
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
    put(this.time, `<small>残り</small>${clock(left)}`);
    cls(this.time, 'late', left < 20);
    cls(this.time, 'beat', left <= 10 && left > 0);
    const pace = g.view.run ? null : g.view.pace;
    const st = pace === null ? 'even' : paceState(pace, g.view.paceBest);
    put(this.yen, `${shop.score.toLocaleString()}<small>円</small>${pace !== null && st !== 'even' ? `<em class="${st}">ベスト${st === 'ahead' ? '+' : '−'}${Math.round(Math.abs(pace)).toLocaleString()}</em>` : ''}`);
    const allow = shop.comboMissAllowance;
    put(this.combo, shop.combo > 1
      ? `<b>${shop.combo}</b>コンボ${shop.multiplier > 1 ? `<em>×${shop.multiplier.toFixed(1)}</em>` : ''}<span class="life" aria-label="ミス猶予あと${shop.comboMissesLeft}回">${allow <= 6 ? Array.from({ length: allow }, (_, i) => `<i class="${i < shop.comboMissesLeft ? 'on' : ''}"></i>`).join('') : ''}</span>`
      : '');
    cls(this.combo, 'hot', shop.combo >= 10);
    this.mark.style.left = `${Math.min(100, (shop.clock / DAY_LENGTH) * 100)}%`;
    const ph = String(shop.phaseIndex);
    if (this.phases.dataset.ph !== ph) this.phases.dataset.ph = ph;

    // 調達の札：在庫と、足りない素材
    cls(this.trips, 'out', inTrip);
    if (inTrip && trip) {
      const gains = trip.game.result().gains;
      const got = TRIPS.find((t) => t.id === trip.game.kind)!.gives.map((id) => `${this.icons.img('icons-dishes', ICON_INDEX[id], '', 1, INGREDIENT_NAME[id])}<b>+${gains[id] ?? 0}</b>`).join('');
      put(this.home, `<span class="got">${got}</span><span class="go">店に戻る</span>`);
      cls(this.home, 'hot', !!g.tutorial?.gained);
      this.home.disabled = trip.phase !== 'game';
    } else {
      const need = new Set<IngredientId>();
      for (const s of shop.seats) if (s?.state === 'wait') for (const id of shop.canMake(s.dish)) need.add(id);
      const typing = !!shop.input.typed;
      for (const t of TRIPS) {
        const b = this.cards.get(t.id)!;
        const live = shop.input.active.some((l) => l.target.id === `trip:${t.id}`);
        const lucky = shop.luckyTrip() === t.id;
        put(b, `${this.icons.img(`family-${t.who}`, 0, 'face', 0.42)}<b>${t.kana}</b><span>${t.gives.map((id) => {
          const n = shop.stock[id];
          const coming = shop.pendingFor(id);
          const rots = n > 0 ? shop.spoilsIn(id) : null;
          const full = shop.rules.storageCap !== null && n >= shop.rules.storageCap;
          return `<i class="${need.has(id) ? 'need' : n <= 2 ? 'low' : ''}">${this.icons.img('icons-dishes', ICON_INDEX[id], '', 1, INGREDIENT_NAME[id])}${n}${coming ? `<u>+${coming.n}…${Math.ceil(coming.in)}秒</u>` : rots !== null && rots <= 12 ? `<u class="rot">傷む${Math.ceil(rots)}秒</u>` : full ? '<u>満</u>' : ''}</i>`;
        }).join('')}</span>${lucky ? `<em>当たり×${shop.rules.luckyMult}</em>` : ''}`);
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
    const bn = g.view.banner;
    put(this.voice, bn && !inTrip ? `<span style="color:${bn.col}">${esc(bn.text)}</span>` : '');
  }

  /** 打ちかけの言葉。候補が1つに決まったら、読みを大きく出して次の字を示す */
  private updateTyped(inTrip: boolean) {
    const g = this.g;
    const input = inTrip ? g.trip!.game.input : g.shop!.input;
    const act = input.active as { target: { id: string; kana: string }; matcher: unknown }[];
    cls(this.typed, 'miss', g.t - this.missAt < 0.25);
    if (!act.length) {
      // れんしゅうでは、打ち始めのキーも光らせる（素材が足りない手順では「つり」）
      const t = g.tutorial;
      g.pad.guide(t && !t.gained ? (t.step === 'lack' && g.shop!.seats.some((x) => x?.state === 'wait') ? 'つ' : g.nextKey()) : t?.step === 'serve2' ? g.nextKey() : null, !!t);
      const s = g.shop!;
      const waiting = s.seats.some((x) => x?.state === 'wait');
      put(this.typed, `<small>${inTrip ? '出てきた言葉をはじこう' : waiting ? '注文の読みをはじくと、料理が出る' : s.away ? '' : 'お客さんを待っています…'}</small>`);
      return;
    }
    const m = act[0].matcher as FlickMatcher;
    const one = act.length === 1;
    const kana = act[0].target.kana;
    const pos = m.kanaPos;
    const next = kana[pos] ?? '';
    const base = strokesFor(next)?.[0] ?? next;
    put(this.typed, one
      ? `<span class="${kana.length > 9 ? 'long' : ''}"><i>${kana.slice(0, pos)}</i><u${m.needsMod ? ' class="mod"' : ''}>${next}</u>${kana.slice(pos + 1)}</span>${m.needsMod ? `<small class="how">${base}→${next}</small>` : ''}`
      : `<span><i>${kana.slice(0, pos)}</i>${m.needsMod ? base : ''}</span><small>${act.length}つの候補</small>`);
    g.pad.guide(one || m.needsMod ? m.strokes[0] : null, g.tutorial !== null || g.shop!.difficulty.id === 'easy' || m.strokes[0] === MOD);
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
      out.push(`<div class="goal ${done ? 'done' : ''}"><s style="width:${Math.min(100, (shop.score / Math.max(1, run.goal)) * 100)}%"></s><b>${run.day + 1}日目</b>${done ? `目標突破！ +${(shop.score - run.goal).toLocaleString()}` : `目標まで あと${(run.goal - shop.score).toLocaleString()}円`}</div>`);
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
    if (g.tutorial) chip('れんしゅう中・時計は止まっています', 'gold');
    if (r.storageCap !== null) chip(`倉庫は${r.storageCap}個まで`);
    if (r.awayWaitRate > 0) chip('調達中もお客が待つ', 'red');
    const lucky = shop.luckyTrip();
    if (lucky) chip(`当たり：${TRIPS.find((t) => t.id === lucky)!.text} ×${r.luckyMult}`, 'gold');
    if (r.spillEvery !== null) chip(`こぼすまで あと${r.spillEvery - shop.missSinceSpill}ミス`);
    if (r.refillChance > 0) chip('おかわり注文あり');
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
