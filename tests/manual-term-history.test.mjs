import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(
  new URL('../app/dashboard-client.tsx', import.meta.url),
  'utf8',
);

test('term matrices stay dynamic and deduplicate applications by O.S. and date', () => {
  assert.match(source, /const appliedCasesByOsAndDate = new Map/);
  assert.match(source, /appliedCasesByOsAndDate\.set\(groupKey/);
  assert.match(source, /const termManualHistoryEnabled = false/);
  assert.doesNotMatch(source, /const termManualHistory:/);
  assert.doesNotMatch(source, /const termCycleManualHistory:/);
  assert.doesNotMatch(source, /const verifiedVcgByMonth/);
  assert.match(source, /applicationMonth <= OFFICIAL_TERM_HISTORY_END/);
  assert.match(source, /\? "Termos de Janeiro a Agosto"/);
  assert.match(source, /: "Arquivos da pasta — set\/26 em diante"/);
  assert.match(source, /Atualização totalmente dinâmica, sem valores fixos/);
  assert.match(source, /appendSheet\("Matriz_Termos"/);
  assert.match(source, /appendSheet\("Matriz_Termos_21a20"/);
  // A aba do mês inteiro saiu do Excel em 14/10/2026 (pedido do usuário: "Pode tirar").
  assert.doesNotMatch(source, /appendSheet\("Matriz_Termos_MesInteiro"/);
});
