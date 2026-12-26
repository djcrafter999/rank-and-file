import type { Bot, BotResult } from '@flagstone-engine/bots';
import type { ServerMessage } from '@flagstone-engine/protocol';
import { type hudContent as HudContentOf, hudContent } from '../modules/board/hud.ts';
import { rosterContent } from '../modules/board/roster.ts';
import { rulesPages } from '../modules/board/rules-panel.ts';
import {
  BackIntent,
  Ballot,
  BoardConfigSchema,
  type BoardDef,
  BoardRoster,
  BoardState,
  LeaveIntent,
  MatchEnded,
  MovePlayed,
  Noticeboard,
  OfferIntent,
  REFUSALS,
  resultWords,
  Seat,
  StepInIntent,
  SwitchIntent,
  Switches,
} from '../modules/board/shared.ts';
import { squareToLocal } from '../modules/board/layout.ts';
import { type BoardView, boardView, inEnclosure, isRunning, isStatue, squareOnBoard } from '../modules/board/view.ts';
import * as chess from '../modules/chess/rules.ts';
import { CalledIt, CallIntent, CrowdConfigSchema, type Heckle, HeckleIntent, Mine, PointOfOrderIntent, REFUSALS as CROWD_REFUSALS, SIDE_CHANNEL } from '../modules/crowd/shared.ts';
import { rulesPage } from '../modules/crowd/rules.ts';

/** What the game's browser client is sent of the game's content, as far as it is used here. */
interface Content {
  readonly tickRate: number;
  readonly content: {
    readonly boards: Readonly<Record<string, BoardDef>>;
    readonly heckles: Readonly<Record<string, Heckle>>;
  };
}

const LETTERS: Readonly<Record<chess.Kind, string>> = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };
const NAMES: Parameters<typeof HudContentOf>[0]['names'] = { pawn: 'Pawn', knight: 'Knight', bishop: 'Bishop', rook: 'Rook', queen: 'Queen', king: 'King' };
/** The game's settings, which its config leaves at their defaults. */
const BOARD = BoardConfigSchema.parse({});
const CROWD = CrowdConfigSchema.parse({});
/** A player who has backed nothing is woken once more when this much of the turn is left. */
const LATE_MS = 60_000;

const HELP = `  boards             what every board is doing (from the noticeboard at the crossroads)
  go <board>         walk to a board, such as go goose_dispute
  stand <square>     before a match: stand on a starting square to be that piece
  rules              the Umpire's rules for the board you are at
  offer <from> <to> [queen|rook|knight|bishop]   offer a move for your side; it also puts your back on it
  back <number>      put your back on an offer
  say <words>        talk to your own side only
  shout <words>      talk to everyone near, the other side too
  order              point of order: more time for this turn, once a match
  call <square>      on their turn: call the piece you think will move
  heckle [name]      a canned call; without a name, the list
  stepin <square>    from the bench: take over one of your side's statues
  flag on|off        your white flag, to resign
  shake on|off       your offer of a draw
  leave              give up your seat in this match`;

/** Rank & File in words, for one character: what the browser would show them, and what they may do. */
export class PlayerView {
  /** Told each new line as it arrives. */
  onNews: (line: string) => void = () => undefined;
  private readonly bot: Bot;
  private readonly content: Content;
  /** Lines that came since something was last printed. */
  private news: string[] = [];
  private last: ServerMessage | undefined;
  /** Server time less this process's own, in ms. */
  private offset = Number.NEGATIVE_INFINITY;
  /** What the player was last shown of the turn, and whether somebody spoke since. */
  private shown = '';
  private spokenTo = false;
  /** The turn whose late call was used up. */
  private lateFor = '';

  constructor(bot: Bot, content: unknown) {
    this.bot = bot;
    this.content = content as Content;
  }

  help(): string {
    return HELP;
  }

  /** Reads what the server sent since the last time. Runs all the time, since a bot forgets old messages. */
  watch(): void {
    const { received, mirror } = this.bot;
    this.offset = Math.max(this.offset, (mirror.tick * 1000) / this.content.tickRate - performance.now());
    const from = this.last === undefined ? 0 : received.lastIndexOf(this.last) + 1;
    this.last = received.at(-1);
    for (const message of received.slice(from)) {
      const line = message.t === 'event' ? this.line(message.name, message.data) : null;
      if (line === null) continue;
      this.news.push(line);
      this.onNews(line);
    }
  }

