import { defineClient, type EffectFrame } from '@flagstone-engine/client';
import { type ComponentDef, type IntentResult, MoveToIntent, Name } from '@flagstone-engine/sim';
import type {} from '@flagstone-engine/audio/client';
import type {} from '@flagstone-engine/particles/client';
import type {} from '../chess/client.ts';
import type { SquareIndex } from '../chess/rules.ts';
import { BoardCursor, type CursorHost, markerKeys, spaceKey } from './cursor.ts';
import { HUD_STYLE, hudContent, renderHud } from './hud.ts';
import { BoardInput, type Place } from './input.ts';
import { CONFETTI, glows } from './motion.ts';
import { overlay } from './overlay.ts';
import { button, rosterContent, RosterPanel } from './roster.ts';
import { recordContent, RecordPanel } from './record-panel.ts';
import { type RulesPage, RulesPanel, rulesPages } from './rules-panel.ts';
import { type Box, panelAcross, panelWidth, sightHint } from './sight.ts';
import { standStill } from './still.ts';
import { applyTheme, chatBox, foldChat } from './theme.ts';
import { type Closable, nearest, Windows } from './windows.ts';
import { rows, rowHeight, Speeches } from './umpire.ts';
import {
  BackIntent,
  Ballot,
  type BoardDef,
  BoardRoster,
  BoardState,
  boardModule,
  LeaveIntent,
  MatchEnded,
  Noticeboard,
  OfferIntent,
  REFUSALS,
  Seat,
  Signpost,
  StepInIntent,
  SwitchIntent,
  Switches,
  Umpire,
  UmpireSays,
  Welcome,
} from './shared.ts';
import { type Named, type NameTag, DROP, letterWidth, nameTags } from './names.ts';
import { benchOf, type BoardView, boardView, inEnclosure, isRunning, middleOf, squareOnBoard } from './view.ts';
import { BOARD_KEYS, type KeyHelp, welcomeContent, WelcomePanel } from './welcome-panel.ts';

/** What other modules' browser parts get from `ctx.use('board')`. */
export interface BoardClientApi {
  /** This player's place in a match, or null when they are in none. */
  seat(): Place | null;
  /** Makes an element of the turn panel, above its buttons. It stays while the words above it change. */
  hud(make: () => HTMLElement): void;
  /** What to do about squares that the window cuts off or a panel covers, for somebody who may walk. Empty when all are in sight. */
  sight(board: BoardView['state'], turnPanel: HTMLElement | undefined): string;
  /** Every board in view. */
  views(): readonly BoardView[];
  /** Adds words under a player's name in the Players panel. */
  tags(of: (board: string, name: string) => readonly string[]): void;
  /** Runs when a seated player clicks one of the other side's pieces on their turn. */
  onCall(listener: (square: string) => void): void;
  /** Adds a line to the turn panel. It is asked for every frame; an empty one is left out. */
  note(line: () => string): void;
  /** Adds a page to the end of the rules panel, made for the board it is opened at. */
  rules(page: (def: BoardDef) => RulesPage): void;
  /** Adds keys to the list in the welcome panel. */
  keys(keys: readonly KeyHelp[]): void;
  /** Lets a board of another module be played with the keyboard's marker. */
  cursor(host: CursorHost): void;
  /** The square the marker is on, on a board, or null. */
  marked(board: string): SquareIndex | null;
  /** What a click on an entity with this component does. E does the same for the nearest one. */
  opens(what: ComponentDef, open: (id: number) => void): void;
  /** Lets Escape close a window. */
  window(window: Closable): void;
  /** Shows a line in the turn panel for a few seconds: a refusal, or good news. */
  tell(text: string, good?: boolean): void;
}

declare module '@flagstone-engine/client' {
  interface ClientModuleApis {
    board: BoardClientApi;
  }
}

/** Pixels of a tile (`flagstone.config.ts`), until the first frame tells. */
const TILE_SIZE = 32;
/** How long a refusal, or good news, stays in the HUD. */
const REFUSED_MS = 4000;
/** How long an Umpire's words float over their head. */
const SPEECH_MS = 4000;
/** How far above their tile those words start, in tiles: clear of the name over the head. */
const OVER_NAME = 0.5;

