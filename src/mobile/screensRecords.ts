// きろく：実績と会話・シール帳・プロフィール（飾り）
import { ACHIEVEMENTS, GROUP_NAME, currentStreak, longestStreak } from '../core/achievements';
import { ITEMS, LINKS, SERIES, itemById, owns, seriesComplete, type Equip, type Item } from '../core/collection';
import { jstDate } from '../core/daily';
import type { FamilyId } from '../core/shopConfig';
import { DECOR_KEYS } from '../ui/game';
import { plateUrl, titleOf } from '../ui/nameplate';
import { rewardText } from '../ui/screens/records';
import { STAR_COLOR } from '../ui/screens/fukubiki';
import { sheetUrl, stickerUrl } from '../ui/stickerArt';
import { esc } from './dom';
import type { MobileUI } from './ui';
import { tap } from './screens';

const LABEL = ['前の言葉', 'つなぎ', '後ろの言葉', 'プレート', '入力の音'];
const WHO: Record<string, FamilyId> = { おやじ: 'master', 女将: 'wife', 看板娘: 'daughter' };

/** 名札の見本。絵の両端の形を保って横に伸ばす */
export function plate(id: string | null, name: string, title: string | null = null) {
  const p = id ? itemById(id) : undefined;
  const style = p ? `color:${p.plate?.text ?? '#3a2414'};border-image-source:url(${plateUrl(p.id)});background:${p.plate?.bg ?? 'none'}` : '';
  return `<div class="plate${p ? ' art' : ''}" style="${style}">${title ? `<small>${esc(title)}</small>` : ''}<b>${esc(name)}</b></div>`;
}

const label = (row: number, id: string | null) => {
  if (DECOR_KEYS[row] === 'link') return { text: LINKS.find((l) => l.id === id)?.text || '（なし）', col: '#f2efe2' };
  const it = id ? itemById(id) : undefined;
  return it ? { text: it.name, col: STAR_COLOR[it.star] } : { text: 'なし', col: '#b9aa9e' };
};

let sel: string | null = null;

