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

test("brings a closed case into Social when the current data says Social, without growing the backlog", () => {
  // set/26: 7 matrículas da VCG ficaram guardadas como "Clientes sem cadastro"
  // e o Consulta Cliente depois as mostrou como Social. A coorte as contava
  // como sem cadastro e escondia o Social real.
  assert.equal(
    closedImplantationStatus("Clientes sem cadastro", "Não faturada — Social"),
    "Não faturada — Social",
  );
  assert.equal(
    closedImplantationStatus("Com serviço adicional", "Não faturada — Social"),
    "Não faturada — Social",
  );
  // Faturada continua vencendo, e o Social guardado não volta atrás.
  assert.equal(closedImplantationStatus("Clientes sem cadastro", "Faturada"), "Faturada");
  assert.equal(
    closedImplantationStatus("Não faturada — Social", "Clientes sem cadastro"),
    "Não faturada — Social",
  );
  // Nenhuma outra situação guardada vira Backlog: o Backlog só diminui.
  for (const guardada of ["Clientes sem cadastro", "Com serviço adicional", "Não faturada — Social"])
    assert.notEqual(closedImplantationStatus(guardada, "Backlog"), "Backlog");
  assert.equal(closedImplantationStatus("Clientes sem cadastro", undefined), "Clientes sem cadastro");
});

