import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// As duas contagens de venda não cobrem todas as linhas de equipe VCG. Uma
// venda de equipe VCG que não seja 113001 (não vira comercial) e que não seja
// VENIN + 313001 (não vira faturável) fica fora de qualquer conta — na base de
// 2026 são 18 linhas: 14 do RIOVCGEXTIN em 313001 e 4 do RIOVCGPOPIN em
// 213001.
//
// Isso foi revisto e mantido de propósito. Este teste existe porque uma
// decisão dessas, sem trava, some: basta alguém ampliar um dos dois filtros
// por engano para as 18 entrarem numa conta sem ninguém perceber — e aí o
// Total de vendas muda sem explicação. O README documenta o vão; aqui ele
// fica preso ao comportamento.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);
const lines = source.split("\n");

function declaration(name) {
  const start = lines.findIndex(
    (line) =>
      line.startsWith(`function ${name}(`) ||
      line.startsWith(`const ${name} = `),
  );
  assert.ok(start >= 0, `declaração de ${name} não encontrada`);
  let depth = 0;
  for (let index = start; index < lines.length; index += 1) {
    for (const character of lines[index]) {
      if ("{([".includes(character)) depth += 1;
      if ("})]".includes(character)) depth -= 1;
    }
    if (depth <= 0) return lines.slice(start, index + 1).join("\n");
  }
  throw new Error(`fim da declaração de ${name} não encontrado`);
}

const extracted = [
  "norm",
  "val",
  "text",
  "VCG_TEAMS",
  "activityStatus",
  "activityCode",
  "activityTeam",
  "activityType",
  "isCommercialSale",
  "SALE_ADDITIONAL_FLAG",
  "hasAdditionalSale",
  "isVcgSale",
]
  .map(declaration)
  .join("\n");

