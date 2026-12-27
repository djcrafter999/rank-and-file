import type {} from '@flagstone-engine/chat/client';
import type {} from '@flagstone-engine/flags/client';
import { defineClient } from '@flagstone-engine/client';
import type { IntentResult } from '@flagstone-engine/sim';
import type {} from '../board/client.ts';
import { inEnclosure, isRunning } from '../board/view.ts';
import type {} from '../chess/client.ts';
import { VARIANT_SIZE } from '../chess/rules.ts';
import { rulesPage } from './rules.ts';
import { CalledIt, CallIntent, crowdModule, HeckleIntent, honourFlag, Mine, PointOfOrder, PointOfOrderIntent, REFUSALS, SIDE_CHANNEL, Standing } from './shared.ts';
import { HonoursPanel, honoursContent, tagsOf } from './honours-panel.ts';
import { HeckleWheel, WheelKeys } from './heckle-wheel.ts';
import { CROWD_KEYS } from './keys.ts';
import { callMark, ribbons } from './overlay.ts';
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
  const heckle = (id: string): void => answer(ctx.send(HeckleIntent, { heckle: id }));
  for (const [id, { key, text }] of heckles) ctx.bind(key, `Heckle: ${text}`, () => heckle(id));
  // The same on a wheel in the turn panel, on G and a number.
  let wheel: HeckleWheel | undefined;
  board.hud(() => {
    wheel = new HeckleWheel(heckles.map(([, h]) => h.text), new WheelKeys(heckles.map(([id]) => id), heckle));
    return wheel.element;
  });
  ctx.bind('KeyG', 'Heckle', () => {
    const at = ctx.self() === null ? undefined : ctx.entity(ctx.self() ?? 0)?.position;
    // The panel is only there inside an enclosure, where a heckle is heard.
    if (at !== undefined && board.views().some((v) => inEnclosure(v, at))) wheel?.toggle();
  });

  // The point of order (R32), on P.
  const mine = () => {
    const self = ctx.self();
    return board.seat() === null || self === null ? undefined : ctx.entity(self)?.get(Mine);
  };
  ctx.bind('KeyP', 'Point of order', () => answer(ctx.send(PointOfOrderIntent, {})));
  ctx.on(PointOfOrder, ({ player }) => ctx.floatText(player, 'Point of order!', '#f2c14e', 2500));
  board.note(() => orderNote(mine(), board.seat(), ctx.config.pointOfOrderMs));

  /** The standing at each board in view, while its match runs. */
  const standings = () => {
    const running = new Set(board.views().filter((v) => isRunning(v.state.phase)).map((v) => v.state.board));
    return ctx.entities().flatMap((e) => e.get(Standing) ?? []).filter((s) => running.has(s.board));
  };

  // Calling (R33): a click on one of their pieces on their turn. The mark is on this player's screen only.
  board.onCall((square) => answer(ctx.send(CallIntent, { square })));
  ctx.on(CalledIt, ({ piece, from, to }) => {
    const self = ctx.self();
    if (self !== null) ctx.floatText(self, 'Called it!', '#f2c14e', 2500);
    board.tell(`You called it: ${names[piece]} ${from} to ${to}.`, true);
  });
  board.note(() => callNote(mine(), board.seat(), names));
  ctx.effect({ id: 'crowd:marks', slot: 'world', draw: () => [...standings().flatMap((s) => ribbons(s, (id) => ctx.where(id))), ...callMark(mine(), board.seat())] });

  // Titles and ribbons in the Players panel, and the player's own honours on H (R34, R35).
  board.tags((id, name) => {
    const standing = standings().find((s) => s.board === id);
    return standing === undefined ? [] : tagsOf(standing, name);
  });
  const flags = ctx.use('flags');
  const panel = new HonoursPanel();
  const honoursWindow = ctx.panel({
    id: 'honours',
    title: 'Your honours',
    key: 'KeyH',
    position: 'center',
    mount: (el) => {
      panel.mount(el);
      return undefined;
    },
  });
  board.window(honoursWindow);
  ctx.onFrame(() => {
    if (honoursWindow.isOpen) panel.show(honoursContent((honour) => flags.get(honourFlag(honour))));
  });

  board.keys(CROWD_KEYS);
  board.rules((def) => rulesPage(ctx.config, heckles.map(([, h]) => h), VARIANT_SIZE[def.variant]));
  return {};
});
