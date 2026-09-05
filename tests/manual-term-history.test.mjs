import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../app/dashboard-client.tsx', import.meta.url), 'utf8');
test('manual history reproduces Jan-Sep reference and exports the displayed matrix separately', () => {
  const block = source.slice(source.indexOf('const termManualHistory:'), source.indexOf('const termManualHistoryEnabled'));
  assert.match(block, /"2026-01": \{ "2026-01": 164/);
  assert.match(block, /"2026-07": \{ "2026-07": 94/);
  assert.match(block, /"2026-08": \{ "2026-08": 66, "2026-09": 1, "Sem faturamento": 302/);
  assert.match(block, /"2026-09": \{ "2026-09": 0, "Sem faturamento": 41/);
  assert.doesNotMatch(block, /"2026-10": \{/);
  assert.match(source, /termManualHistoryEnabled = city === "all" && front === "all"/);
  assert.match(source, /termMatrixTotal = termMatrixRows.reduce/);
  assert.match(source, /appendSheet\("Matriz_Termos"/);
  assert.match(source, /Origem: row.origin/);
});