export function buildRecords({ g, sheet, icons }: MobileUI) {
  const v = g.recordsView;
  const r = g.records;
  if (!v || !r) return;
  const close = tap(g, () => { sel = null; g.mode = 'title'; });
  if (v.reading !== null) {
    const i = v.reading;
    const a = ACHIEVEMENTS[i];
    const go = (d: number) => {
      for (let k = i + d; k >= 0 && k < ACHIEVEMENTS.length; k += d) if (r.unlocked[ACHIEVEMENTS[k].id]) return () => { v.sel = k; g.openDialogue(k); };
      return null;
    };
    const prev = go(-1);
    const next = go(1);
    sheet.show(`read${i}`, i, (u) => u.page(a.title, tap(g, () => { v.reading = null; }), `<p class="lead">${GROUP_NAME[a.group]}・第${a.no}話</p>${a.scene ? `<p class="scene">${esc(a.scene)}</p>` : ''}${a.lines.map((l) => `<div class="line ${WHO[l.who] ?? ''}">${WHO[l.who] ? icons.img(`family-${WHO[l.who]}`, 0, 'face', 0.42) : ''}<p><small>${esc(l.who)}</small>${esc(l.text)}</p></div>`).join('')}`,
      `${u.btn('‹ 前の話', prev ?? (() => {}), { off: !prev })}${u.btn('次の話 ›', next ?? (() => {}), { off: !next })}`));
    return;
  }
  const tabs = (u: typeof sheet) => `<div class="tabs">${([['achievements', '実績'], ['stickers', 'シール帳'], ['decor', 'プロフィール']] as const).map(([id, t]) => u.btn(t, () => g.setRecordsTab(id), { cls: 'tab', pressed: v.tab === id })).join('')}</div>`;
  const c = g.collection;
  if (v.tab === 'stickers' && c) {
    const s = SERIES[v.series];
    const items = ITEMS.filter((i) => i.sticker?.series === s.id).sort((a, b) => a.sticker!.slot - b.sticker!.slot);
    const own = (i: Item) => owns(c, r.unlocked, i.id);
    const done = seriesComplete(c, r.unlocked, s.id);
    const turn = (d: number) => tap(g, () => { v.series = (v.series + d + SERIES.length) % SERIES.length; });
    sheet.show('records', ['stickers', v.series, items.filter(own).length], (u) => u.page('記録', close, `${tabs(u)}
      <div class="turnpage">${u.btn('‹', turn(-1), { cls: 'step', label: '前のシリーズ' })}<b>${s.name}<small>${items.filter(own).length} / 9${done ? '　完成！' : ''}</small></b>${u.btn('›', turn(1), { cls: 'step', label: '次のシリーズ' })}</div>
      <div class="stickers" style="background-image:url(${sheetUrl(s.id, done)})">${items.map((i) => `<div class="${own(i) ? '' : 'none'}"><img src="${stickerUrl(i.id)}" alt="${own(i) ? esc(i.name) : 'まだ持っていないシール'}" loading="lazy"></div>`).join('')}</div>
      <ol class="names">${items.map((i) => `<li><span>${own(i) ? esc(i.name) : '？？？'}</span><small>${typeof i.source === 'object' ? `実績：${esc(ACHIEVEMENTS.find((a) => typeof i.source === 'object' && a.id === i.source.achievement)?.title ?? '繁盛記')}` : `福引 ☆${i.star}`}</small></li>`).join('')}</ol>`));
    return;
  }
  if (v.tab === 'decor' && c) {
    const e = c.equip;
    const p = v.picker;
    if (p) {
      const key = DECOR_KEYS[p.row];
      const opts = g.decorOptions(p.row);
      sheet.show(`pick${p.row}`, [e, opts.length], (u) => u.page(`${LABEL[p.row]}をえらぶ`, tap(g, () => { v.picker = null; }), `${opts.filter(Boolean).length ? '' : '<p class="empty">福引や実績で手に入ります</p>'}<div class="opts">${opts.map((id) => {
        const { text, col } = label(p.row, id);
        return u.btn(key === 'plate' && id ? plate(id, text) : `<span style="color:${col}">${esc(text)}</span>`, () => { g.setDecor({ [key]: id } as Partial<Equip>); if (key === 'sound') g.sound.key(3); else g.sound.select(); }, { cls: 'opt', pressed: e[key] === id });
      }).join('')}</div>${key === 'sound' ? '<p class="note">押すと音が鳴って、そのまま付きます</p>' : ''}`));
      return;
    }
    const name = g.settings.rankingName;
    sheet.show('records', ['decor', e, name, g.decorMessage], (u) => u.page('記録', close, `${tabs(u)}
      <div class="panel center"><small>ランキングでの見え方</small>${plate(e.plate, name || '店主', titleOf(g.currentDecoration()))}${(e.front && !e.back) || (!e.front && e.back) ? '<p class="note">前と後ろの言葉がそろうと二つ名になります</p>' : ''}</div>
      ${DECOR_KEYS.map((key, row) => {
        const { text, col } = label(row, e[key]);
        const n = g.decorOptions(row).filter(Boolean).length;
        return u.btn(`<span>${LABEL[row]}<small>${n}個</small></span><b style="color:${col}">${esc(text)}</b><i>›</i>`, tap(g, () => { v.picker = { row, sel: 0 }; }), { cls: 'line-btn' });
      }).join('')}
      ${u.btn(`<span>名前</span><b>${esc(name || '未設定')}</b><i>›</i>`, tap(g, () => g.openProfileName()), { cls: 'line-btn' })}
      ${g.decorMessage ? `<p class="lead ok">${esc(g.decorMessage)}</p>` : ''}`, u.btn('今日のランキングに反映', () => { void g.applyDecorationToRanking(); }, { cls: 'b main' })));
    return;
  }
  const open = ACHIEVEMENTS.filter((a) => r.unlocked[a.id]).length;
  const stats = [['営業', `${r.plays.toLocaleString()}回`], ['出した料理', `${r.served.toLocaleString()}皿`], ['営業日', `${r.days.length}日`], ['連続', `${currentStreak(r.days, jstDate())}日`], ['最長の連続', `${longestStreak(r.days)}日`], ['大物の魚', `${r.bigFish}匹`], ['鉄角ジカ', `${r.deer}頭`], ['実績', `${open}/${ACHIEVEMENTS.length}`]];
  sheet.show('records', ['ach', sel, r.read.length, open, r.plays], (u) => u.page('記録', close, `${tabs(u)}
    <div class="stats four">${stats.map(([k, n]) => `<div><b>${n}</b><small>${k}</small></div>`).join('')}</div>
    <div class="achs">${ACHIEVEMENTS.map((a, i) => {
      const got = !!r.unlocked[a.id];
      const p = a.progress?.(r);
      const cur = sel === a.id;
      return `<div class="ach ${got ? 'got' : ''}">${u.btn(`<i>${String(a.no).padStart(2, '0')}</i><b>${esc(a.title)}${got && !r.read.includes(a.id) ? '<sup>NEW</sup>' : ''}</b><small>${got ? '達成' : p ? `${Math.min(p.now, p.goal).toLocaleString()}/${p.goal.toLocaleString()}` : '条件しだい'}</small>`, tap(g, () => { sel = cur ? null : a.id; }), { cls: 'head', pressed: cur })}
        ${cur ? `<div class="more"><p>${esc(a.condition)}</p><p class="gift">${esc(rewardText(a.id, got).replace('打鍵音', '入力の音'))}</p>${got ? u.btn('会話を読む', () => { v.sel = i; g.openDialogue(i); }, { cls: 'b main' }) : '<p class="note">達成すると、家族の会話が読めます</p>'}</div>` : ''}</div>`;
    }).join('')}</div>`));
}
