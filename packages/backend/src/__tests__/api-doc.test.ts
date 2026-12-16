import * as fs from 'fs';
import * as path from 'path';

/**
 * docs/SEMANTIC_API.md lists every method of every backend SDK area, from
 * the code (scripts/api-doc.cjs). This fails when a method is added,
 * removed, renamed or re-described without `yarn docs:api`, and when an
 * area on IBackendSDK has no table in the doc.
 */
const ROOT = path.resolve(__dirname, '../../../..');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const apiDoc = require(path.join(ROOT, 'scripts/api-doc.cjs'));

describe('docs/SEMANTIC_API.md', () => {
  const doc = fs.readFileSync(apiDoc.DOC, 'utf8');

  it('lists every method of every area as the code has it (run `yarn docs:api`)', () => {
    expect(apiDoc.render(doc)).toBe(doc);
  });

  it('has a table for every area of IBackendSDK, and at least one method in each', () => {
    const tables: Map<string, unknown[]> = apiDoc.collect();
    expect([...tables.keys()]).toEqual(expect.arrayContaining(['core', 'auth', 'physicalObjectOps', 'occurrences']));
    for (const [area, rows] of tables) {
      expect([area, rows.length > 0]).toEqual([area, true]);
    }
  });
});
