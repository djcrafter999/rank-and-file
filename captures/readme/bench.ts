import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from '../helpers.ts';

/** README: a capture, and the walk to the bench. */
export const bench = capture(async (c) => {
  const { bea, sid } = await match(c, 'r2qk3/ppp2ppp/8/3p4/4P3/8/PPP2PPP/R2QK3 w', 'e4', { bea: 'd1', sid: 'd5' });
  await c.player.press('c');
  await c.wait(3500);
  c.record();
  await c.wait(400);
  await c.player.click(...tileOf('e4'));
  await c.wait(900);
  await c.player.click(...tileOf('d5'));
  await c.wait(900);
  await bea.intent('board:back', { offer: 1 });
  await says(c, 'Soot to move');
  await c.waitFor(() => (sid.self().y < 17), { message: 'sid did not walk to the bench' });
  await c.wait(1500);
  await c.stop('readme-bench');
});
