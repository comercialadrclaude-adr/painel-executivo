import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// A frente de serviço de cada equipe vem da MESMA tabela do projeto Pós-Corte:
// a Nomenclatura é o prefixo do Recurso, o prefixo mais longo vence e a caixa
// não importa. A equipe sem prefixo cadastrado fica em "Não mapeada" — o
// painel não inventa frente — e as linhas sempre somam os termos recebidos.

const source = await readFile(new URL("../lib/service-fronts.ts", import.meta.url), "utf8");
const context = vm.createContext({ exports: {} });
vm.runInContext(
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  context,
);
const { serviceFrontForTeam, groupTermsByServiceFront, termFrontForTeam, NOT_MAPPED_FRONT } =
  context.exports;
const plain = (value) => JSON.parse(JSON.stringify(value));

test("maps each team prefix to the front of the Pós-Corte project", () => {
  // As frentes do gráfico "Realizado por frente" do Power BI.
  assert.equal(serviceFrontForTeam("RIOFSCIN-001"), "Fiscalização");
  assert.equal(serviceFrontForTeam("RIOCSSIN-003"), "Fiscalização");
  assert.equal(serviceFrontForTeam("RIOCERIN-002"), "Corte - Religa");
  assert.equal(serviceFrontForTeam("RIOCERLG-001"), "Corte - Religa");
  assert.equal(serviceFrontForTeam("RIOPCRIN-004"), "Pós Corte");
  assert.equal(serviceFrontForTeam("RIOPCRNT-001"), "Recuperação de Cortados");
  assert.equal(serviceFrontForTeam("RIOCOMIN-001"), "Serviços - Comerciais");
  assert.equal(serviceFrontForTeam("RIOCOBIN-001"), "Cobrança");
  assert.equal(serviceFrontForTeam("RIOVCGEXTIN-002"), "VCG Rio Bonito");
  assert.equal(serviceFrontForTeam("RIOVCGVARTIN-001"), "VCG Rio Bonito");
  assert.equal(serviceFrontForTeam("RIOVENIN-001"), "Venda");
});

test("ignores case and spaces, and the longest matching prefix wins", () => {
  assert.equal(serviceFrontForTeam("  riofscin-001 "), "Fiscalização");
  // RIOCERB1 (B1) não cai em RIOCERIN/RIOCERLG: são frentes diferentes.
  assert.equal(serviceFrontForTeam("RIOCERB1-001"), "Corte - Religa B1");
  assert.equal(serviceFrontForTeam("RIOFSCB1-001"), "Fiscalização B1");
  // Entre RIOLTRLIN e RIOLTRLLIN, cada nome casa com o seu.
  assert.equal(serviceFrontForTeam("RIOLTRLLIN-001"), "Leitura");
  // RIOPCRNT (Recuperação) não é engolido pelo prefixo curto do Pós Corte.
  assert.equal(serviceFrontForTeam("RIOPCRNT-009"), "Recuperação de Cortados");
});

test("keeps the teams without a registered prefix as 'Não mapeada'", () => {
  // Os dois recursos que a planilha de amostra do Pós-Corte também não mapeia.
  assert.equal(serviceFrontForTeam("RIOGCLNT-001"), NOT_MAPPED_FRONT);
  assert.equal(serviceFrontForTeam("RIOCOBB1-001"), NOT_MAPPED_FRONT);
  assert.equal(serviceFrontForTeam(""), NOT_MAPPED_FRONT);
  assert.equal(serviceFrontForTeam(undefined), NOT_MAPPED_FRONT);
  assert.equal(NOT_MAPPED_FRONT, "Não mapeada");
});

