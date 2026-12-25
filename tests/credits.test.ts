import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const ROOT = new URL('../', import.meta.url);
const files = readdirSync(new URL('content/', ROOT), { recursive: true, encoding: 'utf8' });

test('every picture and sound of the game is in CREDITS.md, and nothing is a placeholder', () => {
  const credits = readFileSync(new URL('CREDITS.md', ROOT), 'utf8');
  const made = files.filter((f) => /\.(png|ogg|wav|mp3)$/.test(f)).map((f) => `content/${f.replaceAll('\\', '/')}`);
  const listed = [...credits.matchAll(/^\| [^|]+ \| `(content\/[^`]+)`/gm)].map(([, file]) => file);
  // Eight pictures and fourteen sounds. The ninth piece of art, the parchment frame, is drawn in code.
  expect(made).toHaveLength(22);
  expect([...listed].sort()).toEqual([...made].sort());
  expect(credits).not.toMatch(/placeholder/i);
  for (const file of files.filter((f) => f.endsWith('.json')))
    expect(readFileSync(new URL(`content/${file}`, ROOT), 'utf8'), file).not.toMatch(/placeholder/i);
});