test("groups the period's billing by the month each matrícula was implanted", () => {
  const block = source.slice(
    source.indexOf("const billingCohortRows = ("),
    source.indexOf("// A coorte de um mês encerrado fica fixa."),
  );

  // A chave do agrupamento é a implantação, não a referência da cobrança.
  assert.match(block, /latestImplantationBeforeBilling\(\s*item\.connection/);
  assert.match(block, /implantationMonth = monthKey\(implantationDate\) \|\| ""/);
  assert.match(block, /groups\.get\(item\.implantationMonth\)/);
  // Só lançamento com valor entra na coorte.
  assert.match(block, /\.filter\(\(item\) => item\.value > 0\)/);
  // Frente vem da implantação (equipe que executou), não da linha de cobrança.
  assert.match(block, /implantationFrontsByConnection\.get\(item\.connection\)/);
  assert.match(block, /\.some\(\(name\) => name\.includes\("VCG"\)\)/);
  // "De outro mês" compara a implantação com a referência daquela cobrança,
  // e não com o filtro de mês da tela — assim vale também em "todos os meses".
  assert.match(block, /fromOtherMonth: implantationMonth !== item\.period/);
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

test("credits an unmatched installment to VCG, and a full charge to nobody", () => {
  const block = source.slice(
    source.indexOf("const isServiceAvulsoInstallment = isInstallmentValue;"),
    source.indexOf("const billingByImplantationMonth = ["),
  );

  // Pedido do usuário (14/10/2026): "Se o valor da implantação for menor que R$ 600, entra como
  // Parcela". O limite é um só (lib/billing-kind.ts), e não mais a metade da mediana das cobranças
  // carregadas.
  assert.ok(block.length > 0, "o bloco foi encontrado");
  assert.doesNotMatch(source, /serviceAvulsoFullCharge/);
  assert.doesNotMatch(source, /serviceAvulsoChargeValues/);
  assert.doesNotMatch(block, /\.filter\(isWaterImplantationCharge\)/);

  // Sem implantação localizada: parcela vira VCG, cobrança cheia fica sem
  // frente — nada a distingue de uma implantação de Serviços não importada.
  assert.match(
    block,
    /executedFront \?\?\s*\(isServiceAvulsoInstallment\(item\.value\) \? \("VCG" as const\) : null\)/,
  );
  // A frente de quem executou sempre tem prioridade sobre a regra da parcela.
  assert.match(block, /executedFront = !fronts\?\.size/);
});

test("reports what each front billed from other months", () => {
  const block = source.slice(
    source.indexOf("const otherMonthsFrontMetrics = ("),
    source.indexOf("// A coorte de um mês encerrado fica fixa."),
  );

  assert.match(block, /item\.fromOtherMonth && item\.front === target/);
  assert.match(block, /connections: new Set\(/);
  // A classificação (Implantação × Parcela) vem de lib/billing-kind.ts, por matrícula.
  assert.match(block, /kinds: classifyBilling\(rows\),/);
  assert.doesNotMatch(block, /installments: new Set\(/);
  assert.match(block, /value: rows\.reduce/);
  assert.match(source, /const billingFromOtherMonthsServices = otherMonthsFrontMetrics\("Serviços"\)/);
  assert.match(source, /const billingFromOtherMonthsVcg = otherMonthsFrontMetrics\("VCG"\)/);

  // A árvore do faturamento de cada frente mostra "Meses anteriores" com esses números, sem
  // substituir o card "Faturadas", que segue sendo a coorte do próprio mês.
  assert.match(source, /otherMonths: billingFromOtherMonthsServices,/);
  assert.match(source, /otherMonths: billingFromOtherMonthsVcg,/);
  assert.match(source, /label="Faturadas"\s+value=\{brNumber\(model\.realizedBilled\)\}/);
});

test("says in the tree which billing belongs to the selected period", async () => {
  // Os dois valores ficam um embaixo do outro; sem rótulo explícito não dá para saber qual é a
  // coorte do mês e qual é a anterior. A árvore do faturamento diz "Neste mês" e "Meses anteriores".
  const tree = await readFile(new URL("../lib/billing-tree.ts", import.meta.url), "utf8");
  assert.match(tree, /input\.allMonths \? "No mês da própria cobrança" : "Neste mês"/);
  assert.match(tree, /"Meses anteriores"/);
  // Em "todos os meses" não existe um mês único de referência: a comparação passa a ser contra a
  // referência de cada cobrança.
  assert.match(tree, /"Em mês anterior ao da cobrança"/);
  // A tela usa a árvore, uma por frente, e os rótulos antigos de linha saíram.
  assert.match(source, /<BillingTreeView tree=\{model\.billingTree\} \/>/);
  assert.doesNotMatch(source, /billedThisPeriodLabel|billedOtherPeriodLabel|billedTotalPeriodLabel/);
});

test("counts an installment as billed, but never as a full charge", () => {
  const block = source.slice(
    source.indexOf("realizedBillingMetrics = (records"),
    source.indexOf("realizedBillingTotal = realizedBillingMetrics"),
  );

  // Continua faturada: a implantação ESTÁ sendo cobrada, em 48x. Mandá-la de
  // volta ao Backlog faria o VCG inteiro parecer não faturado outra vez —
  // exatamente a confusão que esta rodada resolveu.
  // As Faturadas são as que faturaram e não são Social (a Social conta só como Social).
  assert.match(block, /\.\.\.countImplantationSituations\(records\)/);
  assert.match(source, /billed: count\(\(record\) => record\.status === "Faturada" && !record\.social\)/);
  assert.doesNotMatch(block, /backlog[\s\S]{0,200}isServiceAvulsoInstallment/);

  // Mas sai destacada, para R$ 30,66 não se confundir com R$ 1.272,96 no
  // mesmo total da frente.
  assert.match(
    block,
    /billedByInstallment: records\.filter\([\s\S]*?isServiceAvulsoInstallment\(record\.value\)/,
  );
  assert.match(
    block,
    /installmentValue: records\.reduce\([\s\S]*?isServiceAvulsoInstallment\(record\.value\)/,
  );

  // E aparece no Excel (a árvore do faturamento da tela só traz o total, neste mês e meses
  // anteriores, com o valor: pedido do usuário, 09/10/2026).
  assert.match(source, /"Cobrança parcelada":/);
});

test("the Parcela × Implantação split of the other-months block counts every matrícula by value, found or not", async () => {
  // Out/26 (print do usuário, 09/10/2026): VCG "15 · R$ 1.289,55 · 4 parcela(s)". Média de R$ 28,66 por
  // matrícula, perto de 1/48 de uma ligação cheia; as 4 eram só as sem implantação localizada, as outras 11
  // tinham a implantação achada (outro mês) e não eram marcadas. Pedido: "Pode mudar a etiqueta para contar todas".
  // Em 14/10/2026 a etiqueta virou a classificação do usuário: menor que R$ 600 é Parcela, de R$ 600
  // para cima é Implantação (lib/billing-kind.ts), e as duas classes somam as matrículas da parte.
  const cohort = source.slice(
    source.indexOf("const billingCohortEntries = billingCohortRows.map((item) => {"),
    source.indexOf("const billingByImplantationMonth = ["),
  );
  const metrics = source.slice(
    source.indexOf("const otherMonthsFrontMetrics = ("),
    source.indexOf("const billingFromOtherMonthsServices ="),
  );
  assert.ok(cohort.includes("installment:") && metrics.includes("kinds:"), "trechos não encontrados");
  const kindSource = await readFile(new URL("../lib/billing-kind.ts", import.meta.url), "utf8");
  const kindContext = vm.createContext({ exports: {} });
  vm.runInContext(
    ts.transpileModule(kindSource, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    kindContext,
  );
  const { billingKindOf, classifyBilling, isInstallmentValue } = kindContext.exports;
  const fullCharge = 1356;
  const fronts = new Map([
    ["VCG-ACHADA-1", new Set(["VCG"])],
    ["VCG-ACHADA-2", new Set(["VCG"])],
    ["VCG-ACHADA-CHEIA", new Set(["VCG"])],
    ["SERV-ACHADA-PEQUENA", new Set(["Serviços"])],
  ]);
  const context = vm.createContext({ Set, Map });
  context.billingCohortRows = [
    // Parcelas com a implantação localizada (VCG, de outro mês): contam.
    { connection: "VCG-ACHADA-1", value: 28.25, period: "2026-10" },
    { connection: "VCG-ACHADA-2", value: 28.25, period: "2026-10" },
    // Parcela sem implantação nos arquivos: conta (já contava).
    { connection: "VCG-SEM-IMPLANTACAO", value: 28.25, period: "2026-10" },
    // Cobrança cheia da VCG de outro mês: é Implantação.
    { connection: "VCG-ACHADA-CHEIA", value: fullCharge, period: "2026-10" },
    // Serviços com valor pequeno: pelo valor, também é Parcela.
    { connection: "SERV-ACHADA-PEQUENA", value: 28.25, period: "2026-10" },
    // A mesma matrícula com duas cobranças pequenas conta uma vez, como o número grande.
    { connection: "VCG-ACHADA-1", value: 28.25, period: "2026-10" },
  ];
  context.latestImplantationBeforeBilling = (connection) =>
    connection === "VCG-SEM-IMPLANTACAO" ? null : new Date(2026, 8, 15);
  context.monthKey = (date) => (date ? "2026-09" : "");
  context.implantationFrontsByConnection = fronts;
  context.isServiceAvulsoInstallment = isInstallmentValue;
  context.billingKindOf = billingKindOf;
  context.classifyBilling = classifyBilling;
  vm.runInContext(
    ts.transpileModule(
      `${cohort}\n${metrics}\nglobalThis.__out = { vcg: otherMonthsFrontMetrics("VCG"), services: otherMonthsFrontMetrics("Serviços") };`,
      { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
    ).outputText,
    context,
  );
  const { vcg, services } = context.__out;
  // 4 matrículas da VCG de outros meses (a de valor cheio entra no número).
  assert.equal(vcg.connections, 4);
  // 3 são Parcela: as duas com implantação localizada e a sem implantação. 1 é Implantação.
  assert.equal(vcg.kinds.installment.connections, 3);
  assert.equal(vcg.kinds.implantation.connections, 1);
  assert.equal(vcg.kinds.installment.connections + vcg.kinds.implantation.connections, vcg.connections);
  assert.equal(Math.round(vcg.kinds.implantation.value * 100) / 100, fullCharge);
  // Serviços segue com a mesma classificação, pelo valor.
  assert.equal(services.connections, 1);
  assert.equal(services.kinds.installment.connections, 1);
  assert.equal(services.kinds.implantation.connections, 0);
  // O valor total e a atribuição de frente não mudaram, e as duas classes somam o valor.
  assert.equal(Math.round(vcg.value * 100) / 100, 28.25 * 4 + fullCharge);
  assert.equal(
    Math.round((vcg.kinds.implantation.value + vcg.kinds.installment.value) * 100),
    Math.round(vcg.value * 100),
  );
  assert.doesNotMatch(cohort, /installment: !executedFront/);
});
