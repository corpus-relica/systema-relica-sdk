/**
 * The tracked files name nothing that exists only on the maintainer's
 * machine: their private notes and the folder that holds them. The rules
 * for contributors are in docs/design-notes.md. Also keeps npm's lockfile
 * out (the repo is Yarn-only). Needs no Portal; skipped outside a git
 * checkout (a published package has no git index).
 */

import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join, resolve } from 'path';

const ROOT = resolve(__dirname, '../../../..');

// Built from pieces so this file doesn't name what it looks for.
const NOTES_FILE = ['PROJECT_LO', 'RE'].join('');
const PATTERNS: Array<[string, RegExp]> = [
  ['the private notes file', new RegExp(NOTES_FILE, 'i')],
  ['the private notes', new RegExp(`\\b${['lo', 're'].join('')}\\b`, 'i')],
  ['the private context folder', new RegExp(['-', 'ctx'].join(''), 'i')],
];

function trackedFiles(): string[] | null {
  try {
    return execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' })
      .split('\0')
      .filter(Boolean);
  } catch {
    return null;
  }
}

const files = trackedFiles();
const describeInCheckout = files === null ? describe.skip : describe;

describeInCheckout('tracked files', () => {
  const tracked = files ?? [];

  it(`don't include ${NOTES_FILE}.md`, () => {
    expect(tracked.filter((file) => file.toUpperCase().includes(NOTES_FILE))).toEqual([]);
  });

  it("don't include an npm lockfile (the repo is Yarn-only)", () => {
    expect(tracked.filter((file) => file.endsWith('package-lock.json'))).toEqual([]);
  });

  it("name neither the maintainer's private notes nor their folder", () => {
    const found: string[] = [];
    for (const file of tracked) {
      let text: string;
      try {
        text = readFileSync(join(ROOT, file), 'utf8');
      } catch {
        continue;
      }
      if (text.includes('\0')) continue;
      text.split('\n').forEach((line, index) => {
        for (const [what, pattern] of PATTERNS) {
          if (pattern.test(line)) found.push(`${file}:${index + 1} names ${what}`);
        }
      });
    }
    expect(found).toEqual([]);
  });
});
