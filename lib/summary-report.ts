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
  MATRIX_PALETTE,
  type DailyMatrixGoals,
  type DailyMatrixInput,
} from "./daily-matrix";
import { currency, decimal, missingToGoal, number, percent } from "./summary-format";

export type SummaryFrontSplit = { services: number; vcg: number; total: number };

export type SummaryImplantationFront = {
  name: string;
  // O total implantado da frente, o mesmo do quadro Resultado.
  implanted: number;
  // As que faturaram e não são Social.
  billed: number;
  // Todo o Social, tenha faturado ou não: a matrícula Social conta só aqui.
  social: number;
  withoutRegistration: number;
};

// Meta diária de cada frente (meta do mês ÷ dias úteis); `total` só vem
// quando o Metas.xlsx não abre a meta por frente.
export type SummaryDailyGoals = DailyMatrixGoals;

// A produção por dia de um serviço, com a meta do mês e os dias úteis dele: o
// mesmo modelo da matriz que o painel mostra.
export type SummaryDailyChart = DailyMatrixInput;

// A meta do mês de cada frente (Metas.xlsx); null na frente sem meta.
export type SummaryFrontGoals = { services: number | null; vcg: number | null };

// As árvores dos totais de Vendas, Implantações e Termos, do "Baixar PDF 2" (pedido do usuário,
// 14/10/2026: "nesse pdf os números totais de Vendas, Implantações e termos devem vir no formato das
// árvores que estão nas abas"). São os mesmos nós e números das árvores das abas (sem o "+" por
// cidade); o PDF 1 não as lê.
export type SummaryTreeTone = "green" | "amber" | "blue" | "rose" | "slate";
export type SummaryTreeLeaf = {
  label: string;
  value: number;
  tone: SummaryTreeTone;
  // Linhas menores embaixo da folha (as etapas do Backlog das vendas).
  children?: { label: string; value: number }[];
};
export type SummaryTreeBranch = {
  label: string;
  value: number;
  // A cor do nó: azul claro (Comercial, Serviços) ou verde claro (Base Faturável, VCG).
  front: "services" | "vcg";
  leaves: SummaryTreeLeaf[];
};
export type SummaryTree = {
  label: string;
  total: number;
  branches: SummaryTreeBranch[];
  // Um número à parte, fora do total (a Venda Outros Canais).
  apart?: { label: string; value: number; note: string };
};
export type SummaryTrees = {
  sales: SummaryTree;
  implantation: SummaryTree;
  terms: SummaryTree;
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
    // A meta das vendas de outros canais (Metas.xlsx; pedido do usuário, 15/10/2026): fora da meta
    // total, como a própria venda de outros canais. null/ausente = sem meta cadastrada.
    otherChannelGoal?: number | null;
    // A meta total do mês de cada indicador (Metas.xlsx); null sem meta.
    goals: { sales: number | null; implantation: number | null; terms: number | null };
    // A meta do mês de cada frente, só para o texto do WhatsApp dizer "Serviços 215 · VCG 270 ·
    // Total 485" (pedido do usuário, 14/10/2026). O PDF não a lê: ele segue como estava.
    frontGoals?: {
      sales: SummaryFrontGoals;
      implantation: SummaryFrontGoals;
      terms: SummaryFrontGoals;
    };
  };
  // As árvores dos totais, só para o "Baixar PDF 2". O PDF 1 não as lê.
  trees?: SummaryTrees;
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
    // O que o Serviço Avulso já constatou como Social.
    social: number;
    // O que ainda não faturou. Faturadas + Social + Backlog = faturable.
    backlog: number;
  };
};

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

