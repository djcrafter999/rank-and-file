import { globSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { isLow, sandLeft } from '../modules/board/hud.ts';
import { sandglass } from '../modules/board/sandglass.ts';
import { CHAT, COLORS } from '../modules/board/theme.ts';
import { STONES } from '../modules/longgame/panel.ts';

const rgb = (hex: string): number[] => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
/** The contrast of two colours, from 1 to 21, as WCAG 2 counts it. */
function contrast(a: readonly number[], b: readonly number[]): number {
  const light = (color: readonly number[]): number => {
    const [r = 0, g = 0, bl = 0] = color.map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi = 1, lo = 1] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('every colour of words is at least 4.5 to 1 on the paper and its tints', () => {
  const words = ['ink', 'soft', 'red', 'gold', 'chalk', 'soot', 'green'] as const;
  for (const name of words)
    for (const under of ['paper', 'tint'] as const)
      expect(contrast(rgb(COLORS[name]), rgb(COLORS[under])), `${name} on ${under}`).toBeGreaterThanOrEqual(4.5);
  // Your own offer is marked with a stronger tint, and has only these words on it.
  for (const name of ['ink', 'soft'] as const) expect(contrast(rgb(COLORS[name]), rgb(COLORS.mine)), `${name} on mine`).toBeGreaterThanOrEqual(4.5);
});

test("the chat's lines are at least 4.5 to 1 on the slate, with the lightest square behind it", () => {
  const [slate, square] = [rgb(CHAT.slate), rgb('#ffffff')];
  const under = slate.map((c, i) => c * CHAT.alpha + (square[i] ?? 0) * (1 - CHAT.alpha));
  // The engine's four colours, and the side channel's.
  for (const line of ['#f2f2f2', '#ffd78a', '#e39bff', '#8ad4ff', '#f2c14e']) expect(contrast(rgb(line), under), line).toBeGreaterThanOrEqual(4.5);
});

test("the Long Game's small figures are at least 3 to 1 on either square", () => {
  for (const figure of ['chalk', 'soot'] as const)
    for (const square of ['light', 'dark'] as const) expect(contrast(rgb(STONES[figure]), rgb(STONES[square])), `${figure} on ${square}`).toBeGreaterThanOrEqual(3);
});

test('no words on the page are smaller than 13 pixels', () => {
  const files = globSync('modules/**/*.ts').filter((file) => !file.endsWith('.test.ts'));
  const sizes = files.flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/(?:font-size:|font:)[^;`]*?(\d+)px/g)].map(([rule, size]) => ({ file, rule, size: Number(size) })),
  );
  expect(sizes.length).toBeGreaterThan(10);
  expect(sizes.filter(({ size }) => size < 13)).toEqual([]);
});

test('the sand runs from the upper bulb to the lower one, and none is lost', () => {
  const sand = (left: number) => {
    const rows = sandglass(left).map((row) => [...row].filter((c) => c === 's').length);
    const sum = (part: number[]) => part.reduce((a, b) => a + b, 0);
    return [sum(rows.slice(0, 7)), sum(rows.slice(7))];
  };
  const all = sand(1)[0] ?? 0;
  expect(sand(1)).toEqual([all, 0]);
  expect(sand(0)).toEqual([0, all]);
  let before = all;
  for (let left = 1; left >= 0; left -= 1 / 30) {
    const [above = 0, below = 0] = sand(left);
    // The grain that falls is in front of the lower heap.
    expect(above + below).toBeGreaterThanOrEqual(all - 1);
    expect(above).toBeLessThanOrEqual(before);
    before = above;
  }
  // While time is left, so is some sand; more time than the clock's own is a full glass.
  expect(sand(0.001)[0]).toBe(1);
  expect(sand(1.4)).toEqual([all, 0]);
});

test('the glass empties with the clock, and turns red for the last ten seconds of a turn', () => {
  expect([30, 15, 0, 40].map((seconds) => sandLeft(seconds, 30_000))).toEqual([1, 0.5, 0, 1]);
  expect(sandLeft(null, 30_000)).toBeNull();
  expect([11, 10, 0, null].map((seconds) => isLow({ side: 'chalk', seconds }))).toEqual([false, true, true, false]);
  // A countdown is no turn.
  expect(isLow({ side: null, seconds: 5 })).toBe(false);
});
