import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// O Serviço Avulso agrupa a cobrança pela referência de leitura, não pela
// data da implantação. Um mês de faturamento mistura, então, implantações
// feitas nele com implantações de meses anteriores cuja cobrança só saiu
// agora — e sem essa separação "faturadas" parece não bater com
// "implantadas". Foi o que gerou a dúvida do VCG, cuja cobrança costuma sair
// em referência posterior à da implantação.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);
const lines = source.split("\n");

function declaration(name, { indent = "" } = {}) {
  const start = lines.findIndex(
    (line) =>
      line.startsWith(`${indent}function ${name}(`) ||
      line.startsWith(`${indent}const ${name} = `),
  );
  assert.ok(start >= 0, `declaração de ${name} não encontrada`);
  let depth = 0;
  for (let index = start; index < lines.length; index += 1) {
    for (const character of lines[index]) {
      if ("{([".includes(character)) depth += 1;
      if ("})]".includes(character)) depth -= 1;
    }
    if (index > start && depth <= 0)
      return lines.slice(start, index + 1).join("\n");
  }
  throw new Error(`fim da declaração de ${name} não encontrado`);
}

const context = vm.createContext({ console, Map, Set, Number, String, Date });
vm.runInContext(
  ts.transpileModule(declaration("closedImplantationStatus"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
    },
  }).outputText + "\nglobalThis.__status = closedImplantationStatus;",
  context,
);
const closedImplantationStatus = context.__status;

test("takes a closed month's case out of the backlog once it is billed later", () => {
  // Agosto fechou com a matrícula em Backlog; a cobrança saiu na referência
  // de setembro. O mês de agosto tem de passar a contá-la como faturada.
  assert.equal(closedImplantationStatus("Backlog", "Faturada"), "Faturada");
  assert.equal(
    closedImplantationStatus("Clientes sem cadastro", "Faturada"),
    "Faturada",
  );
  assert.equal(
    closedImplantationStatus("Não faturada — Social", "Faturada"),
    "Faturada",
  );
});

test("never sends a case already billed back to the backlog", () => {
  assert.equal(closedImplantationStatus("Faturada", "Backlog"), "Faturada");
  assert.equal(closedImplantationStatus("Faturada", undefined), "Faturada");
  assert.equal(
    closedImplantationStatus("Faturada", "Clientes sem cadastro"),
    "Faturada",
  );
});

test("lets a closed backlog case move sideways, but never grows the backlog", () => {
  assert.equal(
    closedImplantationStatus("Backlog", "Não faturada — Social"),
    "Não faturada — Social",
  );
  // Um caso fechado fora do Backlog não volta para ele.
  assert.equal(
    closedImplantationStatus("Não faturada — Social", "Backlog"),
    "Não faturada — Social",
  );
  assert.equal(closedImplantationStatus("Backlog", undefined), "Backlog");
});

test("groups the period's billing by the month each matrícula was implanted", () => {
  const block = source.slice(
    source.indexOf("const billingCohortRows = ("),
    source.indexOf("// A coorte de um mês encerrado fica fixa."),
  );

  // A chave do agrupamento é a implantação, não a referência da cobrança.
  assert.match(block, /latestImplantationBeforeBilling\(\s*item\.connection/);
  assert.match(block, /key = monthKey\(implantationDate\) \|\| ""/);
  // Só lançamento com valor entra na coorte.
  assert.match(block, /\.filter\(\(item\) => item\.value > 0\)/);
  // Frente vem da implantação (equipe que executou), não da linha de cobrança.
  assert.match(block, /implantationFrontsByConnection\.get\(item\.connection\)/);
  assert.match(block, /\.some\(\(name\) => name\.includes\("VCG"\)\)/);
  // Matrícula repetida no mesmo mês conta uma vez; o valor soma.
  assert.match(block, /current\.connections\.add\(item\.connection\)/);
  assert.match(block, /current\.value \+= item\.value/);
});

test("surfaces the cohort on screen and in the workbook", () => {
  assert.match(source, /title="Faturamento do período por mês de implantação"/);
  assert.match(source, /model\.billingByImplantationMonth\.map/);
  assert.match(source, /Implantação não localizada/);
  assert.match(source, /"Faturamento_Por_Mes_Implantacao"/);
  assert.match(source, /"Do período selecionado": item\.month === month/);
});
