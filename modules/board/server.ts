import type {} from '@flagstone-engine/flags/shared';
import { defineServer } from '@flagstone-engine/server';
import type { EntityId } from '@flagstone-engine/schema';
import { type IntentResult, MoveToIntent, OK, reject, StepIntent } from '@flagstone-engine/sim';
import { parseSquare, writePosition } from '../chess/rules.ts';
import { registerCommands } from './commands.ts';
import { BoardRun } from './run.ts';
import { placeFigure } from './figures.ts';
import type { BoardRecord } from './records.ts';
import { BackIntent, type BoardApi, boardModule, LeaveIntent, Noticeboard, OfferIntent, Signpost, StepInIntent, SwitchIntent, Welcome, WELCOMED } from './shared.ts';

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

  // A signpost carries its board's record to everyone who sees it, and is told of each new result.
  const signposts = ctx.placed('board_signpost').flatMap(({ mapId, entity, props }) => {
    const about = boards.get(props.board);
    if (about === undefined) ctx.log(`${entity.id} on ${mapId} is about '${props.board}', which is not a board on a map.`);
    return about === undefined ? [] : [{ mapId, at: entity, about, figure: null as EntityId | null, told: null as BoardRecord | null }];
  });
  ctx.system({
    id: 'board:signposts',
    after: ['board:run'],
    run(instance) {
      for (const post of signposts) {
        if (ctx.world.instance(post.mapId) !== instance) continue;
        const { id, def, record } = post.about;
        if (post.figure === null || !instance.entities.exists(post.figure)) {
          post.figure = placeFigure(instance, { at: post.at, sprite: 'rank-and-file:furniture', animation: 'signpost', name: def.name });
          post.told = null;
        }
        if (post.told === record) continue;
        post.told = record;
        instance.entities.set(post.figure, Signpost, { board: id, record });
      }
    },
  });

  // The noticeboard carries what every board is doing.
  const noticeboards = ctx.placed('board_noticeboard').map(({ mapId, entity }) => ({ mapId, at: entity, figure: null as EntityId | null, told: '' }));
  const notices = () =>
    [...boards.values()].map((b) => ({
      board: b.id,
      now: b.phase === 'turn' || b.phase === 'playing' ? ('match' as const) : b.phase,
      players: b.running ? { chalk: b.seatedOn('chalk').length, soot: b.seatedOn('soot').length } : b.waiting(),
      gate: b.southGate,
    }));
  ctx.system({
    id: 'board:noticeboards',
    after: ['board:run'],
    run(instance) {
      for (const notice of noticeboards) {
        if (ctx.world.instance(notice.mapId) !== instance) continue;
        if (notice.figure === null || !instance.entities.exists(notice.figure)) {
          notice.figure = placeFigure(instance, { at: notice.at, sprite: 'rank-and-file:furniture', animation: 'noticeboard', name: 'Noticeboard' });
          notice.told = '';
        }
        const now = notices();
        const text = JSON.stringify(now);
        if (text === notice.told) continue;
        notice.told = text;
        instance.entities.set(notice.figure, Noticeboard, { boards: now });
      }
    },
  });

  // A character is shown the welcome panel once, on their first arrival.
  const flags = ctx.use('flags');
  ctx.onPlayerArrive((_instance, entity) => {
    if (flags.is(entity, WELCOMED)) return;
    flags.set(entity, WELCOMED);
    ctx.notify(Welcome, {}, [entity]);
  });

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

  /** The board a player is seated at. */
  const boardOf = (entity: EntityId): BoardRun | undefined => [...boards.values()].find((b) => b.seats.has(entity));
  const answer = (refused: string | null): IntentResult => (refused === null ? OK : reject(refused));
  ctx.intent(OfferIntent, (_instance, entity, { from, to, promotion }) => {
    const [a, b] = [parseSquare(from), parseSquare(to)];
    if (a === null || b === null) return reject('cannot_go_there');
    const at = boardOf(entity);
    return at === undefined ? reject('not_seated') : answer(at.offer(entity, { from: a, to: b, ...(promotion && { promotion }) }));
  });
  ctx.intent(BackIntent, (_instance, entity, { offer }) => {
    const at = boardOf(entity);
    return at === undefined ? reject('not_seated') : answer(at.back(entity, offer));
  });

  ctx.intent(StepInIntent, (instance, entity, data) => {
    const square = parseSquare(data.square);
    if (square === null) return reject('not_a_statue');
    const at = boardOf(entity) ?? [...boards.values()].find((b) => b.instance === instance && b.benchUnder(entity) !== null);
    return at === undefined ? reject('not_on_bench') : answer(at.stepIn(entity, square));
  });

  ctx.intent(SwitchIntent, (_instance, entity, { which, on }) => {
    const at = boardOf(entity);
    return at === undefined ? reject('not_seated') : answer(at.flip(entity, which, on));
  });
  ctx.intent(LeaveIntent, (_instance, entity) => {
    const at = boardOf(entity);
    return at === undefined ? reject('not_seated') : answer(at.leaveMatch(entity));
  });

  // Someone who left a match that still runs is seated on their old side's bench (R27).
  ctx.onPlayerEnter((instance, entity) => {
    for (const b of boards.values()) if (b.instance === instance) b.welcomeBack(entity);
  });

  // Someone may log in on a square of a match they are not in (R5).
  ctx.onPlayerArrive((instance) => {
    for (const b of boards.values()) if (b.running && b.instance === instance) b.clearStrays();
  });

  // A leaver's piece becomes a statue at once (R27).
  ctx.onPlayerLeave((_instance, entity) => {
    for (const b of boards.values()) b.wentAway(entity);
  });

  const linesOf = (figure: string) => [...ctx.content('umpire_lines').values()].find((set) => set.figure === figure);
  return {
    config: ctx.config,
    linesOf,
    boards: () => [...boards.keys()],
    phase: (id) => boards.get(id)?.phase,
    position: (id) => {
      const b = boards.get(id);
      return b === undefined ? undefined : writePosition(b.position);
    },
    record: (id) => boards.get(id)?.record,
    offers: (id) => boards.get(id)?.offerViews() ?? [],
    pieceOn: (id, name) => {
      const square = parseSquare(name);
      return square === null ? undefined : boards.get(id)?.pieces.get(square);
    },
    seatedAt: (entity) => boardOf(entity as EntityId)?.id,
    seat: (entity) => boardOf(entity as EntityId)?.seatInfo(entity as EntityId),
    stateEntity: (id) => boards.get(id)?.stateEntity ?? undefined,
    enclosure: (entity) => {
      const b = [...boards.values()].find((one) => one.inEnclosure(entity as EntityId));
      return b && { board: b.id, size: b.layout.size };
    },
    pieceAt: (id, name) => {
      const square = parseSquare(name);
      return square === null ? null : (boards.get(id)?.position.squares[square] ?? null);
    },
    notNow: (entity) => {
      const at = boardOf(entity as EntityId);
      return at === undefined ? 'not_seated' : at.notNow(entity as EntityId);
    },
    extendTurn: (id, ms) => boards.get(id)?.extendTurn(ms),
    seated: (id) => boards.get(id)?.seatInfos() ?? [],
  };
});
