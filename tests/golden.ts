import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { type EffectItem, rasterizeEffects } from '@flagstone-engine/client';
import type { Project } from '@flagstone-engine/schema';
import { type MapInstance, Name, Position, Sprite } from '@flagstone-engine/sim';
import { expect } from 'vitest';

/**
 * Golden images: part of the green drawn as the browser draws it (tiles,
 * figures, then the overlay), held against a picture in tests/golden/. Text
 * needs a browser, so a name tag is drawn as the dark plate it would fill.
 *
 * After a wanted change to the art or the overlay, run the test with
 * UPDATE_GOLDEN=1, look at the new picture, and commit it.
 */

const TILE = 32;
/** The engine's name tags at zoom 1: rows of pixels, and pixels a letter. */
const TAG_ROWS = 12;
const TAG_LETTER = 6;

export interface Picture {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

const blank = (width: number, height: number): Picture => ({ width, height, data: new Uint8Array(width * height * 4) });

/** Reads an 8-bit RGBA PNG, which every sheet here is. */
export function readPng(file: URL): Picture {
  const bytes = readFileSync(file);
  const [width, height] = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  if (bytes[24] !== 8 || bytes[25] !== 6 || bytes[28] !== 0) throw new Error(`${file.pathname} is not a plain 8-bit RGBA PNG.`);
  const parts: Buffer[] = [];
  for (let at = 8; at < bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    if (bytes.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(bytes.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const out = blank(width, height);
  const stride = width * 4;
  const byte = (row: number, i: number): number => (row < 0 || i < 0 ? 0 : (out.data[row * stride + i] ?? 0));
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const [left, up, corner] = [byte(y, i - 4), byte(y - 1, i), i < 4 ? 0 : byte(y - 1, i - 4)];
      const p = left + up - corner;
      const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      const paeth = a <= b && a <= c ? left : b <= c ? up : corner;
      const guess = [0, left, up, (left + up) >> 1, paeth][filter ?? 0] ?? 0;
      out.data[y * stride + i] = (raw[y * (stride + 1) + 1 + i] ?? 0) + guess;
    }
  }
  return out;
}

function pngOf({ width, height, data }: Picture): Buffer {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) raw.set(data.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  const chunk = (type: string, body: Buffer): Buffer => {
    const out = Buffer.alloc(body.length + 12);
    out.writeUInt32BE(body.length, 0);
    out.write(type, 4, 'latin1');
    body.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, body.length + 8)), body.length + 8);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** Copies a block of one picture onto another, see-through where it is. */
function paste(to: Picture, from: Picture, sx: number, sy: number, w: number, h: number, dx: number, dy: number): void {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [tx, ty] = [dx + x, dy + y];
      if (tx < 0 || ty < 0 || tx >= to.width || ty >= to.height) continue;
      const [i, j] = [((sy + y) * from.width + sx + x) * 4, (ty * to.width + tx) * 4];
      const alpha = (from.data[i + 3] ?? 0) / 255;
      for (let k = 0; k < 3; k++) to.data[j + k] = Math.round((from.data[i + k] ?? 0) * alpha + (to.data[j + k] ?? 0) * (1 - alpha));
      to.data[j + 3] = 255;
    }
}

