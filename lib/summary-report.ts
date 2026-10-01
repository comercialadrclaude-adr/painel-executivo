// O PDF do painel é um resumo de números, montado a partir dos MESMOS campos
// que os cards da tela mostram — nenhum número do PDF tem fonte própria, para
// que painel e PDF batam sempre. Sem listas de casos e cada número aparece uma
// única vez, na seção a que pertence. O único gráfico é a evolução diária com
// a linha de meta diária de cada frente, desenhado aqui mesmo em SVG, com as
// mesmas séries dos gráficos "por dia" do painel.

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
export type SummaryDailyGoals = {
  services: number | null;
  vcg: number | null;
  total: number | null;
};

export type SummaryDailyChart = {
  servicesLabel: string;
  vcgLabel: string;
  days: { day: string; services: number; vcg: number }[];
  goals: SummaryDailyGoals;
};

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
  // Os gráficos "por dia" das abas Vendas, Implantação e Termos.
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
    teams: { name: string; visited: number; results: number; effectiveness: number }[];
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

function productionSection(
  production: SummaryReportData["production"],
) {
  const row = (label: string, split: SummaryFrontSplit, goal: number | null) => {
    const missing = missingToGoal(split.total, goal);
    return [
      label,
      number(split.services),
      number(split.vcg),
      number(split.total),
      missing.goal,
      missing.missing,
      missing.share,
    ];
  };
  return `<section class="block s-result"><h2>Resultado</h2>${table(
    ["Indicador", "Comercial / Serviços", "VCG", "Total", "Meta", "Falta", "Falta (%)"],
    [
      row("Vendas", production.sales, production.goals.sales),
      row("Implantações", production.implantation, production.goals.implantation),
      row("Termos aplicados", production.terms, production.goals.terms),
    ],
    1,
    3,
  )}<p class="note">Vendas de outros canais: ${escapeHtml(
    number(production.otherChannelSales),
  )} · ficam fora do total de vendas.</p></section>`;
}

const SERVICES_COLOR = "#146B88";
const VCG_COLOR = "#10B981";
const GOAL_COLORS = { services: "#0B3B66", vcg: "#047857", total: "#DC2626" };

// Um passo "redondo" para a escala do eixo (1, 2, 5, 10, 20, 50…).
function niceStep(value: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  const scaled = value / power;
  return (scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10) * power;
}

