import { expect, test } from 'vitest';
import { type Sight, sightHint } from './sight.ts';

const TILE = 32;
/** A window with the turn panel at its top right and the chat at its bottom left, as the page lays them out. */
function windowOf(width: number, height: number, folded = false): Sight {
  const box = (left: number, top: number, right: number, bottom: number) => ({
    left: (left - width / 2) / TILE,
    top: (top - height / 2) / TILE,
    right: (right - width / 2) / TILE,
    bottom: (bottom - height / 2) / TILE,
  });
  return {
    window: box(0, 0, width, height),
    panel: box(width - 310, 8, width - 8, 300),
    chat: folded ? null : box(8, height - 224, 348, height - 28),
  };
}
const WELL = { size: 8, anchor: { x: 20, y: 16 } };
const GOOSE = { size: 6, anchor: { x: 22, y: 52 } };
/** The middle of a tile of the enclosure, given as its offset from the anchor. */
const at = ({ anchor }: typeof WELL, x: number, y: number) => ({ x: anchor.x + x + 0.5, y: anchor.y + y + 0.5 });

const GO_RIGHT = "You can't see the whole board from here. Walk to the middle of the stands on its right.";
const FOLD = 'The chat is over part of the board. Press C to fold it away.';

test('R24: from either bench in a small window, the panel sends the player to the stands on the right', () => {
  const small = windowOf(960, 540);
  for (const [x, y] of [[1, 11], [8, 12], [1, -3], [8, -2]] as const) expect(sightHint(WELL, at(WELL, x, y), small)).toBe(GO_RIGHT);
  for (const [x, y] of [[1, 10], [6, -3]] as const) expect(sightHint(GOOSE, at(GOOSE, x, y), small)).toBe(GO_RIGHT);
});

test('R24: a board under the turn panel is not in sight, even when the window holds it', () => {
  expect(sightHint(WELL, at(WELL, -2, 4), windowOf(960, 540))).toBe(GO_RIGHT);
});

test('R24: in the stands on the right only the chat is in the way, and folding it shows every square', () => {
  expect(sightHint(WELL, at(WELL, 11, 4), windowOf(960, 540))).toBe(FOLD);
  expect(sightHint(WELL, at(WELL, 11, 4), windowOf(960, 540, true))).toBe('');
});

test('R24: a window that shows the whole board from the bench says nothing', () => {
  expect(sightHint(WELL, at(WELL, 4, 11), windowOf(1920, 1080))).toBe('');
});

test('R24: a window that is too small anywhere says so', () => {
  expect(sightHint(WELL, at(WELL, 1, 11), windowOf(480, 270))).toBe('This window is too small for the whole board. Make it bigger, or zoom the page out.');
});
