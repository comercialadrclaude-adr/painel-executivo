import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

// "Atualizado às" mostrava um horário deslocado pelo fuso local (ex.: 20:57
// em vez de 17:57, em UTC-3). Causa: cached.meta.loadedAt é um Date real
// (gravado com `new Date()`, preservado como Date pelo structured clone do
// IndexedDB), mas passava por parseDate() — função feita para timestamps de
// planilha sem fuso próprio, que lê os campos UTC do Date e os reconstrói
// como locais. Aplicada a um instante real, ela desloca o horário exibido
// pelo offset do fuso do navegador.
test("reads the cached loadedAt as a real instant, not a spreadsheet timestamp", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  const mountEffectStart = dashboard.indexOf("if (cached.files.length) {");
  const mountEffectBlock = dashboard.slice(
    mountEffectStart,
    dashboard.indexOf("applyDataStore(", mountEffectStart),
  );

  // Não deve mais rotear o Date do cache por parseDate().
  assert.doesNotMatch(mountEffectBlock, /parseDate\(cached\.meta\?\.loadedAt\)/);
  // Deve aceitar o Date como está, só caindo para `new Date()` se estiver
  // ausente ou corrompido.
  assert.match(mountEffectBlock, /cachedLoadedAt instanceof Date/);
  assert.match(mountEffectBlock, /Number\.isNaN\(cachedLoadedAt\.getTime\(\)\)/);
});
