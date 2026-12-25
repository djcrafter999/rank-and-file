import { capture } from '@flagstone-engine/cli';

/**
 * A new character's first sight of the green, and the noticeboard while a match starts.
 *   npx flagstone capture captures/welcome.ts --as ann
 */
export const welcome = capture(async (c) => {
  const panel = () => c.player.panel('welcome');
  await c.waitFor(async () => (await panel())?.includes('Goose') === true, { message: 'the welcome panel did not open' });
  await c.wait(500);
  await c.shot('welcome', { clip: 'page' });
  // Out of sight of the noticeboard the panel closes.
  await c.admin('teleport ann 20 40');
  await c.waitFor(async () => (await panel()) === null, { message: 'the welcome panel did not close' });
  await c.admin('teleport ann 57 70');
  await c.wait(1200);
  c.expect((await panel()) === null, 'the welcome panel opened by itself');
  await c.shot('noticeboard', { clip: 'page' });
  await c.player.click(58, 68);
  await c.wait(500);
  for (const name of ['bea', 'sid']) await c.bot(name);
  c.record();
  await c.wait(800);
  await c.admin('teleport bea 26 58');
  await c.admin('teleport sid 26 53');
  await c.waitFor(async () => (await panel())?.includes('About to start') === true, { message: 'no countdown on the list' });
  await c.wait(1000);
  await c.admin('board:start goose_dispute');
  await c.waitFor(async () => (await panel())?.includes('Match on') === true, { message: 'no match on the list' });
  await c.wait(1200);
  await c.stop('welcome-list');
});
