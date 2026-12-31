// お祝いの場面の部品：のれん・判子・喜ぶ家族・繁盛記の道
import type { Family } from '../core/build';
import type { NorenRank } from '../core/run';
import { roadUrl } from './craft';
import type { Icons } from './dom';

/** 方針の種類の色。PC版の色は暗い木の画面では蛍光色に見えるので、スマホ版は染めた布の色にする */
export const FAMILY_CLOTH: Record<Family, string> = { chain: '#3f6a70', combo: '#8c4a55', trip: '#4f6b45', stock: '#8a5a2c', guest: '#5f4f78' };

export const noren = (r: NorenRank, cls = '') => `<div class="noren ${cls}" style="--cloth:${r.cloth};--dark:${r.dark};--mark:${r.mark}"><i>繁</i><i>盛</i><i>記</i></div>`;

/** 【喜ぶコマ】ふだんの顔 → 笑顔（おやじは皿を掲げて片目をつぶる） */
const GLAD = { wife: [0, 1], master: [8, 10], daughter: [0, 1] } as const;

/** じゅうたんの上に並ぶ家族。glad のときは、順に跳ねて喜ぶ */
export function crew(icons: Icons, glad: boolean, seal = '') {
  const one = (who: keyof typeof GLAD) => `<span class="${who}">${icons.img(`family-${who}`, GLAD[who][0], 'k0')}${glad ? icons.img(`family-${who}`, GLAD[who][1], 'k1') : ''}</span>`;
  return `<div class="crew${glad ? ' glad' : ''}">${one('wife')}${one('master')}${one('daughter')}${seal}</div>`;
}

/** 朱の判子 */
export const seal = (text: string, cls = '') => `<b class="seal ${cls}"><i>${text}</i></b>`;

/** 4日間の道。done は、灯りのともった店の数−1（いまいる日） */
export function road(icons: Icons, day: number, days: number, sales: string[]) {
  return `<div class="road" role="img" aria-label="${days}日のうち${day + 1}日目"><img class="scene" src="${roadUrl(day)}" alt="" draggable="false">
    <span class="walk" style="left:${((22.5 + day * 45) / 180) * 100}%">${icons.img('family-wife', 4)}${icons.img('family-master', 4)}${icons.img('family-daughter', 4)}</span>
    <ol>${Array.from({ length: days }, (_, i) => `<li class="${i < day ? 'done' : i === day ? 'now' : ''}">${i + 1}日目<small>${sales[i] ?? ''}</small></li>`).join('')}</ol></div>`;
}
