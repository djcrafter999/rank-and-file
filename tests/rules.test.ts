import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const ROOT = new URL('../', import.meta.url);

test('every rule of the design has a test named for it', () => {
  const design = readFileSync(new URL('docs/design.md', ROOT), 'utf8');
  const rules = [...design.matchAll(/^- \*\*(R\d+) /gm)].map(([, rule]) => rule);
  expect(new Set(rules)).toEqual(new Set(Array.from({ length: 40 }, (_, i) => `R${i + 1}`)));
  const names = ['modules', 'tests'].flatMap((folder) =>
    readdirSync(new URL(folder, ROOT), { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.test.ts'))
      .flatMap((file) => readFileSync(new URL(`${folder}/${file}`, ROOT), 'utf8').match(/^\s*(?:test|scenario|describe)\((['"`]).*?\1/gm) ?? []),
  );
  expect(rules.filter((rule) => !names.some((name) => new RegExp(`\\b${rule}\\b`).test(name)))).toEqual([]);
});
