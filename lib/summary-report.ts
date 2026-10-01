// O PDF do painel é um resumo de números, montado a partir dos mesmos campos
// que a tela mostra. Não copia as abas: sem gráficos, sem listas de casos e
// cada número aparece uma única vez, na seção a que pertence.

export type SummaryGoal = { label: string; goal: number | null; actual: number };

export type SummaryImplantationFront = {
  name: string;
  billed: number;
  social: number;
  backlog: number;
  withoutRegistration: number;
  value: number;
};

export type SummaryOtherMonthsFront = {
  name: string;
  connections: number;
  installments: number;
  value: number;
};

export type SummaryReportData = {
  generatedAt: Date;
  // "mês" com um mês selecionado; "período" em Todos os meses.
  periodNoun: "mês" | "período";
  filters: string[];
  businessDaysRemaining: number;
  goals: SummaryGoal[];
  otherChannelSales: number;
  implantation: {
    fronts: SummaryImplantationFront[];
    billedLaunches: number;
    billedValue: number;
    otherMonths: SummaryOtherMonthsFront[];
  };
  terms: {
    appliedBilled: number;
    appliedBilledValue: number;
    billedInPeriod: number;
    billedInPeriodValue: number;
    waitingOnTime: number;
    waitingExpired: number;
    noStatus: number;
    cancelled: number;
    exempt: number;
    billable: number;
  };
  vcg: {
    visited: number;
    results: number;
    effectiveness: number;
    faturable: number;
    billed: number;
    confirmed: number;
    social: number;
    provisional: number;
    noLookup: number;
    teams: { name: string; visited: number; results: number; effectiveness: number }[];
  };
  insights: {
    recoverableCases: number;
    recoverableRevenue: number;
    conversionOpportunity: number;
    actions: { priority: string; title: string; impact: string }[];
    citiesBelowAverage: { name: string; value: number }[];
  };
};

