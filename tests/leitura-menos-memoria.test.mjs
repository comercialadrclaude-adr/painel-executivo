import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Pedido do usuário (11/12/2026), com o print "Ah, não! Código de erro: Out of Memory" durante a releitura da pasta
// ("Processando arquivo 50 de 60"): a leitura solta os bytes do arquivo e cada aba assim que ela vira linhas.
const dashboard = readFileSync(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const claude = readFileSync(new URL("../CLAUDE.md", import.meta.url), "utf8");

test("the read frees the file bytes and each sheet once it has become rows", () => {
  assert.match(dashboard, /let buffer: ArrayBuffer \| null = await file\.arrayBuffer\(\);/);
  assert.match(dashboard, /buffer = null;\s+bytes = null;/);
  assert.match(dashboard, /delete \(wb\.Sheets as Record<string, unknown>\)\[sheetName\];/);
});

test("the docs record the request", () => {
  assert.match(claude, /Leitura com menos memória \(11\/12\/2026\)/);
});
