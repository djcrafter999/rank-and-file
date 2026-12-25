/**
 * The green's tileset, 27 tiles of 32 x 32, drawn pixel for pixel.
 *
 *   node art-scripts/green.mjs            writes content/tilesets/green_tiles.png
 *
 * The order is that of content/tilesets/green_tiles.tileset.json, whose
 * properties and tags are kept by hand: only the picture comes from here.
 */
import { Canvas, noise, tileSheet } from './lib/pixelkit.mjs';
import { CHALK, EARTH, GOLD, GRASS, INK, LEAF, ROPE, SOOT, WATER, WOOD } from './palette.mjs';

const N = 32;
const sheet = tileSheet({ size: N, columns: 4, rows: 7 });
/** Whole numbers from `from` up to `to`, repeatable. */
const pick = (i, seed, from, to) => from + Math.floor(noise(i, seed, 77) * (to - from));

/** A few blades of grass, low and leaning. */
const tuft = (t, x, y, color = GRASS.shade) => {
  t.rect(x, y, 1, 3, color);
  t.rect(x + 2, y - 1, 1, 4, color);
  t.rect(x + 4, y, 1, 3, color);
  t.set(x + 1, y + 2, color);
  t.set(x + 3, y + 2, color);
};
const flower = (t, x, y, petal) => {
  for (const [dx, dy] of [[1, 0], [0, 1], [2, 1], [1, 2]]) t.set(x + dx, y + dy, petal);
  t.set(x + 1, y + 1, GOLD.base);
};
/** Mown grass. Nothing but the flat colour reaches the edge, so any two tiles join. */
const grass = (t, seed) => {
  t.rect(0, 0, N, N, GRASS.base);
  for (let i = 0; i < 5; i++) {
    const [x, y] = [pick(i, seed, 2, 27), pick(i, seed + 9, 2, 29)];
    t.rect(x, y, 3, 1, i % 2 ? GRASS.light : GRASS.deep);
  }
};
const earth = (t, seed) => {
  t.speckle(EARTH.base, EARTH.light, EARTH.dark, seed, 0.035, 2);
  for (let i = 0; i < 3; i++) {
    const [x, y] = [pick(i, seed, 3, 26), pick(i, seed + 5, 3, 27)];
    t.rect(x, y, 3, 2, EARTH.stone);
    t.rect(x, y + 2, 3, 1, EARTH.dark);
  }
};
/** Boards laid across, `rows` of them, each lit from above. */
const planks = (t, rows, { light, base, dark }, seed) => {
  const h = N / rows;
  for (let r = 0; r < rows; r++) {
    t.rect(0, r * h, N, h, base);
    t.rect(0, r * h, N, 1, light);
    t.rect(0, r * h + h - 1, N, 1, dark);
    for (let i = 0; i < 2; i++) t.rect(pick(r * 3 + i, seed, 1, 22), r * h + 3 + i * 2, pick(r + i, seed, 4, 9), 1, light);
    const joint = pick(r, seed + 3, 6, 26);
    t.rect(joint, r * h, 1, h - 1, dark);
    t.set(joint - 2, r * h + h / 2, dark);
    t.set(joint + 2, r * h + h / 2, dark);
  }
};
/** A flagstone with a lit and a shaded edge. */
const slab = (t, base, light, dark, seed) => {
  t.speckle(base, light, dark, seed, 0.02, 2);
  t.rect(0, 0, N, 1, light);
  t.rect(0, 0, 1, N, light);
  t.rect(0, N - 1, N, 1, dark);
  t.rect(N - 1, 0, 1, N, dark);
};
/** Clumps of leaves that wrap round the tile's edges. */
const leaves = (t, clumps, back) => {
  t.rect(0, 0, N, N, back);
  for (const [x, y, r] of clumps)
    for (const dx of [-N, 0, N])
      for (const dy of [-N, 0, N]) {
        t.clip(x + dx, y + dy, r, LEAF.dark, LEAF.base, LEAF.light, LEAF.bright);
      }
};
/** Paint that keeps to its own tile: shapes near an edge would spill onto the next one. */
const inside = (t) => ({
  ...t,
  clip: (cx, cy, r, edge, base, light, bright) => {
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const d = Math.hypot(x - cx, y - cy);
        const lit = Math.hypot(x - cx + r * 0.3, y - cy + r * 0.35);
        if (d > r) continue;
        const n = noise(x >> 1, y >> 1, Math.round(r * 7));
        t.set(x, y, d > r - 1.1 ? edge : lit < r * 0.35 && n > 0.35 ? bright : lit < r * 0.62 && n > 0.2 ? light : base);
      }
  },
});

