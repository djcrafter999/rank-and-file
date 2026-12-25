/** Helpers for figures: a frame is drawn on its own canvas, gets an ink line round it, and is put on a sheet. */
import { Canvas } from './pixelkit.mjs';

/** Draws a line round everything on a canvas, on the empty pixels beside it (corners too with `corners`). */
export function outline(canvas, color, corners = false) {
  const full = (x, y) => canvas.get(x, y)[3] > 0;
  const edge = [];
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      if (full(x, y)) continue;
      const beside = full(x - 1, y) || full(x + 1, y) || full(x, y - 1) || full(x, y + 1);
      const cornered = corners && (full(x - 1, y - 1) || full(x + 1, y - 1) || full(x - 1, y + 1) || full(x + 1, y + 1));
      if (beside || cornered) edge.push([x, y]);
    }
  for (const [x, y] of edge) canvas.set(x, y, color);
  return canvas;
}

/** A sheet of frames, `rows` of them, each painted by a function on a canvas of its own. */
export function sheetOf(rows, size) {
  const sheet = new Canvas(size * Math.max(...rows.map((r) => r.length)), size * rows.length);
  rows.forEach((row, j) =>
    row.forEach((paint, i) => {
      const frame = new Canvas(size, size);
      paint(frame);
      sheet.blit(frame, 0, 0, size, size, i * size, j * size);
    }),
  );
  return sheet;
}
