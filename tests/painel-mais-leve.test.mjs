import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (08/12/2026): "O painel está travando muito, será que é preciso fazer uma limpeza?" e "Está travando até
// na troca de aba". O perfil da abertura (dados da Leste de jan a nov/26) mostrou ~20 s só em norm(), chamada milhões de
// vezes com os mesmos textos. Agora o resultado de cada texto curto fica guardado; o resultado é o mesmo de antes.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [dashboard, claude, readme] = await Promise.all([read("app/dashboard-client.tsx"), read("CLAUDE.md"), read("README.md")]);
const { norm } = loadDashboardHelpers(["norm"]);

// A regra de antes, para comparar.
const antes = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .toUpperCase();

test("norm gives exactly the same result as before, the first time and the next ones", () => {
  const casos = ["São Gonçalo", "  RIO DE JANEIRO - A ", "Nº Ligação", null, undefined, 0, 109900025, "", "Paquetá", "a".repeat(500), true];
  for (let vez = 0; vez < 3; vez++) for (const caso of casos) assert.equal(norm(caso), antes(caso), String(caso));
});

test("the memory is limited and skips long texts", () => {
  assert.match(dashboard, /const memory = \(\(globalThis as \{ __painelNorm\?: Map<string, string> \}\)\.__painelNorm \?\?= new Map<string, string>\(\)\);/);
  assert.match(dashboard, /if \(raw\.length <= 120\) \{\s*if \(memory\.size >= 200_000\) memory\.clear\(\);/);
  assert.match(claude, /Está\s+travando\s+até\s+na\s+troca\s+de\s+aba/);
  // O README explica o que fazer quando o painel trava, e que não se deve apagar os dados do site.
  assert.match(readme, /### Se o painel estiver lento ou travando/);
  assert.match(readme, /não apague os dados do site no navegador/);
});