  private now(): number {
    return performance.now() + this.offset;
  }

  /** An event in words, or null for one that something else already says. */
  private line(name: string, data: unknown): string | null {
    if (name === 'chat:line') {
      const { channel, from, text } = data as { channel: string; from: string; text: string };
      // Their own words are no news to them.
      if (from === this.bot.name) return null;
      if (channel === SIDE_CHANNEL) this.spokenTo = true;
      return from === '' ? text : `[${channel === SIDE_CHANNEL ? 'your side' : channel === 'local' ? 'aloud' : channel}] ${from}: ${text}`;
    }
    const board = this.view()?.state.board;
    const move = name === MovePlayed.name ? MovePlayed.schema.safeParse(data) : undefined;
    if (move?.success && move.data.board === board) {
      const { side, piece, from, to, taken, check, mate, by, promotion } = move.data;
      const who = by === null ? '' : ` (offered by ${this.bot.see(by)?.name ?? 'somebody'})`;
      return `${side === 'chalk' ? 'Chalk' : 'Soot'} played ${piece} ${from} to ${to}${taken === null ? '' : `, taking a ${taken}`}${promotion ? `, which became a ${promotion}` : ''}${mate ? ', checkmate' : check ? ', check' : ''}${who}`;
    }
    const called = name === CalledIt.name ? CalledIt.schema.safeParse(data) : undefined;
    if (called?.success) return `You called it: ${called.data.piece} ${called.data.from} to ${called.data.to}.`;
    const ended = name === MatchEnded.name ? MatchEnded.schema.safeParse(data) : undefined;
    if (ended?.success && ended.data.board === board) return `THE MATCH IS OVER. ${resultWords(ended.data)}`;
    return null;
  }

  private views(): BoardView[] {
    return this.bot.entities().flatMap((e) => {
      const state = e.get(BoardState);
      return (state && boardView(state, e.get(BoardRoster)?.players)) ?? [];
    });
  }

  /** The board this player is seated at, or stands beside. */
  private view(): BoardView | undefined {
    if (this.bot.mirror.self === null) return undefined;
    const me = this.bot.self();
    const seat = me.get(Seat);
    return this.views().find((v) => (seat?.board != null ? v.state.board === seat.board : inEnclosure(v, me)));
  }

  /** The legal moves of this player's side, if it is their turn: the browser puts dots on these. */
  private moves(view: BoardView): chess.Move[] {
    return view.state.phase === 'turn' && this.bot.self().get(Seat)?.side === view.position.toMove ? chess.legalMoves(view.position) : [];
  }

  /** What there is to answer this turn, to tell whether any of it is new. */
  private turnKey(view: BoardView): string {
    const { position, offers, phase, result } = view.state;
    return JSON.stringify([position, phase === 'turn', offers, this.bot.self().get(Ballot)?.backs, result]);
  }

  /** Whether there is something new for this player to act on: their side's turn, a new offer, back or word in it, or the end. */
  needsYou(): boolean {
    const view = this.view();
    if (view === undefined) return false;
    const fresh = this.turnKey(view) !== this.shown;
    if (view.state.phase === 'finished') return fresh;
    // With one legal move there is nothing to choose.
    if (this.moves(view).length < 2) return false;
    if (fresh || this.spokenTo) return true;
    const undecided = this.bot.self().get(Ballot)?.mine == null;
    return undecided && this.lateFor !== view.state.position && (view.state.endsAt ?? Number.POSITIVE_INFINITY) - this.now() < LATE_MS;
  }

  private takeNews(): string[] {
    this.watch();
    const lines = this.news.length === 0 ? [] : ['Since you last looked:', ...this.news.map((l) => `  ${l}`), ''];
    this.news = [];
    const view = this.view();
    if (view !== undefined) {
      this.shown = this.turnKey(view);
      this.lateFor = view.state.position;
    }
    this.spokenTo = false;
    return lines;
  }

