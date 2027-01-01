// 入口：スマホ・タブレットではフリック版、それ以外ではキーボード版を開く。使う方だけを読み込む。
import '@fontsource/dotgothic16/400.css';
import { inputMode } from './mobile/inputMode';
import { isTouchOnly } from './ui/deviceNotice';
import { useFlick } from './core/flickStyle';

// 本体が届くまで index.html に直接書いてある看板。次の画面が出たら外す
const boot = document.getElementById('boot');
if (inputMode(location.search, isTouchOnly(), location.hash) === 'flick') {
  // 本体を読み込む前に切り替える。本番ビルドでは部品の実行順が変わるため、読み込みの順番に頼らない
  useFlick();
  // ロード画面だけは、本体より先に読んで出す
  const door = import('./mobile/door').then((m) => { m.showDoor(); boot?.remove(); return m; }).catch(() => null);
  const main = import('./mobile/main');
  // 通信が切れて本体を読めなかったときは、止まったままにせず、読み直すボタンを出す
  Promise.all([main, door]).then(([m]) => { boot?.remove(); return m.startMobile(); }).catch(async (e) => {
    console.error(e);
    boot?.remove();
    const d = await door;
    if (d) d.doorFailed();
    else if (confirm('読み込めませんでした。もう一度読み込みますか？')) location.reload();
  });
} else {
  boot?.remove();
  void import('./desktop');
}
