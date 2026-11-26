import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { searchPhotos } from './queryEngine.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const casesPath = path.resolve(__dirname, '../../../shared/search-test-cases.json');
const fixture = JSON.parse(fs.readFileSync(casesPath, 'utf8'));

let passed = 0;
let failed = 0;

for (const tc of fixture.cases) {
  const ctx = {
    now: fixture.simulatedNow,
    ...fixture.defaultContext,
    ...(tc.contextOverrides || {}),
  };

  try {
    const result = searchPhotos(fixture.assets, tc.query, ctx);
    const actualIds = result.matches.map((a) => a.id);
    assert.deepEqual(
      actualIds,
      tc.expectedIds,
      `IDs mismatch for "${tc.name}" (query: "${tc.query}")`
    );
    if (tc.expectedNotice !== undefined) {
      assert.equal(
        result.notice,
        tc.expectedNotice,
        `Notice mismatch for "${tc.name}"`
      );
    }
    passed++;
  } catch (err) {
    failed++;
    console.error(`FAIL: ${tc.name}`);
    console.error(err.message);
  }
}

console.log(`Shared search test suite: ${passed} passed, ${failed} failed (${fixture.cases.length} total)`);
if (failed > 0) {
  process.exit(1);
}