// A região na tela (lib/regions.ts): a Lagos, salvo nos testes da Leste.
const context = vm.createContext({ Map, Set, String, Number, ACTIVE_REGION: "lagos" });
vm.runInContext(
  ts.transpileModule(extracted, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText,
  context,
);
const comercial = vm.runInContext("isCommercialSale", context);
const faturavel = vm.runInContext("isVcgSale", context);

// As chaves são as formas normalizadas, que é como val() lê a linha.
const linha = (recurso, codigo, tipo = "Venda Potenciais/Factíveis") => ({
  RECURSO: recurso,
  "CODIGO DESCRICAO": codigo,
  "TIPO DE ATIVIDADE": tipo,
  "STATUS DA ATIVIDADE": "Finalizada",
});

test("counts a VCG team's 113001 as a commercial sale, whichever VCG team", () => {
  // É por aqui que as vendas do RIOVCGPOPIN em S. Fco. do Itabapoana entram.
  // O README dizia "exceto 113001 em RIOVCGVENIN" e estava errado: o código
  // aceita 113001 de qualquer equipe VCG.
  for (const equipe of [
    "RIOVCGPOPIN-007",
    "RIOVCGEXTIN-002",
    "RIOVCGVENIN-001",
  ]) {
    const row = linha(equipe, "113001-VENDAS FACTÍVEL ÁGUA");
    assert.equal(comercial(row), true, `${equipe} deveria contar no comercial`);
    assert.equal(faturavel(row), false, `${equipe} não é faturável em 113001`);
  }
});

test("counts only VENIN + 313001 as a faturável sale", () => {
  const venin = linha("RIOVCGVENIN-002", "313001-VENDAS FACTÍVEL ÁGUA");
  assert.equal(faturavel(venin), true);
  assert.equal(comercial(venin), false);

  // A régua é a equipe de vendas do VCG, não a sigla VCG.
  for (const equipe of ["RIOVCGEXTIN-002", "RIOVCGPOPIN-007"]) {
    const row = linha(equipe, "313001-VENDAS FACTÍVEL ÁGUA");
    assert.equal(faturavel(row), false, `${equipe} não entra no faturável`);
  }
  // E uma equipe comercial em 313001 também não entra.
  assert.equal(
    faturavel(linha("RIOVENIN-003", "313001-VENDAS FACTÍVEL ÁGUA")),
    false,
  );
});

test("leaves the 18 in-between sales out of both counts, on purpose", () => {
  // Decisão revista e mantida: estas linhas existem, são Finalizadas, são de
  // equipe VCG, e não entram em conta nenhuma. Se este teste começar a falhar
  // porque uma delas passou a contar, a mudança precisa ser deliberada — e o
  // README precisa mudar junto.
  const foraDaConta = [
    ["RIOVCGEXTIN-001", "313001-VENDAS FACTÍVEL ÁGUA"],
    ["RIOVCGEXTIN-002", "313001-VENDAS FACTÍVEL ÁGUA"],
    ["RIOVCGEXTIN-010", "313001-VENDAS FACTÍVEL ÁGUA"],
    ["RIOVCGPOPIN-004", "213001-VENDAS FACTÍVEL ÁGUA"],
    ["RIOVCGPOPIN-007", "213001-VENDAS FACTÍVEL ÁGUA"],
  ];
  for (const [equipe, codigo] of foraDaConta) {
    const row = linha(equipe, codigo);
    assert.equal(
      comercial(row),
      false,
      `${equipe} ${codigo} passou a contar no comercial`,
    );
    assert.equal(
      faturavel(row),
      false,
      `${equipe} ${codigo} passou a contar no faturável`,
    );
  }
});

test("keeps the excluded service codes excluded", () => {
  for (const codigo of ["114003-OUTRO", "118048-OUTRO"]) {
    assert.equal(comercial(linha("RIOVENIN-004", codigo)), false, codigo);
  }
});

test("requires Finalizada on both counts", () => {
  const pendente = {
    ...linha("RIOVCGVENIN-001", "313001-VENDAS FACTÍVEL ÁGUA"),
    "STATUS DA ATIVIDADE": "Programada",
  };
  assert.equal(faturavel(pendente), false);
  const pendenteComercial = {
    ...linha("RIOVENIN-004", "113001-VENDAS FACTÍVEL ÁGUA"),
    "STATUS DA ATIVIDADE": "Programada",
  };
  assert.equal(comercial(pendenteComercial), false);
});

test("the README spells out the gap instead of leaving it a surprise", async () => {
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
  assert.match(readme, /RIOVCGVENIN-001 a 004/);
  assert.match(readme, /O vão entre as duas contagens/);
  assert.match(readme, /vendas-fora-da-conta\.test\.mjs/);
});

// Interior Leste (decisões do usuário, 03/12/2026: "Conta como venda VCG" e "Sim, toda 313001 conta como venda VCG"): na
// Leste, a 313001 finalizada de QUALQUER equipe é venda VCG (Base Faturável), não Comercial. Na Lagos nada muda.
test("in the Leste every finalized 313001 is a VCG sale, whatever the team; the Lagos keeps its rule", () => {
  context.ACTIVE_REGION = "leste";
  try {
    for (const equipe of ["RIOVCGVENLT-017", "RIOTRVLT-011", "RIOVCGEXTLT-038", "RIOCMMCM-002", "RIOSETLT-027", "RIOCOMLT-004"]) {
      const row = linha(equipe, "313001-VENDAS FACTÍVEL ÁGUA");
      assert.equal(faturavel(row), true, `${equipe} 313001 é venda VCG`);
      assert.equal(comercial(row), false, `${equipe} 313001 não é Comercial`);
      // Só a finalizada.
      assert.equal(faturavel({ ...row, "STATUS DA ATIVIDADE": "Encerrada com Ocorrência" }), false);
    }
    // O 113001 e o 213001 seguem Comercial, de qualquer equipe.
    for (const [equipe, codigo] of [["RIOVCGVENLT-017", "113001"], ["RIOTRVLT-011", "113001"], ["RIOCMMCM-002", "213001"], ["RIOSETLT-027", "113001"]]) {
      const row = linha(equipe, `${codigo}-VENDAS FACTÍVEL ÁGUA`);
      assert.equal(comercial(row), true, `${equipe} ${codigo} é Comercial`);
      assert.equal(faturavel(row), false);
    }
  } finally {
    context.ACTIVE_REGION = "lagos";
  }
  // A Lagos não muda: só a 313001 das equipes VCG de venda é VCG; a de outra equipe VCG fica fora das duas contas.
  const venin = linha("RIOVCGVENIN-002", "313001-VENDAS FACTÍVEL ÁGUA");
  assert.equal(faturavel(venin), true);
  assert.equal(comercial(venin), false);
  const extin = linha("RIOVCGEXTIN-002", "313001-VENDAS FACTÍVEL ÁGUA");
  assert.equal(faturavel(extin), false);
  assert.equal(comercial(extin), false);
  assert.equal(faturavel(linha("RIOVENIN-003", "313001-VENDAS FACTÍVEL ÁGUA")), false);
});