// Colunas lado a lado por dia (Comercial/Serviços e VCG) e uma linha
// tracejada de meta diária por frente, na cor da frente.
function dailyChartSvg(chart: SummaryDailyChart) {
  const width = 730;
  const height = 168;
  const left = 34;
  const right = 8;
  const top = 20;
  const bottom = 22;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const goals = [
    { key: "services" as const, goal: chart.goals.services, label: chart.servicesLabel },
    { key: "vcg" as const, goal: chart.goals.vcg, label: chart.vcgLabel },
    { key: "total" as const, goal: chart.goals.total, label: "Total" },
  ].filter(
    (item): item is { key: "services" | "vcg" | "total"; goal: number; label: string } =>
      item.goal !== null,
  );
  const highest = Math.max(
    1,
    ...chart.days.flatMap((day) => [day.services, day.vcg]),
    ...goals.map((item) => item.goal),
  );
  const step = niceStep(highest / 4);
  const scaleTop = Math.ceil((highest * 1.12) / step) * step;
  const y = (value: number) => top + plotHeight * (1 - value / scaleTop);
  const groupWidth = plotWidth / Math.max(chart.days.length, 1);
  const barWidth = Math.max(2, Math.min(16, groupWidth * 0.36));
  const showValues = groupWidth >= 14;
  const labelEvery = Math.max(1, Math.ceil(chart.days.length / 18));
  const parts: string[] = [];
  for (let tick = 0; tick <= scaleTop; tick += step) {
    parts.push(
      `<line x1="${left}" x2="${width - right}" y1="${y(tick).toFixed(1)}" y2="${y(tick).toFixed(1)}" stroke="#e2e8f0" stroke-dasharray="3 3"/>`,
      `<text x="${left - 4}" y="${(y(tick) + 3).toFixed(1)}" text-anchor="end" class="axis">${escapeHtml(number(tick))}</text>`,
    );
  }
  chart.days.forEach((day, index) => {
    const center = left + groupWidth * index + groupWidth / 2;
    const bars = [
      { value: day.services, x: center - barWidth - 1, color: SERVICES_COLOR },
      { value: day.vcg, x: center + 1, color: VCG_COLOR },
    ];
    bars.forEach((bar) => {
      if (bar.value <= 0) return;
      parts.push(
        `<rect x="${bar.x.toFixed(1)}" y="${y(bar.value).toFixed(1)}" width="${barWidth.toFixed(1)}" height="${(top + plotHeight - y(bar.value)).toFixed(1)}" rx="1.5" fill="${bar.color}"/>`,
      );
      if (showValues)
        parts.push(
          `<text x="${(bar.x + barWidth / 2).toFixed(1)}" y="${(y(bar.value) - 2).toFixed(1)}" text-anchor="middle" class="value" fill="${bar.color}">${escapeHtml(number(bar.value))}</text>`,
        );
    });
    if (index % labelEvery === 0)
      parts.push(
        `<text x="${center.toFixed(1)}" y="${height - 8}" text-anchor="middle" class="axis">${escapeHtml(
          `${day.day.slice(8, 10)}/${day.day.slice(5, 7)}`,
        )}</text>`,
      );
  });
  parts.push(
    `<line x1="${left}" x2="${width - right}" y1="${top + plotHeight}" y2="${top + plotHeight}" stroke="#94a3b8"/>`,
  );
  goals.forEach((item) => {
    const lineY = y(item.goal).toFixed(1);
    const atLeft = item.key === "services";
    parts.push(
      `<line x1="${left}" x2="${width - right}" y1="${lineY}" y2="${lineY}" stroke="${GOAL_COLORS[item.key]}" stroke-width="1.6" stroke-dasharray="6 4"/>`,
      `<text x="${atLeft ? left + 4 : width - right - 4}" y="${(y(item.goal) - 4).toFixed(1)}" text-anchor="${atLeft ? "start" : "end"}" class="goal" fill="${GOAL_COLORS[item.key]}">${escapeHtml(
        `Meta diária ${item.label}: ${decimal(item.goal)}`,
      )}</text>`,
    );
  });
  return `<svg viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="Realizado por dia e meta diária">${parts.join("")}</svg>`;
}

function dailyChartFigure(title: string, chart: SummaryDailyChart) {
  const goalText = (goal: number | null) =>
    goal === null ? "sem meta" : `meta ${decimal(goal)}/dia`;
  const item = (color: string, text: string) =>
    `<span><i style="background:${color}"></i>${escapeHtml(text)}</span>`;
  const legend = `<p class="legend">${item(
    SERVICES_COLOR,
    `${chart.servicesLabel} · ${goalText(chart.goals.services)}`,
  )}${item(VCG_COLOR, `${chart.vcgLabel} · ${goalText(chart.goals.vcg)}`)}${
    chart.goals.total !== null
      ? item(GOAL_COLORS.total, `Total · ${goalText(chart.goals.total)}`)
      : ""
  }</p>`;
  return `<figure class="daily"><h3>${escapeHtml(title)}</h3>${legend}${
    chart.days.length
      ? dailyChartSvg(chart)
      : `<p class="note">Sem produção no período.</p>`
  }</figure>`;
}

