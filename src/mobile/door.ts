// 最初のロード画面：灯りの落ちた開店前の店内。読み込みに合わせて暖炉とランタンの火が1つずつともり、
// 全部ともると、同じ位置に看板があるタイトルへそのままつながる。
// 絵は本編の店内と家族。字は書体の読み込みを待たないよう、16×16 のドット絵で持つ。
import './door.css';
import roomUrl from '../../assets/amber-v4/bg-tavern-night.webp?url';
import crewUrl from '../../assets/mobile/door-crew.webp?url';

const GLYPH: Record<string, string> = {
  'タ': 'M7 0h2v1h-2zM7 1h2v1h-2zM6 2h2v1h-2zM6 3h8v1h-8zM5 4h2v1h-2zM13 4h1v1h-1zM4 5h2v1h-2zM13 5h1v1h-1zM3 6h2v1h-2zM13 6h1v1h-1zM2 7h2v1h-2zM5 7h2v1h-2zM12 7h1v1h-1zM1 8h2v1h-2zM6 8h3v1h-3zM12 8h1v1h-1zM8 9h2v1h-2zM11 9h1v1h-1zM9 10h2v1h-2zM9 11h2v1h-2zM8 12h2v1h-2zM5 13h4v1h-4zM2 14h4v1h-4z',
  'イ': 'M13 0h1v1h-1zM12 1h1v1h-1zM11 2h1v1h-1zM10 3h1v1h-1zM9 4h2v1h-2zM8 5h3v1h-3zM7 6h4v1h-4zM5 7h3v1h-3zM9 7h2v1h-2zM3 8h3v1h-3zM9 8h2v1h-2zM1 9h3v1h-3zM9 9h2v1h-2zM9 10h2v1h-2zM9 11h2v1h-2zM9 12h2v1h-2zM9 13h2v1h-2zM9 14h2v1h-2z',
  'ピ': 'M11 0h2v1h-2zM1 1h2v1h-2zM10 1h1v1h-1zM13 1h1v1h-1zM1 2h2v1h-2zM10 2h1v1h-1zM13 2h1v1h-1zM1 3h2v1h-2zM11 3h2v1h-2zM1 4h2v1h-2zM9 4h1v1h-1zM1 5h2v1h-2zM7 5h2v1h-2zM1 6h2v1h-2zM4 6h4v1h-4zM1 7h4v1h-4zM1 8h2v1h-2zM1 9h2v1h-2zM1 10h2v1h-2zM1 11h2v1h-2zM1 12h2v1h-2zM2 13h10v1h-10z',
  'ン': 'M2 2h1v1h-1zM3 3h2v1h-2zM13 3h1v1h-1zM5 4h2v1h-2zM13 4h1v1h-1zM7 5h1v1h-1zM13 5h1v1h-1zM12 6h1v1h-1zM12 7h1v1h-1zM11 8h1v1h-1zM10 9h1v1h-1zM9 10h1v1h-1zM7 11h2v1h-2zM5 12h2v1h-2zM2 13h3v1h-3z',
  'グ': 'M6 0h1v1h-1zM10 0h1v1h-1zM12 0h1v1h-1zM6 1h1v1h-1zM11 1h1v1h-1zM13 1h1v1h-1zM5 2h1v1h-1zM12 2h1v1h-1zM14 2h1v1h-1zM5 3h8v1h-8zM4 4h1v1h-1zM12 4h1v1h-1zM4 5h1v1h-1zM12 5h1v1h-1zM3 6h1v1h-1zM11 6h1v1h-1zM2 7h1v1h-1zM11 7h1v1h-1zM1 8h1v1h-1zM10 8h1v1h-1zM10 9h1v1h-1zM9 10h1v1h-1zM8 11h1v1h-1zM6 12h2v1h-2zM4 13h2v1h-2zM1 14h3v1h-3z',
  '酒': 'M0 0h2v1h-2zM1 1h2v1h-2zM4 1h11v1h-11zM2 2h2v1h-2zM8 2h3v1h-3zM8 3h3v1h-3zM0 4h2v1h-2zM5 4h9v1h-9zM1 5h2v1h-2zM5 5h2v1h-2zM8 5h3v1h-3zM13 5h1v1h-1zM2 6h2v1h-2zM5 6h2v1h-2zM8 6h3v1h-3zM13 6h1v1h-1zM5 7h4v1h-4zM10 7h1v1h-1zM13 7h1v1h-1zM3 8h5v1h-5zM11 8h3v1h-3zM3 9h4v1h-4zM13 9h1v1h-1zM2 10h2v1h-2zM5 10h9v1h-9zM2 11h2v1h-2zM5 11h2v1h-2zM13 11h1v1h-1zM1 12h2v1h-2zM5 12h2v1h-2zM13 12h1v1h-1zM1 13h2v1h-2zM5 13h9v1h-9zM0 14h2v1h-2zM5 14h2v1h-2zM13 14h1v1h-1z',
  '場': 'M2 0h2v1h-2zM2 1h2v1h-2zM6 1h7v1h-7zM2 2h2v1h-2zM6 2h2v1h-2zM12 2h1v1h-1zM2 3h2v1h-2zM6 3h7v1h-7zM2 4h2v1h-2zM6 4h2v1h-2zM12 4h1v1h-1zM0 5h13v1h-13zM2 6h2v1h-2zM2 7h2v1h-2zM5 7h10v1h-10zM2 8h2v1h-2zM7 8h2v1h-2zM2 9h2v1h-2zM6 9h8v1h-8zM2 10h2v1h-2zM6 10h4v1h-4zM11 10h1v1h-1zM13 10h1v1h-1zM2 11h5v1h-5zM8 11h3v1h-3zM13 11h1v1h-1zM0 12h3v1h-3zM7 12h2v1h-2zM10 12h1v1h-1zM13 12h1v1h-1zM6 13h2v1h-2zM9 13h2v1h-2zM13 13h1v1h-1zM8 14h2v1h-2zM11 14h2v1h-2z',
  '～': 'M3 6h3v1h-3zM14 6h1v1h-1zM2 7h1v1h-1zM6 7h2v1h-2zM14 7h1v1h-1zM1 8h1v1h-1zM8 8h2v1h-2zM13 8h1v1h-1zM1 9h1v1h-1zM10 9h3v1h-3z',
  'お': 'M5 0h2v1h-2zM5 1h2v1h-2zM5 2h2v1h-2zM10 2h2v1h-2zM1 3h9v1h-9zM12 3h2v1h-2zM5 4h2v1h-2zM14 4h1v1h-1zM5 5h2v1h-2zM5 6h6v1h-6zM3 7h4v1h-4zM11 7h2v1h-2zM2 8h2v1h-2zM5 8h2v1h-2zM13 8h1v1h-1zM1 9h2v1h-2zM5 9h2v1h-2zM13 9h1v1h-1zM0 10h2v1h-2zM5 10h2v1h-2zM13 10h1v1h-1zM0 11h2v1h-2zM5 11h2v1h-2zM13 11h1v1h-1zM1 12h2v1h-2zM5 12h2v1h-2zM12 12h1v1h-1zM2 13h4v1h-4zM11 13h1v1h-1zM7 14h4v1h-4z',
  'や': 'M8 0h1v1h-1zM3 1h1v1h-1zM8 1h1v1h-1zM3 2h1v1h-1zM9 2h1v1h-1zM3 3h1v1h-1zM9 3h1v1h-1zM4 4h1v1h-1zM7 4h6v1h-6zM4 5h3v1h-3zM13 5h1v1h-1zM2 6h3v1h-3zM14 6h1v1h-1zM1 7h1v1h-1zM4 7h1v1h-1zM14 7h1v1h-1zM5 8h1v1h-1zM14 8h1v1h-1zM5 9h1v1h-1zM12 9h2v1h-2zM5 10h1v1h-1zM8 10h4v1h-4zM5 11h1v1h-1zM6 12h1v1h-1zM6 13h1v1h-1zM6 14h1v1h-1z',
  'じ': 'M2 1h1v1h-1zM2 2h1v1h-1zM9 2h1v1h-1zM2 3h1v1h-1zM7 3h1v1h-1zM10 3h1v1h-1zM2 4h1v1h-1zM8 4h1v1h-1zM11 4h1v1h-1zM2 5h1v1h-1zM9 5h1v1h-1zM2 6h1v1h-1zM2 7h1v1h-1zM2 8h1v1h-1zM2 9h1v1h-1zM13 9h1v1h-1zM2 10h1v1h-1zM12 10h1v1h-1zM2 11h1v1h-1zM11 11h1v1h-1zM3 12h1v1h-1zM9 12h2v1h-2zM4 13h5v1h-5z',
  'と': 'M6 0h1v1h-1zM6 1h1v1h-1zM6 2h1v1h-1zM6 3h1v1h-1zM6 4h1v1h-1zM6 5h1v1h-1zM9 5h5v1h-5zM6 6h3v1h-3zM4 7h2v1h-2zM3 8h1v1h-1zM2 9h1v1h-1zM2 10h1v1h-1zM2 11h1v1h-1zM3 12h2v1h-2zM5 13h9v1h-9z',
  '女': 'M6 0h2v1h-2zM6 1h2v1h-2zM6 2h2v1h-2zM6 3h2v1h-2zM5 4h2v1h-2zM0 5h15v1h-15zM5 6h2v1h-2zM10 6h1v1h-1zM4 7h2v1h-2zM10 7h1v1h-1zM3 8h2v1h-2zM10 8h1v1h-1zM2 9h4v1h-4zM9 9h2v1h-2zM5 10h5v1h-5zM7 11h3v1h-3zM6 12h2v1h-2zM9 12h2v1h-2zM3 13h4v1h-4zM11 13h1v1h-1zM0 14h4v1h-4zM12 14h1v1h-1z',
  '将': 'M3 0h2v1h-2zM10 0h4v1h-4zM3 1h2v1h-2zM6 1h5v1h-5zM0 2h2v1h-2zM3 2h2v1h-2zM13 2h1v1h-1zM1 3h4v1h-4zM6 3h2v1h-2zM9 3h2v1h-2zM13 3h1v1h-1zM1 4h4v1h-4zM7 4h2v1h-2zM10 4h1v1h-1zM12 4h1v1h-1zM3 5h2v1h-2zM7 5h2v1h-2zM10 5h1v1h-1zM12 5h1v1h-1zM3 6h2v1h-2zM2 7h3v1h-3zM12 7h1v1h-1zM1 8h4v1h-4zM6 8h9v1h-9zM1 9h4v1h-4zM12 9h1v1h-1zM0 10h2v1h-2zM3 10h2v1h-2zM8 10h2v1h-2zM12 10h1v1h-1zM0 11h2v1h-2zM3 11h2v1h-2zM9 11h2v1h-2zM12 11h1v1h-1zM3 12h2v1h-2zM12 12h1v1h-1zM3 13h2v1h-2zM12 13h1v1h-1zM3 14h2v1h-2zM9 14h3v1h-3z',
  '看': 'M11 0h3v1h-3zM1 1h10v1h-10zM7 2h2v1h-2zM2 3h12v1h-12zM6 4h2v1h-2zM0 5h15v1h-15zM4 6h2v1h-2zM3 7h10v1h-10zM0 8h5v1h-5zM12 8h1v1h-1zM3 9h10v1h-10zM3 10h2v1h-2zM12 10h1v1h-1zM3 11h10v1h-10zM3 12h2v1h-2zM12 12h1v1h-1zM3 13h10v1h-10zM3 14h2v1h-2zM12 14h1v1h-1z',
  '板': 'M3 0h2v1h-2zM3 1h2v1h-2zM7 1h8v1h-8zM3 2h2v1h-2zM7 2h2v1h-2zM3 3h2v1h-2zM7 3h2v1h-2zM0 4h9v1h-9zM2 5h3v1h-3zM7 5h7v1h-7zM1 6h5v1h-5zM7 6h4v1h-4zM13 6h1v1h-1zM1 7h10v1h-10zM13 7h1v1h-1zM0 8h2v1h-2zM3 8h8v1h-8zM13 8h1v1h-1zM0 9h2v1h-2zM3 9h2v1h-2zM7 9h2v1h-2zM10 9h1v1h-1zM12 9h1v1h-1zM3 10h2v1h-2zM7 10h2v1h-2zM10 10h1v1h-1zM12 10h1v1h-1zM3 11h2v1h-2zM6 11h2v1h-2zM11 11h1v1h-1zM3 12h2v1h-2zM6 12h2v1h-2zM10 12h1v1h-1zM12 12h1v1h-1zM3 13h4v1h-4zM9 13h2v1h-2zM13 13h1v1h-1zM3 14h4v1h-4zM8 14h2v1h-2zM14 14h1v1h-1z',
  '娘': 'M2 0h2v1h-2zM9 0h2v1h-2zM2 1h2v1h-2zM9 1h2v1h-2zM2 2h2v1h-2zM7 2h6v1h-6zM0 3h6v1h-6zM7 3h2v1h-2zM12 3h1v1h-1zM2 4h4v1h-4zM7 4h2v1h-2zM12 4h1v1h-1zM2 5h4v1h-4zM7 5h6v1h-6zM1 6h2v1h-2zM4 6h2v1h-2zM7 6h2v1h-2zM12 6h1v1h-1zM1 7h2v1h-2zM4 7h2v1h-2zM7 7h2v1h-2zM12 7h1v1h-1zM0 8h2v1h-2zM4 8h2v1h-2zM7 8h6v1h-6zM0 9h5v1h-5zM7 9h4v1h-4zM13 9h1v1h-1zM2 10h3v1h-3zM7 10h2v1h-2zM10 10h1v1h-1zM12 10h1v1h-1zM2 11h4v1h-4zM7 11h2v1h-2zM11 11h1v1h-1zM1 12h2v1h-2zM4 12h2v1h-2zM7 12h2v1h-2zM11 12h1v1h-1zM1 13h2v1h-2zM5 13h5v1h-5zM12 13h1v1h-1zM0 14h2v1h-2zM5 14h3v1h-3zM13 14h2v1h-2z',
  '開': 'M1 1h13v1h-13zM1 2h2v1h-2zM6 2h4v1h-4zM13 2h1v1h-1zM1 3h13v1h-13zM1 4h2v1h-2zM6 4h4v1h-4zM13 4h1v1h-1zM1 5h13v1h-13zM1 6h2v1h-2zM13 6h1v1h-1zM1 7h2v1h-2zM4 7h7v1h-7zM13 7h1v1h-1zM1 8h2v1h-2zM5 8h2v1h-2zM8 8h2v1h-2zM13 8h1v1h-1zM1 9h11v1h-11zM13 9h1v1h-1zM1 10h2v1h-2zM5 10h2v1h-2zM8 10h2v1h-2zM13 10h1v1h-1zM1 11h2v1h-2zM5 11h2v1h-2zM8 11h2v1h-2zM13 11h1v1h-1zM1 12h2v1h-2zM4 12h2v1h-2zM8 12h2v1h-2zM13 12h1v1h-1zM1 13h2v1h-2zM4 13h2v1h-2zM8 13h2v1h-2zM13 13h1v1h-1zM1 14h2v1h-2zM10 14h3v1h-3z',
  '店': 'M8 0h1v1h-1zM8 1h1v1h-1zM3 2h12v1h-12zM3 3h1v1h-1zM8 3h1v1h-1zM3 4h1v1h-1zM8 4h1v1h-1zM3 5h1v1h-1zM8 5h1v1h-1zM3 6h1v1h-1zM8 6h7v1h-7zM3 7h1v1h-1zM8 7h1v1h-1zM3 8h1v1h-1zM8 8h1v1h-1zM3 9h1v1h-1zM5 9h9v1h-9zM2 10h1v1h-1zM5 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM5 11h1v1h-1zM13 11h1v1h-1zM2 12h1v1h-1zM5 12h1v1h-1zM13 12h1v1h-1zM1 13h1v1h-1zM5 13h9v1h-9zM1 14h1v1h-1zM5 14h1v1h-1zM13 14h1v1h-1z',
  '準': 'M1 0h2v1h-2zM6 0h2v1h-2zM11 0h1v1h-1zM2 1h2v1h-2zM6 1h2v1h-2zM10 1h1v1h-1zM0 2h2v1h-2zM5 2h9v1h-9zM1 3h2v1h-2zM4 3h3v1h-3zM9 3h2v1h-2zM3 4h10v1h-10zM5 5h2v1h-2zM9 5h2v1h-2zM2 6h2v1h-2zM5 6h8v1h-8zM1 7h2v1h-2zM5 7h2v1h-2zM9 7h2v1h-2zM0 8h2v1h-2zM5 8h9v1h-9zM7 9h2v1h-2zM7 10h2v1h-2zM1 11h14v1h-14zM7 12h2v1h-2zM7 13h2v1h-2zM7 14h2v1h-2z',
  '備': 'M3 0h2v1h-2zM8 0h2v1h-2zM12 0h1v1h-1zM3 1h2v1h-2zM8 1h2v1h-2zM12 1h1v1h-1zM3 2h2v1h-2zM6 2h9v1h-9zM2 3h2v1h-2zM8 3h2v1h-2zM12 3h1v1h-1zM2 4h2v1h-2zM8 4h2v1h-2zM12 4h1v1h-1zM2 5h2v1h-2zM5 5h10v1h-10zM1 6h3v1h-3zM6 6h2v1h-2zM1 7h3v1h-3zM6 7h9v1h-9zM0 8h4v1h-4zM6 8h4v1h-4zM11 8h1v1h-1zM14 8h1v1h-1zM2 9h2v1h-2zM6 9h9v1h-9zM2 10h2v1h-2zM6 10h4v1h-4zM11 10h1v1h-1zM14 10h1v1h-1zM2 11h2v1h-2zM5 11h2v1h-2zM8 11h7v1h-7zM2 12h2v1h-2zM5 12h2v1h-2zM8 12h2v1h-2zM11 12h1v1h-1zM14 12h1v1h-1zM2 13h2v1h-2zM5 13h2v1h-2zM8 13h2v1h-2zM11 13h1v1h-1zM14 13h1v1h-1zM2 14h4v1h-4zM8 14h2v1h-2zM12 14h2v1h-2z',
  '中': 'M7 0h2v1h-2zM7 1h2v1h-2zM7 2h2v1h-2zM1 3h13v1h-13zM1 4h2v1h-2zM7 4h2v1h-2zM13 4h1v1h-1zM1 5h2v1h-2zM7 5h2v1h-2zM13 5h1v1h-1zM1 6h2v1h-2zM7 6h2v1h-2zM13 6h1v1h-1zM1 7h2v1h-2zM7 7h2v1h-2zM13 7h1v1h-1zM1 8h2v1h-2zM7 8h2v1h-2zM13 8h1v1h-1zM1 9h13v1h-13zM1 10h2v1h-2zM7 10h2v1h-2zM13 10h1v1h-1zM7 11h2v1h-2zM7 12h2v1h-2zM7 13h2v1h-2zM7 14h2v1h-2z',
};
/** 【灯りをともす順と位置】［x, y, 照らす半径］。単位は本編の絵と同じ（1＝絵の幅の1/480） */
const LIGHTS: [number, number, number][][] = [
  [[38, 88, 46]], // 暖炉
  [[16.5, 45, 34], [237.6, 29, 48]],
  [[31.5, 26, 36], [326, 29, 48]],
  [[84.7, 25, 38], [421, 29, 48]],
  [[73.4, 70, 40], [173, 34, 40], [373, 34, 40]],
  [[148.5, 58, 40], [279, 51, 40], [464, 62, 44], [70, 160, 74], [230, 160, 90], [390, 160, 90]],
];
/** 【灯りがともりきってから、消えるまでの時間（ミリ秒）】 */
const OPEN_MS = 620;
const TOP = 17;