  /** The words of the turn panel. */
  private panel(view: BoardView): string[] {
    const me = this.bot.self();
    const seat = me.get(Seat);
    const side = seat?.side ?? null;
    const running = isRunning(view.state.phase);
    const taken = running ? [] : this.bot.entities().flatMap((e) => (e.name === undefined ? [] : (squareOnBoard(view, e) ?? [])));
    const hud = hudContent({
      view,
      def: this.content.content.boards[view.state.board],
      names: NAMES,
      side,
      bench: side !== null && seat?.square == null ? { side, late: false, statue: null } : null,
      ballot: me.get(Ballot),
      forfeitAt: BOARD.dithersToForfeit,
      taken,
      on: running && seat?.square == null ? null : squareOnBoard(view, me),
      now: this.now(),
    });
    const mine = me.get(Mine);
    const yours = view.state.phase === 'turn' && side === view.position.toMove;
    return [
      `${hud.title}. ${hud.status.replace(/[.!]?$/, (end) => end || '.')}${hud.seconds === null ? '' : ` ${hud.seconds} seconds left.`}`,
      ...[hud.youAre && `${hud.youAre}.`, hud.dithers, hud.dusk, hud.switches].filter((l) => l !== ''),
      // During a turn the panel's hint is about the mouse and the keys.
      ...(running ? [] : [hud.hint]),
      ...(hud.offers.length === 0 ? (yours ? ['No offers yet this turn.'] : []) : ['Offers:']),
      ...hud.offers.map((o) => `  ${o.number}. ${o.text}, by ${o.by}. Weight ${o.weight}${o.place && ` (${o.place})`}${o.mine ? '. YOUR BACK IS HERE' : ''}${o.backers && `. Also backed by ${o.backers}`}`),
      ...(yours ? [`New offers you may still make this turn: ${me.get(Ballot)?.offersLeft ?? 0}.${mine?.pointOfOrder ? ' You still have your point of order.' : ''}`] : []),
      ...(running && side !== null && !yours && mine?.call ? [`Your call: the piece on ${mine.call}.`] : []),
    ];
  }

  private board(view: BoardView): string[] {
    const { size, lastMove } = view.state;
    const files = [...'abcdefgh'.slice(0, size)].join(' ');
    const rows = Array.from({ length: size }, (_, row) => {
      const rank = size - 1 - row;
      const cells = Array.from({ length: size }, (_, file) => {
        const piece = view.position.squares[chess.squareAt(file, rank)];
        if (piece == null) return '.';
        return piece.side === 'chalk' ? LETTERS[piece.kind].toUpperCase() : LETTERS[piece.kind];
      });
      return `  ${rank + 1} ${cells.join(' ')} ${rank + 1}`;
    });
    return ['', `    ${files}`, ...rows, `    ${files}`, '  CAPITALS are Chalk, small letters are Soot; n is a knight.', ...(lastMove === null ? [] : [`  Last move: ${lastMove.from} to ${lastMove.to}.`])];
  }

  private roster(view: BoardView): string[] {
    if (!isRunning(view.state.phase)) return [];
    const { sides } = rosterContent({ view, names: NAMES, forfeitAt: BOARD.dithersToForfeit, switches: this.bot.self().get(Switches) });
    const seat = this.bot.self().get(Seat);
    const side = seat?.side;
    // On the bench a player may step in for these.
    const statues =
      side == null || seat?.square !== null
        ? []
        : [...view.position.squares.keys()].filter((s) => isStatue(view, s, side)).map((s) => `${view.position.squares[s]?.kind} ${chess.squareName(s)}`);
    return [
      '',
      ...sides.map((s) => `${s.heading}: ${[...s.players.map((p) => `${p.name} (${p.piece})`), s.statues].join(', ')}`),
      ...(statues.length === 0 ? [] : [`Statues you may step in for: ${statues.join(', ')}`]),
    ];
  }

  private legal(view: BoardView): string[] {
    const moves = this.moves(view);
    const from = [...new Set(moves.map((m) => m.from))];
    const to = (f: chess.SquareIndex): string =>
      [...new Set(moves.filter((m) => m.from === f).map((m) => `${chess.squareName(m.to)}${view.position.squares[m.to] == null ? '' : ' (takes)'}`))].join(', ');
    return moves.length === 0 ? [] : ['', "Your side's legal moves:", ...from.map((f) => `  ${view.position.squares[f]?.kind} ${chess.squareName(f)} to ${to(f)}`)];
  }

  /** News and the turn panel, without the board. */
  brief(): string {
    const lines = this.takeNews();
    const view = this.view();
    return [...lines, ...(view === undefined ? ['You are not at a board.'] : this.panel(view))].join('\n');
  }

  /** Everything this player can see. */
  screen(): string {
    const view = this.view();
    if (view === undefined) {
      const { x, y } = this.bot.self();
      return [...this.takeNews(), `You are on the green at (${x}, ${y}), not at a board.`, ...this.noticeboard()].join('\n');
    }
    return [this.brief(), ...this.board(view), ...this.roster(view), ...this.legal(view)].join('\n');
  }