export const board = defineClient(boardModule, (ctx): BoardClientApi => {
  applyTheme();
  const defs = ctx.content('boards');
  const { badges, names, points } = ctx.use('chess');
  // The map's own track is the music, so the birds are a loop of their own.
  const audio = ctx.use('audio');
  ctx.onMapEnter(() => audio.loop('birdsong', 'rank-and-file:birdsong'));

  /** Boards in view. Each is read again only when its state changed. */
  const read = new Map<number, { readonly text: string; readonly view: BoardView | null }>();
  const views = (): BoardView[] => {
    const out: BoardView[] = [];
    const seen = new Set<number>();
    for (const e of ctx.entities()) {
      const state = e.get(BoardState);
      if (state === undefined) continue;
      seen.add(e.id);
      const players = e.get(BoardRoster)?.players ?? [];
      const text = JSON.stringify([state, players]);
      let known = read.get(e.id);
      if (known?.text !== text) {
        known = { text, view: boardView(state, players) };
        read.set(e.id, known);
      }
      if (known.view !== null) out.push(known.view);
    }
    for (const id of read.keys()) if (!seen.has(id)) read.delete(id);
    return out;
  };
  const me = () => {
    const id = ctx.self();
    return id === null ? undefined : ctx.entity(id);
  };
  const mySeat = (): Place | null => {
    const seat = me()?.get(Seat);
    if (seat?.side != null) {
      const view = views().find((v) => v.state.board === seat.board);
      return view === undefined ? null : { view, side: seat.side, as: seat.square === null ? 'bench' : 'piece' };
    }
    // Someone who is in no match and stands on a bench may join that side (R26).
    const at = me()?.position;
    if (at === undefined) return null;
    for (const view of views()) {
      const side = isRunning(view.state.phase) ? benchOf(view, at) : null;
      if (side !== null) return { view, side, as: 'late' };
    }
    return null;
  };

  /** The squares of a board that somebody stands on. Before and after a match nobody else with a name is there. */
  const taken = (view: BoardView) =>
    isRunning(view.state.phase)
      ? []
      : ctx.entities().flatMap((e) => (e.position === undefined || e.get(Name) === undefined ? [] : (squareOnBoard(view, e.position) ?? [])));

  let told = { text: '', good: false, until: 0 };
  const tell = (text: string, good = false): void => {
    told = { text, good, until: ctx.clock() + REFUSED_MS };
  };
  const answer = (result: Promise<IntentResult>): void =>
    void result.then((r) => tell(r.ok ? '' : (REFUSALS[r.code] ?? `Refused (${r.code}).`)));
  const callers: ((square: string) => void)[] = [];
  const input = new BoardInput({
    seat: mySeat,
    standing: () => me()?.position ?? null,
    offer: (from, to, promotion) => answer(ctx.send(OfferIntent, { from, to, ...(promotion && { promotion }) })),
    back: (offer) => answer(ctx.send(BackIntent, { offer })),
    stepIn: (square) => answer(ctx.send(StepInIntent, { square })),
    refused: (code) => tell(REFUSALS[code] ?? ''),
    call: (square) => {
      for (const listener of callers) listener(square);
    },
  });
  /** Whether the player is a piece in a match, which does not walk (R4). */
  const held = (): boolean => {
    const place = mySeat();
    return place?.as === 'piece' && isRunning(place.view.state.phase);
  };
  /** A piece that tries to walk is told why nothing happens. */
  const stays = (): boolean => {
    if (!held()) return false;
    tell(REFUSALS.pieces_do_not_walk ?? '');
    return true;
  };
  // The marker: the arrows move it and Space clicks there, so the rules for clicks are the same.
  const cursor = new BoardCursor();
  cursor.add({
    view: () => {
      const view = mySeat()?.view;
      return view !== undefined && isRunning(view.state.phase) ? view : null;
    },
    walks: () => mySeat()?.as !== 'piece',
    standing: () => me()?.position ?? null,
    click: (tile) => void input.click(tile),
    tell: (text) => tell(text, true),
  });
  /** Whether the walking keys move the marker, and not the player. */
  const marks = (): boolean => held() || cursor.out;
  const lookStill = standStill(ctx, marks);
  ctx.onTileClick((tile, button) => {
    if (button !== 'primary') return false;
    // Whoever takes up the mouse has the arrows to walk with again, and this click may walk.
    cursor.hide();
    lookStill();
    return input.click(tile) || stays();
  });
  // There is no page when a test runs this without a browser.
  if (typeof window !== 'undefined') {
    const move = (code: string): void => {
      // A button that was clicked before would take the next Space.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      cursor.move(code);
    };
    markerKeys(window, marks, move);
    spaceKey(window, () => cursor.act());
  }

  // What a click opens, E opens too, for the nearest one. Escape closes what was opened last.
  const openers: { readonly what: ComponentDef; readonly open: (id: number) => void }[] = [];
  const openerOf = (id: number) => openers.find(({ what }) => ctx.entity(id)?.get(what) !== undefined);
  ctx.onEntityClick((id) => {
    const opener = openerOf(id);
    opener?.open(id);
    return opener !== undefined;
  });
  ctx.bind('KeyE', 'Open what stands near you', () => {
    const from = me()?.position;
    if (from === undefined) return;
    const things = ctx.entities().flatMap(({ id, position }) => {
      const opener = openerOf(id);
      return opener === undefined || position === undefined ? [] : [{ at: position, open: () => opener.open(id) }];
    });
    const near = nearest(things, from);
    if (near !== null) near.open();
    else ctx.floatText({ ...from, y: from.y - OVER_NAME }, 'Nothing to read near here', '#ffe9a8', REFUSED_MS);
  });
  const windows = new Windows();
  ctx.onFrame(() => windows.watch());
  ctx.bind('Escape', 'Close a window', () => {
    if (!windows.closeLast()) cursor.hide();
  });
  for (let n = 1; n <= 9; n++) ctx.bind(`Digit${n}`, `Back offer ${n}`, () => input.key(n));

  // In a small window the chat lies over a corner of the board.
  ctx.bind('KeyC', 'Fold the chat away', foldChat);
  ctx.bind('KeyB', 'Step in for the picked statue', () => input.stepIn());

  // The two effects that go on moving are not `essential`, so a player whose system asks for less motion doesn't see them.
  const { burst } = ctx.use('particles');
  let before = ctx.clock();
  ctx.onFrame(() => {
    const now = ctx.clock();
    for (const { id, at } of views().flatMap((view) => glows(view, before, now))) burst(id, at);
    before = now;
  });
  ctx.on(MatchEnded, ({ how, at }) => {
    if (how === 'checkmate') for (const id of CONFETTI) burst(id, at);
  });

  /** The view as it was drawn last. */
  let frame: EffectFrame | undefined;
  ctx.effect({
    id: 'board:overlay',
    slot: 'world',
    draw: (now) => {
      frame = now;
      const seat = mySeat();
      return views().flatMap((view) => {
        const here = seat?.view.state.board === view.state.board;
        return overlay({
          view,
          badges,
          selected: here ? input.selected : null,
          lit: here ? input.lit : [],
          choices: here ? input.choices : [],
          cursor: cursor.on(view.state.board),
          mine: here ? (me()?.get(Ballot)?.mine ?? null) : null,
          taken: taken(view),
        });
      });
    },
  });

  // The names over heads, cut short where they would run into each other, and whole under the mouse or the marker.
  let tags: { readonly key: string; readonly of: ReadonlyMap<number, NameTag> } = { key: '', of: new Map() };
  ctx.onFrame(() => {
    const everyone = ctx.entities().flatMap((e): Named[] => {
      const name = e.get(Name)?.name;
      return name === undefined || e.position === undefined ? [] : [{ id: e.id, name, ...e.position }];
    });
    const marker = views().flatMap((view) => {
      const square = cursor.on(view.state.board);
      return square === null ? [] : [middleOf(view, square)];
    })[0];
    // The mouse lies still while the marker is out: a click with it puts the marker away.
    const at = marker === undefined ? ctx.pointerTile() : { x: Math.floor(marker.x), y: Math.floor(marker.y), floor: 0 };
    const pointed = everyone.filter((e) => at !== null && e.x === at.x && e.y === at.y && e.floor === at.floor).map((e) => e.id);
    const zoom = frame?.zoom ?? 1;
    // They are worked out again only when somebody has moved, come or gone.
    const key = JSON.stringify([everyone, pointed, zoom]);
    if (key === tags.key) return;
    tags = { key, of: nameTags(everyone, letterWidth(ctx.mapText.names, frame?.tileSize ?? TILE_SIZE, zoom), new Set(pointed)) };
  });
  ctx.decorate(({ id }) => {
    const tag = tags.of.get(id);
    return tag && { label: tag.label, labelOffset: -(tag.low ? DROP.low : DROP.usual) };
  });

  const taggers: ((board: string, name: string) => readonly string[])[] = [];
  const roster = new RosterPanel({
    flip: (which, on) => answer(ctx.send(SwitchIntent, { which, on })),
    leave: () => answer(ctx.send(LeaveIntent, {})),
  });
  const rosterWindow = ctx.panel({
    id: 'roster',
    title: 'Who is playing',
    key: 'KeyR',
    position: 'top-left',
    mount: (el) => {
      roster.mount(el);
      return undefined;
    },
  });

  const rules = new RulesPanel();
  const morePages: ((def: BoardDef) => RulesPage)[] = [];
  const rulesWindow = ctx.panel({
    id: 'rules',
    title: "The Umpire's rules",
    position: 'center',
    mount: (el) => {
      rules.mount(el);
      return undefined;
    },
  });
  /** The board whose panel is showing. */
  let nearBoard = '';
  const openRules = (): void => {
    const def = defs.get(nearBoard);
    if (def !== undefined) rules.show([...rulesPages(def, ctx.config), ...morePages.map((page) => page(def))]);
    rulesWindow.toggle();
  };

  // A click on a signpost opens its board's record, which stays current while the panel is open (R37).
  const record = new RecordPanel();
  let signpost: number | null = null;
  const recordWindow = ctx.panel({
    id: 'record',
    title: 'The signpost',
    position: 'top-left',
    mount: (el) => {
      record.mount(el);
      return undefined;
    },
  });
  /** Shows the signpost that was clicked last. Out of its sight the panel keeps what it said. */
  const showRecord = (): void => {
    const about = signpost === null ? undefined : ctx.entity(signpost)?.get(Signpost);
    const def = defs.get(about?.board ?? '');
    if (about !== undefined && def !== undefined) record.show(recordContent(def, about.record));
  };
  const opens = (what: ComponentDef, open: (id: number) => void): void => void openers.push({ what, open });
  opens(Signpost, (id) => {
    // A second click on the same signpost puts the panel away.
    if (recordWindow.isOpen && signpost === id) recordWindow.close();
    else recordWindow.open();
    signpost = id;
  });
  ctx.onFrame(() => {
    if (recordWindow.isOpen) showRecord();
  });

  // The welcome panel opens on a character's first arrival and from the noticeboard, and closes when that is out of sight.
  const welcome = new WelcomePanel((gate) => {
    welcomeWindow.close();
    // A walk that is refused says nothing: the way is in the list.
    void ctx.send(MoveToIntent, { ...gate, floor: 0 });
  });
  const keys: KeyHelp[] = [...BOARD_KEYS];
  let atNoticeboard = false;
  const welcomeWindow = ctx.panel({
    id: 'welcome',
    title: 'Welcome to Midsummer Cross',
    position: 'center',
    mount: (el) => {
      welcome.mount(el);
      return undefined;
    },
  });
  const noticeboard = () => ctx.entities().find((e) => e.get(Noticeboard) !== undefined);
  ctx.on(Welcome, () => welcomeWindow.open());
  opens(Noticeboard, () => welcomeWindow.toggle());
  ctx.onFrame(() => {
    if (!welcomeWindow.isOpen) {
      atNoticeboard = false;
      return;
    }
    const boards = noticeboard()?.get(Noticeboard)?.boards;
    // On arrival the panel can be open before the noticeboard has come into view.
    if (boards === undefined && atNoticeboard) welcomeWindow.close();
    if (boards !== undefined) atNoticeboard = true;
    welcome.show(welcomeContent(boards ?? [], defs, keys, me()?.position ?? { x: 0, y: 0 }));
  });

  // A click on an Umpire opens the rules of their board, and what they say is over their head.
  opens(Umpire, (id) => {
    nearBoard = ctx.entity(id)?.get(Umpire)?.board ?? nearBoard;
    openRules();
  });
  for (const window of [rosterWindow, rulesWindow, recordWindow, welcomeWindow]) windows.add(window);
  const speeches = new Map<number, Speeches>();
  ctx.on(UmpireSays, ({ umpire, text }) => {
    const at = ctx.entity(umpire)?.position;
    if (at === undefined) return;
    const over = speeches.get(umpire) ?? new Speeches(SPEECH_MS);
    speeches.set(umpire, over);
    const words = rows(text, 26);
    const up = OVER_NAME + over.add(words, ctx.clock(), rowHeight(ctx.mapText.floating, frame?.tileSize ?? TILE_SIZE, frame?.zoom ?? 1));
    ctx.floatText({ ...at, y: at.y - up }, words, '#ffe9a8', SPEECH_MS);
  });

  let hud: HTMLElement | undefined;
  /** The words of the panel, apart from its buttons, which must not be replaced under a click. */
  let words: HTMLElement | undefined;
  let shown = '';
  /** What other modules added to the panel. */
  let extras: HTMLElement | undefined;
  const notes: (() => string)[] = [];
  const made: (() => HTMLElement)[] = [];
  ctx.panel({
    id: 'turn',
    title: 'The match',
    hud: true,
    position: 'top-right',
    mount: (el) => {
      const style = document.createElement('style');
      style.textContent = HUD_STYLE;
      hud = document.createElement('div');
      hud.className = 'rf-hud';
      hud.hidden = true;
      words = document.createElement('div');
      words.className = 'rf-hud-words';
      extras = document.createElement('div');
      extras.className = 'rf-hud-extras';
      extras.append(...made.map((make) => make()));
      const buttons = document.createElement('div');
      buttons.className = 'rf-hud-buttons';
      buttons.append(button('Players (R)', () => rosterWindow.toggle()), button('Rules', openRules));
      hud.append(words, extras, buttons);
      el.append(style, hud);
      return undefined;
    },
  });
  /** Tells a player in the match how to see the squares that their window cuts off or a panel covers. */
  const sight = (state: BoardView['state'], walks: boolean, turn: HTMLElement | undefined): string => {
    const root = turn?.closest('.tw-panels')?.getBoundingClientRect();
    if (turn === undefined || root === undefined || frame === undefined) return '';
    const tile = frame.tileSize * frame.zoom;
    const [midX, midY] = [root.left + frame.width / 2, root.top + frame.height / 2];
    const box = (r: Box): Box => ({
      left: (r.left - midX) / tile,
      top: (r.top - midY) / tile,
      right: (r.right - midX) / tile,
      bottom: (r.bottom - midY) / tile,
    });
    const chat = chatBox();
    const eye = {
      x: (frame.originX + frame.width / frame.zoom / 2) / frame.tileSize,
      y: (frame.originY + frame.height / frame.zoom / 2) / frame.tileSize,
    };
    return sightHint(state, eye, { window: box(root), panel: box(turn.getBoundingClientRect()), chat: chat && box(chat), upright: panelAcross(frame) !== null }, walks);
  };
  let size = '';
  ctx.onFrame(() => {
    if (hud === undefined || words === undefined) return;
    if (frame !== undefined) {
      const across = panelAcross(frame);
      const width = across?.width ?? panelWidth(frame);
      const fits = `${width} ${across?.height ?? ''}`;
      if (fits !== size) {
        size = fits;
        // On the page, since the Long Game's turn panel has the same style.
        document.body.classList.toggle('rf-upright', across !== null);
        document.body.style.setProperty('--rf-hud-width', `${width}px`);
        document.body.style.setProperty('--rf-hud-height', `${across?.height ?? 0}px`);
      }
    }
    const at = me()?.position;
    const seat = mySeat();
    const view = seat?.view ?? (at === undefined ? undefined : views().find((v) => inEnclosure(v, at)));
    hud.hidden = view === undefined;
    if (rosterWindow.isOpen)
      roster.show(
        view === undefined
          ? null
          : rosterContent({
              view,
              names,
              forfeitAt: ctx.config.dithersToForfeit,
              switches: seat === null || seat.as === 'late' ? undefined : me()?.get(Switches),
              tags: (name) => taggers.flatMap((of) => of(view.state.board, name)),
            }),
      );
    if (view === undefined) return;
    nearBoard = view.state.board;
    const now = ctx.clock();
    const content = hudContent({
      view,
      def: defs.get(view.state.board),
      names,
      points,
      side: seat === null || seat.as === 'late' ? null : seat.side,
      bench: seat === null || seat.as === 'piece' ? null : { side: seat.side, late: seat.as === 'late', statue: input.statue },
      ballot: me()?.get(Ballot),
      choosing: input.choices.length > 0,
      taken: taken(view),
      on: at === undefined || (isRunning(view.state.phase) && seat?.as !== 'piece') ? null : squareOnBoard(view, at),
      forfeitAt: ctx.config.dithersToForfeit,
      waits: ctx.config,
      notes: [...notes.map((line) => line()), seat === null || seat.as === 'late' ? '' : sight(seat.view.state, seat.as === 'bench', hud)].filter((line) => line !== ''),
      now,
    });
    const text = now < told.until ? told.text : '';
    // The page is only touched when the words change.
    const next = JSON.stringify([content, text]);
    if (next === shown) return;
    shown = next;
    renderHud(words, content, text, told.good);
  });
  return {
    seat: () => {
      const place = mySeat();
      return place?.as === 'late' ? null : place;
    },
    hud: (make) => {
      made.push(make);
      extras?.append(make());
    },
    sight: (state, panel) => sight(state, true, panel),
    views,
    tags: (of) => taggers.push(of),
    onCall: (listener) => callers.push(listener),
    note: (line) => notes.push(line),
    rules: (page) => morePages.push(page),
    keys: (more) => keys.push(...more),
    cursor: (host) => cursor.add(host),
    marked: (id) => cursor.on(id),
    opens,
    window: (window) => windows.add(window),
    tell,
  };
});
