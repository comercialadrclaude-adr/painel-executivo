// O PDF do painel é um resumo de números, montado a partir dos MESMOS campos
// que os cards da tela mostram — nenhum número do PDF tem fonte própria, para
// que painel e PDF batam sempre. Sem listas de casos e cada número aparece uma
// única vez, na seção a que pertence. Cada serviço (Vendas, Implantações e
// Termos) é um bloco só, na ordem em que a operação lê: o resultado contra a
// meta, a produção dia a dia em tabela e o que é próprio do serviço — o
// faturamento, a situação das implantações, os termos por frente de serviço.

import {
  buildDailyMatrix,
  goalPerBusinessDay,
  heatColor,
  type DailyMatrixGoals,
  type DailyMatrixInput,
} from "./daily-matrix";

export type SummaryFrontSplit = { services: number; vcg: number; total: number };

export type SummaryImplantationFront = {
  name: string;
  // O total implantado da frente, o mesmo do quadro Resultado.
  implanted: number;
  billed: number;
  social: number;
  withoutRegistration: number;
};

// Meta diária de cada frente (meta do mês ÷ dias úteis); `total` só vem
// quando o Metas.xlsx não abre a meta por frente.
export type SummaryDailyGoals = DailyMatrixGoals;

// A produção por dia de um serviço, com a meta do mês e os dias úteis dele: o
// mesmo modelo da matriz que o painel mostra.
export type SummaryDailyChart = DailyMatrixInput;

export type SummaryReportData = {
  generatedAt: Date;
  filters: string[];
  businessDaysRemaining: number;
  // Os três cards do topo da aba Resumo: Total de vendas, Implantações e
  // Termos aplicados, abertos por frente.
  production: {
    sales: SummaryFrontSplit;
    implantation: SummaryFrontSplit;
    terms: SummaryFrontSplit;
    otherChannelSales: number;
    // A meta total do mês de cada indicador (Metas.xlsx); null sem meta.
    goals: { sales: number | null; implantation: number | null; terms: number | null };
  };
  // A produção por dia das abas Vendas, Implantação e Termos.
  daily: {
    sales: SummaryDailyChart;
    implantation: SummaryDailyChart;
    terms: SummaryDailyChart;
  };
  billing: {
    implantationValue: number;
    implantationLaunches: number;
    termsValue: number;
    termsCount: number;
  };
  implantationFronts: SummaryImplantationFront[];
  // Os termos aplicados abertos pela frente de serviço da equipe; as linhas
  // somam os Termos aplicados. `unmappedTeams` são as equipes que ficaram em
  // "Não mapeada".
  termsByFront: { name: string; count: number }[];
  termsUnmappedTeams: string[];
  vcg: {
    visited: number;
    results: number;
    effectiveness: number;
    faturable: number;
    billed: number;
    social: number;
    // Faturável + provisória + sem base de consulta: o que falta faturar sem
    // impedimento de Social. Faturadas + Social + Backlog = faturable.
    backlog: number;
  };
  insights: {
    recoverableCases: number;
    recoverableRevenue: number;
    conversionOpportunity: number;
    // A equipe de maior efetividade, que serve de régua para o ganho acima.
    conversionBestTeam: { name: string; effectiveness: number } | null;
    actions: { priority: string; title: string; impact: string }[];
    citiesBelowAverage: { name: string; value: number }[];
  };
};

const number = (value: number) => Math.round(value).toLocaleString("pt-BR");
const currency = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const decimal = (value: number) =>
  value.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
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

// O valor total faturado de um serviço, em destaque: o valor grande, na cor do
// bloco, e a quantidade de lançamentos (ou termos) à direita.
const billingCard = (label: string, value: string, count: number, unit: string) =>
  `<div class="bill"><div class="bill-main"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div><div class="bill-count"><b>${escapeHtml(
    number(count),
  )}</b><small>${escapeHtml(unit)}</small></div></div>`;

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

