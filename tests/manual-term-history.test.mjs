import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../app/dashboard-client.tsx', import.meta.url), 'utf8');
test('manual history is limited to Jan-Jul and exports the displayed matrix separately', () => {
  const block = source.slice(source.indexOf('const termManualHistory:'), source.indexOf('const termManualHistoryEnabled'));
  assert.match(block, /"2026-01": \{ "2026-01": 164/);
  assert.match(block, /"2026-07": \{ "2026-07": 94/);
  assert.doesNotMatch(block, /"2026-08": \{/);
  assert.match(source, /termManualHistoryEnabled = city === "all" && front === "all"/);
  assert.match(source, /termMatrixTotal = termMatrixRows.reduce/);
  assert.match(source, /appendSheet\("Matriz_Termos"/);
  assert.match(source, /Origem: row.origin/);
});