test("groups one team per term, sorted by quantity, and the rows add up to the terms", () => {
  const equipes = [
    ...Array(5).fill("RIOFSCIN-001"),
    ...Array(2).fill("RIOFSCLG-001"),
    ...Array(3).fill("RIOCERIN-002"),
    "RIOPCRIN-001",
    "RIOVCGEXTIN-001",
    ...Array(2).fill("RIOGCLNT-001"),
    "RIOCOBB1-001",
    "",
  ];
  const { fronts, unmappedTeams } = groupTermsByServiceFront(equipes);
  assert.deepEqual(plain(fronts), [
    { name: "Fiscalização", count: 7 },
    { name: "Corte - Religa", count: 3 },
    { name: "Pós Corte", count: 1 },
    { name: "VCG Rio Bonito", count: 1 },
    // "Não mapeada" fica sempre por último, mesmo com mais termos.
    { name: "Não mapeada", count: 4 },
  ]);
  // Nenhum termo some da conta: as linhas somam os termos recebidos.
  assert.equal(
    fronts.reduce((soma, item) => soma + item.count, 0),
    equipes.length,
  );
  // As equipes sem frente vêm listadas, uma vez cada, em ordem.
  assert.deepEqual(plain(unmappedTeams), ["RIOCOBB1-001", "RIOGCLNT-001", "sem equipe"]);
});

test("does not invent a front when there are no terms", () => {
  assert.deepEqual(plain(groupTermsByServiceFront([])), { fronts: [], unmappedTeams: [] });
});

test("keeps the same 52 prefixes as the Pós-Corte table", () => {
  const prefixos = [...source.matchAll(/\["(RIO[A-Z0-9]+)", "([^"]+)"\]/g)];
  assert.equal(prefixos.length, 52);
  // Nenhum prefixo repetido: duas frentes para o mesmo prefixo seriam ambíguas.
  assert.equal(new Set(prefixos.map((item) => item[1])).size, 52);
  const frentes = new Set(prefixos.map((item) => item[2]));
  for (const frente of [
    "Fiscalização",
    "Corte - Religa",
    "Pós Corte",
    "VCG Rio Bonito",
    "Recuperação de Cortados",
    "Serviços - Comerciais",
    "Cobrança",
  ])
    assert.ok(frentes.has(frente), `${frente} precisa existir`);
});

test("the term front (Serviços or VCG) comes from the team nomenclature, never from a service code", () => {
  // Só as equipes da frente "VCG Rio Bonito" são VCG; as demais, Serviços.
  assert.equal(termFrontForTeam("RIOVCGEXTIN-001"), "VCG");
  assert.equal(termFrontForTeam("RIOVCGVARTIN-002"), "VCG");
  assert.equal(termFrontForTeam(" riovcgextin-003 "), "VCG");
  // Uma equipe de Fiscalização que aplicou o serviço de VCG (310013) continua
  // sendo da Fiscalização: a frente é a da equipe.
  assert.equal(termFrontForTeam("RIOFSCIN-001"), "Serviços");
  assert.equal(termFrontForTeam("RIOCERIN-002"), "Serviços");
  // Sem prefixo cadastrado, ou sem equipe: Serviços (e "Não mapeada" na tabela).
  assert.equal(termFrontForTeam("RIOGCLNT-001"), "Serviços");
  assert.equal(termFrontForTeam(""), "Serviços");
  assert.equal(termFrontForTeam(undefined), "Serviços");
});

test("the VCG card and the VCG Rio Bonito row of the table are always the same number", () => {
  const equipes = [
    ...Array(3).fill("RIOFSCIN-001"),
    ...Array(2).fill("RIOVCGEXTIN-001"),
    "RIOVCGVARTIN-004",
    ...Array(2).fill("RIOCERIN-002"),
    "RIOGCLNT-001",
    "",
  ];
  const vcgNoCard = equipes.filter((equipe) => termFrontForTeam(equipe) === "VCG").length;
  const linha = groupTermsByServiceFront(equipes).fronts.find((item) => item.name === "VCG Rio Bonito");
  assert.equal(vcgNoCard, 3);
  assert.equal(linha.count, vcgNoCard);
  // E os dois cards somam todos os termos: nenhum fica de fora.
  const servicos = equipes.filter((equipe) => termFrontForTeam(equipe) === "Serviços").length;
  assert.equal(servicos + vcgNoCard, equipes.length);
});