sheet.tile((t) => grass(t, 1)); // 0 grass
sheet.tile((t) => { // 1 grass with tufts
  grass(t, 2);
  tuft(t, 5, 8);
  tuft(t, 20, 20);
});
sheet.tile((t) => { // 2 grass with clover and daisies
  grass(t, 3);
  t.ellipse(11, 20, 7, 4, GRASS.deep);
  t.ellipse(15, 18, 5, 3, GRASS.deep);
  flower(t, 8, 18, '#fffdf2');
  flower(t, 21, 8, '#fffdf2');
  flower(t, 15, 21, '#f4d9e4');
});
sheet.tile((t) => earth(t, 4)); // 3 lane
sheet.tile((t) => slab(t, '#eee3c4', '#f8f0d8', '#d6c8a2', 5)); // 4 light square
sheet.tile((t) => slab(t, '#66798b', '#778a9c', '#526476', 6)); // 5 dark square

/** A rope of red and white twists, 3 thick with a dark underside. */
const rope = (t, from, to, at, down) => {
  for (let i = from; i < to; i++) {
    const red = Math.floor(i / 4) % 2 === 0;
    for (let k = 0; k < 4; k++) {
      const color = k === 3 ? (red ? ROPE.redDark : ROPE.whiteDark) : red ? ROPE.red : ROPE.white;
      if (down) t.set(at + k, i, color);
      else t.set(i, at + k, color);
    }
  }
};
sheet.tile((t) => { // 6 rope (blocks movement): the same tile runs along every side
  grass(t, 7);
  t.rect(0, 19, N, 1, GRASS.deep);
  t.ellipse(16, 27, 6, 2, GRASS.shade);
  rope(t, 0, N, 14, true);
  rope(t, 0, N, 13, false);
  t.rect(12, 5, 8, 23, INK);
  t.rect(13, 6, 6, 21, WOOD.base);
  t.rect(13, 6, 2, 21, WOOD.light);
  t.rect(18, 6, 1, 21, WOOD.dark);
  t.rect(11, 4, 10, 4, INK);
  t.rect(12, 5, 8, 2, ROPE.white);
  t.rect(12, 6, 8, 1, ROPE.whiteDark);
  t.rect(12, 12, 8, 6, ROPE.redDark);
  t.rect(12, 12, 8, 2, ROPE.red);
  t.rect(12, 15, 8, 1, ROPE.white);
});
sheet.tile((t) => { // 7 gate, open
  earth(t, 8);
  for (const x of [0, 30]) t.rect(x, 0, 2, N, EARTH.dark);
  for (const y of [5, 14, 23]) {
    t.rect(4, y, 24, 4, WOOD.pale);
    t.rect(4, y, 24, 1, EARTH.light);
    t.rect(4, y + 4, 24, 1, WOOD.base);
  }
});
const BENCH = { light: '#e3b97f', base: WOOD.pale, dark: '#a5774a' };
/** A bench: planks with a painted board of the side's colour along the back. */
const bench = (t, trim, trimDark, seed) => {
  planks(t, 4, BENCH, seed);
  t.rect(0, 0, N, 5, trim);
  t.rect(0, 0, N, 1, '#ffffff55');
  t.rect(0, 0, N, 1, trim);
  t.rect(0, 5, N, 1, trimDark);
  for (const x of [6, 25]) t.rect(x, 2, 2, 2, trimDark);
  t.rect(0, 30, N, 2, WOOD.dark);
};
sheet.tile((t) => bench(t, CHALK.trim, CHALK.trimDark, 9)); // 8 Chalk's bench
sheet.tile((t) => { // 9 stands
  planks(t, 2, { light: '#b98d63', base: '#a0744c', dark: '#74502f' }, 10);
  for (const y of [13, 29]) t.rect(0, y, N, 2, '#74502f');
});
sheet.tile((t) => // 10 hedge (blocks movement and sight)
  leaves(inside(t), [[7, 7, 8], [23, 5, 7], [15, 17, 9], [30, 18, 7], [5, 25, 7], [22, 28, 8]], LEAF.dark));
