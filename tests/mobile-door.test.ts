// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { doorFailed, doorProgress, litCount, openDoor, showDoor } from '../src/mobile/door';

afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

describe('最初のロード画面', () => {
  it('灯りは6つ。読み込みに合わせて順にともる', () => {
    expect([0, 0.1, 0.15, 0.5, 0.9, 1].map(litCount)).toEqual([0, 0, 1, 3, 6, 6]);
  });
  it('進みに合わせてともり、終わるとタイトルへ替わって消える', () => {
    vi.useFakeTimers();
    showDoor();
    showDoor();
    const door = document.querySelector<HTMLElement>('.door')!;
    expect(document.querySelectorAll('.door')).toHaveLength(1);
    expect(door.querySelectorAll('.door-logo svg')).toHaveLength(7);
    expect(door.querySelectorAll('.door-lit.on')).toHaveLength(0);
    doorProgress(0.6);
    expect(door.querySelectorAll('.door-lit.on')).toHaveLength(4);
    expect(door.getAttribute('aria-valuenow')).toBe('60');
    openDoor();
    openDoor();
    expect(door.querySelectorAll('.door-lit.on')).toHaveLength(6);
    vi.runAllTimers();
    expect(document.querySelector('.door')).toBeNull();
  });
  it('字の絵がすべてそろっている', () => {
    showDoor();
    expect(document.querySelector('.door')!.innerHTML).not.toContain('undefined');
    openDoor();
  });
  it('15秒進まないと、時間がかかっていると知らせ、進めば消す', () => {
    vi.useFakeTimers();
    showDoor();
    const door = document.querySelector('.door')!;
    doorProgress(0.3);
    vi.advanceTimersByTime(14900);
    expect(door.classList.contains('slow')).toBe(false);
    vi.advanceTimersByTime(200);
    expect(door.classList.contains('slow')).toBe(true);
    doorProgress(0.5);
    expect(door.classList.contains('slow')).toBe(false);
    openDoor();
    vi.runAllTimers();
  });
  it('本体を読めなかったら、止まったままにせず「もう一度」を出す', () => {
    const reload = vi.fn();
    doorFailed(reload);
    const door = document.querySelector('.door')!;
    expect(door.textContent).toContain('読み込めませんでした');
    door.querySelector('button')!.click();
    expect(reload).toHaveBeenCalledOnce();
  });
});
