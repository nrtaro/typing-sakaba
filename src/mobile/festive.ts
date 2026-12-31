// お祝いの場面の部品：のれん・判子・喜ぶ家族・繁盛記の4日間
import type { Family } from '../core/build';
import type { NorenRank } from '../core/run';
import roomUrl from '../../assets/amber-v4/bg-tavern-night.webp?url';
import { decorUrl } from './craft';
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

/** 突破した日数ごとの、店のようす */
const GROWN = ['', 'お客が増えて、店に旗を飾った！', 'さらに増えて、ちょうちんを下げた！', '満席で「大入」の札を掲げた！'];
/** 席の位置（店の絵の座標。床の高さは足元）。手前の列は奥の列の間に置く */
const SEATS = [[222, 137], [300, 137], [378, 137], [212, 178], [300, 178], [388, 178]] as const;
/** 埋まっていく席の順 */
const FILL = [1, 3, 5, 0, 2, 4];

/**
 * 4日間で育つ、いつもの自分の店。突破した日が増えるほど、飾りと客が増える。
 * 以前は4軒の店が並ぶ道だったが、日ごとに別の酒場へ移るように見えるため、同じ店の中を見せる形にした。
 * smile：客の見た目（0〜6）から、笑顔のコマの番号を返す
 */
export function growth(icons: Icons, cleared: number, days: number, notes: string[], smile: (look: number) => number) {
  const at = (x: number, y: number, h: number) => `style="left:${(x / 480) * 100}%;bottom:${((190 - y) / 172) * 100}%;height:${(h / 172) * 100}%"`;
  const put = (img: string, x: number, y: number, h: number, cls = '') => `<span class="at ${cls}" ${at(x, y, h)}>${img}</span>`;
  const full = FILL.slice(0, cleared * 2);
  const seats = SEATS.map(([x, y], i) => {
    const n = full.indexOf(i);
    return `${n >= 0 ? put(icons.img('guests-seated', smile(n)), x, y - 11, 27, n >= cleared * 2 - 2 ? 'come' : '') : ''}${put(icons.img('props-actions', 8), x, y, 20)}`;
  });
  return `<div class="growth"><div class="room" role="img" aria-label="${cleared}日目を突破した、いつもの店">
      <img class="bg" src="${roomUrl}" alt="" draggable="false"><img class="deco" src="${decorUrl(cleared)}" alt="" draggable="false">
      ${cleared >= 3 ? '<b class="oiri">大入</b>' : ''}
      ${put(icons.img('family-master', 0, '', 0.62), 76, 114, 34)}${seats.slice(0, 3).join('')}${put(icons.img('family-wife', 1), 166, 170, 50)}${put(icons.img('family-daughter', 1), 256, 168, 47)}${seats.slice(3).join('')}</div>
    <p class="say">${GROWN[cleared] ?? ''}</p>
    <ol>${Array.from({ length: days }, (_, i) => `<li class="${i < cleared ? 'done' : i === cleared ? 'now' : ''}"${i === cleared ? ' aria-current="step"' : ''}><b>${i + 1}日目</b><small>${notes[i] ?? ''}</small></li>`).join('')}</ol></div>`;
}
