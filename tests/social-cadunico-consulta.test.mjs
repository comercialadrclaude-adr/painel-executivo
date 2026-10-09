import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (09/10/2026), com o cartão da matrícula 103122641 (Rio Bonito, O.S.
// 2776500/2026-1) na "Revisão dos casos VCG sem faturamento": "Essa matricula é na categoria
// CadUnico ou seja (Social) e não deveria estar como backlog".
//
// A matrícula tem a categoria Residencial na O.S. e a sub-categoria CAD UNICO no Consulta
// Cliente: com essa sub-categoria o painel a conta como Social (a lista NON_BILLING_SUB_CATEGORIES).
// Para o painel mostrá-la no Backlog, o registro que ele leu não trazia a sub-categoria da lista:
// outra grafia ("CadUnico"), ou outro arquivo do Consulta Cliente ganhando do mais recente.
//
// Correção: (1) a sub-categoria é comparada sem os espaços ("CADUNICO" = "CAD UNICO"); (2) a
// matrícula em mais de um arquivo do Consulta Cliente vale pelo modificado por último; (3) o
// cartão passa a mostrar o que o Consulta Cliente diz ("Consulta Cliente: CAD UNICO" ou "sem
// registro"), para o motivo de não ser Social aparecer na tela.

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const h = loadDashboardHelpers([
  "norm",
  "normalizedRow",
  "buildRealizedImplantationRecords",
  "canonicalSubCategory",
  "consultaSubCategoryLabel",
]);

const implantacao = () =>
  h.normalizedRow(
    appRow(h, {
      Matrícula: "103122641",
      "Tipo de Atividade": "Ligação de Água",
      "Status da Atividade": "Finalizada",
      Data: "2026-10-02",
      Cidade: "Rio Bonito",
      Recurso: "RIOVCGEXTIN 011",
      Categoria: "Residencial",
      Solicitante: "MADALENA DA CONCEICAO DA SILVA",
    }),
    "a.xlsx",
    "s",
    "p",
    0,
  );

// Do jeito que o painel indexa o Consulta Cliente: norm() e depois canonicalSubCategory().
const consultaCom = (subCategoria) =>
  new Map([
    [
      "103122641",
      {
        subCategory: h.canonicalSubCategory(h.norm(subCategoria)),
        connectionStatus: "ATIVA",
        city: "Rio Bonito",
        customerName: "MADALENA DA CONCEICAO DA SILVA",
        installedAt: new Date("2026-10-02"),
      },
    ],
  ]);

const situacao = (consulta) =>
  h.buildRealizedImplantationRecords(
    [implantacao()],
    new Map(),
    new Map(),
    new Map(),
    new Map(),
    new Map(),
    consulta,
  )[0];

test("the CadÚnico sub-category counts as Social however it is written", () => {
  for (const escrita of ["CAD UNICO", "CadUnico", "CADUNICO", "Cad. Único", "cad-unico", "CadÚnico"]) {
    const registro = situacao(consultaCom(escrita));
    assert.equal(registro.status, "Não faturada — Social", escrita);
    assert.equal(registro.social, true, escrita);
  }
});

test("the other Social sub-categories keep counting, spaced or not", () => {
  for (const escrita of ["SOCIAL", "Social", "PROJETOS", "Projetos", "BAIXA RENDA", "BaixaRenda", "Baixa-Renda"]) {
    assert.equal(situacao(consultaCom(escrita)).social, true, escrita);
  }
});

test("a sub-category outside the list is untouched and the matrícula stays in Backlog", () => {
  // O controle: o nome é válido, a O.S. é Residencial e a sub-categoria não é Social.
  for (const escrita of ["RESIDENCIAL NORMAL", "COMERCIAL NORMAL", "PEQUENO COMERCIO", ""]) {
    const registro = situacao(consultaCom(escrita));
    assert.equal(registro.status, "Backlog", escrita);
    assert.equal(registro.social, false, escrita);
  }
  assert.equal(h.canonicalSubCategory("RESIDENCIAL NORMAL"), "RESIDENCIAL NORMAL");
  assert.equal(h.canonicalSubCategory(""), "");
  // Sem registro no Consulta Cliente nada prova Social (a O.S. diz Residencial).
  assert.equal(situacao(new Map()).social, false);
});

test("canonicalSubCategory returns the entry of the list, so the Excel keeps showing CAD UNICO", () => {
  assert.equal(h.canonicalSubCategory("CADUNICO"), "CAD UNICO");
  assert.equal(h.canonicalSubCategory("BAIXARENDA"), "BAIXA RENDA");
  assert.equal(h.canonicalSubCategory("CAD UNICO"), "CAD UNICO");
});

test("the Consulta Cliente index canonicalizes the sub-category and the newest file wins", () => {
  const indice = dashboard.slice(
    dashboard.indexOf("const consultaClienteByConnection = new Map<string, ConsultaClienteRecord>();"),
    dashboard.indexOf("// As localidades que a base cobre."),
  );
  assert.ok(indice.length > 0, "trecho do índice não encontrado");
  assert.match(indice, /subCategory: canonicalSubCategory\(\s*norm\(val\(row, "Sub-Categoria", "Sub Categoria"\)\),?\s*\)/);
  // Mesma regra das atividades repetidas: o arquivo modificado por último; no empate, a primeira linha.
  assert.match(indice, /const modified = numeric\(row\.__FILE_MODIFIED\)/);
  assert.match(indice, /\(consultaClienteModified\.get\(key\) \?\? 0\) >= modified/);
  assert.doesNotMatch(indice, /if \(!key \|\| consultaClienteByConnection\.has\(key\)\) return;/);
});

test("the review card shows what the Consulta Cliente says about the matrícula", () => {
  assert.equal(h.consultaSubCategoryLabel(undefined), "sem registro");
  assert.equal(h.consultaSubCategoryLabel({ subCategory: "CAD UNICO" }), "CAD UNICO");
  assert.equal(h.consultaSubCategoryLabel({ subCategory: "RESIDENCIAL NORMAL" }), "RESIDENCIAL NORMAL");
  assert.equal(h.consultaSubCategoryLabel({ subCategory: "" }), "sem sub-categoria");
  assert.match(dashboard, /const vcgReviewConsultaLabels = new Map\(/);
  assert.match(dashboard, /Consulta Cliente:\{" "\}\s*\{model\.vcgReviewConsultaLabels\.get\(\s*record\.connection,?\s*\) \?\? "sem registro"\}/);
});