  private notices() {
    return this.bot.entities().flatMap((e) => e.get(Noticeboard)?.boards ?? []);
  }

  private noticeboard(): string[] {
    const notices = this.notices();
    if (notices.length === 0) return ['The noticeboard is out of sight.'];
    const small = (id: string): string => (this.content.content.boards[id]?.variant === 'los_alamos' ? 'small board' : 'big board');
    return ['The noticeboard says:', ...notices.map((n) => `  ${n.board.split(':')[1]} (${small(n.board)}): ${n.now}, Chalk ${n.players.chalk}, Soot ${n.players.soot}`)];
  }

  private async send(name: string, data: unknown): Promise<string> {
    return this.answer(await this.bot.intent(name, data));
  }

  private answer(result: BotResult): string {
    return result.ok ? 'Done.' : `Refused: ${REFUSALS[result.code] ?? CROWD_REFUSALS[result.code] ?? result.code}`;
  }

  private async walk(x: number, y: number): Promise<string> {
    const result = await this.bot.moveTo(x, y);
    const { x: atX, y: atY } = this.bot.self();
    return !result.ok && result.code === 'stopped' ? `You stopped at (${atX}, ${atY}), short of (${x}, ${y}): somebody may be standing there.` : this.answer(result);
  }

  /** Does one thing. Null for a command there is not. */
  async act(verb: string, args: readonly string[]): Promise<string | null> {
    const [first = '', second = '', third] = args.map((a) => a.toLowerCase());
    const words = args.join(' ');
    const onOff = first === 'on' ? true : first === 'off' ? false : null;
    const view = this.view();
    switch (verb) {
      case 'boards':
        return this.noticeboard().join('\n');
      case 'go': {
        const notice = this.notices().find((n) => n.board.split(':')[1] === first);
        if (notice === undefined) return `The noticeboard in sight names no board '${first}'.`;
        // As from the welcome panel: to the gate. One tile short of it leaves the way in free.
        return this.walk(notice.gate.x, notice.gate.y + 1);
      }
      case 'stand': {
        const square = chess.parseSquare(first);
        if (view === undefined || square === null) return 'Go to a board first, then stand on a square such as b1.';
        const { anchor, size } = view.state;
        const local = squareToLocal(size, { file: chess.fileOf(square) + 1, rank: chess.rankOf(square) + 1 });
        return this.walk(anchor.x + local.x, anchor.y + local.y);
      }
      case 'rules': {
        const def = this.content.content.boards[view?.state.board ?? ''];
        if (def === undefined) return 'Go to a board first.';
        const heckles = Object.values(this.content.content.heckles);
        return ['(Where these name a key or a click, use the command that help lists instead.)', ...[...rulesPages(def, BOARD), rulesPage(CROWD, heckles, chess.VARIANT_SIZE[def.variant])].map((p) => `${p.title}\n${p.lines.map((l) => `  ${l.text}`).join('\n')}`)].join('\n');
      }
      case 'offer':
        return this.send(OfferIntent.name, { from: first, to: second, ...(third && { promotion: third }) });
      case 'back':
        return this.send(BackIntent.name, { offer: Number(first) });
      case 'say':
        return this.answer(await this.bot.say(words, SIDE_CHANNEL));
      case 'shout':
        return this.answer(await this.bot.say(words));
      case 'order':
        return this.send(PointOfOrderIntent.name, {});
      case 'call':
        return this.send(CallIntent.name, { square: first });
      case 'heckle': {
        const heckles = Object.entries(this.content.content.heckles).map(([id, h]) => ({ id, short: id.replace(/^.*heckle_/, ''), text: h.text }));
        const heckle = heckles.find((h) => h.short === first);
        return heckle === undefined ? heckles.map((h) => `  ${h.short}: ${h.text}`).join('\n') : this.send(HeckleIntent.name, { heckle: heckle.id });
      }
      case 'stepin':
        return this.send(StepInIntent.name, { square: first });
      case 'flag':
      case 'shake':
        return onOff === null ? `Say ${verb} on or ${verb} off.` : this.send(SwitchIntent.name, { which: verb, on: onOff });
      case 'leave':
        return this.send(LeaveIntent.name, {});
      default:
        return null;
    }
  }
}
