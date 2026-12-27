import { expect, test } from 'vitest';
import { boardLayout } from './layout.ts';
import { nearest, Windows } from './windows.ts';

const windowOf = () => ({
  isOpen: false,
  close() {
    this.isOpen = false;
  },
});

test('Escape closes the window that was opened last, then the one before it', () => {
  const windows = new Windows();
  const [first, second] = [windowOf(), windowOf()];
  windows.add(first);
  windows.add(second);
  expect(windows.closeLast()).toBe(false);
  second.isOpen = true;
  windows.watch();
  first.isOpen = true;
  windows.watch();
  expect(windows.closeLast()).toBe(true);
  expect([first.isOpen, second.isOpen]).toEqual([false, true]);
  // One that was opened again since is the last once more.
  first.isOpen = true;
  windows.watch();
  second.isOpen = false;
  windows.watch();
  second.isOpen = true;
  windows.watch();
  expect(windows.closeLast()).toBe(true);
  expect([first.isOpen, second.isOpen]).toEqual([true, false]);
  expect(windows.closeLast()).toBe(true);
  expect(windows.closeLast()).toBe(false);
});

test('E opens the nearest thing, and something is in reach from every square of every board', () => {
  const things = [{ at: { x: 10, y: 0 } }, { at: { x: 0, y: 3 } }, { at: { x: 40, y: 0 } }];
  expect(nearest(things, { x: 0, y: 0 })).toBe(things[1]);
  expect(nearest(things, { x: 60, y: 0 })).toBeNull();
  for (const size of [8, 6]) {
    const { umpire, signpost } = boardLayout(size);
    for (let x = 1; x <= size; x++) for (let y = 1; y <= size; y++) expect(nearest([{ at: umpire }, { at: signpost }], { x, y })).not.toBeNull();
  }
});
