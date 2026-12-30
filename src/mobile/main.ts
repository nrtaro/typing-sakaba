// スマホ版の試作：フリックで注文を出す1画面。保存・ランキング・素材・調達はまだない。
import './style.css';
import manifestJson from '../../assets/amber-v4/manifest.json';
import tavernUrl from '../../assets/amber-v4/bg-tavern.webp?url';
import guestsUrl from '../../assets/amber-v4/guests-seated.webp?url';
import { Rng } from '../core/rng';
import { GAME_TITLE } from '../core/shopConfig';
import { DEFAULT_SETTINGS } from '../core/save';
import { sourceRect, type Manifest } from '../ui/amber/manifest';
import { Sound } from '../ui/audio';
import { MOD } from '../core/flick';
import { Keypad } from './keypad';
import { TRIAL, Trial, type TrialEvent, type TrialMode } from './trial';

const guestFrames = (manifestJson as unknown as Manifest).assets.find((a) => a.id === 'guests-seated')!.frames!;

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, html = '') => {
  const e = document.createElement(tag);
  e.className = cls;
  e.innerHTML = html;
  return e;
};

/** 1つの席：客の絵と注文の札 */
class SeatView {
  readonly el = make('div', 'seat empty', '<canvas></canvas><div class="order"><div class="name"></div><div class="kana"></div><div class="wait"><span></span></div></div>');
  private readonly q = <T extends HTMLElement>(s: string) => this.el.querySelector<T>(s)!;
  private readonly canvas = this.q<HTMLCanvasElement>('canvas');
  private readonly name = this.q('.name');
  private readonly kana = this.q('.kana');
  private readonly bar = this.q('.wait span');
  private shown = 0;
  private kanaHtml = '';