const word = (s: string) => [...s].map((c) => `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><path d="${GLYPH[c]}"/></svg>`).join('');
const u = (n: number) => `calc(${Math.round(n * 10) / 10} * var(--s))`;
const at = ([x, y]: number[]) => `${u(x)} ${u(y - TOP)}`;

let el: HTMLElement | null = null;
let shown = -1;
/** 【この時間だけ進まなければ「時間がかかっています」と出す（ミリ秒）】 */
const SLOW_MS = 15000;
let slow = 0;
const wait = () => {
  clearTimeout(slow);
  el?.classList.remove('slow');
  slow = window.setTimeout(() => el?.classList.add('slow'), SLOW_MS);
};

/** ともっている灯りの数 */
export const litCount = (p: number) => Math.min(LIGHTS.length, Math.floor(Math.max(0, p) * (LIGHTS.length + 1)));

function layer(points: [number, number, number][]) {
  const mask = points.map((p) => `radial-gradient(circle ${u(p[2])} at ${at(p)}, #000 12%, #0008 45%, #0000)`).join(',');
  // 床を照らす広い光には、炎の芯のまぶしさを重ねない
  const glow = points.filter((p) => p[1] < 100).map((p) => `radial-gradient(circle ${u(p[2] * 0.42)} at ${at(p)}, #ffcf7a99, #ff9a2e33 40%, #0000)`).join(',');
  return `<div class="door-lit"><i style="-webkit-mask-image:${mask};mask-image:${mask}"></i><b style="background-image:${glow}"></b></div>`;
}

