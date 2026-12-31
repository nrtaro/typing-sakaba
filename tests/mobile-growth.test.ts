// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { Icons } from '../src/mobile/dom';
import { growth } from '../src/mobile/festive';

const icons = { img: (id: string) => `<img class="ic" data-id="${id}">` } as unknown as Icons;
const show = (cleared: number) => {
  const el = document.createElement('div');
  el.innerHTML = growth(icons, cleared, 4, ['a', 'b', 'c', 'd'], (n) => n);
  return el;
};

describe('繁盛記の4日間の絵（スマホ版）', () => {
  it.each([1, 2, 3])('%i日突破：同じ1軒の店に、客が2人ずつ増える', (n) => {
    const el = show(n);
    expect(el.querySelectorAll('.room .bg')).toHaveLength(1);
    expect(el.querySelectorAll('[data-id=guests-seated]')).toHaveLength(n * 2);
    expect(el.querySelectorAll('[data-id=props-actions]')).toHaveLength(6);
    expect(el.querySelectorAll('li.done')).toHaveLength(n);
    expect(el.querySelector('li.now')!.textContent).toContain(`${n + 1}日目`);
    expect(!!el.querySelector('.oiri')).toBe(n === 3);
    expect(el.querySelector('.say')!.textContent).not.toBe('');
  });
});