const number = (value: number) => Math.round(value).toLocaleString("pt-BR");
const currency = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const percent = (value: number, digits = 1) =>
  `${(value * 100).toLocaleString("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;

// Nomes de cidade, equipe e ação vêm das planilhas: tudo que vai para o HTML
// passa por aqui.
export function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const kpi = (label: string, value: string, note = "") =>
  `<div class="kpi"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong>${
    note ? `<small>${escapeHtml(note)}</small>` : ""
  }</div>`;

const table = (
  headers: string[],
  rows: string[][],
  numericFrom = 1,
  emphasized = -1,
) => {
  const cellClass = (index: number) =>
    [index >= numericFrom ? "n" : "", index === emphasized ? "v" : ""]
      .filter(Boolean)
      .join(" ");
  const attribute = (index: number) =>
    cellClass(index) ? ` class="${cellClass(index)}"` : "";
  return `<table><thead><tr>${headers
    .map((header, index) => `<th${attribute(index)}>${escapeHtml(header)}</th>`)
    .join("")}</tr></thead><tbody>${rows
    .map(
      (row, rowIndex) =>
        `<tr${rowIndex === rows.length - 1 && row[0] === "Total" ? ' class="total"' : ""}>${row
          .map((cell, index) => `<td${attribute(index)}>${escapeHtml(cell)}</td>`)
          .join("")}</tr>`,
    )
    .join("")}</tbody></table>`;
};

const plural = (count: number, singular: string, pluralForm: string) =>
  `${number(count)} ${count === 1 ? singular : pluralForm}`;

function goalsSection(goals: SummaryGoal[], otherChannelSales: number) {
  const rows = goals.map(({ label, goal, actual }) => [
    label,
    goal === null ? "—" : number(goal),
    number(actual),
    goal ? percent(actual / goal, 2) : "—",
    goal === null
      ? "Sem meta no Metas.xlsx"
      : actual >= goal
        ? `Superou em ${number(actual - goal)}`
        : `Faltam ${number(goal - actual)}`,
  ]);
  return `<section><h2>Metas e realizado</h2>${
    rows.length
      ? table(["Frente", "Meta", "Realizado", "Atingimento", "Situação"], rows)
      : ""
  }<p class="note">Vendas de outros canais: ${escapeHtml(
    number(otherChannelSales),
  )} · ficam fora do total de vendas.</p></section>`;
}

function implantationSection(
  data: SummaryReportData["implantation"],
  periodNoun: SummaryReportData["periodNoun"],
) {
  const sum = (key: keyof Omit<SummaryImplantationFront, "name">) =>
    data.fronts.reduce((total, front) => total + front[key], 0);
  // O valor vem logo depois da frente e em destaque; as quantidades ao lado.
  const row = (name: string, front: Omit<SummaryImplantationFront, "name">) => [
    name,
    currency(front.value),
    number(front.billed),
    number(front.social),
    number(front.backlog),
    number(front.withoutRegistration),
  ];
  const rows = data.fronts.map((front) => row(front.name, front));
  if (data.fronts.length > 1)
    rows.push(
      row("Total", {
        billed: sum("billed"),
        social: sum("social"),
        backlog: sum("backlog"),
        withoutRegistration: sum("withoutRegistration"),
        value: sum("value"),
      }),
    );
  const otherMonths = data.otherMonths
    .map((front) =>
      kpi(
        `Faturado de outros meses · ${front.name}`,
        currency(front.value),
        [
          plural(front.connections, "matrícula", "matrículas"),
          ...(front.installments
            ? [plural(front.installments, "parcela", "parcelas")]
            : []),
        ].join(" · "),
      ),
    )
    .join("");
  return `<section><h2>Implantação e faturamento</h2><div class="kpis">${kpi(
    `Total faturado no ${periodNoun}`,
    currency(data.billedValue),
    plural(data.billedLaunches, "lançamento", "lançamentos"),
  )}${otherMonths}</div><h3>Implantações finalizadas no ${periodNoun}</h3>${table(
    ["Frente", "Valor faturado", "Faturadas", "Social", "Backlog", "Sem cadastro"],
    rows,
    1,
    1,
  )}</section>`;
}

function termsSection(
  terms: SummaryReportData["terms"],
  periodNoun: SummaryReportData["periodNoun"],
) {
  return `<section><h2>Termos</h2><div class="kpis">${kpi(
    `Total faturado no ${periodNoun}`,
    currency(terms.billedInPeriodValue),
    plural(terms.billedInPeriod, "termo faturado", "termos faturados"),
  )}${kpi(
    `Aplicados no ${periodNoun} e já faturados`,
    currency(terms.appliedBilledValue),
    plural(terms.appliedBilled, "termo", "termos"),
  )}</div><h3>Situação dos termos</h3>${table(
    ["Aguardando no prazo", "Aguardando vencidos", "Sem status", "Cancelados", "Isentos", "Faturáveis"],
    [
      [
        number(terms.waitingOnTime),
        number(terms.waitingExpired),
        number(terms.noStatus),
        number(terms.cancelled),
        number(terms.exempt),
        number(terms.billable),
      ],
    ],
    0,
  )}</section>`;
}

function vcgSection(vcg: SummaryReportData["vcg"]) {
  const teams = vcg.teams.map((team) => [
    team.name,
    number(team.visited),
    number(team.results),
    percent(team.effectiveness),
  ]);
  return `<section><h2>Cadastro e Venda VCG</h2><div class="kpis">${kpi(
    "O.S. percorridas",
    number(vcg.visited),
  )}${kpi("Resultados do Forms", number(vcg.results))}${kpi(
    "Efetividade",
    percent(vcg.effectiveness),
    "Resultados ÷ O.S. percorridas",
  )}</div><h3>Venda faturável VCG · ${escapeHtml(number(vcg.faturable))} matrículas únicas</h3>${table(
    ["Faturadas", "Faturável", "Social", "Provisória", "Sem base de consulta"],
    [
      [
        number(vcg.billed),
        number(vcg.confirmed),
        number(vcg.social),
        number(vcg.provisional),
        number(vcg.noLookup),
      ],
    ],
    0,
  )}${
    teams.length
      ? `<h3>Equipes</h3>${table(["Equipe", "O.S. percorridas", "Resultados", "Efetividade"], teams)}`
      : ""
  }</section>`;
}

function insightsSection(insights: SummaryReportData["insights"]) {
  const actions = insights.actions
    .map(
      (action) =>
        `<li><b class="priority p-${escapeHtml(action.priority.toLowerCase())}">${escapeHtml(
          action.priority,
        )}</b> <strong>${escapeHtml(action.title)}</strong> — ${escapeHtml(action.impact)}</li>`,
    )
    .join("");
  const cities = insights.citiesBelowAverage
    .map((city) => `${escapeHtml(city.name)}: ${escapeHtml(number(city.value))}`)
    .join(" · ");
  return `<section><h2>Oportunidades e plano de ação</h2><div class="kpis">${kpi(
    "Receita destravável estimada",
    currency(insights.recoverableRevenue),
    `${number(insights.recoverableCases)} casos (backlog + sem cadastro) × ticket médio`,
  )}${kpi(
    "Ganho possível na conversão VCG",
    number(insights.conversionOpportunity),
    "Resultados a mais na melhor taxa",
  )}</div>${actions ? `<ul class="actions">${actions}</ul>` : ""}${
    cities ? `<p class="cities"><strong>Cidades abaixo da média de vendas:</strong> ${cities}</p>` : ""
  }</section>`;
}

const STYLES = `
@page { size: A4 portrait; margin: 12mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 11px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; background: #f1f5f9; }
.toolbar { position: sticky; top: 0; z-index: 1; display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 12px 16px; background: #0b3b66; color: #fff; }
.toolbar strong { margin-right: auto; font-size: 14px; }
.toolbar button { border: 1px solid #8caac2; border-radius: 6px; padding: 8px 12px; font: 600 13px system-ui, sans-serif; cursor: pointer; }
.toolbar button:focus-visible { outline: 3px solid #17c7b5; }
main { max-width: 794px; margin: 16px auto; padding: 28px 32px; background: #fff; }
header { border-bottom: 2px solid #0b3b66; padding-bottom: 10px; margin-bottom: 4px; }
.brand { margin: 0; font-size: 10px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #0f766e; }
h1 { margin: 2px 0 4px; font-size: 20px; color: #0b3b66; }
header p { margin: 0; color: #475569; }
section { margin-top: 16px; break-inside: avoid; page-break-inside: avoid; }
h2 { margin: 0 0 8px; padding-bottom: 4px; border-bottom: 1px solid #cbd5e1; font-size: 14px; color: #0b3b66; }
h3 { margin: 10px 0 6px; font-size: 11px; color: #334155; }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
.kpi { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; }
.kpi span { display: block; font-size: 9.5px; font-weight: 600; text-transform: uppercase; letter-spacing: .03em; color: #64748b; }
.kpi strong { display: block; margin-top: 2px; font-size: 17px; color: #0b3b66; font-variant-numeric: tabular-nums; }
.kpi small { display: block; color: #64748b; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th, td { padding: 4px 6px; border-bottom: 1px solid #e2e8f0; text-align: left; }
th { font-size: 9.5px; text-transform: uppercase; letter-spacing: .03em; color: #64748b; background: #f8fafc; }
.n { text-align: right; }
tr.total td { font-weight: 700; border-top: 1px solid #94a3b8; }
td.v { font-weight: 700; color: #0b3b66; }
.actions { margin: 10px 0 0; padding-left: 18px; }
.actions li { margin-bottom: 4px; }
.priority { display: inline-block; min-width: 62px; padding: 0 6px; border-radius: 4px; font-size: 9.5px; text-align: center; background: #e2e8f0; color: #334155; }
.p-alta { background: #fee2e2; color: #991b1b; }
.p-média { background: #fef3c7; color: #92400e; }
.cities, .note { margin: 8px 0 0; }
.note { color: #475569; }
@media print {
  body { background: #fff; }
  .toolbar { display: none; }
  main { max-width: none; margin: 0; padding: 0; }
}
`;

export function buildSummaryReportHtml(data: SummaryReportData, title: string) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(
    title,
  )}</title><style>${STYLES}</style></head><body><nav class="toolbar" aria-label="Ações do relatório"><strong>Resumo executivo</strong><button type="button" data-action="print">Imprimir / Salvar PDF</button><button type="button" data-action="close">Voltar ao painel</button></nav><main><header><p class="brand">Interior Lagos · Painel Executivo</p><h1>Resumo executivo</h1><p>${data.filters
    .map(escapeHtml)
    .join(" · ")}</p><p>Gerado em ${escapeHtml(
    data.generatedAt.toLocaleString("pt-BR"),
  )} · ${escapeHtml(number(data.businessDaysRemaining))} dias úteis restantes no mês</p></header>${goalsSection(
    data.goals,
    data.otherChannelSales,
  )}${implantationSection(
    data.implantation,
    data.periodNoun,
  )}${termsSection(data.terms, data.periodNoun)}${vcgSection(data.vcg)}${insightsSection(
    data.insights,
  )}</main></body></html>`;
}
