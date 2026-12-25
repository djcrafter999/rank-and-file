import type { MapBuilder } from '@flagstone-engine/schema';

/**
 * Builds the green, `rank-and-file:midsummer_cross`.
 *
 * content/maps/midsummer_cross/ is this script's output. To change the map,
 * edit this script, delete that folder and run:
 *   npx flagstone map script map-scripts/midsummer_cross.ts
 */
export default (b: MapBuilder): string => {
  const green = b.newMap('midsummer_cross', {
    width: 112,
    height: 80,
    tilesets: ['rank-and-file:placeholder'],
    layers: [{ id: 'ground', pass: 'ground' }],
  });
  green.fill('placeholder/0');
  green.place({ id: 'start', type: 'spawn_point', x: 56, y: 72 });
  return 'Built Midsummer Cross: open grass and the start point.';
};
