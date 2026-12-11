import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Pedido do usuário (11/12/2026), com o print "1 - RIO DE JANEIRO": "Insira essa zona no painel da leste para trazer os
// dados dele também!". A zona 1 entra na Leste como "Rio de Janeiro".
const regions = readFileSync(new URL("../lib/regions.ts", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const claude = readFileSync(new URL("../CLAUDE.md", import.meta.url), "utf8");

test("the Leste has zone 1 - Rio de Janeiro, and the Lagos does not", () => {
  assert.match(regions, /\{ city: "Rio de Janeiro", zone: "1", aliases: \["Rio de Janeiro - A"\] \}/);
  assert.doesNotMatch(dashboard.match(/const INTERIOR_CITY_ZONES = \[([\s\S]*?)\];/)[1], /zone: "1"/);
});

test("the read was changed and the docs record the request", () => {
  assert.match(dashboard, /const PARSER_VERSION = (3[2-9]|[4-9]\d);/);
  assert.match(claude, /Zona 1 - Rio de Janeiro na Leste \(11\/12\/2026\)/);
});