function dailySection(daily: SummaryReportData["daily"]) {
  return `<section class="block s-daily daily-section"><h2>Evolução diária e meta</h2><p class="note lead">Linhas tracejadas: meta diária de cada frente = meta do mês ÷ dias úteis do mês (segunda a sexta).</p>${dailyChartFigure(
    "Vendas por dia",
    daily.sales,
  )}${dailyChartFigure("Implantações por dia", daily.implantation)}${dailyChartFigure(
    "Termos aplicados por dia",
    daily.terms,
  )}</section>`;
}

function billingSection(
  billing: SummaryReportData["billing"],
  fronts: SummaryImplantationFront[],
) {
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
  return `<section class="block s-billing"><h2>Faturamento</h2><div class="kpis">${kpi(
    "Implantações · valor total faturado",
    currency(billing.implantationValue),
    plural(billing.implantationLaunches, "lançamento", "lançamentos"),
  )}${kpi(
    "Termos · valor total faturado",
    currency(billing.termsValue),
    plural(billing.termsCount, "termo faturado", "termos faturados"),
  )}</div><h3>Situação das implantações finalizadas</h3>${table(
    ["Frente", "Implantadas", "Faturadas", "Social", "% Social", "Sem cadastro"],
    rows,
  )}</section>`;
}

function vcgSection(vcg: SummaryReportData["vcg"]) {
  const teams = vcg.teams.map((team) => [
    team.name,
    number(team.visited),
    number(team.results),
    percent(team.effectiveness),
  ]);
  return `<section class="block s-vcg"><h2>Cadastro e Venda VCG</h2><div class="kpis">${kpi(
    "O.S. percorridas",
    number(vcg.visited),
  )}${kpi("Resultado", number(vcg.results))}${kpi(
    "Efetividade",
    percent(vcg.effectiveness),
    "Resultado ÷ O.S. percorridas",
  )}</div><h3>Venda faturável VCG</h3>${table(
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
  )}${
    teams.length
      ? `<h3>Equipes</h3>${table(["Equipe", "O.S. percorridas", "Resultado", "Efetividade"], teams)}`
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
section { margin-top: 16px; break-inside: avoid; page-break-inside: avoid; }
/* Cada assunto (aba do painel) num quadro próprio, com faixa de título e cor
   de destaque, para as seções não se misturarem na leitura. */
section.block { --accent: #0b3b66; --band: #eef4f9; border: 1px solid #cbd5e1; border-left: 5px solid var(--accent); border-radius: 8px; padding: 0 12px 12px; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
section.block > h2 { margin: 0 -12px 10px; padding: 7px 12px; border-bottom: 1px solid #dbe3ec; border-radius: 0 7px 0 0; background: var(--band); color: var(--accent); }
section.s-daily { --accent: #146b88; --band: #ecf6f9; }
section.s-billing { --accent: #047857; --band: #ecfdf5; }
section.s-vcg { --accent: #0f766e; --band: #effcfa; }
section.s-insights { --accent: #b45309; --band: #fffbeb; }
section.daily-section { break-inside: auto; page-break-inside: auto; }
figure.daily { margin: 0 0 8px; break-inside: avoid; page-break-inside: avoid; }
figure.daily h3 { margin-top: 6px; }
figure.daily svg { display: block; }
svg .axis { font-size: 8px; fill: #64748b; }
svg .value { font-size: 7.5px; font-weight: 700; }
svg .goal { font-size: 8.5px; font-weight: 400; stroke: #fff; stroke-width: 2.5px; paint-order: stroke; stroke-linejoin: round; }
.legend { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; margin: 0 0 2px; color: #334155; font-size: 9.5px; }
.legend i { display: inline-block; width: 9px; height: 9px; margin-right: 4px; border-radius: 2px; vertical-align: -1px; }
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
  )} · ${escapeHtml(number(data.businessDaysRemaining))} dias úteis restantes no mês</p></header>${productionSection(data.production)}${dailySection(data.daily)}${billingSection(data.billing, data.implantationFronts)}${vcgSection(data.vcg)}${insightsSection(
    data.insights,
  )}</main></body></html>`;
}
