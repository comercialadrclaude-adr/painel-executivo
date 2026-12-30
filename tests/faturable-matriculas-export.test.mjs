import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// O card "Matrículas únicas faturáveis" mostra o total e a repartição por
// fonte. As três parcelas são EXCLUSIVAS entre si e somam o total:
//
//   Só Forms + Só Field + Nas duas fontes = total
//
// Nem sempre foi assim. A parcela do Forms contava toda matrícula presente no
// Forms, inclusive as que também estavam no Field — as três juntas passavam do
// total (18 + 11 + 5 = 34 para um total de 29), e o Resumo desta planilha
// dizia 18 no Forms enquanto a aba de detalhe trazia 13 com essa fonte. Mesma
// palavra, dois sentidos, no mesmo arquivo.
//
// Os rótulos do Resumo e da coluna Fonte são os mesmos de propósito: filtrar
// a aba de detalhe por uma fonte tem de devolver exatamente o número do
// Resumo.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

const funcao = source.slice(
  source.indexOf("  async function exportFaturableMatriculasExcel() {"),
  source.indexOf("  // A tabela de faturáveis por mês na forma em que ela é lida"),
);
assert.ok(funcao.includes("Matriculas_Faturaveis"), "trecho não encontrado");

// O que o Excel lê da caixa de troca das matrículas provisórias (lib/provisional-matricula.ts).
const provisionalSource = await readFile(new URL("../lib/provisional-matricula.ts", import.meta.url), "utf8");
const provisional = (() => {
  const ctx = vm.createContext({ exports: {} });
  vm.runInContext(
    ts.transpileModule(provisionalSource, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    ctx,
  );
  return ctx.exports;
})();

const caixinhas = (registros) => ({
  total: registros.length,
  billed: registros.filter((r) => r.box === "billed").length,
  social: registros.filter((r) => r.box === "social").length,
  ownerChange: registros.filter((r) => r.box === "ownerChange").length,
  backlog: registros.filter((r) => r.box === "backlog").length,
});

// As três etapas do Backlog, contadas dos próprios registros (o motivo de cada
// matrícula do Backlog já traz a etapa dele).
const etapas = (registros) => ({
  pendingImplantation: registros.filter((r) => r.reason?.stage === "pendingImplantation").length,
  pendingTreatment: registros.filter((r) => r.reason?.stage === "pendingTreatment").length,
  awaitingBilling: registros.filter((r) => r.reason?.stage === "awaitingBilling").length,
});

async function rodar(records, { desdobro = 0, edits = {} } = {}) {
  const mensagens = [];
  let arquivo = null,
    bytes = null;
  const context = vm.createContext({
    // As cidades da região na tela (Lagos: 12); o Excel diz "Todas as 12 cidades".
    INTERIOR_CITY_LABELS: Array(12).fill(""),
    // As funções do painel fixam as cidades da região delas antes de contar (as duas regiões ficam abertas).
    activateRegion: () => {},
    region: "lagos",
    Date,
    Promise,
    matriculaEdits: edits,
    // A margem da Troca de titularidade, que o Excel cita no critério (constante do painel).
    OWNER_CHANGE_MIN_AGE_DAYS: 90,
    originalsByReal: provisional.originalsByReal,
    model: {
      vcgFaturable: records.length,
      vcgFaturableConfirmed: records.filter((r) => r.status === "Faturável").length,
      vcgFaturableSocial: records.filter((r) => r.status === "Social").length,
      // A Troca de titularidade (27/10/2026) é uma caixinha à parte: não fatura e não é Backlog.
      vcgFaturableOwnerChange: records.filter((r) => r.box === "ownerChange").length,
      // O Backlog é o que ainda não faturou e não é Social.
      vcgFaturableBacklog: records.filter((r) => r.box === "backlog").length,
      vcgFaturableProvisional: records.filter((r) => r.status === "Provisória").length,
      vcgFaturableNoLookup:
        records.filter((r) => r.status === "Sem base de consulta").length,
      vcgFaturableBilled: records.filter((r) => r.status === "Faturada").length,
      // Contadas dos próprios registros: a planilha não pode dizer no Resumo
      // um número que a aba de detalhe não sustenta.
      vcgFaturableFormsOnly: records.filter((r) => r.source === "Só Forms").length,
      vcgFaturableFieldOnly: records.filter((r) => r.source === "Só Field").length,
      vcgFaturableOverlap: records.filter((r) => r.source === "Nas duas fontes").length,
      // Cada tipo na sua caixinha, contado dos próprios registros.
      vcgFaturableKindBoxes: {
        sale: caixinhas(records.filter((r) => r.kind === "Venda")),
        cadastral: caixinhas(records.filter((r) => r.kind === "Tratativa cadastral")),
      },
      vcgFaturableBacklogStages: etapas(records),
      // Quantas das faturáveis têm desdobro (já contadas nelas).
      faturablesWithDesdobro: desdobro,
      // Os motivos do Backlog, contados dos próprios registros.
      vcgFaturableBacklogReasons: Object.entries(
        records.reduce((conta, r) => {
          if (r.reason) conta[r.reason.label] = (conta[r.reason.label] ?? 0) + 1;
          return conta;
        }, {}),
      ).map(([label, count]) => ({ key: label, label, count })),
      // A divisão do Social, contada dos próprios registros (a coluna
      // `socialPlace` de cada Social).
      vcgFaturableSocialSplit: {
        implantedAndSocial: records.filter((r) => r.socialPlace === "implantedAndSocial").length,
        implantedNotSocial: records.filter((r) => r.socialPlace === "implantedNotSocial").length,
        outside: records.filter((r) => r.socialPlace === "outside").length,
      },
      // A divisão das Faturadas por onde está a implantação, contada dos próprios
      // registros (a coluna `billedPlace` de cada Faturada).
      vcgFaturableBilledSplit: {
        inPeriodBilled: records.filter((r) => r.billedPlace === "inPeriodBilled").length,
        inPeriodOther: records.filter((r) => r.billedPlace === "inPeriodOther").length,
        before: records.filter((r) => r.billedPlace === "before").length,
        after: records.filter((r) => r.billedPlace === "after").length,
        none: records.filter((r) => r.billedPlace === "none").length,
      },
      exportData: { vcgFaturableRecords: records },
    },
    // As etapas do Backlog, na ordem do card.
    BACKLOG_STAGES: [
      { key: "pendingImplantation", label: "Pendente de Implantação" },
      { key: "pendingTreatment", label: "Pendente de Tratativa" },
      { key: "awaitingBilling", label: "Aguardando faturamento" },
    ],
    // Os rótulos da divisão das Faturadas (vêm de lib/base-implantation-bridge.ts).
    BILLED_PLACE_LABEL: {
      inPeriodBilled: "Implantada no período e Faturada nas Implantações",
      inPeriodOther: "Implantada no período, mas não Faturada nas Implantações",
      before: "Implantada antes do período",
      after: "Implantada depois do período",
      none: "Sem implantação finalizada",
    },
    // Os rótulos da divisão do Social (vêm de lib/faturable-social-split.ts).
    SOCIAL_PLACE_LABEL: {
      implantedAndSocial: "Implantada no período e Social nas Implantações",
      implantedNotSocial: "Implantada no período, mas não Social nas Implantações",
      outside: "Fora das implantações do período",
    },
    month: "2026-09",
    city: "all",
    vcgDay: "all",
    periodLabel: "set/26",
    monthLabel: (key) => `L(${key})`,
    dateLabel: () => "",
    parseDate: () => null,
    setMessage: (m) => { if (m) mensagens.push(m); },
    setExportingExcel: () => {},
  });
  vm.runInContext(
    await readFile(new URL("../public/vendor/xlsx.full.min.js", import.meta.url), "utf8"),
    context,
  );
  context.XLSX.writeFile = (book, name) => {
    arquivo = name;
    bytes = context.XLSX.write(book, { type: "array", bookType: "xlsx" });
  };
  context.window = { XLSX: context.XLSX, setTimeout };
  vm.runInContext(
    ts.transpileModule(funcao, {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  await context.exportFaturableMatriculasExcel();
  return {
    mensagens,
    arquivo,
    book: bytes ? context.XLSX.read(bytes, { type: "array" }) : null,
    linhas: (book, sheet) => context.XLSX.utils.sheet_to_json(book.Sheets[sheet]),
  };
}

const REGISTROS = [
  { key: "2026-09|MAT|101", connection: "101", source: "Só Forms", month: "2026-09",
    status: "Faturada", box: "billed", kind: "Venda", consultaSubCategory: "RESIDENCIAL NORMAL",
    consultaConnectionStatus: "ATIVA", billingReference: "09/2026", billingValue: 1272.96,
    billingSource: "Serviço Avulso", otherCharges: "",
    implantationFinalizedAt: new Date(2026, 8, 2), implantationSituation: "Faturada",
    billedPlace: "inPeriodBilled",
    consultaInstalledAt: new Date(2026, 8, 2), reason: null,
    date: new Date(2026, 8, 3), city: "", team: "EQUIPE A" },
  { key: "2026-09|MAT|102", connection: "102", source: "Só Field", month: "2026-09",
    status: "Social", box: "social", kind: "Tratativa cadastral", consultaSubCategory: "CAD UNICO",
    consultaConnectionStatus: "ATIVA", billingReference: "", billingValue: 0,
    billingSource: "", otherCharges: "", socialPlace: "outside",
    date: new Date(2026, 8, 4), city: "Miracema", team: "RIOVCGVENIN-001" },
  { key: "2026-09|MAT|103", connection: "103", source: "Nas duas fontes", month: "2026-09",
    status: "Provisória", box: "backlog", kind: "Venda", consultaSubCategory: "", consultaConnectionStatus: "",
    billingReference: "", billingValue: 0, billingSource: "",
    otherCharges: "RELIGACAO NO REGISTRO DE DERIVACAO · 09/2026 · R$ 1.268,34",
    implantationFinalizedAt: new Date(2026, 8, 21), implantationSituation: "Clientes sem cadastro",
    consultaInstalledAt: new Date(2026, 8, 21),
    reason: {
      key: "implantedNoRegistration",
      label: "Implantada, cliente sem cadastro",
      stage: "pendingTreatment",
      detail: "Implantação finalizada em 21/09/2026; o cliente ainda está sem cadastro (nome genérico), então falta tratar o cadastro antes de faturar.",
    },
    date: new Date(2026, 8, 5), city: "Cordeiro", team: "RIOVCGVENIN-002" },
];

test("writes every matrícula with the source it came from", async () => {
  const resultado = await rodar(REGISTROS);

  assert.deepEqual(resultado.mensagens, []);
  assert.deepEqual(Array.from(resultado.book.SheetNames), [
    "Resumo",
    "Matriculas_Faturaveis",
  ]);

  const linhas = resultado.linhas(resultado.book, "Matriculas_Faturaveis");
  assert.equal(linhas.length, 3);
  assert.deepEqual(
    Array.from(linhas, (l) => l.Fonte),
    ["Só Forms", "Só Field", "Nas duas fontes"],
  );
  // Matrícula como texto: zero à esquerda não pode ser convertido pelo Excel.
  assert.deepEqual(
    Array.from(linhas, (l) => l.Matrícula),
    ["101", "102", "103"],
  );
  // A chave de união vai junto: é ela que define "sem duplicidades".
  assert.match(linhas[0]["Chave de união"], /^2026-09\|MAT\|101$/);
  assert.match(resultado.arquivo, /^matriculas_faturaveis_2026-09_\d{4}-\d{2}-\d{2}\.xlsx$/);
});

// Pedido do usuário (21/10/2026): "Os arquivos baixados do painel trariam essa edição também". A venda cuja
// matrícula foi trocada na caixa de troca sai com a matrícula real e, ao lado, a 926 que ela tinha.
test("writes the real matrícula and, beside it, the provisional one it was swapped from", async () => {
  const resultado = await rodar(REGISTROS, {
    edits: { "92601000010": { real: "103", updatedAt: "", updatedBy: "ana@empresa.com" } },
  });
  assert.deepEqual(resultado.mensagens, []);
  const linhas = resultado.linhas(resultado.book, "Matriculas_Faturaveis");
  assert.deepEqual(Array.from(linhas, (l) => l.Matrícula), ["101", "102", "103"]);
  assert.deepEqual(
    Array.from(linhas, (l) => l["Matrícula original (provisória)"] ?? ""),
    ["", "", "92601000010"],
  );
  const semTroca = await rodar(REGISTROS);
  assert.deepEqual(
    Array.from(semTroca.linhas(semTroca.book, "Matriculas_Faturaveis"), (l) => l["Matrícula original (provisória)"] ?? ""),
    ["", "", ""],
  );
});

test("records a split that adds up to the total", async () => {
  const resultado = await rodar(REGISTROS);
  const resumo = resultado.linhas(resultado.book, "Resumo");
  const valor = (i) => resumo.find((l) => l.Indicador === i)?.Valor;

  assert.equal(valor("Só no Forms"), 1);
  assert.equal(valor("Só no Field"), 1);
  assert.equal(valor("Nas duas fontes"), 1);
  // A identidade que o card promete: as três parcelas somam o total, nem mais
  // nem menos. É o que faltava quando a parcela do Forms era inclusiva.
  assert.equal(
    valor("Só no Forms") + valor("Só no Field") + valor("Nas duas fontes"),
    valor("Apuradas no Forms + Field"),
  );
  assert.match(valor("Critério"), /conta uma vez/);
  assert.match(valor("Critério"), /mês \+ matrícula/);
  assert.match(valor("Critério"), /exclusivas entre si e somam o total/);
});

test("opens the Social in where it is, in the Resumo and in a column of the detail", async () => {
  const resultado = await rodar(REGISTROS);
  const resumo = resultado.linhas(resultado.book, "Resumo");
  const valor = (i) => resumo.find((l) => l.Indicador === i)?.Valor;
  const linhas = resultado.linhas(resultado.book, "Matriculas_Faturaveis");

  // As três partes somam o Social do Resumo; nenhuma matrícula vai para o Backlog.
  const partes =
    valor("Social — Implantada no período e Social nas Implantações") +
    valor("Social — Implantada no período, mas não Social nas Implantações") +
    valor("Social — Fora das implantações do período");
  assert.equal(partes, valor("Social (Consulta Cliente, O.S. ou Cadastro)"));
  assert.equal(valor("Social — Fora das implantações do período"), 1);
  // Só a caixinha Social tem a coluna preenchida; filtrá-la devolve o número do Resumo.
  assert.deepEqual(
    Array.from(linhas, (l) => l["Social: onde está"] ?? ""),
    ["", "Fora das implantações do período", ""],
  );
  assert.equal(
    linhas.filter((l) => l["Social: onde está"] === "Fora das implantações do período").length,
    valor("Social — Fora das implantações do período"),
  );
});

test("lets the detail sheet be filtered back to each Resumo number", async () => {
  const resultado = await rodar(REGISTROS);
  const resumo = resultado.linhas(resultado.book, "Resumo");
  const valor = (i) => resumo.find((l) => l.Indicador === i)?.Valor;
  const linhas = resultado.linhas(resultado.book, "Matriculas_Faturaveis");

  // Os rótulos das duas abas são os mesmos: quem filtra a coluna Fonte chega
  // exatamente ao número do Resumo. Antes, filtrar "Forms" devolvia menos do
  // que o Resumo dizia, porque as duas abas usavam definições diferentes.
  for (const [indicador, fonte] of [
    ["Só no Forms", "Só Forms"],
    ["Só no Field", "Só Field"],
    ["Nas duas fontes", "Nas duas fontes"],
  ])
    assert.equal(
      linhas.filter((l) => l.Fonte === fonte).length,
      valor(indicador),
      `filtrar Fonte="${fonte}" tem de dar ${indicador}`,
    );

  // E cada matrícula aparece uma única vez: a soma das partes é o número de
  // linhas, sem repetição.
  assert.equal(linhas.length, valor("Apuradas no Forms + Field"));
  assert.equal(
    new Set(linhas.map((l) => l["Chave de união"])).size,
    linhas.length,
  );
});

test("carries the real situation of each matrícula into the sheet", async () => {
  const resultado = await rodar(REGISTROS);
  const resumo = resultado.linhas(resultado.book, "Resumo");
  const valor = (i) => resumo.find((l) => l.Indicador === i)?.Valor;
  const linhas = resultado.linhas(resultado.book, "Matriculas_Faturaveis");

  // Encontramos matrícula que já tinha faturado ainda contando como
  // Faturável, sem sinalização nenhuma disso. As situações são exclusivas e
  // somam o apurado.
  assert.equal(
    valor("Já faturada") +
      valor("Social (Consulta Cliente, O.S. ou Cadastro)") +
      valor("Faturável confirmado") +
      valor("Provisória — a tratar") +
      valor("Sem base de consulta"),
    valor("Apuradas no Forms + Field"),
  );
  // O Backlog é o que ainda não faturou e não é Social.
  assert.equal(
    valor("Backlog"),
    valor("Apuradas no Forms + Field") - valor("Já faturada") - valor("Social (Consulta Cliente, O.S. ou Cadastro)"),
  );
  assert.equal(
    valor("Backlog"),
    valor("Faturável confirmado") + valor("Provisória — a tratar") + valor("Sem base de consulta"),
  );
  assert.deepEqual(
    Array.from(linhas, (l) => l.Situação),
    ["Faturada", "Social", "Provisória"],
  );
  // As duas colunas que sustentam a decisão viajam junto, para dar para
  // conferir sem abrir o Consulta Cliente.
  assert.equal(linhas[1]["Sub-Categoria (Consulta Cliente)"], "CAD UNICO");
  assert.match(valor("Critério da situação"), /CAD UNICO/);
  assert.match(valor("Critério da situação"), /a mesma regra das Implantações/);
  assert.match(valor("Critério da situação"), /conta só como Social/);
  assert.match(valor("Critério da situação"), /Já faturada/);
  assert.match(valor("Critério da situação"), /Faturamento Implantação/);
  assert.match(valor("Critério da situação"), /exclusivas e somam as apuradas/);
  assert.match(valor("Critério da situação"), /Faturadas \+ Social \+ Troca de titularidade \+ Backlog = total/);
});

test("says so instead of writing an empty workbook", async () => {
  const resultado = await rodar([]);
  assert.equal(resultado.book, null);
  assert.deepEqual(resultado.mensagens, [
    "Nenhuma matrícula faturável com os filtros atuais.",
  ]);
});

test("builds the records from both key sets, without duplicating", () => {
  const bloco = source.slice(
    source.indexOf("const vcgFaturableFieldRowByKey = new Map<string, Row>()"),
    source.indexOf("const otherRows = otherChannelRows.filter"),
  );
  // A união é pela chave, a mesma que já define o total do card.
  assert.match(
    bloco,
    /\[\s*\.\.\.new Set\(\[\.\.\.vcgFaturableOsKeys, \.\.\.vcgFaturableFormKeys\]\),\s*\]/,
  );
  assert.match(bloco, /fieldRow && formRow\s*\? "Nas duas fontes"/);
  assert.match(bloco, /: fieldRow\s*\? "Só Field"\s*: "Só Forms"/);
});

test("puts the button on the card, out of the printed report", () => {
  assert.match(source, /void exportFaturableMatriculasExcel\(\)/);
  assert.match(source, /aria-label="Baixar Excel das matrículas únicas faturáveis"/);
  assert.match(source, /disabled=\{exportingExcel \|\| !model\.vcgFaturable\}/);
  // A ação do KpiCard já sai do PDF; um botão impresso é retângulo sem função.
  assert.match(source, /<div className="mt-3" data-no-print>/);
});

test("tells which matrículas are venda and which are tratativa cadastral, in the Resumo and in the detail", async () => {
  const resultado = await rodar(REGISTROS);
  const resumo = resultado.linhas(resultado.book, "Resumo");
  const valor = (i) => resumo.find((l) => l.Indicador === i)?.Valor;
  const linhas = resultado.linhas(resultado.book, "Matriculas_Faturaveis");

  // Venda e tratativa cadastral somam o total e são exclusivas.
  assert.equal(valor("Venda"), 2);
  assert.equal(valor("Tratativa cadastral"), 1);
  assert.equal(valor("Venda") + valor("Tratativa cadastral"), valor("Apuradas no Forms + Field"));
  assert.match(valor("Critério venda × tratativa cadastral"), /313001/);
  assert.match(valor("Critério venda × tratativa cadastral"), /Lote não cadastrado — novo cliente/);
  // Filtrar a coluna Tipo da aba de detalhe devolve exatamente o número do Resumo.
  assert.deepEqual(Array.from(linhas, (l) => l.Tipo), ["Venda", "Tratativa cadastral", "Venda"]);
  for (const [indicador, tipo] of [
    ["Venda", "Venda"],
    ["Tratativa cadastral", "Tratativa cadastral"],
  ])
    assert.equal(linhas.filter((l) => l.Tipo === tipo).length, valor(indicador));
});

test("puts every matrícula in one caixinha, so no number is left loose", async () => {
  const resultado = await rodar(REGISTROS);
  const resumo = resultado.linhas(resultado.book, "Resumo");
  const valor = (i) => resumo.find((l) => l.Indicador === i)?.Valor;
  const linhas = resultado.linhas(resultado.book, "Matriculas_Faturaveis");

  // A coluna Caixinha tem só as três caixinhas, e cada matrícula está em uma.
  assert.deepEqual(Array.from(linhas, (l) => l.Caixinha), ["Faturada", "Social", "Backlog"]);
  // Cada tipo fecha com as suas três caixinhas: Faturadas + Social + Backlog = tipo.
  for (const tipo of ["Venda", "Tratativa cadastral"]) {
    assert.equal(
      valor(`${tipo} — Faturadas`) + valor(`${tipo} — Social`) + valor(`${tipo} — Backlog`),
      valor(tipo),
      `${tipo}: as caixinhas têm de somar o tipo`,
    );
    // E filtrar a aba de detalhe por tipo e caixinha devolve o número do Resumo.
    for (const [rotulo, caixinha] of [
      [`${tipo} — Faturadas`, "Faturada"],
      [`${tipo} — Social`, "Social"],
      [`${tipo} — Backlog`, "Backlog"],
    ])
      assert.equal(
        linhas.filter((l) => l.Tipo === tipo && l.Caixinha === caixinha).length,
        valor(rotulo),
        `${rotulo}: filtrar Tipo e Caixinha tem de dar o número do Resumo`,
      );
  }
  assert.equal(valor("Venda — Faturadas"), 1);
  assert.equal(valor("Venda — Backlog"), 1);
  assert.equal(valor("Tratativa cadastral — Social"), 1);
  assert.match(valor("Critério venda × tratativa cadastral"), /exatamente uma caixinha/);
});

test("shows the billing that sustains Faturada, and the other Serviço Avulso charges, in the detail", async () => {
  const resultado = await rodar(REGISTROS);
  const linhas = resultado.linhas(resultado.book, "Matriculas_Faturaveis");

  // A matrícula faturada traz a prova: referência, valor e de onde veio a cobrança.
  assert.equal(linhas[0]["Cobrança — referência"], "09/2026");
  assert.equal(linhas[0]["Cobrança — valor"], 1272.96);
  assert.equal(linhas[0]["Cobrança — origem"], "Serviço Avulso");
  // A que não faturou não traz cobrança de ligação, mas traz a cobrança de outro
  // serviço que ela tem no Serviço Avulso (religação, corte...), para a conferência.
  assert.equal(linhas[2]["Cobrança — referência"], "");
  assert.match(
    linhas[2]["Outra cobrança no Serviço Avulso (não é ligação de água)"],
    /RELIGACAO NO REGISTRO DE DERIVACAO/,
  );
});

test("brings the implantation and the reason why each Backlog matrícula has not billed yet", async () => {
  const resultado = await rodar(REGISTROS);
  const resumo = resultado.linhas(resultado.book, "Resumo");
  const valor = (i) => resumo.find((l) => l.Indicador === i)?.Valor;
  const linhas = resultado.linhas(resultado.book, "Matriculas_Faturaveis");

  // A implantação finalizada e a situação dela nas Implantações viajam por matrícula.
  assert.deepEqual(Array.from(linhas, (l) => l["Implantação finalizada"]), ["Sim", "Não", "Sim"]);
  assert.equal(linhas[2]["Situação nas Implantações"], "Clientes sem cadastro");
  assert.ok(linhas[2]["Data da implantação finalizada"]);
  assert.ok(linhas[0]["Ligação instalada em (Consulta Cliente)"]);
  // O Backlog traz o motivo por extenso e a categoria; as outras caixinhas dizem o porquê.
  assert.match(linhas[2]["Motivo de ainda não ter faturado"], /Implantação finalizada em 21\/09\/2026/);
  assert.equal(linhas[2]["Categoria do motivo"], "Implantada, cliente sem cadastro");
  assert.match(linhas[0]["Motivo de ainda não ter faturado"], /Já faturada/);
  assert.match(linhas[1]["Motivo de ainda não ter faturado"], /Social \(Consulta Cliente, O\.S\. ou Cadastro\)/);
  // O Resumo conta os motivos do Backlog, e a soma é o Backlog.
  assert.equal(valor("Backlog — Implantada, cliente sem cadastro"), 1);
  const motivos = resumo.filter((l) => String(l.Indicador).startsWith("Backlog — "));
  assert.equal(motivos.reduce((soma, l) => soma + l.Valor, 0), valor("Backlog"));
  const criterio = valor("Critério do Backlog");
  assert.match(criterio, /implantação finalizada/);
  // O critério diz as três etapas e que o serviço adicional (desdobro) é pendente de tratativa na VCG.
  for (const etapa of ["Pendente de Implantação", "Pendente de Tratativa", "Aguardando faturamento"])
    assert.ok(criterio.includes(etapa), `o critério não cita "${etapa}"`);
  assert.match(criterio, /serviço adicional/);
  assert.doesNotMatch(criterio, /não é faturável/);
});

// Uma matrícula em cada etapa do Backlog, mais uma Faturada e uma Social.
const ETAPAS = [
  { key: "2026-09|MAT|201", connection: "201", source: "Só Field", month: "2026-09", status: "Faturável",
    box: "backlog", kind: "Venda", reason: { key: "noImplantation", label: "Sem implantação", stage: "pendingImplantation", detail: "Sem O.S." } },
  { key: "2026-09|MAT|202", connection: "202", source: "Só Field", month: "2026-09", status: "Provisória",
    box: "backlog", kind: "Venda", reason: { key: "attemptPaused", label: "Implantação paralisada", stage: "pendingImplantation", detail: "Paralisada" } },
  { key: "2026-09|MAT|203", connection: "203", source: "Só Forms", month: "2026-09", status: "Faturável",
    box: "backlog", kind: "Tratativa cadastral", reason: { key: "implantedInactive", label: "Implantada, ligação inativa", stage: "pendingTreatment", detail: "Inativa" } },
  { key: "2026-09|MAT|204", connection: "204", source: "Só Field", month: "2026-09", status: "Faturável",
    box: "backlog", kind: "Venda", reason: { key: "implantedAwaiting", label: "Implantada, aguardando faturamento", stage: "awaitingBilling", detail: "Tudo certo" } },
  { key: "2026-09|MAT|205", connection: "205", source: "Só Field", month: "2026-09", status: "Faturada",
    box: "billed", kind: "Venda", reason: null },
  { key: "2026-09|MAT|206", connection: "206", source: "Só Field", month: "2026-09", status: "Social",
    box: "social", kind: "Venda", reason: null, socialPlace: "outside" },
];

test("opens the Backlog in its three stages, in the Resumo and in a column of the detail", async () => {
  const resultado = await rodar(ETAPAS, { desdobro: 3 });
  const resumo = resultado.linhas(resultado.book, "Resumo");
  const valor = (i) => resumo.find((l) => l.Indicador === i)?.Valor;
  const linhas = resultado.linhas(resultado.book, "Matriculas_Faturaveis");

  assert.equal(valor("Backlog"), 4);
  assert.equal(valor("Etapa do Backlog — Pendente de Implantação"), 2);
  assert.equal(valor("Etapa do Backlog — Pendente de Tratativa"), 1);
  assert.equal(valor("Etapa do Backlog — Aguardando faturamento"), 1);
  // As três etapas somam o Backlog.
  assert.equal(
    valor("Etapa do Backlog — Pendente de Implantação") +
      valor("Etapa do Backlog — Pendente de Tratativa") +
      valor("Etapa do Backlog — Aguardando faturamento"),
    valor("Backlog"),
  );
  // Só o Backlog tem etapa; filtrar a coluna devolve o número do Resumo.
  assert.deepEqual(
    Array.from(linhas, (l) => l["Situação do Backlog"] ?? ""),
    ["Pendente de Implantação", "Pendente de Implantação", "Pendente de Tratativa", "Aguardando faturamento", "", ""],
  );
  assert.equal(
    linhas.filter((l) => l["Situação do Backlog"] === "Pendente de Implantação").length,
    valor("Etapa do Backlog — Pendente de Implantação"),
  );
  // A coluna Caixinha continua com as três de sempre.
  assert.deepEqual(Array.from(new Set(linhas.map((l) => l.Caixinha))).sort(), ["Backlog", "Faturada", "Social"]);
});

test("says how many of the faturáveis have desdobro, already counted in them", async () => {
  const resultado = await rodar(ETAPAS, { desdobro: 3 });
  const resumo = resultado.linhas(resultado.book, "Resumo");
  const valor = (i) => resumo.find((l) => l.Indicador === i)?.Valor;
  // A matrícula com desdobro está na lista como as outras: o Resumo só diz quantas são.
  assert.equal(valor("Matrículas faturáveis com desdobro (já contadas)"), 3);
  assert.equal(valor("Matrículas com desdobro (fora das faturáveis)"), undefined);
  const linhas = resultado.linhas(resultado.book, "Matriculas_Faturaveis");
  assert.equal(linhas.length, valor("Apuradas no Forms + Field"));
});
