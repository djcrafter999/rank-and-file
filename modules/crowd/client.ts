import type {} from '@flagstone-engine/chat/client';
import { defineClient } from '@flagstone-engine/client';
import type { IntentResult } from '@flagstone-engine/sim';
import type {} from '../board/client.ts';
import type {} from '../chess/client.ts';
import { rulesPage } from './rules.ts';
import { CalledIt, CallIntent, crowdModule, HeckleIntent, Mine, PointOfOrder, PointOfOrderIntent, REFUSALS, SIDE_CHANNEL } from './shared.ts';
import { callMark } from './overlay.ts';
import { callNote, orderNote } from './notes.ts';
import { SideInput } from './side-input.ts';

/** Longest line of the chat module (`flagstone.config.ts`). */
const MAX_LINE = 200;

export const crowd = defineClient(crowdModule, (ctx) => {
  const board = ctx.use('board');
  const chat = ctx.use('chat');
  const { names } = ctx.use('chess');

  // The side channel (R30): a tab, `/side` from any tab, and key Y.
  chat.channel({ channel: SIDE_CHANNEL, label: 'Side', slash: 'side', color: '#f2c14e' });
  let sideInput: SideInput | undefined;
  board.hud(() => {
    sideInput = new SideInput((text) => chat.submit(`/side ${text}`), MAX_LINE);
    return sideInput.element;
  });
  ctx.bind('KeyY', 'Talk to your side', () => {
    if (board.seat() === null) board.tell(REFUSALS.not_seated ?? '');
    else sideInput?.open();
  });

  // Heckles (R31), on F1 to F8.
  const answer = (result: Promise<IntentResult>): void =>
    void result.then((r) => {
      if (!r.ok) board.tell(REFUSALS[r.code] ?? `Refused (${r.code}).`);
    });
  const heckles = [...ctx.content('heckles')].sort(([, a], [, b]) => a.key.localeCompare(b.key));
  for (const [id, { key, text }] of heckles)
    ctx.bind(key, `Heckle: ${text}`, () => answer(ctx.send(HeckleIntent, { heckle: id })));

  // The point of order (R32), on P.
  const mine = () => {
    const self = ctx.self();
    return board.seat() === null || self === null ? undefined : ctx.entity(self)?.get(Mine);
  };
  ctx.bind('KeyP', 'Point of order', () => answer(ctx.send(PointOfOrderIntent, {})));
  ctx.on(PointOfOrder, ({ player }) => ctx.floatText(player, 'Point of order!', '#f2c14e', 2500));
  board.note(() => orderNote(mine()));

  // Calling (R33): a click on one of their pieces on their turn. The mark is on this player's screen only.
  board.onCall((square) => answer(ctx.send(CallIntent, { square })));
  ctx.on(CalledIt, ({ piece, from, to }) => {
    const self = ctx.self();
    if (self !== null) ctx.floatText(self, 'Called it!', '#f2c14e', 2500);
    board.tell(`You called it: ${names[piece]} ${from} to ${to}.`, true);
  });
  board.note(() => callNote(mine(), board.seat(), names));
  ctx.effect({ id: 'crowd:marks', slot: 'world', draw: () => callMark(mine(), board.seat()) });

  board.rules(rulesPage(ctx.config, heckles.map(([, h]) => h)));
  return {};
});
