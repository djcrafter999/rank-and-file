import { capture } from '@flagstone-engine/cli';
import { match } from './helpers.ts';

/**
 * Each signpost, and the Goose Dispute's before and after a result.
 *   npx flagstone capture captures/signposts.ts --as ann
 */
export const signposts = capture(async (c) => {
  const POSTS = { well: [19, 26], hedge: [77, 26], goose: [21, 60], bridge: [81, 60] } as const;
  const read = async (name: keyof typeof POSTS): Promise<string> => {
    const [x, y] = POSTS[name];
    await c.admin(`teleport ann ${x - 1} ${y + 1}`);
    await c.waitFor(async () => (await c.player.at()).x === x - 1, { message: 'Ann did not arrive' });
    await c.wait(700);
    await c.player.click(x, y);
    await c.wait(500);
    return (await c.player.panel('record')) ?? '';
  };
  for (const name of ['well', 'hedge', 'bridge'] as const) {
    c.expect((await read(name)).includes('No match has ended here yet.'), `${name}: no empty record`);
    await c.shot(`sign-${name}`, { clip: 'page' });
  }
  // Two matches on the Goose Dispute: Ann wins one, and the other is a draw.
  const bots = await match(c, 'rnqknr/pppppp/6/6/PPPPPP/RNQKNR w', 'd1', { sid: 'd6' }, {}, 'goose_dispute');
  await bots.sid.intent('board:switch', { which: 'flag', on: true });
  const tom = await c.bot('tom');
  await c.admin('board:reset goose_dispute');
  await c.admin('teleport tom 26 58');
  await c.admin('teleport ann 40 60');
  await c.wait(300);
  await c.admin('board:start goose_dispute');
  await read('goose');
  c.record();
  await c.wait(1200);
  for (const bot of [tom, bots.sid]) await bot.intent('board:switch', { which: 'shake', on: true });
  await c.wait(1500);
  await c.stop('sign-update');
  c.expect((await c.player.panel('record'))?.includes('Hands shaken') === true, 'the open panel did not change');
  await c.shot('sign-goose', { clip: 'page' });
});
