import { fitZoom } from '@flagstone-engine/client';
import { expect, test } from 'vitest';
import config from '../../flagstone.config.ts';
import { panelWidth, type Sight, sightHint } from './sight.ts';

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
    panel: box(width - 40 - panelWidth({ width, tileSize: TILE, zoom: 1 }), 8, width - 8, 300),
    chat: folded ? null : box(8, height - 224, 348, height - 28),
  };
}
const WELL = { size: 8, anchor: { x: 20, y: 16 } };
const GOOSE = { size: 6, anchor: { x: 22, y: 52 } };
/** The middle of a tile of the enclosure, given as its offset from the anchor. */
const at = ({ anchor }: typeof WELL, x: number, y: number) => ({ x: anchor.x + x + 0.5, y: anchor.y + y + 0.5 });

const GO_RIGHT = "You can't see the whole board from here. Walk to the front of the stands on its right, halfway along.";
const FOLD = 'The chat is over part of the board. Press C to fold it away.';

test('R24: from either bench in a small window, the panel sends the player to the stands on the right', () => {
  const small = windowOf(960, 540);
  for (const [x, y] of [[1, 11], [8, 12], [1, -3], [8, -2]] as const) expect(sightHint(WELL, at(WELL, x, y), small, true)).toBe(GO_RIGHT);
  for (const [x, y] of [[1, 10], [6, -3]] as const) expect(sightHint(GOOSE, at(GOOSE, x, y), small, true)).toBe(GO_RIGHT);
});

test('R24: a board under the turn panel is not in sight, even when the window holds it', () => {
  expect(sightHint(WELL, at(WELL, -2, 4), windowOf(960, 540), true)).toBe(GO_RIGHT);
});

test('R24: in the stands on the right only the chat is in the way, and folding it shows every square', () => {
  expect(sightHint(WELL, at(WELL, 11, 4), windowOf(960, 540), true)).toBe(FOLD);
  expect(sightHint(WELL, at(WELL, 11, 4), windowOf(960, 540, true), true)).toBe('');
});

test('R24: a window that shows the whole board from the bench says nothing', () => {
  expect(sightHint(WELL, at(WELL, 4, 11), windowOf(1920, 1080), true)).toBe('');
});

test('R24: a window that is too small anywhere says so', () => {
  expect(sightHint(WELL, at(WELL, 1, 11), windowOf(480, 270), true)).toBe('This window is too small for the whole board. Make it bigger, or zoom the page out.');
});

test('from any square of a big board in a 960 by 540 window, only the chat is ever in the way', () => {
  for (let x = 1; x <= 8; x++)
    for (let y = 1; y <= 8; y++) {
      expect(sightHint(WELL, at(WELL, x, y), windowOf(960, 540, true), false)).toBe('');
      expect(['', FOLD]).toContain(sightHint(WELL, at(WELL, x, y), windowOf(960, 540), false));
    }
  expect(sightHint(WELL, at(WELL, 8, 1), windowOf(960, 540), false)).toBe(FOLD);
});

test('a seated player whose window cuts the board off is told to zoom out, not to walk', () => {
  expect(sightHint(WELL, at(WELL, 1, 8), windowOf(960, 400), false)).toBe('Your window cuts off part of the board. Zoom the page out to see all of it: hold Ctrl (Cmd on a Mac) and press minus.');
});

test('the turn panel is as wide as there is room for beside the board', () => {
  expect(panelWidth({ width: 960, tileSize: TILE, zoom: 1 })).toBe(200);
  expect(panelWidth({ width: 1040, tileSize: TILE, zoom: 1 })).toBe(240);
  expect(panelWidth({ width: 1920, tileSize: TILE, zoom: 2 })).toBe(270);
  expect(panelWidth({ width: 640, tileSize: TILE, zoom: 1 })).toBe(200);
});

test('the zoom keeps a whole big board in the window, and clear of the turn panel, from any of its squares', () => {
  const { across, down } = config.minTiles ?? {};
  for (const [width, height] of [[960, 540], [1280, 1024], [1366, 768], [1440, 789], [1920, 1080], [2560, 1440], [3840, 2160]] as const) {
    const zoom = fitZoom(width, height, TILE, across, down);
    const [w, h] = [width / (TILE * zoom) / 2, height / (TILE * zoom) / 2];
    // The panel's frame and its distance from the edge are 40 pixels at any zoom.
    const panel = w - (panelWidth({ width, tileSize: TILE, zoom }) + 40) / (TILE * zoom);
    const sight = { window: { left: -w, top: -h, right: w, bottom: h }, panel: { left: panel, top: -h, right: w, bottom: h }, chat: null };
    for (const [x, y] of [[1, 1], [8, 1], [1, 8], [8, 8]] as const) expect(sightHint(WELL, at(WELL, x, y), sight, false), `${width} by ${height}, zoom ${zoom}`).toBe('');
  }
});
