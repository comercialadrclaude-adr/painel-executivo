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
    source.indexOf("const serviceAvulsoChargeValues ="),
    source.indexOf("const billingByImplantationMonth = ["),
  );

  // O valor cheio sai da mediana das próprias cobranças carregadas: ele muda
  // por diâmetro e pavimento, então nada pode ficar fixo no código.
  assert.match(block, /\.filter\(isWaterImplantationCharge\)/);
  assert.match(
    block,
    /serviceAvulsoChargeValues\[\s*Math\.floor\(serviceAvulsoChargeValues\.length \/ 2\)/,
  );
  assert.match(
    block,
    /serviceAvulsoFullCharge > 0 && value < serviceAvulsoFullCharge \/ 2/,
  );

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
  assert.match(block, /installments: rows\.filter\(\(item\) => item\.installment\)/);
  assert.match(block, /value: rows\.reduce/);
  assert.match(source, /const billingFromOtherMonthsServices = otherMonthsFrontMetrics\("Serviços"\)/);
  assert.match(source, /const billingFromOtherMonthsVcg = otherMonthsFrontMetrics\("VCG"\)/);

  // A linha aparece nos dois blocos do painel de situação, sem substituir o
  // contador "Faturadas", que segue sendo a coorte do próprio mês.
  assert.match(source, /model\.billingFromOtherMonthsServices\.connections/);
  assert.match(source, /model\.billingFromOtherMonthsVcg\.connections/);
  assert.match(source, /brNumber\(model\.realizedBillingVcg\.billed\)/);
});

test("says in the legend which billing belongs to the selected period", () => {
  // Os dois valores ficam um embaixo do outro no mesmo bloco; sem rótulo
  // explícito não dá para saber qual é a coorte do mês e qual é a anterior.
  assert.match(
    source,
    /billedThisPeriodLabel =[\s\S]*?`Faturado · implantações de \$\{periodLabel\}`/,
  );
  assert.match(
    source,
    /billedOtherPeriodLabel =[\s\S]*?"Faturado · implantações de outros meses"/,
  );
  // Em "todos os meses" não existe um mês único de referência: a comparação
  // passa a ser contra a referência de cada cobrança.
  assert.match(source, /"Faturado · implantação no mês da própria cobrança"/);
  assert.match(
    source,
    /"Faturado · implantação em mês anterior ao da cobrança"/,
  );

  // Cada rótulo é usado uma vez por frente.
  assert.equal(source.match(/\{billedThisPeriodLabel\}/g)?.length, 2);
  assert.equal(source.match(/\{billedOtherPeriodLabel\}/g)?.length, 2);
  assert.doesNotMatch(source, /^\s*Valor$/m);

  // E a nota do painel diz que os quatro contadores são só a coorte do mês.
  assert.match(
    source,
    /<strong>Faturadas<\/strong> e o valor logo abaixo contam/,
  );
  assert.match(source, /não\s*\n?\s*entra nesses quatro contadores/);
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

  // E aparece nos dois blocos de frente e no Excel.
  assert.equal(source.match(/\.billedByInstallment\s*\n?\s*\?/g)?.length, 2);
  assert.equal(source.match(/em parcelas de 48x/g)?.length, 2);
  assert.match(source, /"Cobrança parcelada":/);
});
