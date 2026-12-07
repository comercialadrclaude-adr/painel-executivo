import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (07/12/2026), com os prints da tabela "Metas e realizado por frente" do Interior e da Leste, pintadas com as
// cores novas: "Deixe essa parte como era antes. E, Comercial e outros canais não precisam aparecer pois estão sem dados."

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [dashboard, css, claude, page] = await Promise.all([
  read("app/dashboard-client.tsx"),
  read("app/globals.css"),
  read("CLAUDE.md"),
  read("app/page.tsx"),
]);
const { isEmptyLesteSalesFront } = loadDashboardHelpers(["isEmptyLesteSalesFront"]);
const card = (front, actual, goal, indicator = "venda") => ({ indicator, front, actual, goal });

test("the goal table header and Total rows are back to how they were (light header, bold Total)", () => {
  assert.doesNotMatch(css, /> thead > tr|\[data-total-row\]|--cabecalho-tabela|--linha-total/);
  const table = dashboard.slice(dashboard.indexOf("data-goal-table"), dashboard.indexOf("data-goal-evolution"));
  assert.match(table, /<tr className="border-b border-slate-200 bg-slate-50\/70 text-left text-\[11px\] uppercase tracking-\[0\.05em\] text-slate-500">/);
  assert.match(table, /isTotal \? "bg-slate-50\/70 font-bold" : ""/);
});

test("Leste: Comercial and Outros canais without sales and without goal leave the goal table", () => {
  assert.equal(isEmptyLesteSalesFront(card("Comercial", 0, 0)), true);
  assert.equal(isEmptyLesteSalesFront(card("Outros canais", 0, null)), true);
  // Com venda ou com meta, ficam.
  assert.equal(isEmptyLesteSalesFront(card("Comercial", 3, 0)), false);
  assert.equal(isEmptyLesteSalesFront(card("Outros canais", 0, 15)), false);
  // VCG e as outras frentes nunca saem por esta regra.
  assert.equal(isEmptyLesteSalesFront(card("VCG", 0, 0)), false);
  assert.equal(isEmptyLesteSalesFront(card("Serviços", 0, 0, "implantacao")), false);
  // Só na Leste.
  assert.match(dashboard, /\.filter\(\(card\) => !\(region === "leste" && isEmptyLesteSalesFront\(card\)\)\);/);
});

test("the build went up and the docs record the request", () => {
  assert.match(page, /const APP_BUILD = "2026-12-07-tabela-metas-como-antes";/);
  assert.match(claude, /Deixe\s+essa\s+parte\s+como\s+era\s+antes/);
});
