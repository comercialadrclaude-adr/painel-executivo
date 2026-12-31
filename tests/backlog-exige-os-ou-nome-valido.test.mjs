import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Regra do usuário, 31/12/2026: sem O.S. de venda nem de vistoria/verificação cadastral e sem nome válido, a matrícula
// não pode estar no Backlog das faturáveis.
const h = loadDashboardHelpers(["norm", "formType", "markUnprovenRegistrations", "isCadastralService"]);
const M = "103000001";
const LOTE = "Lote não cadastrado - novo cliente";
const FORA = "Sem O.S. de venda ou cadastro";
const resposta = (texto) =>
  appRow(h, { ID: texto, MATRICULA: M, "ATUALIZACAO REALIZADA": texto, "HORA DE CONCLUSAO": new Date(2026, 11, 3) });
const semNome = {
  customerName: "LOTE NAO CADASTRADO", subCategory: "RESIDENCIAL", connectionStatus: "INATIVA",
  installedAt: new Date(2021, 9, 30), hasMeter: true,
};
const os = (servico, extra = {}) =>
  appRow(h, {
    MATRICULA: M, DATA: new Date(2026, 10, 5), "STATUS DA ATIVIDADE": "Finalizada", RECURSO: "RIOVCGVENIN-001",
    "Código/Descrição": servico, ...extra,
  });
const tipo = ({ texto = LOTE, atividades = [], consulta = semNome, resolvidas = [] } = {}) =>
  h.formType(
    h.markUnprovenRegistrations(
      [resposta(texto)], atividades, new Map(consulta ? [[M, consulta]] : []), new Set(resolvidas),
    )[0],
  );

test("sem O.S. de venda ou cadastro e sem nome válido, a resposta do Forms sai das faturáveis", () => {
  assert.equal(tipo(), FORA);
  assert.equal(tipo({ texto: "Venda factível" }), FORA);
  // A implantação não substitui a O.S. de venda ou de cadastro.
  assert.equal(
    tipo({ atividades: [os("317007 - IMPLANTACAO", { "Tipo de Atividade": "Ligação de Água", RECURSO: "RIOVCGEXTIN-001" })] }),
    FORA,
  );
  // Verificação que não foi finalizada não trouxe cadastro.
  for (const status of ["Encerrada com Ocorrência", "Cancelada", "Paralisada"])
    assert.equal(tipo({ atividades: [os("302002 - VERIFICAÇÃO CADASTRAL", { "STATUS DA ATIVIDADE": status })] }), FORA);
});

test("a O.S. de venda, a de vistoria ou verificação cadastral ou o nome válido mantêm a matrícula", () => {
  for (const servico of [
    "313001 - VENDAS FACTÍVEL ÁGUA",
    "302002 - VERIFICAÇÃO CADASTRAL (VISTORIA DE CAMPO)",
    "202002 - VERIFICAÇÃO CADASTRAL (VISTORIA DE CAMPO)",
    "202012 - VISTORIA DE RECADASTRO",
    "999999 - VISTORIA CADASTRAL",
  ])
    assert.equal(tipo({ atividades: [os(servico)] }), "Faturável", servico);
  assert.equal(tipo({ consulta: { ...semNome, customerName: "PESSOA FICTICIA DA SILVA" } }), "Faturável");
  // Faturadas e Social não mudam, e a falta do registro no Consulta Cliente não prova nome inválido.
  assert.equal(tipo({ resolvidas: [M] }), "Faturável");
  assert.equal(tipo({ consulta: { ...semNome, subCategory: "CAD UNICO" } }), "Faturável");
  assert.equal(tipo({ consulta: null }), "Faturável");
  assert.equal(h.isCadastralService(os("310031 - VISTORIA DE IRREGULARIDADE")), false);
});

test("a resposta que nega a venda não é faturável, e o preparo dos dados aplica a regra", async () => {
  for (const texto of ["Não faturável", "Venda não factível", "Venda infactível"])
    assert.equal(h.formType(resposta(texto)), "Não faturável");
  for (const texto of ["Faturável", "Venda factível", LOTE, "Lote não cadastrado - venda factível"])
    assert.equal(h.formType(resposta(texto)), "Faturável");
  const fonte = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  assert.match(fonte, /const scopedForms = markUnprovenRegistrations\(\s*deduplicateForms\(editedForms\)/);
});