// Quanto falta para o total chegar à meta: em quantidade e em % da meta.
const missingToGoal = (total: number, goal: number | null) =>
  goal === null || goal <= 0
    ? { goal: "Sem meta", missing: "—", share: "—" }
    : total >= goal
      ? { goal: number(goal), missing: "0", share: "Meta atingida" }
      : {
          goal: number(goal),
          missing: number(goal - total),
          share: percent((goal - total) / goal),
        };

// O quadro Resultado de cada serviço: realizado por frente, o total, a meta do
// mês e o que ainda falta realizar, em quantidade e em % da meta. `other` é uma
// coluna à parte (separada por um traço), que mostra um número que NÃO entra no
// total — hoje, as vendas de outros canais.
function resultTable(
  labels: [string, string],
  split: SummaryFrontSplit,
  goal: number | null,
  other?: { label: string; value: number },
) {
  const missing = missingToGoal(split.total, goal);
  const headers = [labels[0], labels[1], "Total", "Meta", "A Realizar", "A Realizar (%)"];
  const cells = [
    number(split.services),
    number(split.vcg),
    number(split.total),
    missing.goal,
    missing.missing,
    missing.share,
  ];
  return `<table><thead><tr>${headers
    .map((header) => `<th class="n">${escapeHtml(header)}</th>`)
    .join("")}${
    other
      ? `<th class="n sep">${escapeHtml(other.label)}<small>fora do total</small></th>`
      : ""
  }</tr></thead><tbody><tr>${cells
    .map((cell, index) => `<td class="n${index === 2 ? " v" : ""}">${escapeHtml(cell)}</td>`)
    .join("")}${
    other ? `<td class="n sep">${escapeHtml(number(other.value))}</td>` : ""
  }</tr></tbody></table>`;
}

// A meta do mês em quanto cada equipe precisa entregar por dia útil.
function goalBanner(chart: SummaryDailyChart) {
  const goal = goalPerBusinessDay(chart);
  if (!goal)
    return `<p class="goal-none">Sem meta no Metas.xlsx para ${escapeHtml(chart.goalMonthLabel)}.</p>`;
  const front = (label: string, value: number | null, color: string) =>
    `<span><i style="background:${color}"></i>${escapeHtml(label)} <b>${
      value === null ? "sem meta" : escapeHtml(decimal(value))
    }</b></span>`;
  return `<div class="goal-banner"><strong>${escapeHtml(decimal(goal.total))}</strong><span class="what">por dia útil<small>Meta de ${escapeHtml(
    chart.goalMonthLabel,
  )}: ${escapeHtml(number(goal.monthGoal))} ÷ ${escapeHtml(number(goal.businessDays))} dias úteis</small></span><span class="fronts">${front(
    chart.servicesLabel,
    goal.services,
    SERVICES_INK,
  )}${front(chart.vcgLabel, goal.vcg, VCG_INK)}</span></div>`;
}

const SERVICES_INK = "#146B88";
const VCG_INK = "#10B981";