export function showDoor() {
  if (el) return;
  const d = document.createElement('div');
  el = d;
  d.className = 'door';
  d.setAttribute('role', 'progressbar');
  d.setAttribute('aria-label', 'タイピング酒場。開店準備中');
  d.style.setProperty('--room', `url("${roomUrl}")`);
  d.style.setProperty('--crew', `url("${crewUrl}")`);
  d.innerHTML = `
    <div class="door-room">
      <i class="door-dark"></i>${LIGHTS.map(layer).join('')}<i class="door-full"></i>
      <i class="door-crew fire" style="--x:38;--y:93"></i>
      <i class="door-crew master" style="--x:66;--y:132"></i>
      <div class="door-walk wife"><i class="door-crew" style="--x:0;--y:172"></i></div>
      <div class="door-walk daughter"><i class="door-crew" style="--x:0;--y:190"></i></div>
      <i class="door-crew seat" style="--x:26;--y:222"></i><i class="door-crew seat" style="--x:108;--y:222"></i><i class="door-crew seat" style="--x:190;--y:222"></i>
    </div>
    <div class="door-top"><div class="door-sign"><div class="door-logo">${word('タイピング酒場')}</div><div class="door-sub">${word('～おやじと女将と看板娘～')}</div></div></div>
    <div class="door-foot"><div class="door-word">${word('開店準備中')}</div><div class="door-gauge"><i></i></div><div class="door-slow"><p>通信に時間がかかっています</p><button type="button">もう一度</button></div></div>`;
  d.querySelector('.door-slow button')!.addEventListener('click', () => location.reload());
  document.body.append(d);
  // 絵は、届いたものから静かに出す
  for (const [url, cls] of [[roomUrl, 'has-room'], [crewUrl, 'has-crew']]) {
    const img = new Image();
    img.fetchPriority = 'high';
    img.onload = () => d.classList.add(cls);
    img.src = url;
  }
  doorProgress(0);
}

