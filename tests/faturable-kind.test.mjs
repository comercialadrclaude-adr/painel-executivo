import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Dentro das faturáveis, o que é venda e o que é tratativa cadastral:
// - Venda: a O.S. de venda VCG (313001) do Field ou a resposta "Venda factível"
//   do Forms;
// - Tratativa cadastral: a resposta "Lote não cadastrado — novo cliente" do Forms,
//   sem venda em nenhuma das duas fontes.
// As duas somam o número grande dos cards Venda Faturável.

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const h = loadDashboardHelpers([
  "norm",
  "formFaturableKind",
  "faturableKind",
  "faturableBox",
  "faturableKindBoxes",
  "faturableKeyItems",
  "faturableKeyStatus",
  "faturableStatus",
  "isProvisionalConnectionNumber",
  "groupFaturableFormRows",
]);
const plain = (value) => JSON.parse(JSON.stringify(value));

const resposta = (matricula, texto, hora = "2026-09-03T10:00:00") =>
  appRow(h, { MATRICULA: matricula, "ATUALIZACAO REALIZADA": texto, "HORA DE CONCLUSAO": new Date(hora) });

test("tells a venda factível from a lote não cadastrado in the Forms", () => {
  assert.equal(h.formFaturableKind(resposta("103123174", "Venda factível")), "Venda");
  assert.equal(h.formFaturableKind(resposta("103123174", "Faturável")), "Venda");
  assert.equal(h.formFaturableKind(resposta("103123174", "Lote não cadastrado - novo cliente")), "Tratativa cadastral");
  // Se a resposta diz venda e também lote, é venda.
  assert.equal(h.formFaturableKind(resposta("103123174", "Venda factível em lote novo cliente")), "Venda");
});

test("a matrícula is a venda when any source says venda, and a tratativa cadastral only when none does", () => {
  const lote = resposta("103000001", "Lote não cadastrado - novo cliente");
  const venda = resposta("103000001", "Venda factível");
  // O.S. 313001 no Field: venda, mesmo que o Forms diga lote.
  assert.equal(h.faturableKind(true, [lote]), "Venda");
  // Só o Forms: venda se alguma resposta é venda; tratativa se todas são lote.
  assert.equal(h.faturableKind(false, [lote, venda]), "Venda");
  assert.equal(h.faturableKind(false, [lote]), "Tratativa cadastral");
  // Sem linha do Forms para a chave: a origem é a O.S. do Field, ou seja, venda.
  assert.equal(h.faturableKind(false, []), "Venda");
});

test("counts the faturáveis as venda plus tratativa cadastral, adding up to the total", () => {
  const respostas = [
    resposta("103000001", "Venda factível"), // só Forms, venda
    resposta("103000002", "Lote não cadastrado - novo cliente"), // só Forms, tratativa cadastral
    resposta("103000003", "Lote não cadastrado - novo cliente"), // Forms lote + O.S. no Field: venda
    resposta("103000004", "Lote não cadastrado - novo cliente"), // Forms lote
  ];
  const agrupadas = h.groupFaturableFormRows(respostas);
  const chaves = [...agrupadas.keys()];
  assert.equal(chaves.length, 4);
  const chave = (matricula) => chaves.find((item) => item.endsWith(`|MAT|${matricula}`));
  // A O.S. 313001 de uma quinta matrícula (só Field) e a da 103000003 (nas duas).
  const campo = new Set([chave("103000003"), "2026-09|MAT|103000005"]);
  const todas = [...chaves, "2026-09|MAT|103000005"];
  const itens = h.faturableKeyItems(todas, campo, agrupadas, new Map(), new Set(), new Set());
  const contagem = plain(h.faturableKindBoxes(itens));
  // Venda: 103000001 (Forms), 103000003 (Field) e 103000005 (só Field). Tratativa: 2 e 4.
  assert.equal(contagem.sale.total, 3);
  assert.equal(contagem.cadastral.total, 2);
  assert.equal(contagem.sale.total + contagem.cadastral.total, todas.length);
});

test("both Venda Faturável cards and the Excel carry the split", () => {
  // Os dois cards (Vendas e Cadastro VCG) mostram as duas linhas, vindas do modelo.
  assert.match(dashboard, /<FaturableKinds kinds=\{model\.vcgFaturableKindBoxes\} \/>/);
  assert.match(dashboard, /<FaturableKinds kinds=\{model\.vcgSalesKindBoxes\} \/>/);
  assert.match(dashboard, /Tratativa cadastral/);
  // O registro de cada matrícula traz o tipo, e o Excel o escreve na coluna Tipo.
  assert.match(dashboard, /kind: faturableKind\(\s*Boolean\(fieldRow\),/);
  assert.match(dashboard, /Tipo: record\.kind,/);
  // A venda e a tratativa cadastral não entram no PDF nem mudam o Total de vendas.
  const pdf = dashboard.slice(dashboard.indexOf("  function summaryReportData()"), dashboard.indexOf("  async function exportPdf()"));
  assert.doesNotMatch(pdf, /vcgFaturableKindBoxes|vcgSalesKindBoxes/);
});
