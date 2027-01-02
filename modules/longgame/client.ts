import type {} from '@flagstone-engine/flags/client';
import { defineClient } from '@flagstone-engine/client';
import type { IntentResult } from '@flagstone-engine/sim';
import type {} from '../board/client.ts';
import { isLow, renderHud } from '../board/hud.ts';
import { BoardInput, type Place } from '../board/input.ts';
import type { Point } from '../board/layout.ts';
import { overlay } from '../board/overlay.ts';
import { RecordPanel } from '../board/record-panel.ts';
import { REFUSALS as BOARD_REFUSALS } from '../board/shared.ts';
import { type BoardView, inEnclosure, squareOnBoard } from '../board/view.ts';
import type {} from '../chess/client.ts';
import { longHud } from './hud.ts';
import { longGameContent, LongGamePanel } from './panel.ts';
import {
  ChooseIntent,
  Lectern,
  LongBackIntent,
  LongBallot,
  LongGameState,
  longgameModule,
  LongOfferIntent,
  REFUSALS,
  Tallykeeper,
  TallyStone,
  VILLAGE_FLAG,
  villageOf,
  VILLAGES,
} from './shared.ts';
import { tallyContent } from './tally-panel.ts';
import { longView } from './view.ts';

/** How long a refusal stays on the page. */
const REFUSED_MS = 4000;

export const longgame = defineClient(longgameModule, (ctx) => {
  const flags = ctx.use('flags');
  const board = ctx.use('board');
  const { badges, names } = ctx.use('chess');
  const [def] = ctx.content('long_games').values();
  if (def === undefined) return {};

  /** The Long Game, when it is in view. It is read again only when its state changed. */
  let read = { text: '', view: null as BoardView | null };
  const view = (): BoardView | null => {
    const state = ctx.entities().flatMap((e) => e.get(LongGameState) ?? [])[0];
    if (state === undefined) return null;
    const text = JSON.stringify(state);
    if (text !== read.text) read = { text, view: longView(state) };
    return read.view;
  };
  const me = () => {
    const id = ctx.self();
    return id === null ? undefined : ctx.entity(id);
  };
  const village = () => villageOf(flags.get(VILLAGE_FLAG));
  /** The Long Game while this player stands in its enclosure. */
  const here = (): BoardView | null => {
    const [seen, at] = [view(), me()?.position];
    return seen !== null && at !== undefined && inEnclosure(seen, at) ? seen : null;
  };
  /** As the clicks of a match board take it: a voter with no piece of their own. */
  const place = (): Place | null => {
    const [seen, mine] = [here(), village()];
    return seen === null || mine === null ? null : { view: seen, side: VILLAGES[mine].side, as: 'piece' };
  };

  /** Why the last thing this player asked for was refused. */
  let told = { text: '', good: false, until: 0 };
  const answer = (result: Promise<IntentResult>): void =>
    void result.then((r) => {
      told = { text: r.ok ? '' : (REFUSALS[r.code] ?? BOARD_REFUSALS[r.code] ?? `Refused (${r.code}).`), good: false, until: ctx.clock() + REFUSED_MS };
    });
  const back = (offer: number): void => answer(ctx.send(LongBackIntent, { offer }));
  const input = new BoardInput({
    seat: place,
    standing: () => null,
    offer: (from, to, promotion) => answer(ctx.send(LongOfferIntent, { from, to, ...(promotion && { promotion }) })),
    back,
    stepIn: () => {},
    refused: (code) => {
      told = { text: BOARD_REFUSALS[code] ?? '', good: false, until: ctx.clock() + REFUSED_MS };
    },
  });
  for (let n = 1; n <= 9; n++) ctx.bind(`Digit${n}`, `Back offer ${n}`, () => input.key(n));

  const panel = new LongGamePanel({ choose: (chosen) => answer(ctx.send(ChooseIntent, { village: chosen })), back });
  const panelWindow = ctx.panel({
    id: 'longgame',
    title: def.name,
    position: 'top-left',
    mount: (el) => {
      panel.mount(el);
      return undefined;
    },
  });
  const click = (tile: Point): boolean => {
    const seen = here();
    // Someone with no village who tries to have a say is asked for it.
    if (seen !== null && village() === null && squareOnBoard(seen, tile) !== null) {
      panelWindow.open();
      return true;
    }
    return input.click(tile);
  };
  ctx.onTileClick((tile, button) => button === 'primary' && click(tile));
  // Nobody is a piece here, so everyone walks until Space brings the marker out.
  board.cursor({
    view: here,
    walks: () => true,
    standing: () => me()?.position ?? null,
    click: (tile) => void click(tile),
    tell: (text) => {
      told = { text, good: true, until: ctx.clock() + REFUSED_MS };
    },
  });
  for (const what of [Lectern, Tallykeeper]) board.opens(what, () => panelWindow.toggle());

  // The Tally Stone's panel stays current while it is open. Out of its sight it keeps what it said.
  const tally = new RecordPanel();
  const tallyWindow = ctx.panel({
    id: 'tally',
    title: 'The Tally Stone',
    position: 'top-left',
    mount: (el) => {
      tally.mount(el);
      return undefined;
    },
  });
  board.opens(TallyStone, () => tallyWindow.toggle());
  for (const window of [panelWindow, tallyWindow]) board.window(window);
  ctx.onFrame(() => {
    const carved = tallyWindow.isOpen ? ctx.entities().flatMap((e) => e.get(TallyStone) ?? [])[0] : undefined;
    if (carved !== undefined) tally.show(tallyContent(carved));
  });

  ctx.effect({
    id: 'longgame:overlay',
    slot: 'world',
    draw: () => {
      const seen = view();
      if (seen === null) return [];
      const mine = me()?.get(LongBallot)?.mine ?? null;
      return overlay({ view: seen, badges, selected: input.selected, lit: input.lit, choices: input.choices, cursor: board.marked(seen.state.board), mine });
    },
  });

  let hud: HTMLElement | undefined;
  let words: HTMLElement | undefined;
  let shown = '';
  ctx.panel({
    id: 'longturn',
    title: def.name,
    hud: true,
    position: 'top-right',
    // The turn panel of the `board` module brings the style.
    mount: (el) => {
      hud = document.createElement('div');
      hud.className = 'rf-hud';
      hud.hidden = true;
      words = document.createElement('div');
      words.className = 'rf-hud-words';
      hud.append(words);
      el.append(hud);
      return undefined;
    },
  });
  ctx.onFrame(() => {
    const seen = view();
    const near = here() !== null;
    // The open panel says all of it and more.
    if (hud !== undefined) hud.hidden = !near || panelWindow.isOpen;
    // Out of sight of the board the panel closes.
    if (seen === null) {
      if (panelWindow.isOpen) panelWindow.close();
      return;
    }
    const now = ctx.clock();
    const content = longHud({
      title: def.name,
      clockMs: def.clockMs,
      view: seen,
      names,
      village: village(),
      ballot: me()?.get(LongBallot),
      choosing: input.choices.length > 0,
      // Somebody with a village has moves to click. They may walk to where all of the board is in sight.
      notes: [near && !panelWindow.isOpen && village() !== null ? board.sight(seen.state, hud) : ''].filter((line) => line !== ''),
      now,
    });
    const text = now < told.until ? told.text : '';
    if (panelWindow.isOpen) panel.show(longGameContent({ def, village: village(), hud: content, view: seen }), { ...content, low: isLow(content) }, text);
    const next = JSON.stringify([content, text]);
    if (words === undefined || !near || next === shown) return;
    shown = next;
    renderHud(words, content, text, told.good);
  });
  return {};
});
