import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

const NAMES = `bea cat dan eli fay gus hal ivy jon kit lou max nan ott pam
  quin rae sid tom uma viv wes xan yve zed abe bob cyn dot eve flo`.split(/\s+/);
const SQUARES = [1, 2, 7, 8].flatMap((rank) => [...'abcdefgh'].map((file) => `${file}${rank}`)).filter((s) => s !== 'g1');

const STANDS = ['ned', 'ola', 'peg', 'roy', 'sue', 'ted', 'una', 'vic'];

/**
 * ENGINE-GAP: a capture's bot tries to log in before it registers, so the 21st new bot meets the
 * server's limit on failed logins. Registering the accounts first avoids that. Remove when a
 * capture can bring in more than 20 bots: https://github.com/djcrafter999/rank-and-file/issues/111
 */
async function register(url: string, name: string): Promise<void> {
  const reply = await fetch(new URL('/auth/register', url), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: name, password: `bot-${name}-password` }),
  });
  if (!reply.ok) throw new Error(`${name} could not register: ${await reply.text()}`);
}

/**
 * A crowded turn: 16 a side, and 8 in the stands.
 *   npx flagstone capture captures/full-board.ts --as ann --size 1280x1000
 */
export const fullBoard = capture(async (c) => {
  for (const name of [...NAMES, ...STANDS]) await register(c.url, name);
  const others = Object.fromEntries(NAMES.map((name, i) => [name, SQUARES[i] ?? 'a1']));
  const bots = await match(c, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq', 'g1', others);
  const at = (square: string) => {
    const bot = bots[NAMES[SQUARES.indexOf(square)] ?? ''];
    if (bot === undefined) throw new Error(`Nobody is on ${square}.`);
    return bot;
  };
  const stands = await Promise.all(STANDS.map((n) => c.bot(n)));
  for (const [i, bot] of stands.entries()) await c.admin(`teleport ${bot.name} ${i < 4 ? 18 : 31} ${17 + (i % 4) * 2}`);
  await c.wait(300);
  c.record();
  await c.player.click(...tileOf('g1'));
  await c.player.click(...tileOf('f3'));
  await says(c, 'offered by ann');
  await at('e2').intent('board:offer', { from: 'e2', to: 'e4' });
  await at('d1').intent('board:offer', { from: 'd2', to: 'd4' });
  await at('b1').intent('board:offer', { from: 'b1', to: 'c3' });
  await Promise.all(
    [...'abcdfgh'].map((file, i) => at(`${file}2`).intent('board:back', { offer: 1 + (i % 4) })),
  );
  await Promise.all([...'abcdefgh'].map((file) => at(`${file}7`).intent('crowd:call', { square: 'e2' })));
  await at('c1').say('Knights first. Then we argue.', 'crowd:side');
  await at('f1').say('e4 or I walk.', 'crowd:side');
  const names = ['push', 'take_it', 'shame', 'whose_idea', 'hold', 'mind_out', 'huzzah', 'not_me'];
  await Promise.all(stands.map((b, i) => b.intent('crowd:heckle', { heckle: `rank-and-file:heckle_${names[i]}` })));
  await c.wait(300);
  await c.shot('full-board', { clip: 'page' });
  await c.wait(900);
  for (const file of 'acdfgh') await at(`${file}2`).intent('board:back', { offer: 2 });
  for (const square of ['a1', 'c1', 'h1']) await at(square).intent('board:back', { offer: 2 });
  await says(c, 'Soot to move');
  await c.wait(900);
  await c.stop('full-board');
});
