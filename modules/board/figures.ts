import type { EntityId } from '@flagstone-engine/schema';
import { Blocker, type MapInstance, Name, Position, Sprite, Unsaved } from '@flagstone-engine/sim';
import type { Piece } from '../chess/rules.ts';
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

/** Puts a statue on the map: a piece with no player. Its badge says what it is, so it has no name tag. */
export const placeStatue = (instance: MapInstance, at: Point, { side, kind }: Piece): EntityId =>
  placeFigure(instance, { at, sprite: `rank-and-file:statue_${side}`, animation: kind });

/** Lets people walk through a statue: one of a match that is over (R29). */
export const openStatue = ({ entities }: MapInstance, statue: EntityId): void => {
  entities.set(statue, Blocker, { movement: false, sight: false });
};

/** Makes a statue one of another kind, for a pawn that is promoted (R19). */
export function recutStatue({ entities }: MapInstance, statue: EntityId, kind: Piece['kind']): void {
  const sprite = entities.get(statue, Sprite);
  if (sprite !== undefined) entities.set(statue, Sprite, { ...sprite, animation: kind });
}
