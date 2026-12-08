import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// Pedido do usuário (08/12/2026), com o print do filtro "Paquetá · Zona" (sem número) e o painel da Leste zerado: Paquetá
// não tem zona própria (é o distrito 7 da zona 1 do Rio), então o filtro mostra só o nome; as outras cidades seguem com a zona.

const [dashboard, page, claude] = await Promise.all(
  ["app/dashboard-client.tsx", "app/page.tsx", "CLAUDE.md"].map((p) => readFile(new URL(`../${p}`, import.meta.url), "utf8")),
);

test("the city filter shows the zone only when the city has one", () => {
  assert.match(dashboard, /interiorCityZone\(name\) \? `\$\{name\} · Zona \$\{interiorCityZone\(name\)\}` : name/);
  assert.doesNotMatch(dashboard, /\{name\} · Zona \{interiorCityZone\(name\)\}/);
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /Paquetá não tem zona ele é o distrito\s+7/);
});
