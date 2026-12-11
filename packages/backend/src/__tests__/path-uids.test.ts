/**
 * Every value a request URL interpolates is encoded (#36): a number's UID
 * ("#34E-1") would otherwise start the URL's fragment and be cut off, and
 * the request would go out for the wrong thing with no error.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

/** Interpolations that build their own encoded text. */
const ENCODED = new Set(['query', 'confirmQuery(options)', 'searchParamsOf(query, options)']);

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name.startsWith('__') ? [] : sources(path);
    return name.endsWith('.ts') ? [path] : [];
  });
}

describe('request URLs (#36)', () => {
  it('encode every UID they interpolate with pathUid', () => {
    const bad: string[] = [];
    for (const file of sources(join(__dirname, '..'))) {
      for (const [template] of readFileSync(file, 'utf8').matchAll(/`\/[^`]*`/g)) {
        for (const [, expr] of template.matchAll(/\$\{([^}]*)\}/g)) {
          const e = expr.trim();
          if (!ENCODED.has(e) && !/^pathUid\(.*\)$/.test(e)) bad.push(`${file}: ${template}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