// A produção por dia em matriz: os dias nas colunas e uma linha para cada
// frente, no mesmo quadro. Só entram datas com serviço executado; sábado e
// domingo ficam em vermelho e não têm meta (a meta diária só existe nos dias
// úteis). A cor da célula é a intensidade da produção, na escala da linha.
function dailyMatrix(title: string, chart: SummaryDailyChart) {
  const bands = buildDailyMatrix(chart);
  const dayGoal = goalPerBusinessDay(chart)?.total ?? null;
  const head = `<div class="part-head"><h3>${escapeHtml(title)}</h3>${goalBanner(chart)}</div>`;
  if (!bands.length)
    return `<div class="part">${head}<p class="note">Sem produção no período.</p></div>`;
  const table = (band: ReturnType<typeof buildDailyMatrix>[number]) => {
    const columns = band.columns;
    const days = columns
      .map(
        (column) =>
          `<th class="d${column.businessDay ? "" : " off"}"><b>${escapeHtml(column.dd)}</b><i>${escapeHtml(
            column.weekday,
          )}</i></th>`,
      )
      .join("");
    const frontRow = (key: "services" | "vcg", label: string, ink: string) =>
      `<tr><th class="lab"><i style="background:${ink}"></i>${escapeHtml(label)}</th>${columns
        .map((column) => {
          const heat = heatColor(key, column[key], band.max[key]);
          const style = heat
            ? ` style="background:${heat.background};color:${heat.color}"`
            : "";
          const off = column.businessDay ? "" : " off";
          return `<td class="c${off}"${style}>${column[key] || ""}</td>`;
        })
        .join("")}<td class="sum">${escapeHtml(number(band.totals[key]))}</td></tr>`;
    const plainRow = (label: string, cell: (column: (typeof columns)[number]) => string, total: string, cls: string) =>
      `<tr class="${cls}"><th class="lab"><span>${escapeHtml(label)}</span></th>${columns
        .map(
          (column) =>
            `<td class="c${column.businessDay ? "" : " off"}">${cell(column)}</td>`,
        )
        .join("")}<td class="sum">${total}</td></tr>`;
    // Entre a produção e o que a compara (o total do dia e a meta) vai um
    // respiro, para as duas partes não se misturarem.
    const rows = [
      frontRow("services", chart.servicesLabel, SERVICES_INK),
      frontRow("vcg", chart.vcgLabel, VCG_INK),
      `<tr class="gap"><td colspan="${columns.length + 2}"></td></tr>`,
      plainRow(
        "Total do dia",
        (column) => String(column.total),
        escapeHtml(number(band.totals.total)),
        "tot",
      ),
      // O valor da meta vai no rótulo; cada dia útil leva só um ponto, e o fim
      // de semana fica em branco (sem meta).
      ...(dayGoal !== null
        ? [
            plainRow(
              `Meta ${decimal(dayGoal)}/dia`,
              (column) => (column.goal === null ? "" : "•"),
              "",
              "goal",
            ),
          ]
        : []),
    ];
    return `<table class="mx"><colgroup><col class="lab">${columns
      .map(() => "<col>")
      .join("")}<col class="sum"></colgroup><thead><tr><th class="lab month">${escapeHtml(
      band.label,
    )}</th>${days}<th class="sum">Total</th></tr></thead><tbody>${rows.join("")}</tbody></table>`;
  };
  return `<div class="part">${head}${bands.map(table).join("")}</div>`;
}

function resultPart(
  labels: [string, string],
  split: SummaryFrontSplit,
  goal: number | null,
  other?: { label: string; value: number },
) {
  return `<div class="part"><h3>Resultado</h3>${resultTable(labels, split, goal, other)}</div>`;
}

function salesSection(data: SummaryReportData) {
  const { production, daily } = data;
  return `<section class="block s-sales"><h2>Vendas</h2>${resultPart(
    ["Comercial", "Faturável (VCG)"],
    production.sales,
    production.goals.sales,
    // As vendas de outros canais ficam numa coluna à parte: não somam no total.
    { label: "Outros canais", value: production.otherChannelSales },
  )}${dailyMatrix("Vendas por dia", daily.sales)}</section>`;
}

function implantationSection(data: SummaryReportData) {
  const { production, daily, billing, implantationFronts: fronts } = data;
  const sum = (key: keyof Omit<SummaryImplantationFront, "name">) =>
    fronts.reduce((total, front) => total + front[key], 0);
  // O Social em % do total implantado da frente.
  const row = (name: string, front: Omit<SummaryImplantationFront, "name">) => [
    name,
    number(front.implanted),
    number(front.billed),
    number(front.social),
    front.implanted ? percent(front.social / front.implanted) : "—",
    number(front.withoutRegistration),
  ];
  const rows = fronts.map((front) => row(front.name, front));
  if (fronts.length > 1)
    rows.push(
      row("Total", {
        implanted: sum("implanted"),
        billed: sum("billed"),
        social: sum("social"),
        withoutRegistration: sum("withoutRegistration"),
      }),
    );
  return `<section class="block s-impl"><h2>Implantações</h2>${resultPart(
    ["Serviços", "VCG"],
    production.implantation,
    production.goals.implantation,
  )}${dailyMatrix("Implantações por dia", daily.implantation)}<div class="part">${billingCard(
    "Implantações · valor total faturado",
    currency(billing.implantationValue),
    billing.implantationLaunches,
    billing.implantationLaunches === 1 ? "lançamento" : "lançamentos",
  )}</div><div class="part"><h3>Situação das implantações finalizadas</h3>${table(
    ["Frente", "Implantadas", "Faturadas", "Social", "% Social", "Sem cadastro"],
    rows,
  )}</div></section>`;
}

