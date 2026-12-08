import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (08/12/2026), com as telas do sistema "Utilização (Sub-Categoria)": 272 "BAIRRO LEGAL - COMERCIAL" e
// 607 "CAD UNICO": "Revise! O que for cad unico também é social". A sub-categoria que traz uma das sociais vale como ela
// (com o que vier junto), e o código do sistema também é lido.

const [claude, page] = await Promise.all(
  ["CLAUDE.md", "app/page.tsx"].map((p) => readFile(new URL(`../${p}`, import.meta.url), "utf8")),
);
const h = loadDashboardHelpers(["norm", "normalizedRow", "buildRealizedImplantationRecords", "canonicalSubCategory"]);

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
const social = (subCategoria) =>
  h.buildRealizedImplantationRecords(
    [implantacao()],
    new Map(),
    new Map(),
    new Map(),
    new Map(),
    new Map(),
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
    ]),
  )[0].social;

test("every Cad Único and Bairro Legal variant, and the system codes 607 and 272, count as Social", () => {
  const casos = {
    "CAD UNICO": "CAD UNICO",
    "Cad. Único - Comercial": "CAD UNICO",
    "CADUNICO 2": "CAD UNICO",
    "607 - CAD UNICO": "CAD UNICO",
    607: "CAD UNICO",
    "BAIRRO LEGAL - COMERCIAL": "BAIRRO LEGAL",
    "272 BAIRRO LEGAL - COMERCIAL": "BAIRRO LEGAL",
    272: "BAIRRO LEGAL",
    "BAIRRO LEGAL 14": "BAIRRO LEGAL",
    "BAIRROLEGAL5": "BAIRRO LEGAL",
    "Baixa Renda Residencial": "BAIXA RENDA",
    "Tarifa Social": "SOCIAL",
  };
  for (const [escrita, esperado] of Object.entries(casos)) {
    assert.equal(h.canonicalSubCategory(h.norm(escrita)), esperado, escrita);
    assert.equal(social(escrita), true, escrita);
  }
});

test("what is not one of the social sub-categories stays as it came", () => {
  for (const escrita of ["RESIDENCIAL NORMAL", "COMERCIAL", "BAIRRO LEGALIZADO", "SOCIALIZADO", "123", ""]) {
    assert.equal(h.canonicalSubCategory(h.norm(escrita)), h.norm(escrita), escrita);
    if (escrita) assert.equal(social(escrita), false, escrita);
  }
});

test("the build went up and the docs record the variants", () => {
  assert.match(page, /APP_BUILD = "2026-12-08-social-cad-unico-variantes"/);
  assert.match(claude, /O que for cad unico também é social/);
});