sheet.tile((t) => { // 11 pond (blocks movement)
  t.rect(0, 0, N, N, WATER.base);
  for (const [x, y, w] of [[3, 6, 9], [19, 12, 8], [8, 20, 11], [22, 27, 7]]) {
    t.rect(x, y, w, 1, WATER.light);
    t.rect(x + 2, y + 1, w - 3, 1, WATER.dark);
  }
  t.rect(5, 5, 3, 1, WATER.foam);
  t.rect(21, 11, 2, 1, WATER.foam);
});
sheet.tile((t) => { // 12 oak trunk (blocks movement and sight)
  grass(t, 13);
  t.ellipse(16, 28, 14, 3, GRASS.shade);
  t.rect(7, 0, 18, 29, INK);
  t.rect(4, 26, 24, 4, INK);
  t.rect(8, 0, 16, 28, WOOD.base);
  t.rect(5, 27, 22, 2, WOOD.base);
  t.rect(8, 0, 3, 28, WOOD.light);
  t.rect(21, 0, 3, 28, WOOD.dark);
  for (const [x, y, h] of [[13, 1, 8], [17, 5, 12], [12, 13, 10], [18, 20, 7]]) t.rect(x, y, 1, h, WOOD.dark);
  t.ellipse(15, 14, 3, 4, WOOD.dark);
  t.ellipse(15, 14, 1, 2, INK);
});
/** The oak's crown is one picture, three tiles across, cut into nine. Its middle is tile 13 and the rest are 19 to 26. */
const crown = (() => {
  const size = 3 * N;
  const picture = new Canvas(size, size);
  const clump = (cx, cy, r) => {
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > r) continue;
        const lit = Math.hypot(x - cx + r * 0.3, y - cy + r * 0.4) / r;
        const n = noise(x >> 1, y >> 1, Math.round(cx + cy));
        picture.set(x, y, d > r - 1.2 ? LEAF.dark : lit < 0.4 && n > 0.5 ? LEAF.bright : lit < 0.75 && n > 0.3 ? LEAF.light : n < 0.08 ? LEAF.dark : LEAF.base);
      }
  };
  // The outer clumps first, then those nearer the light on top of them.
  for (let i = 0; i < 13; i++) {
    const turn = (i / 13) * 2 * Math.PI + 0.9;
    clump(48 + Math.cos(turn) * 33, 49 + Math.sin(turn) * 32, 14 + (i % 3));
  }
  for (const [x, y, r] of [[62, 66, 17], [34, 66, 16], [48, 52, 20], [66, 42, 17], [28, 44, 17], [50, 28, 17], [40, 38, 13]]) clump(x, y, r);
  return picture;
})();
const crownTile = (column, row) => sheet.tile((t) => sheet.canvas.blit(crown, column * N, row * N, N, N, (t.index % 4) * N, Math.floor(t.index / 4) * N));
crownTile(1, 1); // 13 oak canopy, over the heads
sheet.tile((t) => { // 14 starting-square mark
  for (const [x, y, sx, sy] of [[3, 3, 1, 1], [28, 3, -1, 1], [3, 28, 1, -1], [28, 28, -1, -1]])
    for (let i = 0; i < 7; i++)
      for (let k = 0; k < 2; k++) {
        t.set(x + sx * i, y + sy * k, GOLD.base);
        t.set(x + sx * k, y + sy * i, GOLD.base);
      }
});
sheet.tile((t) => { // 15 bunting post
  grass(t, 16);
  t.ellipse(16, 29, 4, 1, GRASS.shade);
  t.rect(14, 1, 4, 28, INK);
  t.rect(15, 2, 2, 26, WOOD.light);
  t.rect(0, 5, N, 1, ROPE.whiteDark);
  for (const [x, color] of [[1, '#cf6a5b'], [8, '#e6cf86'], [19, '#7fa9c4'], [25, '#d98f6d']])
    for (let i = 0; i < 6; i++) t.rect(x + Math.floor(i / 2), 6 + i, 6 - 2 * Math.floor(i / 2), 1, color);
});
sheet.tile((t) => bench(t, SOOT.trim, SOOT.trimDark, 17)); // 16 Soot's bench
/** Old stone, cracked and mossy: nobody treads on it. */
const oldStone = (t, base, light, dark, seed) => {
  slab(t, base, light, dark, seed);
  let [x, y] = [pick(1, seed, 6, 22), 2];
  for (let i = 0; i < 11; i++) {
    t.set(x, y, dark);
    t.set(x + 1, y, dark);
    y += 1;
    x += noise(i, seed, 5) > 0.5 ? 1 : -1;
  }
  t.rect(1, 28, 5, 3, GRASS.deep);
  t.rect(1, 26, 2, 2, GRASS.deep);
  t.rect(3, 28, 2, 1, GRASS.light);
};
sheet.tile((t) => oldStone(t, '#cfcbbb', '#e0ddcf', '#aaa593', 18)); // 17 light stone
sheet.tile((t) => oldStone(t, '#5d625f', '#6f7572', '#474b49', 19)); // 18 dark stone
for (const [column, row] of [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]]) crownTile(column, row); // 19 to 26 the canopy's edges

sheet.canvas.save('content/tilesets/green_tiles.png', 1);