// Os termos aplicados por frente de serviço: o nome, a quantidade, a fatia do
// total e uma barra proporcional.
function termsByFrontTable(
  fronts: SummaryReportData["termsByFront"],
  unmappedTeams: string[],
) {
  const total = fronts.reduce((sum, item) => sum + item.count, 0);
  const share = (count: number) => (total ? count / total : 0);
  const rows = fronts
    .map(
      (item) =>
        `<tr><td>${escapeHtml(item.name)}</td><td class="n v">${escapeHtml(
          number(item.count),
        )}</td><td class="n">${escapeHtml(percent(share(item.count)))}</td><td class="bar"><i style="width:${(
          share(item.count) * 100
        ).toFixed(1)}%"></i></td></tr>`,
    )
    .join("");
  const unmapped = unmappedTeams.length
    ? `<p class="note">Equipes sem frente cadastrada (ficam em “Não mapeada”): ${escapeHtml(
        unmappedTeams.join(", "),
      )}.</p>`
    : "";
  if (!fronts.length)
    return `<div class="part"><h3>Termos aplicados por frente de serviço</h3><p class="note">Sem termos aplicados no período.</p></div>`;
  return `<div class="part"><h3>Termos aplicados por frente de serviço</h3><table class="by-front"><thead><tr><th>Frente</th><th class="n">Termos</th><th class="n">% do total</th><th></th></tr></thead><tbody>${rows}<tr class="total"><td>Total</td><td class="n">${escapeHtml(
    number(total),
  )}</td><td class="n">${escapeHtml(percent(total ? 1 : 0))}</td><td></td></tr></tbody></table>${unmapped}</div>`;
}

function termsSection(data: SummaryReportData) {
  const { production, daily, billing } = data;
  return `<section class="block s-terms"><h2>Termos</h2>${resultPart(
    ["Serviços", "VCG"],
    production.terms,
    production.goals.terms,
  )}${dailyMatrix("Termos aplicados por dia", daily.terms)}${termsByFrontTable(
    data.termsByFront,
    data.termsUnmappedTeams,
  )}<div class="part">${billingCard(
    "Termos · valor total faturado",
    currency(billing.termsValue),
    billing.termsCount,
    billing.termsCount === 1 ? "termo faturado" : "termos faturados",
  )}</div></section>`;
}

