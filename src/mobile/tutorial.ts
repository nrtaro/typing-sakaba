// れんしゅうの案内の文言（フリック版）。手順の進み方は PC版（ui/tutorial.ts）と同じ。
import type { TutorialState } from '../ui/tutorial';

const hot = (s: string) => `<mark>${s}</mark>`;

export function tutorialText(s: TutorialState): { title: string; text: string } {
  switch (s.step) {
    case 'serve1':
      return { title: '① 料理を出す', text: `お客の上の札が注文です。${hot('えーる')}と打とう。光るキーを、しるしの向きへ。` };
    case 'lack':
      return { title: '② 素材が足りない', text: `${s.continued ? 'エール、ありがとう！ 次は焼き魚。' : ''}魚がありません。${hot('つり')}と打って、取りに行こう。` };
    case 'trip':
      return s.gained
        ? { title: '③ 店に戻る', text: `魚が取れました！ 下の${hot('店に戻る')}を押そう。いつでも戻れます。` }
        : { title: '③ つり', text: `浮きが沈んだら、出た言葉を打って${hot('合わせ')}、次の言葉で${hot('巻き上げ')}。` };
    case 'serve2':
      return { title: '④ もう一度、料理を出す', text: `${hot('やきざかな')}を出そう。「ざ」は「さ」のあとに、光る${hot('゛')}キー。` };
    default:
      return { title: '練習はおしまい！', text: '' };
  }
}
