// スマホ版の音。画面を離れたら音の装置ごと閉じ、戻ったら作り直す。
// iPhone などは、裏に回ると音の装置を勝手に止め（interrupted）、再開を頼んでも鳴らないことがある。
import type { Settings } from '../core/save';
import { Sound } from '../ui/audio';

/** 【音の装置を作り直すまでの時間】再開を頼んで、これだけたっても動かないとき（ミリ秒） */
const REBUILD_MS = 600;

export class MobileSound extends Sound {
  /** 再開を頼んだ時刻（ミリ秒。動き出したら 0） */
  private asked = 0;
  /** 一度でも操作があったか。それまでは鳴らさない */
  private used = false;

  constructor(settings: Settings) {
    super(settings);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.sleep(); else this.wake(); });
    window.addEventListener('pagehide', () => this.sleep());
    window.addEventListener('pageshow', () => this.wake());
  }

  /** 操作のたびに呼ばれる。止まっていれば再開し、それでも動かなければ次の操作で作り直す */
  override unlock() {
    if (document.hidden) return;
    this.used = true;
    const ac = this.ac;
    if (ac?.state === 'running') { this.asked = 0; return; }
    const now = performance.now();
    // 1回触ると touchend・pointerup・click が続けて来るので、少し待っても動かないときだけ作り直す
    if (!ac || (ac.state as string) === 'closed' || (this.asked && now - this.asked > REBUILD_MS)) {
      this.close();
      super.unlock();
      this.asked = 0;
    }
    if (!this.asked) this.asked = now;
    void this.ac?.resume().catch(() => {});
  }

  private sleep() {
    this.asked = 0;
    this.close();
  }

  private wake() {
    if (this.used && !this.ac) this.unlock();
  }

  /** 鳴っている音を切ってから閉じる（途中で切れた音が残って鳴り続けるのを防ぐ）。流していた曲は覚えておく */
  private close() {
    const ac = this.ac;
    if (!ac) return;
    this.pending?.abort();
    this.pending = null;
    this.playing = null;
    this.ac = null;
    for (const g of [this.master, this.keyBus]) g?.disconnect();
    this.sfx = this.music = this.master = this.keyBus = null;
    void ac.close().catch(() => {});
  }
}
