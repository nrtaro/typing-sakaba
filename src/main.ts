// 入口：スマホ・タブレットではフリック版、それ以外ではキーボード版を開く。使う方だけを読み込む。
import '@fontsource/dotgothic16/400.css';
import { inputMode, savedInput } from './mobile/inputMode';
import { isTouchOnly } from './ui/deviceNotice';
import { useFlick } from './core/flickStyle';

if (inputMode(location.search, isTouchOnly(), savedInput()) === 'flick') {
  // 本体を読み込む前に切り替える。本番ビルドでは部品の実行順が変わるため、読み込みの順番に頼らない
  useFlick();
  void import('./mobile/main').then((m) => m.startMobile());
} else void import('./desktop');
