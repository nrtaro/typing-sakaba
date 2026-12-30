// 入口：スマホ・タブレットではフリック版、それ以外ではキーボード版を開く。使う方だけを読み込む。
import '@fontsource/dotgothic16/400.css';
import { inputMode, savedInput } from './mobile/inputMode';
import { isTouchOnly } from './ui/deviceNotice';

if (inputMode(location.search, isTouchOnly(), savedInput()) === 'flick') void import('./mobile/main').then((m) => m.startMobile());
else void import('./desktop');