// O quadro Resultado de cada serviço, no "Modelo A" que o usuário escolheu (15/10/2026: "Me mostre um
// modelo que separa o que falta para atingir a meta de cada um. Aqui está tudo junto." e, vendo os
// modelos, "Esse! Pode implementar nos dois PDF"): uma linha por frente e uma para o Total, com
// Realizado, Meta, A Realizar e A Realizar (%) de cada uma. Antes era uma linha só, com o "A Realizar"
// do total e as metas em colunas.
//
// A meta de cada frente e o Total vêm do Metas.xlsx: a frente sem meta diz "Sem meta" e não tem
// "A Realizar" (—); a de meta zero mostra 0 e também não tem "A Realizar". O Total segue sendo a meta
// total menos o total realizado (como o painel conta): se uma frente passa da própria meta, a linha dela
// diz "Meta atingida" e o que passou abate no Total, então a soma das linhas pode ficar acima do Total.
// As vendas de outros canais, quando o Metas.xlsx traz a meta delas (pedido do usuário, 15/10/2026: "Coloquei
// nas metas também a meta de Vendas de Outros canais. Coloque no Painel e nos pdf"), viram uma linha comum do
// quadro, igual a Comercial e VCG, e entram no Total. Sem meta, nada muda (o PDF 1 segue com a linha
// "Outros canais: N · fora do total" embaixo do quadro, e o PDF 2 com o cartão ao lado da meta).
type SummaryOtherChannels = { label: string; value: number; goal?: number | null };
function goalRows(
  labels: [string, string],
  split: SummaryFrontSplit,
  goal: number | null,
  frontGoals?: SummaryFrontGoals,
  other?: SummaryOtherChannels,
) {
  const frontRow = (label: string, realized: number, frontGoal: number | null | undefined) => {
    const missing = missingToGoal(realized, frontGoal ?? null);
    return `<tr><td>${escapeHtml(label)}</td><td class="n">${escapeHtml(number(realized))}</td><td class="n goal">${escapeHtml(
      frontGoal === null || frontGoal === undefined ? "Sem meta" : number(frontGoal),
    )}</td><td class="n v">${escapeHtml(missing.missing)}</td><td class="n">${escapeHtml(missing.share)}</td></tr>`;
  };
  // Outros canais, quando o Metas.xlsx traz a meta dele, é uma linha comum do quadro, igual a Comercial e
  // VCG (pedido do usuário, 15/10/2026: "Não coloque outros canais separado nos pdf. Coloque como uma linha
  // comum"), e o Total soma as três linhas: 93 + 21 + 2 realizados contra 200 + 80 + 15 = 295 de meta.
  const otherGoal = other?.goal ?? null;
  const hasOther = other !== undefined && otherGoal !== null;
  const totalRealized = split.total + (hasOther ? other.value : 0);
  const totalGoal = goal !== null && hasOther ? goal + otherGoal : goal;
  const total = missingToGoal(totalRealized, totalGoal);
  return `${frontRow(labels[0], split.services, frontGoals?.services)}${frontRow(
    labels[1],
    split.vcg,
    frontGoals?.vcg,
  )}${hasOther ? frontRow(other.label, other.value, otherGoal) : ""}<tr class="total"><td>Total</td><td class="n">${escapeHtml(
    number(totalRealized),
  )}</td><td class="n goal">${escapeHtml(total.goal)}</td><td class="n v">${escapeHtml(
    total.missing,
  )}</td><td class="n">${escapeHtml(total.share)}</td></tr>`;
}
function goalTable(
  labels: [string, string],
  split: SummaryFrontSplit,
  goal: number | null,
  frontGoals?: SummaryFrontGoals,
  className = "",
  other?: SummaryOtherChannels,
) {
  return `<table${className ? ` class="${className}"` : ""}><thead><tr><th>Frente</th><th class="n">Realizado</th><th class="n">Meta</th><th class="n">A Realizar</th><th class="n">A Realizar (%)</th></tr></thead><tbody>${goalRows(
    labels,
    split,
    goal,
    frontGoals,
    other,
  )}</tbody></table>`;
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
  // A meta do mês separada por frente, quando o Metas.xlsx a traz (pedido do usuário, 14/10/2026):
  // "Meta de out/26: Serviços 215 · VCG 270 · Total 485 ÷ 22 dias úteis".
  const monthFronts = chart.frontMonthGoals;
  const monthGoalText =
    monthFronts && (monthFronts.services !== null || monthFronts.vcg !== null)
      ? `${chart.servicesLabel} ${
          monthFronts.services === null ? "sem meta" : number(monthFronts.services)
        } · ${chart.vcgLabel} ${
          monthFronts.vcg === null ? "sem meta" : number(monthFronts.vcg)
        } · Total ${number(goal.monthGoal)}`
      : number(goal.monthGoal);
  return `<div class="goal-banner"><strong>${escapeHtml(decimal(goal.total))}</strong><span class="what">por dia útil<small>Meta de ${escapeHtml(
    chart.goalMonthLabel,
  )}: ${escapeHtml(monthGoalText)} ÷ ${escapeHtml(number(goal.businessDays))} dias úteis</small></span><span class="fronts">${front(
    chart.servicesLabel,
    goal.services,
    MATRIX_PALETTE.services.accent,
  )}${front(chart.vcgLabel, goal.vcg, MATRIX_PALETTE.vcg.accent)}</span></div>`;
}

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
    const frontRow = (key: "services" | "vcg", label: string) =>
      `<tr><th class="lab"><i style="background:${MATRIX_PALETTE[key].accent}"></i>${escapeHtml(label)}</th>${columns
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
      frontRow("services", chart.servicesLabel),
      frontRow("vcg", chart.vcgLabel),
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

// ---- O "Baixar PDF 2": os totais no formato das árvores das abas -----------------------------
// O nó do total à esquerda → os nós do meio (Serviços e VCG; Comercial e Base Faturável) → as
// situações à direita, ligados por traços, só com nomes e números, como nas abas.
const treeLeaf = (leaf: SummaryTreeLeaf) =>
  `<li class="t-leaf ${leaf.tone}"><span class="t-leaf-row"><i></i><span>${escapeHtml(
    leaf.label,
  )}</span><em></em><b>${escapeHtml(number(leaf.value))}</b></span>${
    leaf.children?.length
      ? `<ul class="t-sub">${leaf.children
          .map(
            (child) =>
              `<li><span>${escapeHtml(child.label)}</span><b>${escapeHtml(number(child.value))}</b></li>`,
          )
          .join("")}</ul>`
      : ""
  }</li>`;

// O desenho da árvore e, à parte, o número fora do total (se houver), para a meta ficar ao lado dele.
function treeHtml(tree: SummaryTree) {
  const branches = tree.branches
    .map(
      (branch) =>
        `<div class="t-branch"><div class="t-node ${branch.front}"><span>${escapeHtml(
          branch.label,
        )}</span><b>${escapeHtml(number(branch.value))}</b></div>${
          branch.leaves.length
            ? `<ul class="t-leaves">${branch.leaves.map(treeLeaf).join("")}</ul>`
            : ""
        }</div>`,
    )
    .join("");
  const apart = tree.apart
    ? `<div class="t-apart"><span>${escapeHtml(tree.apart.label)}</span><b>${escapeHtml(
        number(tree.apart.value),
      )}</b><small>${escapeHtml(tree.apart.note)}</small></div>`
    : "";
  return {
    tree: `<div class="tree"><div class="t-root"><small>${escapeHtml(tree.label)}</small><b>${escapeHtml(
      number(tree.total),
    )}</b></div><div class="t-branches">${branches}</div></div>`,
    apart,
  };
}

// A meta e o que falta realizar, embaixo da árvore: o mesmo "Modelo A" do quadro Resultado do PDF 1
// (uma linha por frente e o Total), ao lado do número fora do total quando existe.
function goalsTable(
  labels: [string, string],
  split: SummaryFrontSplit,
  goal: number | null,
  frontGoals?: SummaryFrontGoals,
  other?: SummaryOtherChannels,
) {
  return goalTable(labels, split, goal, frontGoals, "goals-only", other);
}

// O quadro do serviço no PDF 2: a árvore (o nome dela já é o título) e, embaixo, a meta e o que falta
// realizar, com o número fora do total ao lado da meta quando existe.
function treePart(
  tree: SummaryTree,
  labels: [string, string],
  split: SummaryFrontSplit,
  goal: number | null,
  frontGoals?: SummaryFrontGoals,
  other?: SummaryOtherChannels,
) {
  const drawn = treeHtml(tree);
  // Com a meta de Outros canais, ele é uma linha do quadro (e entra no Total): o cartão "fora do total" sai.
  const apart = other && (other.goal ?? null) !== null ? "" : drawn.apart;
  return `<div class="part">${drawn.tree}<div class="t-foot">${apart}${goalsTable(
    labels,
    split,
    goal,
    frontGoals,
    other,
  )}</div></div>`;
}

function resultPart(
  labels: [string, string],
  split: SummaryFrontSplit,
  goal: number | null,
  other?: SummaryOtherChannels,
  frontGoals?: SummaryFrontGoals,
) {
  // O número fora do total (hoje, as vendas de outros canais) fica numa linha embaixo do quadro; quando
  // o Metas.xlsx traz a meta dele, vira uma linha do próprio quadro (realizado, meta e A Realizar).
  return `<div class="part"><h3>Resultado</h3>${goalTable(labels, split, goal, frontGoals, "", other)}${
    other && (other.goal ?? null) === null
      ? `<p class="outros">${escapeHtml(other.label)}: <b>${escapeHtml(number(other.value))}</b> · fora do total</p>`
      : ""
  }</div>`;
}

function salesSection(data: SummaryReportData, asTrees = false) {
  const { production, daily } = data;
  const result =
    asTrees && data.trees
      ? treePart(
          data.trees.sales,
          ["Comercial", "Faturável (VCG)"],
          production.sales,
          production.goals.sales,
          production.frontGoals?.sales,
          // O número fora do total já está no quadro ao lado da árvore; só a meta dele entra na tabela.
          { label: "Outros canais", value: production.otherChannelSales, goal: production.otherChannelGoal },
        )
      : resultPart(
          ["Comercial", "Faturável (VCG)"],
          production.sales,
          production.goals.sales,
          // As vendas de outros canais ficam numa coluna à parte: não somam no total.
          { label: "Outros canais", value: production.otherChannelSales, goal: production.otherChannelGoal },
          production.frontGoals?.sales,
        );
  return `<section class="block s-sales"><h2>Vendas</h2>${result}${dailyMatrix(
    "Vendas por dia",
    daily.sales,
  )}</section>`;
}

function implantationSection(data: SummaryReportData, asTrees = false) {
  const { production, daily, billing, implantationFronts: fronts } = data;
  const sum = (key: keyof Omit<SummaryImplantationFront, "name">) =>
    fronts.reduce((total, front) => total + front[key], 0);
  // As Faturadas e o Social em % do total implantado da frente.
  const row = (name: string, front: Omit<SummaryImplantationFront, "name">) => [
    name,
    number(front.implanted),
    number(front.billed),
    front.implanted ? percent(front.billed / front.implanted) : "—",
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
  const result =
    asTrees && data.trees
      ? treePart(
          data.trees.implantation,
          ["Serviços", "VCG"],
          production.implantation,
          production.goals.implantation,
          production.frontGoals?.implantation,
        )
      : resultPart(
          ["Serviços", "VCG"],
          production.implantation,
          production.goals.implantation,
          undefined,
          production.frontGoals?.implantation,
        );
  return `<section class="block s-impl"><h2>Implantações</h2>${result}${dailyMatrix(
    "Implantações por dia",
    daily.implantation,
  )}<div class="part">${billingCard(
    "Implantações · valor total faturado",
    currency(billing.implantationValue),
    billing.implantationLaunches,
    billing.implantationLaunches === 1 ? "lançamento" : "lançamentos",
  )}</div>${
    // No PDF 2 a situação (Implantadas, Faturadas, Social e Sem cadastro) já está na árvore, que traz
    // os mesmos números por frente; o quadro com as duas % é só do PDF 1.
    asTrees && data.trees
      ? ""
      : `<div class="part"><h3>Situação das implantações finalizadas</h3>${table(
          [
            "Frente",
            "Implantadas",
            "Faturadas",
            "% Faturadas",
            "Social",
            "% Social",
            "Sem cadastro",
          ],
          rows,
        )}</div>`
  }</section>`;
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

function termsSection(data: SummaryReportData, asTrees = false) {
  const { production, daily, billing } = data;
  const result =
    asTrees && data.trees
      ? treePart(
          data.trees.terms,
          ["Serviços", "VCG"],
          production.terms,
          production.goals.terms,
          production.frontGoals?.terms,
        )
      : resultPart(
          ["Serviços", "VCG"],
          production.terms,
          production.goals.terms,
          undefined,
          production.frontGoals?.terms,
        );
  return `<section class="block s-terms"><h2>Termos</h2>${result}${dailyMatrix(
    "Termos aplicados por dia",
    daily.terms,
  )}${termsByFrontTable(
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
td.goal { color: #475569; }
.outros { margin: 3px 0 0; font-size: 9px; color: #64748b; }
.outros b { color: #475569; }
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
.note { margin: 6px 0 0; }
.note { color: #475569; }
.note.lead { margin: 0 0 4px; }
@media print {
  body { background: #fff; }
  .toolbar { display: none; }
  main { max-width: none; margin: 0; padding: 0; }
}
`;

// O desenho das árvores do "Baixar PDF 2", só nele.
const TREE_STYLES = `
.tree { display: flex; align-items: center; margin: 4px 0 6px; break-inside: avoid; page-break-inside: avoid; }
.t-root { flex: 0 0 auto; width: 112px; padding: 6px 8px; border: 1px solid #b9cde0; border-radius: 9px; background: #eaf2f8; text-align: center; }
.t-root small { display: block; font-size: 8px; font-weight: 700; letter-spacing: .12em; color: #0b3b66; }
.t-root b { display: block; font-size: 24px; line-height: 1.1; color: #0b3b66; font-variant-numeric: tabular-nums; }
.t-branches { position: relative; flex: 1; min-width: 0; margin-left: 20px; padding-left: 14px; border-left: 2px solid #cbd5e1; display: flex; flex-direction: column; gap: 6px; }
.t-branches::before { content: ""; position: absolute; left: -20px; top: 50%; width: 18px; border-top: 2px solid #cbd5e1; }
.t-branch { position: relative; display: flex; align-items: center; }
.t-branch::before { content: ""; position: absolute; left: -14px; top: 50%; width: 12px; border-top: 2px solid #cbd5e1; }
.t-node { flex: 0 0 auto; width: 104px; padding: 4px 8px; border: 1px solid; border-radius: 8px; }
.t-node.services { border-color: #bfd9ee; background: #f0f7fc; color: #0b3b66; }
.t-node.vcg { border-color: #b7e4d0; background: #effaf4; color: #065f46; }
.t-node span { display: block; font-size: 9px; font-weight: 700; }
.t-node b { display: block; font-size: 18px; line-height: 1.15; font-variant-numeric: tabular-nums; }
.t-leaves { position: relative; flex: 1; min-width: 0; margin: 0 0 0 22px; padding: 0 0 0 12px; list-style: none; border-left: 2px solid #cbd5e1; display: flex; flex-direction: column; gap: 2px; }
.t-leaves::before { content: ""; position: absolute; left: -22px; top: 50%; width: 20px; border-top: 2px solid #cbd5e1; }
.t-leaf { position: relative; padding: 0 7px; border: 1px solid #e2e8f0; border-radius: 6px; background: #fff; }
.t-leaf::before { content: ""; position: absolute; left: -14px; top: 9px; width: 12px; border-top: 2px solid #cbd5e1; }
.t-leaf-row { display: flex; align-items: baseline; gap: 6px; font-size: 10px; }
.t-leaf-row i { flex: 0 0 auto; width: 7px; height: 7px; border-radius: 50%; background: #94a3b8; align-self: center; }
.t-leaf-row em { flex: 1; border-bottom: 1px dotted #cbd5e1; transform: translateY(-3px); }
.t-leaf-row b { font-size: 12px; font-variant-numeric: tabular-nums; }
.t-leaf.green i { background: #10b981; } .t-leaf.green b { color: #047857; }
.t-leaf.amber i { background: #f59e0b; } .t-leaf.amber b { color: #b45309; }
.t-leaf.blue i { background: #2f75b5; } .t-leaf.blue b { color: #0b3b66; }
.t-leaf.rose i { background: #f43f5e; } .t-leaf.rose b { color: #be123c; }
.t-leaf.slate i { background: #94a3b8; } .t-leaf.slate b { color: #475569; }
.t-sub { margin: 1px 0 1px 10px; padding: 0 0 0 8px; list-style: none; border-left: 2px solid #e2e8f0; }
.t-sub li { display: flex; justify-content: space-between; gap: 8px; font-size: 8.5px; color: #64748b; }
.t-sub b { color: #334155; font-variant-numeric: tabular-nums; }
.t-foot { display: flex; align-items: stretch; gap: 14px; margin-top: 4px; }
.t-apart { flex: 0 0 auto; display: flex; flex-direction: column; justify-content: center; padding: 3px 10px; border: 1px solid #e2e8f0; border-radius: 8px; background: #fff; }
.t-apart span { display: block; font-size: 9px; font-weight: 700; color: #334155; }
.t-apart b { font-size: 16px; color: #0b3b66; font-variant-numeric: tabular-nums; }
.t-apart small { display: block; font-size: 8px; color: #64748b; }
table.goals-only { width: auto; flex: 1; margin: 0; }
/* No PDF 2 o quadro de metas fica mais baixo (letra e espaços menores): com uma linha por frente ele é
   mais alto que a faixa de antes, e a folha tem de continuar fechando em 2 páginas A4. */
table.goals-only th, table.goals-only td { padding: 0 6px; line-height: 1.15; }
table.goals-only td { font-size: 10px; }
`;

function renderReport(data: SummaryReportData, title: string, asTrees: boolean) {
  const heading = asTrees ? "Resumo executivo · versão em árvores" : "Resumo executivo";
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(
    title,
  )}</title><style>${STYLES}${asTrees ? TREE_STYLES : ""}</style></head><body><nav class="toolbar" aria-label="Ações do relatório"><strong>${heading}</strong><button type="button" data-action="print">Imprimir / Salvar PDF</button><button type="button" data-action="close">Voltar ao painel</button></nav><main><header><p class="brand">Interior Lagos · Painel Executivo</p><h1>Resumo executivo</h1><p>${data.filters
    .map(escapeHtml)
    .join(" · ")}</p><p>Gerado em ${escapeHtml(
    data.generatedAt.toLocaleString("pt-BR"),
  )} · ${escapeHtml(number(data.businessDaysRemaining))} dias úteis restantes no mês</p></header>${salesSection(
    data,
    asTrees,
  )}${implantationSection(data, asTrees)}${vcgSection(data.vcg)}${termsSection(data, asTrees)}</main></body></html>`;
}

export function buildSummaryReportHtml(data: SummaryReportData, title: string) {
  return renderReport(data, title, false);
}

// O "Baixar PDF 2": o mesmo resumo, com os totais de Vendas, Implantações e Termos no formato das
// árvores das abas (pedido do usuário, 14/10/2026). Sem as árvores nos dados, cai no quadro Resultado.
export function buildSummaryReportTreesHtml(data: SummaryReportData, title: string) {
  return renderReport(data, title, true);
}