function vcgSection(vcg: SummaryReportData["vcg"]) {
  return `<section class="block s-vcg"><h2>Cadastro e Venda VCG</h2><div class="kpis">${kpi(
    "O.S. percorridas",
    number(vcg.visited),
  )}${kpi("Resultado", number(vcg.results))}${kpi(
    "Efetividade",
    percent(vcg.effectiveness),
    "Resultado ÷ O.S. percorridas",
  )}</div><div class="part"><h3>Venda faturável VCG</h3>${table(
    ["Quantidade de venda", "Faturadas", "Social", "Backlog"],
    [
      [
        number(vcg.faturable),
        number(vcg.billed),
        number(vcg.social),
        number(vcg.backlog),
      ],
    ],
    0,
  )}</div></section>`;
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
  return `<section class="block s-insights"><h2>Oportunidades e plano de ação</h2><div class="kpis">${kpi(
    "Receita destravável estimada",
    currency(insights.recoverableRevenue),
    `${number(insights.recoverableCases)} casos (backlog + sem cadastro) × ticket médio`,
  )}${kpi(
    "Resultados VCG a mais possíveis",
    `+${number(insights.conversionOpportunity)}`,
    insights.conversionBestTeam
      ? `Resultados a mais que o VCG teria, com as mesmas O.S. percorridas, se todas as equipes chegassem à efetividade da melhor (${insights.conversionBestTeam.name} · ${percent(insights.conversionBestTeam.effectiveness)}).`
      : "Sem equipes com O.S. percorridas no período.",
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
section { margin-top: 8px; }
/* Cada serviço (aba do painel) num quadro próprio, com faixa de título e cor
   de destaque, para as seções não se misturarem na leitura. Um quadro nunca é
   cortado entre duas páginas: se não cabe no que sobrou, vai inteiro para a
   próxima. */
section.block { --accent: #0b3b66; --band: #eef4f9; border: 1px solid #cbd5e1; border-left: 5px solid var(--accent); border-radius: 8px; padding: 0 12px 8px; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
section.block > h2 { margin: 0 -12px 6px; padding: 4px 12px; border-bottom: 1px solid #dbe3ec; border-radius: 0 7px 0 0; background: var(--band); color: var(--accent); break-after: avoid; page-break-after: avoid; }
section.s-sales { --accent: #0b3b66; --band: #eef4f9; }
section.s-impl { --accent: #047857; --band: #ecfdf5; }
section.s-terms { --accent: #5b21b6; --band: #f5f3ff; }
section.s-vcg { --accent: #0f766e; --band: #effcfa; }
section.s-insights { --accent: #b45309; --band: #fffbeb; }
section.block { break-inside: avoid; page-break-inside: avoid; }
.part { break-inside: avoid; page-break-inside: avoid; }
h2 { margin: 0 0 8px; padding-bottom: 4px; border-bottom: 1px solid #cbd5e1; font-size: 14px; color: #0b3b66; }
h3 { margin: 6px 0 3px; font-size: 11px; color: #334155; break-after: avoid; page-break-after: avoid; }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
.bill { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-top: 10px; padding: 9px 16px; border: 1px solid var(--accent); border-left-width: 5px; border-radius: 8px; background: var(--band); }
.bill-main span { display: block; font-size: 9.5px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--accent); }
.bill-main strong { display: block; margin-top: 1px; font-size: 25px; line-height: 1.1; color: var(--accent); font-variant-numeric: tabular-nums; }
.bill-count { text-align: right; }
.bill-count b { display: block; font-size: 17px; line-height: 1.1; color: var(--accent); font-variant-numeric: tabular-nums; }
.bill-count small { color: #475569; font-size: 9.5px; }
.kpi { border: 1px solid #e2e8f0; border-radius: 8px; padding: 5px 10px; }
.kpi span { display: block; font-size: 9.5px; font-weight: 600; text-transform: uppercase; letter-spacing: .03em; color: #64748b; }
.kpi strong { display: block; margin-top: 1px; font-size: 16px; color: #0b3b66; font-variant-numeric: tabular-nums; }
.kpi small { display: block; color: #64748b; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th, td { padding: 2px 6px; border-bottom: 1px solid #e2e8f0; text-align: left; }
th { font-size: 9.5px; text-transform: uppercase; letter-spacing: .03em; color: #64748b; background: #f8fafc; }
.n { text-align: right; }
tr.total td { font-weight: 700; border-top: 1px solid #94a3b8; }
td.v { font-weight: 700; color: #0b3b66; }
th.sep, td.sep { border-left: 1px dashed #cbd5e1; }
th.sep small { display: block; font-size: 8px; font-weight: 400; letter-spacing: 0; text-transform: none; color: #94a3b8; }
td.sep { color: #475569; font-weight: 600; }
.part + .part { margin-top: 6px; }
.part-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; }
.goal-banner { display: flex; align-items: center; gap: 8px; margin: 6px 0 3px; padding: 2px 8px; border: 1px solid #bfdbfe; border-radius: 6px; background: #eff6ff; color: #334155; font-size: 9px; line-height: 1.25; }
.goal-banner > strong { font-size: 15px; color: #0b3b66; font-variant-numeric: tabular-nums; }
.goal-banner .what { display: block; }
.goal-banner small { display: block; font-size: 8.5px; color: #64748b; }
.goal-banner .fronts { display: flex; flex-direction: column; border-left: 1px solid #bfdbfe; padding-left: 8px; }
.goal-banner .fronts b { color: #0b3b66; font-variant-numeric: tabular-nums; }
.goal-banner i, .mx th.lab i { display: inline-block; width: 7px; height: 7px; margin-right: 4px; border-radius: 2px; }
.goal-none { margin: 6px 0 3px; color: #64748b; font-size: 9px; }
.mx { table-layout: fixed; border-collapse: separate; border-spacing: 2px; margin: 2px 0 4px; }
.mx th, .mx td { padding: 0; border: 0; background: transparent; text-align: center; }
.mx col.lab { width: 84px; }
.mx col.sum { width: 34px; }
.mx th.lab { text-align: left; font-size: 9px; font-weight: 600; text-transform: none; letter-spacing: 0; color: #0f172a; white-space: nowrap; }
.mx th.lab.month { color: #64748b; font-weight: 600; }
.mx th.d { font-size: 8px; line-height: 1.05; padding: 1px 0; border-radius: 3px; text-transform: none; letter-spacing: 0; color: #0f172a; }
.mx th.d b { display: block; font-size: 8.5px; }
.mx th.d i { display: block; font-style: normal; font-size: 6.5px; color: #94a3b8; }
.mx th.d.off, .mx th.d.off b { color: #dc2626; }
.mx th.d.off i { color: #ef4444; }
.mx th.sum { font-size: 8px; color: #64748b; text-transform: none; letter-spacing: 0; background: transparent; }
.mx td.c { height: 17px; border-radius: 3px; font-size: 8.5px; font-weight: 600; background: #f4f6f9; }
.mx td.sum { border-radius: 3px; background: #f1f5f9; color: #0b3b66; font-size: 9px; font-weight: 700; }
.mx tr.gap td { height: 4px; }
.mx tr.tot td.c { height: 16px; background: #eef2f7; color: #334155; font-size: 9px; font-weight: 700; }
.mx tr.goal td.c { height: 13px; background: transparent; font-weight: 500; color: #475569; font-size: 8px; }
.mx tr.goal td.c { font-size: 9px; line-height: 1; color: #94a3b8; }
.mx tr.tot th.lab { color: #334155; font-weight: 600; font-size: 8.5px; }
.mx tr.goal th.lab { color: #64748b; font-weight: 500; font-size: 8px; }
.mx tr.tot th.lab span, .mx tr.goal th.lab span { padding-left: 11px; }
.by-front td { padding-top: 1px; padding-bottom: 1px; }
.by-front td.bar { width: 38%; }
.by-front td.bar i { display: block; height: 7px; border-radius: 4px; background: #5b21b6; }
.actions { margin: 10px 0 0; padding-left: 18px; }
.actions li { margin-bottom: 2px; }
.priority { display: inline-block; min-width: 62px; padding: 0 6px; border-radius: 4px; font-size: 9.5px; text-align: center; background: #e2e8f0; color: #334155; }
.p-alta { background: #fee2e2; color: #991b1b; }
.p-média { background: #fef3c7; color: #92400e; }
.cities, .note { margin: 6px 0 0; }
.note { color: #475569; }
.note.lead { margin: 0 0 4px; }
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
  )} · ${escapeHtml(number(data.businessDaysRemaining))} dias úteis restantes no mês</p></header>${salesSection(data)}${implantationSection(data)}${termsSection(data)}${vcgSection(data.vcg)}${insightsSection(
    data.insights,
  )}</main></body></html>`;
}
