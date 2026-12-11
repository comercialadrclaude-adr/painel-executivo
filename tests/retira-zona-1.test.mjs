import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Pedido do usuário (11/12/2026): "Então, retire a zona 1" — a zona 1 é o Rio inteiro; a Leste só quer Paquetá.
const regions = readFileSync(new URL("../lib/regions.ts", import.meta.url), "utf8");
const claude = readFileSync(new URL("../CLAUDE.md", import.meta.url), "utf8");

test("the Leste has no Rio de Janeiro zone 1 city", () => {
  assert.doesNotMatch(regions, /city: "Rio de Janeiro", zone: "1"/);
});

test("the removal is documented", () => {
  assert.match(claude, /Zona 1 - Rio de Janeiro retirada da Leste \(11\/12\/2026\)/);
});
