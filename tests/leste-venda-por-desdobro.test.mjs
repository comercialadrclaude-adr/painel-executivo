import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (07/12/2026), com o "Desdobro para venda - Leste.xlsx" (22 O.S. de 01, 02 e 04/12/2026) e o arquivo
// original "Atividades-INT-LESTE_04_12_26.xlsx": "houve venda de ligação nova na Leste após desdobro. Veja como podemos
// mapear e trazer essas vendas no painel." A RIOVCGEXTLT executa a 317007 (implantação 3/4" terra), a 345014 (triagem) ou a
// 317030 (retrabalho) e lança a venda como serviço adicional: "313001 - VENDAS FACTÍVEL ÁGUA;" em "Serviço adicionais
// resposta" e "cadServicoDefinicaoExecutado":313001 no "Body Adicional Executado". Não há O.S. 313001 própria.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const regionsContext = vm.createContext({ exports: {} });
vm.runInContext(
  ts.transpileModule(await read("lib/regions.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  regionsContext,
);
const { LESTE_CITY_ZONES } = regionsContext.exports;
const h = loadDashboardHelpers(
  ["norm", "normalizedRow", "isVcgSale", "isCommercialSale", "activateRegion", "isImplantation"],
  { LESTE_CITY_ZONES },
);
const dashboard = await read("app/dashboard-client.tsx");

// Uma linha do arquivo original, lida como o painel lê (normalizedRow).
const lida = (extra = {}) =>
  h.normalizedRow(
    {
      Recurso: "RIOVCGEXTLT-068",
      Matrícula: 102817500,
      "Código/Descrição": "317007-IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4 - TERRA",
      Data: "04/12/2026",
      "Status da Atividade": "Finalizada",
      Cidade: "SAO GONCALO",
      "Tipo de Atividade": "Ligação de Água",
      "Serviço adicionais resposta": "313001 - VENDAS FACTÍVEL ÁGUA;",
      "Body Adicional Executado":
        '[{"opeServico":"92095920","opeExecucaoServico":0,"cadServicoDefinicaoExecutado":313001,"flExecutado":true}]',
      ...extra,
    },
    "Atividades-INT-LESTE_04_12_26.xlsx",
    "Sheet1",
    "Interior/Leste/Atividades-INT-LESTE_04_12_26.xlsx",
    1,
  );

test("the 313001 sale launched as an additional service is marked when the sheet is read", () => {
  assert.equal(lida()["__VENDA_313001_ADICIONAL"], true);
  // Só a coluna "Serviço adicionais resposta" ou só o Body já bastam.
  assert.equal(lida({ "Body Adicional Executado": "" })["__VENDA_313001_ADICIONAL"], true);
  assert.equal(lida({ "Serviço adicionais resposta": "" })["__VENDA_313001_ADICIONAL"], true);
  assert.equal(
    lida({ "Serviço adicionais resposta": "313001 - VENDAS FACTÍVEL ÁGUA;304005 - SUBSTITUIÇÃO DE HD (SEM CUSTO);" })[
      "__VENDA_313001_ADICIONAL"
    ],
    true,
  );
  // Outros serviços (termo, repavimentação) e códigos parecidos não são venda.
  const semVenda = lida({ "Serviço adicionais resposta": "310013 - IRREGULARIDADE IDENTIFICADA;", "Body Adicional Executado": "3130012" });
  assert.equal(semVenda["__VENDA_313001_ADICIONAL"], undefined);
  // A coluna continua reduzida aos códigos de termo, como antes (a marca é que guarda a venda).
  assert.equal(lida()[h.norm("Serviço adicionais resposta")], "SEM CODIGO DE TERMO");
});

test("in the Leste the finalized O.S. with the 313001 additional service is a VCG sale; in the Lagos nothing changes", () => {
  const row = lida();
  h.activateRegion("leste");
  assert.equal(h.isVcgSale(row), true);
  // A mesma O.S. continua sendo implantação (a venda e a implantação foram feitas na mesma visita) e não é Comercial.
  assert.equal(h.isImplantation(row), true);
  assert.equal(h.isCommercialSale(row), false);
  // Só a O.S. finalizada, como a venda 313001 própria; a "Encerrada com Ocorrência" não conta.
  assert.equal(h.isVcgSale(lida({ "Status da Atividade": "Encerrada com Ocorrência" })), false);
  assert.equal(h.isVcgSale(lida({ "Serviço adicionais resposta": "", "Body Adicional Executado": "" })), false);
  // A O.S. 313001 própria segue venda VCG, de qualquer equipe (03/12/2026).
  const propria = appRow(h, {
    RECURSO: "RIOCMMCM-001",
    "CODIGO DESCRICAO": "313001-VENDAS FACTÍVEL ÁGUA",
    "STATUS DA ATIVIDADE": "Finalizada",
  });
  assert.equal(h.isVcgSale(propria), true);
  // Na Lagos o desdobro não muda nada (a venda VCG de lá segue a O.S. 313001 das equipes VCG e o Forms).
  h.activateRegion("lagos");
  assert.equal(h.isVcgSale(row), false);
  assert.equal(h.isVcgSale(lida({ Recurso: "RIOVCGEXTIN-001" })), false);
});

test("the reading version went up and the docs record the rule", async () => {
  assert.match(dashboard, /const PARSER_VERSION = 28;/);
  assert.match(await read("app/page.tsx"), /const APP_BUILD = "2026-12-07-leste-venda-por-desdobro";/);
  assert.match(await read("CLAUDE.md"), /houve venda de ligação nova na Leste após desdobro/);
});