export function doorProgress(p: number) {
  if (!el) return;
  const pct = Math.round(p * 100);
  if (pct === shown) return;
  shown = pct;
  wait();
  const n = litCount(p);
  el.setAttribute('aria-valuenow', String(pct));
  el.style.setProperty('--p', String(p));
  el.classList.toggle('fired', n > 0);
  el.querySelectorAll('.door-lit').forEach((x, i) => x.classList.toggle('on', i < n));
}

/** 本体を読み込めなかった：進みの棒の代わりに、読み直すボタンを出す */
export function doorFailed(reload = () => location.reload()) {
  if (!el) showDoor();
  const x = el!;
  clearTimeout(slow);
  x.classList.remove('slow');
  x.classList.add('failed');
  x.setAttribute('role', 'alert');
  x.setAttribute('aria-label', '読み込めませんでした');
  const foot = x.querySelector('.door-foot')!;
  foot.innerHTML = '<p>読み込めませんでした</p><button type="button">もう一度</button>';
  foot.querySelector('button')!.addEventListener('click', reload);
}

/** 店じゅうの灯りがともり、タイトルへ溶けて変わる。待たせないよう、その間も後ろの画面は触れる */
export function openDoor() {
  const x = el;
  if (!x) return;
  doorProgress(1);
  el = null;
  shown = -1;
  clearTimeout(slow);
  x.classList.add('open');
  setTimeout(() => x.remove(), OPEN_MS);
}
