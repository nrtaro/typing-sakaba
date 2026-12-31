// @vitest-environment jsdom
// 右へなでて戻る操作：決まる距離・縦の送り・左端・2本指・直後のタップ
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SWIPE_PX, SwipeBack } from '../src/mobile/swipe';

const ev = (type: string, x: number, y: number, id = 1, detail = 0) => Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, detail }), { pointerId: id });

describe('右へなでて戻る', () => {
  let root: HTMLElement; let btn: HTMLElement; let el: HTMLElement;
  const act = vi.fn(); const pressed = vi.fn(); let can = true;
  beforeEach(() => {
    act.mockClear(); pressed.mockClear(); can = true;
    root = document.createElement('div');
    btn = document.createElement('button');
    btn.addEventListener('click', pressed);
    root.append(btn);
    document.body.replaceChildren(root);
    el = new SwipeBack(root, () => (can ? { label: 'もどる', act } : null)).el;
  });
  const drag = (pts: [number, number][]) => {
    btn.dispatchEvent(ev('pointerdown', ...pts[0]));
    for (const p of pts.slice(1)) btn.dispatchEvent(ev('pointermove', ...p));
    btn.dispatchEvent(ev('pointerup', ...pts.at(-1)!));
  };

  it('決まった距離までなでると1回だけ戻り、指の下のボタンは押されない', () => {
    btn.dispatchEvent(ev('pointerdown', 60, 100));
    btn.dispatchEvent(ev('pointermove', 90, 102));
    expect(el.hidden).toBe(false);
    expect(el.textContent).toContain('もどる');
    btn.dispatchEvent(ev('pointermove', 60 + SWIPE_PX, 104));
    btn.dispatchEvent(ev('pointerup', 60 + SWIPE_PX, 104));
    btn.dispatchEvent(ev('click', 60 + SWIPE_PX, 104, 1, 1));
    expect(act).toHaveBeenCalledTimes(1);
    expect(pressed).not.toHaveBeenCalled();
    expect(el.hidden).toBe(true);
  });

  it('なでた直後でも、次のタップは届く', () => {
    drag([[60, 100], [120, 100], [200, 100]]);
    drag([[60, 100]]);
    btn.dispatchEvent(ev('click', 60, 100, 1, 1));
    expect(act).toHaveBeenCalledTimes(1);
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it.each<[string, [number, number][]]>([
    ['途中で離す', [[60, 100], [100, 100], [60 + SWIPE_PX - 5, 100]]],
    ['行ってから引き返す', [[60, 100], [160, 100], [70, 100]]],
    ['縦に送る', [[60, 100], [66, 130], [200, 260]]],
    ['左へなでる', [[200, 100], [150, 100], [60, 100]]],
    ['画面の左端から（端末の操作）', [[8, 100], [60, 100], [200, 100]]],
  ])('%sと、戻らない', (_, pts) => { drag(pts); expect(act).not.toHaveBeenCalled(); });

  it('ふつうのタップは、そのままボタンに届く', () => {
    drag([[60, 100], [63, 101]]);
    btn.dispatchEvent(ev('click', 63, 101, 1, 1));
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it('2本目の指が触れたとき・戻れない画面では、何もしない', () => {
    btn.dispatchEvent(ev('pointerdown', 60, 100));
    btn.dispatchEvent(ev('pointerdown', 90, 200, 2));
    btn.dispatchEvent(ev('pointermove', 200, 100));
    btn.dispatchEvent(ev('pointerup', 200, 100));
    can = false;
    drag([[60, 100], [120, 100], [200, 100]]);
    expect(act).not.toHaveBeenCalled();
  });
});
