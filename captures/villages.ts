import { capture } from '@flagstone-engine/cli';

/**
 * The village question at a Long Game lectern, and the panel once it is answered.
 *   npx flagstone capture captures/villages.ts --as ann
 */
export const villages = capture(async (c) => {
  const panel = () => c.player.panel('longgame');
  await c.admin('teleport ann 54 47');
  await c.waitFor(async () => (await c.player.at()).x === 54, { message: 'Ann did not arrive' });
  await c.wait(1200);
  await c.player.click(54, 45);
  await c.waitFor(async () => (await panel())?.includes('Which lane') === true, { message: 'no village question' });
  await c.shot('village-question', { clip: 'page' });
  // A capture can't press the panel's buttons, so the admin command answers.
  await c.admin('longgame:village ann upper_cross');
  await c.waitFor(async () => (await panel())?.includes('You are of Upper Cross') === true, { message: 'the answer does not show' });
  c.expect((await panel())?.includes('Which lane') === false, 'the question is still there');
  await c.shot('village-chosen', { clip: 'page' });
});
