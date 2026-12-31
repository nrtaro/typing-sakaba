// 周辺画面のアイコン。16×16 の升目に1点ずつ置いたドット絵（酒場の道具の色に合わせる）。
import { craftUrl, isCraft } from './craft';

const INK: Record<string, string> = {
  k: '#2a160a', w: '#fff6d8', p: '#f1dcae', P: '#c9a56a', y: '#ffd25c', Y: '#fff0a8', o: '#c98a16', r: '#c8402c', R: '#7f2018',
  n: '#8a5a2c', N: '#5a3518', s: '#d5dbe0', S: '#8792a0', b: '#4f93cc', B: '#28557f', g: '#6fb45c', G: '#356b38', f: '#ff9a3c',
};
const ART = {
  dawn: ['................', '.......yy.......', '..y....yy....y..', '...y........y...', '................', '.....kkkkkk.....', '....kffffffk....', '...kfyyyyyyfk...', '...kyyYYyyyyk...', 'yy.kyYYyyyyyk.yy', '...kyyyyyyyyk...', 'rrrrrrrrrrrrrrrr', '................', '..rrrrrrrrrrrr..', '................', '....rrrrrrrr....'],
  sun: ['.......yy.......', '..y....yy....y..', '...y........y...', '.....kkkkkk.....', '....kyyyyyyk....', '...kyYYyyyyyk...', '...kyYyyyyyyk...', 'yy.kyyyyyyyyk.yy', 'yy.kyyyyyyyyk.yy', '...kyyyyyyyok...', '...kyyyyyyook...', '....kyyyoook....', '.....kkkkkk.....', '...y........y...', '..y....yy....y..', '.......yy.......'],
  moon: ['......kkkk......', '....kkwwwwk.....', '...kwwwwkk......', '..kwwwwk.....y..', '..kwwwk.....yyy.', '.kwwwwk......y..', '.kwwwwk.........', '.kwwwwk.........', '.kwwwwwk........', '.kwwwwwwk....k..', '..kwwwwwwkkkkwk.', '..kpwwwwwwwwwk..', '...kppwwwwwpk...', '....kkppppkk....', '......kkkk......', '................'],
  del: ['................', '................', '................', '.....ppppppppppp', '....pppppppppppp', '...ppppkpppkpppp', '..pppppkkpkkpppp', '.pppppppkkkppppp', '.pppppppkkkppppp', '..pppppkkpkkpppp', '...ppppkpppkpppp', '....pppppppppppp', '.....ppppppppppp', '................', '................', '................'],
  broom: ['.............pp.', '............pp..', '...........pp...', '..........pp....', '.........pp.....', '........pp......', '......rrp.......', '.....rrrr.......', '....yyrrr.......', '...yyyyr........', '..yyyyyy........', '.yyyoyyo........', 'yyyoyyoy........', 'yyoyyoy.........', '.oyyoy..........', '..y.y...........'],
  book: ['................', '.kkkkkk..kkkkkk.', 'kwwwwwwkkwwwwwpk', 'kwwrrrwwkwPPPwpk', 'kwrwwrwwkwwwwwpk', 'kwwwwrwwkwPPPwpk', 'kwwwrwwwkwwwwwpk', 'kwwrwwwwkwPPPwpk', 'kwwwwwwwkwwwwwpk', 'kwwrwwwwkwPPPwpk', 'kwwwwwwwkwwwwwpk', 'kpppppppkpppppPk', 'krrrrrrkkrrrrrrk', '.kkkkkk..kkkkkk.', '................', '................'],
  trophy: ['................', '..kkkkkkkkkkkk..', '.kkyYyyyyyyokkk.', 'kykyYyyyyyyokyok', 'kykyYyyyyyyokyok', 'kykyYyyryyyokyok', '.kkyYyrrryyokkk.', '..kkyYyryyyokk..', '...kyYyyyyok....', '....kyyyyok.....', '.....kyyok......', '......kyk.......', '.....kyyok......', '...kkkkkkkkk....', '...knnnnnnNk....', '...kkkkkkkkk....'],
  ledger: ['................', '..kkkkkkkkkkkk..', '.krRrrrrrrrrrrk.', '.krRrwwwwwwrrrk.', '.krRrwkkkkwrrrk.', '.krRrwwwwwwrrrk.', '.krRrwkkkkwrrrk.', '.krRrwwwwwwrrrk.', '.krRrrrryrrrrrk.', '.krRrrryyyrrrrk.', '.krRryyyyyyyrrk.', '.krRrryyyyyrrrk.', '.krRrryyryyrrrk.', '.kPpppppppppppk.', '.kkkkkkkkkkkkkk.', '................'],
  gear: ['......kkkk......', '..kk.kssSk.kk...', '.kssksssSkssSk..', '.kssssssssssSk..', '..kssssssssSk...', '.kkssskkkssSkk..', 'ksssskyoksssSSk.', 'ksssskyoksssSSk.', 'kSSsskkkkssSSSk.', '.kkssssssssSkk..', '..kssssssssSk...', '.kssssssssssSk..', '.kSSkssSSkSSSk..', '..kk.kSSSk.kk...', '......kkk.......', '................'],
  keys: ['................', '................', '................', 'kkkkkkkkkkkkkkkk', 'kPPPPPPPPPPPPPPk', 'kPwwPwwPwwPwwPPk', 'kPwwPwwPwwPwwPPk', 'kPPPPPPPPPPPPPPk', 'kPPwwPwwPwwPwwPk', 'kPPwwPwwPwwPwwPk', 'kPPPPPPPPPPPPPPk', 'kPwPwwwwwwwwPwPk', 'kPPPPPPPPPPPPPPk', 'kkkkkkkkkkkkkkkk', '................', '................'],
  sound0: ['................', '.......kk.......', '......kSk.......', '.....kSSk.......', '....kSSSk.......', '.kkkSSSSk.r....r', 'knnkSSSSk..r..r.', 'knnkSSSSk...rr..', 'knnkSSSSk...rr..', 'knnkSSSSk..r..r.', '.kkkSSSSk.r....r', '....kSSSk.......', '.....kSSk.......', '......kSk.......', '.......kk.......', '................'],
  sound1: ['................', '.......kk.......', '......kpk.......', '.....kppk.......', '....kpppk.......', '.kkkppppk.......', 'kPPkppppk.y.....', 'kPPkppppk.y.....', 'kPPkppppk.y.....', 'kPPkppppk.y.....', '.kkkppppk.......', '....kpppk.......', '.....kppk.......', '......kpk.......', '.......kk.......', '................'],
  sound2: ['................', '.......kk.......', '......kpk.......', '.....kppk.......', '....kpppk..y....', '.kkkppppk...y...', 'kPPkppppk.y.y...', 'kPPkppppk.y.y...', 'kPPkppppk.y.y...', 'kPPkppppk.y.y...', '.kkkppppk...y...', '....kpppk..y....', '.....kppk.......', '......kpk.......', '.......kk.......', '................'],
  sound3: ['................', '.......kk.......', '......kpk...y...', '.....kppk....y..', '....kpppk..y..y.', '.kkkppppk...y.y.', 'kPPkppppk.y.y.y.', 'kPPkppppk.y.y.y.', 'kPPkppppk.y.y.y.', 'kPPkppppk.y.y.y.', '.kkkppppk...y.y.', '....kpppk..y..y.', '.....kppk....y..', '......kpk...y...', '.......kk.......', '................'],
  calm: ['................', '................', '................', '................', '.......S........', '.......S........', '......SsS.......', '....SSsssSS.....', '......SsS.......', '.......S........', '.......S........', '................', '................', '................', '................', '................'],
  spark: ['.......y........', '.......y........', '......yYy.......', '......yYy....w..', '.....yYYYy..www.', '...yyYwwwYyy.w..', 'yyyYYwwwwwYYyyy.', '...yyYwwwYyy....', '.....yYYYy......', '......yYy...f...', '......yYy...f...', '..w....y..ffwff.', '.www...y....f...', '..w.........f...', '................', '................'],
  redo: ['................', '....kkkkkkk..kk.', '..kkyyyyyyykkyk.', '.kyyykkkkkyyyyk.', '.kyyk....kyyyyk.', 'kyyk....kyyyyyk.', 'kyyk....kkkkkkk.', 'kyyk............', 'kyyk........kk..', 'kyyk.......kyyk.', 'kyyk.......kyyk.', '.kyyk.....kyyk..', '.kyyykkkkkyyyk..', '..kkyyyyyyykk...', '....kkkkkkk.....', '................'],
  door: ['.kkkkkkkkkk.....', '.kNNNNNNNNk.....', '.kNnnnnnnNk.....', '.kNnkkkknNk..k..', '.kNnkbbknNk..kk.', '.kNnkbbknNkkkkyk', '.kNnkkkknNkyyyyk', '.kNnnnnnnNkyyyyk', '.kNnnnnynNkkkkyk', '.kNnnnnnnNk..kk.', '.kNnkkkknNk..k..', '.kNnknnknNk.....', '.kNnkkkknNk.....', '.kNnnnnnnNk.....', '.kkkkkkkkkk.....', '................'],
  mug: ['................', '..kwwkkwwwk.....', '.kwwwwwwwwwk....', '.kwwwwwwwwwkkk..', '.kPwwpwwpwPkyok.', '.kyyyyyyyyok.kk.', '.kyYyyYyyyok.kk.', '.kyYyyYyyyok.kk.', '.kyYyyYyyyok.kk.', '.kyYyyYyyyokyok.', '.kyYyyYyyyokkk..', '.kyyyyyyyyok....', '.kPPPPPPPPPk....', '..kkkkkkkkk.....', '................', '................'],
  lamp: ['......kkkk......', '.....kokkok.....', '....kkkkkkkk....', '...kooooooook...', '....kkkkkkkk....', '...kyYYwwYyok...', '...kyYwffwYok...', '...kyYwffwYok...', '...kyYwrfwYok...', '...kyYYwwYyok...', '....kkkkkkkk....', '...kooooooook...', '....kkkkkkkk....', '......kook......', '.......kk.......', '................'],
  coin: ['................', '.....kkkkkk.....', '...kkyyyyyykk...', '..kyyYYYyyyyok..', '..kyYyyyyyyyok..', '.kyYyyookkyyyok.', '.kyYyyoYykyyyok.', '.kyYyyoYykyyyok.', '.kyYyyoYykyyyok.', '.kyYyyoYykyyyok.', '.kyyyyokkkyyyok.', '..kyyyyyyyyyok..', '..kyyyyyyyyook..', '...kkooooookk...', '.....kkkkkk.....', '................'],
} as const;
export type PixelName = keyof typeof ART;

/** 横に続く同じ色は1本にまとめて、軽い SVG にする */
export function pixel(name: PixelName, cls = '') {
  // 大きく見せる道具は、細かく描いた絵を使う
  const fine = isCraft(name) ? craftUrl(name) : '';
  if (fine) return `<img class="px ${cls}" src="${fine}" alt="" draggable="false">`;
  const bits = ART[name].flatMap((row, y) => {
    const out: string[] = [];
    for (let x = 0; x < row.length;) {
      let e = x + 1;
      while (e < row.length && row[e] === row[x]) e++;
      if (INK[row[x]]) out.push(`<rect x="${x}" y="${y}" width="${e - x}" height="1" fill="${INK[row[x]]}"/>`);
      x = e;
    }
    return out;
  });
  return `<svg class="px ${cls}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${bits.join('')}</svg>`;
}