  update(t: Trial, seat: number, img: HTMLImageElement) {
    const g = t.seats[seat];
    this.el.classList.toggle('empty', !g);
    if (!g) return;
    if (g.id !== this.shown) {
      this.shown = g.id;
      this.name.textContent = g.dish.text;
      const r = sourceRect(guestFrames[g.look * 4]);
      this.canvas.width = r.w;
      this.canvas.height = r.h;
      this.canvas.getContext('2d')!.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    }
    const m = t.input.matcherFor(String(g.id));
    const typing = t.input.typed !== '';
    this.el.classList.toggle('hit', !!m);
    this.el.classList.toggle('dim', typing && !m);
    const rate = g.wait / g.maxWait;
    this.el.classList.toggle('hurry', rate < 0.3);
    this.bar.style.transform = `scaleX(${rate})`;
    const k = g.dish.kana, p = m?.kanaPos ?? 0;
    const html = m ? `<i>${k.slice(0, p)}</i><u>${k[p] ?? ''}</u>${k.slice(p + 1)}` : k;
    if (html !== this.kanaHtml) {
      this.kanaHtml = html;
      this.kana.innerHTML = html;
      // 長い名前は、札の幅に収まる大きさまで縮める
      this.kana.style.fontSize = '';
      const over = this.kana.scrollWidth / this.kana.clientWidth;
      if (over > 1) this.kana.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(this.kana).fontSize) / over)}px`;
    }
  }

  float(text: string, sad = false) {
    const f = make('div', sad ? 'gain sad' : 'gain');
    f.textContent = text;
    f.style.visibility = 'visible';
    f.addEventListener('animationend', () => f.remove());
    this.el.append(f);
  }
}

class MobileApp {
  private readonly root = make('div', 'mb');
  private readonly time = make('div', 'time');
  private readonly yen = make('div', 'yen');
  private readonly combo = make('div', 'combo');
  private readonly typed = make('div', 'typed');
  private readonly seats = Array.from({ length: TRIAL.seats }, () => new SeatView());
  private readonly sheet = make('div', 'sheet');
  private readonly settings = { ...DEFAULT_SETTINGS };
  private readonly sound = new Sound(this.settings);
  private readonly pad = new Keypad({
    onKey: (k) => { this.trial?.key(k); this.pump(); },
    onBack: () => this.trial?.input.backspace(),
    onClear: () => this.trial?.input.reset(),
  });
  private trial: Trial | null = null;
  private running = false;
  private last = 0;

  constructor(private readonly guests: HTMLImageElement) {
    const bar = make('div', 'bar');
    const mute = make('button', '', '♪');
    mute.setAttribute('aria-label', '音を消す・出す');
    mute.addEventListener('click', () => {
      this.settings.muted = !this.settings.muted;
      mute.style.opacity = this.settings.muted ? '.35' : '1';
      this.sound.apply(this.settings);
    });
    bar.append(this.time, this.yen, this.combo, mute);
    const hall = make('div', 'hall');
    hall.style.backgroundImage = `url("${tavernUrl}")`;
    hall.append(...this.seats.map((s) => s.el));
    this.root.append(bar, hall, this.typed, this.pad.el, this.sheet, make('div', 'sheet turn', '<p>スマホを縦にしてください</p>'));
    document.body.append(this.root);
    // 着信や別アプリへの切り替えで止める
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
    this.typed.addEventListener('animationend', () => this.typed.classList.remove('miss'));
    this.title();
    this.draw();
    requestAnimationFrame((t) => this.frame(t));
  }

  private button(label: string, note: string, run: () => void, cls = 'go') {
    const b = make('button', cls, note ? `${label}<small>${note}</small>` : label);
    b.addEventListener('click', () => { this.sound.unlock(); run(); });
    return b;
  }

  private open(...items: Node[]) {
    this.running = false;
    this.sheet.replaceChildren(...items);
    this.sheet.hidden = false;
  }

  private title() {
    this.open(
      make('h1', '', GAME_TITLE),
      make('p', '', 'スマホ版・試作<br>お客の料理名を、下のキーで打つと出せます。<br>60秒でいくら売れるか？'),
      this.button('やさしい', '濁点（゛）や小さい字は、省いてもOK', () => this.start('easy')),
      this.button('ふつう', '「小゛゜」キーも使って打つ', () => this.start('normal')),
      this.button('キーボード版を開く', '', () => { location.search = '?input=keyboard'; }, 'sub'),
    );
  }

  private start(mode: TrialMode) {
    this.trial = new Trial(new Rng(Math.floor(Math.random() * 2 ** 32)), mode);
    this.sheet.hidden = true;
    this.running = true;
    this.sound.select();
  }

  private pause() {
    if (!this.running) return;
    this.open(make('h1', '', 'ひとやすみ'), this.button('つづける', '', () => { this.sheet.hidden = true; this.running = true; }), this.button('やめる', '', () => this.quit(), 'sub'));
  }

  private quit() {
    this.trial = null;
    this.title();
  }

  private result(t: Trial) {
    const s = t.stats, total = s.keys + s.misses;
    const trouble = [...t.trouble].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => `「${k}」`).join(' ');
    const rows: [string, string][] = [
      ['出した料理', `${s.served}皿`], ['帰ったお客', `${s.left}人`], ['最大コンボ', `${s.maxCombo}`],
      ['1分のかな', `${Math.round(s.kana / TRIAL.seconds * 60)}文字`],
      ['正確さ', total ? `${Math.round(s.keys / total * 100)}%` : '—'],
    ];
    if (trouble) rows.push(['まちがえやすい', trouble]);
    this.open(
      make('p', '', '本日の売上'), make('div', 'big', `${t.score.toLocaleString()}円`),
      make('dl', '', rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')),
      this.button('もう1回', '', () => this.start(t.mode)),
      this.button('タイトルへ', '', () => this.quit(), 'sub'),
    );
  }

  private frame(now: number) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.running && this.trial) {
      this.trial.update(dt);
      this.pump();
    }
    this.draw();
    requestAnimationFrame((t) => this.frame(t));
  }

  private pump() {
    for (const e of this.trial?.drain() ?? []) this.react(e);
  }

  private react(e: TrialEvent) {
    if (e.type === 'key') this.sound.key(e.count);
    else if (e.type === 'miss') {
      this.sound.miss();
      navigator.vibrate?.(30);
      this.typed.classList.remove('miss');
      void this.typed.offsetWidth;
      this.typed.classList.add('miss');
    } else if (e.type === 'serve') {
      this.sound.serve();
      if (e.combo % 5 === 0) this.sound.combo(e.combo);
      this.seats[e.seat].float(`+${e.gain}円`);
    } else if (e.type === 'leave') {
      this.sound.angry();
      this.seats[e.seat].float('帰った…', true);
    } else if (e.type === 'end') {
      this.sound.bell();
      this.result(this.trial!);
    }
  }

  private draw() {
    const t = this.trial;
    const left = Math.ceil(t?.timeLeft ?? TRIAL.seconds);
    this.time.textContent = `${left}秒`;
    this.time.classList.toggle('late', left <= 10);
    this.yen.textContent = `${(t?.score ?? 0).toLocaleString()}円`;
    this.combo.textContent = t && t.combo > 1 ? `${t.combo}コンボ${t.multiplier > 1 ? ` ×${t.multiplier}` : ''}` : '';
    if (!t) { this.seats.forEach((s) => s.el.classList.add('empty')); this.typed.innerHTML = ''; return; }
    this.seats.forEach((s, i) => s.update(t, i, this.guests));
    const active = t.input.active;
    const needsMod = active.length > 0 && active.every((l) => l.matcher.needsMod) && t.mode === 'normal';
    this.pad.hintMod(needsMod);
    const text = t.input.typed.replaceAll(MOD, '゛');
    const html = text ? `${text}${needsMod ? ' <small>← 小゛゜</small>' : ''}` : '<small>料理名を打つ</small>';
    if (this.typed.innerHTML !== html) this.typed.innerHTML = html;
  }
}

export async function startMobile() {
  // 画面の端（ホームバーやノッチ）まで使い、キーがそこに重ならないようにする
  document.querySelector('meta[name=viewport]')?.setAttribute('content', 'width=device-width, initial-scale=1, viewport-fit=cover');
  const img = new Image();
  img.src = guestsUrl;
  await img.decode();
  document.getElementById('game')!.style.display = 'none';
  const app = new MobileApp(img);
  if (import.meta.env.DEV) (window as unknown as { __mobile: MobileApp }).__mobile = app;
}
