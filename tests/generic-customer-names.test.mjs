import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// O nome genérico aparece escrito de várias formas na base: com acento e sem,
// com sufixo, no plural. Reconhecer só a forma exata deixaria passar milhares
// de matrículas como se tivessem cliente cadastrado — e é sobre esse campo que
// o painel decide Backlog contra "sem cadastro", e cadastro feito contra
// pendente.
//
// Os textos abaixo são os que aparecem de verdade no Consulta Cliente de Rio
// Bonito, com a contagem de linhas de cada um em set/26.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

const bloco = source.slice(
  source.indexOf("function isValidImplantationCustomerName"),
  source.indexOf("function consolidateImplantationBillingRows"),
);
assert.ok(bloco.includes("LOTE NAO CADASTRADO"), "trecho não encontrado");

const context = vm.createContext({
  norm: (value) =>
    String(value ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9]+/g, " ")
      .trim()
      .toUpperCase(),
  Boolean,
  Set,
});
vm.runInContext(
  ts.transpileModule(bloco, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
    },
  }).outputText + "\nglobalThis.__valid = isValidImplantationCustomerName;",
  context,
);
const ehValido = context.__valid;

test("rejects every spelling of the generic name found in the real base", () => {
  // Contagem de linhas em Rio Bonito, set/26.
  const genericos = [
    ["LOTE NAO CADASTRADO", 9507],
    ["REALIZE SEU CADASTRO COM A AGUAS DO RIO", 1807],
    ["LOTE NAO CADASTRADO HABITADO", 432],
    ["AO CONSUMIDOR", 386],
    ["REALIZE O SEU CADASTRO COM A AGUAS DO RIO", 231],
    ["AO CONSUMIDOR FSC", 22],
    ["REALIZE O SEU CADASTRO", 11],
    ["AO CONSUMIDORES", 4],
    // As mesmas com acento, que é como várias aparecem digitadas.
    ["LOTE NÃO CADASTRADO", null],
    ["LOTE NÃO CADASTRADO HABITADO", null],
    ["Realize seu cadastro com a Águas do Rio", null],
    ["ao consumidor", null],
  ];
  for (const [nome] of genericos)
    assert.equal(ehValido(nome), false, `deveria recusar "${nome}"`);
});

test("accepts the real names, accents and all", () => {
  // Os nomes de verdade das matrículas que o VCG tocou em set/26.
  for (const nome of [
    "TEREZINHA MIRANDA DE AZEVEDO",
    "HÉLIA PECRE RIBEIRO",
    "SANDRA LUCIA FIGUEIREDO DE OLIVEIRA AUGUSTO",
    "NILZETE PASSOS DOS SANTOS SIMÕES",
    "JOSÉ DA SILVA",
  ])
    assert.equal(ehValido(nome), true, `deveria aceitar "${nome}"`);
});

test("rejects the empty and the too short, which say nothing either", () => {
  for (const nome of ["", "   ", "NAO", "N A", "SEM NOME", "SEM DADOS", "ABC"])
    assert.equal(ehValido(nome), false, `deveria recusar "${nome}"`);
});
