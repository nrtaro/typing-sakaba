// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { doorProgress, litCount, openDoor, showDoor } from '../src/mobile/door';

afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

describe('最初のロード画面', () => {
  it('題名の7文字は、読み終えるまで全部はともらない', () => {
    expect(litCount(0)).toBe(0);
    expect(litCount(0.5)).toBe(3);
    expect(litCount(0.99)).toBe(6);
    expect(litCount(1)).toBe(7);
  });
  it('進みに合わせてともり、終わると戸が開いて消える', () => {
    vi.useFakeTimers();
    showDoor();
    showDoor();
    expect(document.querySelectorAll('.door')).toHaveLength(1);
    expect(document.querySelectorAll('.door-lamps i')).toHaveLength(7);
    doorProgress(0.6);
    expect(document.querySelectorAll('.door-lamps .lit')).toHaveLength(4);
    openDoor();
    openDoor();
    expect(document.querySelectorAll('.door-lamps .lit')).toHaveLength(7);
    vi.runAllTimers();
    expect(document.querySelector('.door')).toBeNull();
  });
});
