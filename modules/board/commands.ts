import type { ServerContext } from '@flagstone-engine/server';
import { isOnBoard, parseSquare, readPosition } from '../chess/rules.ts';
import type { BoardRun } from './run.ts';
import type { boardModule } from './shared.ts';

const no = (output: string) => ({ ok: false, output });
const yes = (output: string) => ({ ok: true, output });

/** The commands tests and admins drive boards with, and the one for moderators, `board:unseat` (docs/content.md). */
export function registerCommands(ctx: ServerContext<typeof boardModule>, boards: ReadonlyMap<string, BoardRun>): void {
  /** A board by ID, or by the ID's name alone (`well_dispute`). */
  const find = (name: string | undefined): BoardRun | undefined =>
    name === undefined ? undefined : (boards.get(name) ?? [...boards.values()].find((b) => b.id.split(':')[1] === name));

  const command = (
    name: string,
    usage: string,
    description: string,
    run: (board: BoardRun, args: readonly string[]) => { ok: boolean; output: string },
  ): void =>
    ctx.command({
      name: `board:${name}`,
      role: 'admin',
      usage: `<board> ${usage}`.trim(),
      description,
      run([id, ...args]) {
        const board = find(id);
        if (board === undefined) return no(`No board called ${id ?? '(nothing)'}. Boards: ${[...boards.keys()].join(', ')}.`);
        return run(board, args);
      },
    });

  command('state', '', "Print a board's phase, position, clock and seats.", (board) => yes(board.describe()));

  command('set', '<position>', 'Set the position the next match starts from, in chess notation.', (board, args) => {
    if (board.running) return no('A match is running; reset the board first.');
    const position = readPosition(args.join(' '));
    if (position === null) return no('That is not a position in standard chess notation.');
    if (position.variant !== board.def.variant) return no(`${board.def.name} has ${board.layout.size} by ${board.layout.size} squares.`);
    board.setPosition(position);
    return yes(board.describe());
  });

  command('seat', '<player> <square|off>', 'Seat a player on a square, or unseat them.', (board, [name, where]) => {
    const player = name === undefined ? undefined : ctx.findPlayer(name);
    if (player === undefined) return no(`Nobody called ${name ?? '(nothing)'} is playing.`);
    if (where === 'off') {
      if (!board.seats.has(player.entity)) return no(`${player.name} is not seated here.`);
      board.leave(player.entity);
      return yes(`${player.name} is not seated any more.`);
    }
    const square = parseSquare(where ?? '');
    if (square === null || !isOnBoard(board.def.variant, square)) return no(`'${where ?? ''}' is not a square.`);
    if (!board.running) {
      board.carry(player.entity, board.tileOf(square));
      return yes(`${player.name} is carried to ${where}, and is seated when a match starts.`);
    }
    const done = board.takeOver(player.entity, square);
    return done === true ? yes(`${player.name} is the piece on ${where}.`) : no(done);
  });

  command('start', '', 'Start a match now, skipping the countdown.', (board) => {
    if (board.running) return no('A match is already running.');
    board.start();
    return yes(board.describe());
  });

  command('reset', '', 'End the match with no result and return to Gathering.', (board) => {
    board.reset();
    return yes(board.describe());
  });

  ctx.command({
    name: 'board:unseat',
    role: 'moderator',
    usage: '<player>',
    description: 'Take a player out of their match. Their piece becomes a statue, and they get no seat again until the next match.',
    run([name = '']) {
      // By seat, so that it also reaches someone who has just dropped out and may come back.
      for (const board of boards.values()) {
        const seat = [...board.seats.values()].find((s) => s.name.toLowerCase() === name.toLowerCase());
        if (seat === undefined) continue;
        if (!board.running) return no('No match is running there.');
        board.unseatForGood(seat.entity);
        ctx.use('chat').system(`A moderator has taken you out of this match at ${board.def.name}. You may join the next one.`, [seat.entity]);
        return yes(`${seat.name} is out of the match at ${board.def.name} and their piece is a statue.`);
      }
      return no(`Nobody called ${name === '' ? '(nothing)' : name} is in a match.`);
    },
  });
}
