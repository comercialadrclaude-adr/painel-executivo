import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Pedido do usuário (11/12/2026): "Está travando muito!", inclusive com tudo carregado e aberto. A conferência do aviso
// compartilhado (a cada 20 s) guardava um objeto novo num estado que ninguém lê, e isso refazia a tela inteira.
const dashboard = readFileSync(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const claude = readFileSync(new URL("../CLAUDE.md", import.meta.url), "utf8");

test("the shared-update check only changes state when the revision changes", () => {
  assert.match(dashboard, /const \[, setLastSharedUpdateState\] = useState<SharedUpdate \| null>\(null\);/);
  assert.match(dashboard, /previous\?\.revision === next\.revision \? previous : next/);
});

test("the change is documented", () => {
  assert.match(claude, /Painel parado sem refazer a tela \(11\/12\/2026\)/);
});