/** The part of a map to draw, in tiles. */
export interface Area {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A figure's name tag, in tiles of the map. */
export interface Tag extends Area {
  readonly name: string;
}

/** Draws an area of a running map as a player sees it at zoom 1, with these effect items over it. */
export function draw(project: Project, instance: MapInstance, area: Area, items: readonly EffectItem[]): { picture: Picture; tags: Tag[] } {
  const picture = blank(area.w * TILE, area.h * TILE);
  const sheets = new Map<string, Picture>();
  const sheet = (path: string): Picture => {
    const known = sheets.get(path) ?? readPng(new URL(`../${path}`, import.meta.url));
    sheets.set(path, known);
    return known;
  };
  const tiles = (pass: string): void => {
    for (const layer of instance.map.meta.layers.filter((l) => l.pass === pass))
      for (let y = 0; y < area.h; y++)
        for (let x = 0; x < area.w; x++) {
          let index = instance.tileAt(area.x + x, area.y + y, 0, layer.id) - 1;
          for (const id of instance.map.meta.tilesets) {
            const set = project.tilesets.get(id);
            if (set === undefined || index < 0) break;
            if (index < set.count)
              paste(picture, sheet(set.imagePath), (index % set.columns) * TILE, Math.floor(index / set.columns) * TILE, TILE, TILE, x * TILE, y * TILE);
            index -= set.count;
          }
        }
  };
  tiles('ground');

  const { entities } = instance;
  const figures = entities.with(Sprite, Position).flatMap((id) => {
    const [at, look] = [entities.get(id, Position), entities.get(id, Sprite)];
    const def = look && project.sprites.get(look.spriteId);
    if (at === undefined || look === undefined || def === undefined) return [];
    const { animations } = def;
    const [frame = 0] = (animations[look.animation ?? ''] ?? animations[`idle_${at.facing}`] ?? animations.idle)?.frames ?? [];
    return [{ x: at.x - area.x, y: at.y - area.y, def, frame, name: entities.get(id, Name)?.name }];
  });
  const tags: Tag[] = [];
  for (const { x, y, def, frame, name } of figures.sort((a, b) => a.y - b.y)) {
    const image = sheet(def.imagePath);
    const [w, h] = [def.frameWidth, def.frameHeight];
    const columns = Math.floor(image.width / w);
    paste(picture, image, (frame % columns) * w, Math.floor(frame / columns) * h, w, h, x * TILE + (TILE - w) / 2, (y + 1) * TILE - h);
    if (name === undefined) continue;
    // As the renderer places it: 2 px above the first row that any frame of the sheet draws on.
    let top = 0;
    while (top < h && !Array.from({ length: image.height / h }, (_, r) => r * h + top).some((row) => image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4).some((v, i) => i % 4 === 3 && v > 0))) top++;
    const plate = { w: name.length * TAG_LETTER, h: TAG_ROWS };
    const [px, py] = [(x + 0.5) * TILE - plate.w / 2, (y + 1) * TILE - h + top - 2 - plate.h];
    const dark = blank(plate.w, plate.h);
    dark.data.fill(24);
    for (let i = 3; i < dark.data.length; i += 4) dark.data[i] = 255;
    paste(picture, dark, 0, 0, plate.w, plate.h, px, py);
    tags.push({ name, x: area.x + px / TILE, y: area.y + py / TILE, w: plate.w / TILE, h: plate.h / TILE });
  }

  const view = { zoom: 1, originX: area.x * TILE, originY: area.y * TILE, width: picture.width, height: picture.height };
  rasterizeEffects(picture, { floor: 0, world: items, light: null, screen: [] }, {
    view,
    tileSize: TILE,
    frame: (id, frame) => {
      const def = project.sprites.get(id as never);
      if (def === undefined) return undefined;
      const image = sheet(def.imagePath);
      const columns = Math.floor(image.width / def.frameWidth);
      return { image, sx: (frame % columns) * def.frameWidth, sy: Math.floor(frame / columns) * def.frameHeight, width: def.frameWidth, height: def.frameHeight };
    },
  });
  tiles('overhead');
  return { picture, tags };
}

/** Holds a picture against tests/golden/<name>.png. One that differs is written to data/golden/ to look at. */
export function matchesGolden(picture: Picture, name: string): void {
  const golden = new URL(`golden/${name}.png`, import.meta.url);
  const update = process.env['UPDATE_GOLDEN'] === '1';
  if (update) {
    mkdirSync(new URL('.', golden), { recursive: true });
    writeFileSync(golden, pngOf(picture));
  }
  if (!existsSync(golden)) throw new Error(`There is no golden image ${name}. Run the test with UPDATE_GOLDEN=1 to make it, and look at it.`);
  const wanted = readPng(golden);
  const same = wanted.width === picture.width && wanted.height === picture.height && Buffer.from(wanted.data).equals(Buffer.from(picture.data));
  if (!same) {
    const seen = new URL(`../data/golden/${name}.png`, import.meta.url);
    mkdirSync(new URL('.', seen), { recursive: true });
    writeFileSync(seen, pngOf(picture));
  }
  expect(same, `the picture is not golden/${name}.png; see data/golden/${name}.png`).toBe(true);
}
