import type { MapBuilder, MapEditor } from '@flagstone-engine/schema';
import { boardLayout, isDark, localToSquare, type Point } from '../modules/board/layout.ts';

/**
 * Builds the green, `rank-and-file:midsummer_cross`.
 *
 * content/maps/midsummer_cross/ is this script's output. To change the map,
 * edit this script, delete that folder and run:
 *   npx flagstone map script map-scripts/midsummer_cross.ts
 *
 * So far: the crossroads, the lane to the north-west and the Well Dispute.
 * The other four enclosures are grass until milestones M4 and M5.
 */

const T = {
  grass: 'green_tiles/0',
  grassTuft: 'green_tiles/1',
  grassDeep: 'green_tiles/2',
  lane: 'green_tiles/3',
  light: 'green_tiles/4',
  dark: 'green_tiles/5',
  rope: 'green_tiles/6',
  gate: 'green_tiles/7',
  benchChalk: 'green_tiles/8',
  stands: 'green_tiles/9',
  benchSoot: 'green_tiles/16',
} as const;

/** Draws a board's enclosure and places its anchor. */
function board(map: MapEditor, name: string, size: number, anchor: Point): void {
  const layout = boardLayout(size);
  const at = (points: readonly Point[]): Point[] => points.map((p) => ({ x: anchor.x + p.x, y: anchor.y + p.y }));
  for (let y = 1; y <= size; y++)
    for (let x = 1; x <= size; x++) {
      const square = localToSquare(size, { x, y });
      if (square !== null) map.set(anchor.x + x, anchor.y + y, isDark(square) ? T.dark : T.light);
    }
  map.cells(at(layout.rope), T.rope).cells(at(layout.gates), T.gate).cells(at(layout.stands), T.stands);
  map.cells(at(layout.bench.chalk), T.benchChalk).cells(at(layout.bench.soot), T.benchSoot);
  map.place({ id: name, type: 'board_anchor', ...anchor, props: { board: `rank-and-file:${name}` } });
}

export default (b: MapBuilder): string => {
  const green = b.newMap('midsummer_cross', {
    width: 112,
    height: 80,
    tilesets: ['rank-and-file:green_tiles'],
    layers: [{ id: 'ground', pass: 'ground' }],
  });
  green.fill(T.grass);
  green.scatter(T.grassTuft, { count: 1500, seed: 1 }).scatter(T.grassDeep, { count: 1500, seed: 2 });

  // The crossroads, three tiles wide: south to Nether Cross, with short arms north and east for later lanes.
  green.rect(55, 60, 3, 20, T.lane).rect(38, 66, 36, 3, T.lane);
  // The lane to the north-west, round the Long Game's ground to the south of the Well Dispute.
  green.rect(38, 30, 3, 39, T.lane).rect(24, 30, 17, 2, T.lane);
  green.place({ id: 'start', type: 'spawn_point', x: 56, y: 72 });

  board(green, 'well_dispute', 8, { x: 20, y: 16 });
  return 'Built Midsummer Cross: the crossroads, the north-west lane and the Well Dispute.';
};
