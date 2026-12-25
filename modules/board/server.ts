import { defineServer } from '@flagstone-engine/server';
import { MoveToIntent, StepIntent } from '@flagstone-engine/sim';
import { parseSquare, writePosition } from '../chess/rules.ts';
import { registerCommands } from './commands.ts';
import { BoardRun } from './run.ts';
import { type BoardApi, boardModule } from './shared.ts';

const WALKING: ReadonlySet<string> = new Set([StepIntent.name, MoveToIntent.name]);

export const board = defineServer(boardModule, (ctx): BoardApi => {
  const boards = new Map<string, BoardRun>();
  const defs = ctx.content('boards');
  for (const { mapId, entity, props } of ctx.placed('board_anchor')) {
    const def = defs.get(props.board);
    if (def === undefined) ctx.log(`${entity.id} on ${mapId} names '${props.board}', which is not in content/boards.`);
    else if (boards.has(props.board)) ctx.log(`${props.board} has a second anchor, ${entity.id}; it is left out.`);
    else boards.set(props.board, new BoardRun(ctx, props.board, def, mapId, entity));
  }
  registerCommands(ctx, boards);

  ctx.system({
    id: 'board:run',
    after: ['core:movement'],
    run(instance) {
      for (const b of boards.values()) if (b.instance === instance) b.tick();
    },
  });

  // Pieces do not walk (R4). A walk under way when a match starts is stopped by the seating.
  ctx.guard((_instance, entity, intent) =>
    WALKING.has(intent) && [...boards.values()].some((b) => b.holds(entity)) ? 'seated' : undefined,
  );

  // Someone may log in on a square of a match they are not in (R5).
  ctx.onPlayerArrive((instance) => {
    for (const b of boards.values()) if (b.running && b.instance === instance) b.clearStrays();
  });

  // A leaver's piece becomes a statue, so the board is never short of one. M2 adds the rest of R27.
  ctx.onPlayerLeave((_instance, entity) => {
    for (const b of boards.values()) b.leave(entity);
  });

  return {
    config: ctx.config,
    boards: () => [...boards.keys()],
    phase: (id) => boards.get(id)?.phase,
    position: (id) => {
      const b = boards.get(id);
      return b === undefined ? undefined : writePosition(b.position);
    },
    pieceOn: (id, name) => {
      const square = parseSquare(name);
      return square === null ? undefined : boards.get(id)?.pieces.get(square);
    },
    seatedAt: (entity) => [...boards.values()].find((b) => b.seats.has(entity as never))?.id,
  };
});
