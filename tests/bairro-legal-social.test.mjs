import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (08/12/2026), ao ver no Consulta Cliente de Itaboraí ~10 mil ligações com a sub-categoria "BAIRRO LEGAL
// 14", "BAIRRO LEGAL 28", "BAIRRO LEGAL 5"…: "Sim, Bairro Legal conta como Social". A base é a mesma do teste do CadÚnico
// (tests/social-cadunico-consulta.test.mjs): a implantação real, com o Consulta Cliente lido como o painel lê.

const [dashboard, claude, page] = await Promise.all(
  ["app/dashboard-client.tsx", "CLAUDE.md", "app/page.tsx"].map((p) => readFile(new URL(`../${p}`, import.meta.url), "utf8")),
);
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

test("Bairro Legal, with any number, counts as Social", () => {
  for (const escrita of ["BAIRRO LEGAL 14", "BAIRRO LEGAL 28", "BAIRRO LEGAL 5", "Bairro Legal", "BAIRROLEGAL 14"]) {
    assert.equal(h.canonicalSubCategory(h.norm(escrita)), "BAIRRO LEGAL", escrita);
    const registro = situacao(consultaCom(escrita));
    assert.equal(registro.social, true, escrita);
    assert.equal(registro.status, "Não faturada — Social", escrita);
  }
  // O que não é Bairro Legal segue como era.
  assert.equal(situacao(consultaCom("RESIDENCIAL NORMAL")).social, false);
  assert.equal(situacao(consultaCom("BAIRRO LEGALIZADO")).social, false);
  assert.equal(h.canonicalSubCategory("BAIRRO LEGALIZADO"), "BAIRRO LEGALIZADO");
});

test("the screen and the Excel criteria name Bairro Legal; the build went up and the docs record it", () => {
  assert.match(dashboard, /SOCIAL, CAD UNICO, PROJETOS, BAIXA RENDA, BAIRRO LEGAL ou IBGE, ou categoria Social/);
  assert.match(dashboard, /Categoria Social, Cad Único, Projetos, Baixa Renda, Bairro Legal ou IBGE/);
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /Sim,\s+Bairro\s+Legal\s+conta\s+como\s+Social/);
});
