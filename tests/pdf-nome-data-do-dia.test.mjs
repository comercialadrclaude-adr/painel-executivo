import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Pedido do usuário (11/12/2026): "neste local do PDF, faça sair com a data do dia."
const source = readFileSync(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const claude = readFileSync(new URL("../CLAUDE.md", import.meta.url), "utf8");

test("PDF file names end with the date of the day", () => {
  assert.match(source, /function todayFileStamp\(/);
  assert.equal((source.match(/Executivo_[A-Za-z_]*Interior_e_Leste_\$\{todayFileStamp\(\)\}/g) ?? []).length, 1);
  assert.doesNotMatch(source, /Interior_e_Leste_\$\{both\.period\}/);
});

test("the file name date is documented", () => {
  assert.match(claude, /Nome do PDF com a data do dia \(11\/12\/2026\)/);
});

test("the two extra PDF buttons were removed and the removal is documented", () => {
  assert.doesNotMatch(source, /exportBothRegions|exportPdfLandscape/);
  assert.match(claude, /Botões "Baixar PDF 2" e "Baixar Interior \+ Leste" retirados do painel \(11\/12\/2026\)/);
});
