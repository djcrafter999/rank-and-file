import { defineClient } from '@flagstone-engine/client';
import type { IntentResult } from '@flagstone-engine/sim';
import type { Side } from '../chess/rules.ts';
import type {} from '../chess/client.ts';
import { HUD_STYLE, hudContent, renderHud } from './hud.ts';
import { BoardInput } from './input.ts';
import { overlay } from './overlay.ts';
import { BackIntent, Ballot, BoardState, boardModule, OfferIntent, REFUSALS, Seat } from './shared.ts';
import { type BoardView, boardView, inEnclosure } from './view.ts';

/** How long a refusal stays in the HUD. */
const REFUSED_MS = 4000;

export const board = defineClient(boardModule, (ctx) => {
  const defs = ctx.content('boards');
  const { badges, names } = ctx.use('chess');

  /** Boards in view. Each is read again only when its state changed. */
  const read = new Map<number, { readonly state: object; readonly view: BoardView | null }>();
  const views = (): BoardView[] => {
    const out: BoardView[] = [];
    const seen = new Set<number>();
    for (const e of ctx.entities()) {
      const state = e.get(BoardState);
      if (state === undefined) continue;
      seen.add(e.id);
      let known = read.get(e.id);
      if (known === undefined || JSON.stringify(known.state) !== JSON.stringify(state)) {
        known = { state, view: boardView(state) };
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
  const mySeat = (): { view: BoardView; side: Side; benched: boolean } | null => {
    const seat = me()?.get(Seat);
    const view = views().find((v) => v.state.board === seat?.board);
    return seat?.side == null || view === undefined ? null : { view, side: seat.side, benched: seat.square === null };
  };

  let refused = { text: '', until: 0 };
  const answer = (result: Promise<IntentResult>): void =>
    void result.then((r) => {
      refused = r.ok ? { text: '', until: 0 } : { text: REFUSALS[r.code] ?? `Refused (${r.code}).`, until: ctx.clock() + REFUSED_MS };
    });
  const input = new BoardInput({
    seat: mySeat,
    standing: () => me()?.position ?? null,
    offer: (from, to, promotion) => answer(ctx.send(OfferIntent, { from, to, ...(promotion && { promotion }) })),
    back: (offer) => answer(ctx.send(BackIntent, { offer })),
  });
  ctx.onTileClick((tile, button) => button === 'primary' && input.click(tile));
  for (let n = 1; n <= 9; n++) ctx.bind(`Digit${n}`, `Back offer ${n}`, () => input.key(n));

  ctx.effect({
    id: 'board:overlay',
    slot: 'world',
    draw: () => {
      const seat = mySeat();
      return views().flatMap((view) => {
        const here = seat?.view.state.board === view.state.board;
        return overlay({
          view,
          badges,
          selected: here ? input.selected : null,
          lit: here ? input.lit : [],
          choices: here ? input.choices : [],
          mine: here ? (me()?.get(Ballot)?.mine ?? null) : null,
        });
      });
    },
  });

  let hud: HTMLElement | undefined;
  let shown = '';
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
      el.append(style, hud);
      return undefined;
    },
  });
  ctx.onFrame(() => {
    if (hud === undefined) return;
    const at = me()?.position;
    const seat = mySeat();
    const view = seat?.view ?? (at === undefined ? undefined : views().find((v) => inEnclosure(v, at)));
    hud.hidden = view === undefined;
    if (view === undefined) return;
    const now = ctx.clock();
    const content = hudContent({
      view,
      def: defs.get(view.state.board),
      names,
      side: seat?.side ?? null,
      benched: seat?.benched ?? false,
      ballot: me()?.get(Ballot),
      choosing: input.choices.length > 0,
      forfeitAt: ctx.config.dithersToForfeit,
      now,
    });
    const text = now < refused.until ? refused.text : '';
    // The page is only touched when the words change.
    const next = JSON.stringify([content, text]);
    if (next === shown) return;
    shown = next;
    renderHud(hud, content, text);
  });
  return {};
});
