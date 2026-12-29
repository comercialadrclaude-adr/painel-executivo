import assert from "node:assert/strict";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (29/12/2026): "IBGE também é Social! Pode gravar", depois de "o painel não está lendo o que é
// cad unico e bairro legal como social". Matrículas do print dele (Leste, VCG, com serviço adicional).

const h = loadDashboardHelpers([
  "norm",
  "normalizedRow",
  "buildRealizedImplantationRecords",
  "canonicalSubCategory",
]);

const registro = (matricula, { categoria = "Residencial", subCategoria } = {}) =>
  h.buildRealizedImplantationRecords(
    [
      h.normalizedRow(
        appRow(h, {
          Matrícula: matricula,
          "Tipo de Atividade": "Ligação de Água",
          "Status da Atividade": "Finalizada",
          Data: "2026-12-11",
          Cidade: "São Gonçalo",
          Recurso: "RIOVCGEXTLT 078",
          Categoria: categoria,
          Solicitante: "EDMO MOURA DOS SANTOS",
          "Serviço adicionais resposta": "Substituição de HD",
        }),
        "a.xlsx",
        "s",
        "p",
        0,
      ),
    ],
    new Map(),
    new Map(),
    new Map([[matricula, [{ name: "EDMO MOURA DOS SANTOS", source: "Atividades · solicitante" }]]]),
    new Map(),
    new Map(),
    subCategoria === undefined
      ? new Map()
      : new Map([
          [
            matricula,
            {
              subCategory: h.canonicalSubCategory(h.norm(subCategoria)),
              connectionStatus: "ATIVA",
              customerName: "EDMO MOURA DOS SANTOS",
            },
          ],
        ]),
  )[0];

test("IBGE, CAD Único and Bairro Legal count as Social, from the Consulta Cliente or the O.S. category, before the additional service", () => {
  for (const escrita of ["IBGE", "Ibge 14", "IBGE - COMERCIAL", "IBGE5", "Bairro Legal 14", "CAD UNICO - COMERCIAL"]) {
    for (const origem of [{ subCategoria: escrita }, { categoria: escrita }]) {
      const r = registro("102815920", origem);
      assert.equal(r.social, true, JSON.stringify(origem));
      assert.equal(r.status, "Não faturada — Social", JSON.stringify(origem));
    }
  }
  // Sem registro no Consulta Cliente nem categoria social, nada muda.
  assert.equal(registro("103490070").status, "Com serviço adicional");
  assert.equal(registro("103490070", { subCategoria: "RESIDENCIAL NORMAL" }).social, false);
});
