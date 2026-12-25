import type { EntityId } from '@flagstone-engine/schema';
import { Blocker, type MapInstance, Name, Position, Sprite, Unsaved } from '@flagstone-engine/sim';
import type { Point } from './layout.ts';

/** How a figure looks and where it stands, and what its name tag says. */
export interface Figure {
  readonly at: Point;
  readonly sprite: string;
  readonly animation: string;
  /** Left out, the figure has no name tag. */
  readonly name?: string | undefined;
}

/** Puts a plain figure on the map: it blocks its tile and is never saved, so the module makes it again at boot. */
export function placeFigure({ entities }: MapInstance, { at, sprite, animation, name }: Figure): EntityId {
  const id = entities.create();
  entities.set(id, Position, { x: at.x, y: at.y, floor: 0, facing: 'south' });
  entities.set(id, Sprite, { spriteId: sprite, animation });
  if (name !== undefined) entities.set(id, Name, { name });
  entities.set(id, Blocker, { movement: true, sight: false });
  entities.set(id, Unsaved, {});
  return id;
}
