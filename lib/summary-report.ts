// O PDF do painel é um resumo de números, montado a partir dos MESMOS campos
// que os cards da tela mostram — nenhum número do PDF tem fonte própria, para
// que painel e PDF batam sempre. Sem listas de casos e cada número aparece uma
// única vez, na seção a que pertence. Cada serviço (Vendas, Implantações e
// Termos) é um bloco só, na ordem em que a operação lê: o resultado contra a
// meta e o que é próprio do serviço — o faturamento, a situação das implantações,
// os termos por frente de serviço. Sem a produção dia a dia e sem o bloco Cadastro e
// Venda VCG (pedido do usuário, 15/10/2026: "Nos pdf, tire o acompanhamento por dia
// e o Cadastro e Venda VCG"); as duas coisas seguem no painel.

import { type DailyMatrixGoals, type DailyMatrixInput } from "./daily-matrix";
import { RECOVERY_LABEL, currency, missingToGoal, number, percent } from "./summary-format";

// `recovery` (só nos Termos; pedido do usuário, 07/12/2026: "Está faltando o Recuperação de cortados no resumo por
// frente"): a Recuperação de Cortados, uma linha própria entre Serviços e VCG. Quando vem, `services` é Serviços SEM ela
// e as três somam `total`. Sem ela, o quadro é o de sempre (Serviços e VCG).
export type SummaryFrontSplit = { services: number; vcg: number; total: number; recovery?: number };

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
export type SummaryFrontGoals = { services: number | null; vcg: number | null; recovery?: number | null };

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
  // A cor do nó: azul claro (Comercial, Serviços), âmbar claro (Recuperação de Cortados) ou verde claro (Base
  // Faturável, VCG).
  front: "services" | "vcg" | "recovery";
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
  // Sem o bloco Vendas (pedido do usuário, 07/12/2026: "Aplica a mesma regra de Vendas nos PDFs da Leste", e depois "no
  // Copiar Resumo da Leste": o texto do WhatsApp também o lê): o painel da
  // Leste manda true quando o período não tem venda nem meta de venda, como a tela, que esconde Vendas nesse caso. Sem ele
  // (ou false), o PDF é o de sempre, byte a byte.
  hideSales?: boolean;
  // Interior Leste (pedido do usuário, 07/12/2026, com o print do quadro de Vendas da Leste, Comercial 0 · 0: "comercial não
  // precisa aparecer pois não tem nenhum dado"): a linha Comercial do quadro de Vendas (e o nó dela na árvore do PDF 2) só
  // aparece com venda comercial ou meta comercial maior que zero, e "Outros canais" só com venda ou meta. É a mesma regra da
  // árvore das vendas da tela da Leste. Sem ele, o quadro é o de sempre.
  hideEmptySalesFronts?: boolean;
  // Interior Leste (pedido do usuário, 10/12/2026, com os prints do quadro de Vendas do PDF da Leste — Faturável (VCG) 42 · 0,
  // Total 42 · Sem meta e "Outros canais: 29 · fora do total" embaixo — e da tabela de metas da página inicial: "Coloque outros
  // canais em baixo de Faturável e traga as metas todas zeradas no pdf e na página inicial também"): no quadro de Vendas, a meta
  // que falta no Metas.xlsx (Comercial, VCG, Outros canais e o Total) vale 0 e Outros canais é uma linha comum logo abaixo do
  // Faturável (VCG), somando no Total (42 + 29 = 71, o Total da página inicial). A linha de Outros canais sem venda e sem meta
  // continua fora (hideEmptySalesFronts). Sem ele, o quadro é o de sempre.
  zeroMissingSalesGoals?: boolean;
  // "Interior Lagos" ou "Interior Leste" (o botão do cabeçalho do painel). Sem ele, o PDF diz Interior Lagos, como
  // sempre disse.
  regionLabel?: string;
  // A região do painel, só para a cor do cabeçalho: "leste" pinta o cabeçalho de lilás (veja LESTE_HEADER_STYLES).
  // Sem ela, ou "lagos", o PDF é o de sempre, byte a byte.
  region?: "lagos" | "leste";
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
    // Os pendentes da Venda Outros Canais (pedido do usuário, 10/12/2026, com o print do quadro Resultado de Vendas:
    // "Coloque os pendentes no pdf de uma forma limpa" e "Eles não entram na conta"; no mesmo dia, só na Leste e sem as
    // Exoc): uma linha discreta ao lado do título "Resultado" do quadro de Vendas. Não somam no realizado, no Total nem no
    // A Realizar. Só as contagens. Sem pendente (ou sem o campo), o PDF é o de antes, byte a byte.
    otherChannelPending?: { total: number; notScheduled: number; scheduled: number };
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
    // Troca de titularidade (27/10/2026): a matrícula já tinha hidrômetro antes da O.S. e o nome foi incluído ou
    // modificado, então não vai faturar. Fica fora do Backlog; o PDF e o texto não a desenham, só a árvore do PDF 2.
    ownerChange: number;
    // O que ainda não faturou. Faturadas + Social + Troca de titularidade + Backlog = faturable.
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
  labels: [string | null, string],
  split: SummaryFrontSplit,
  goal: number | null,
  frontGoals?: SummaryFrontGoals,
  other?: SummaryOtherChannels,
  showZeroTotal = false,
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
  // No quadro de Vendas da Leste (zeroMissingSalesGoals), a meta total zero mostra 0, como a da frente; fora dele, segue
  // "Sem meta", como sempre.
  const totalGoalLabel = showZeroTotal && totalGoal === 0 ? number(0) : total.goal;
  // A Recuperação de Cortados (só nos Termos) é uma linha entre Serviços e VCG; o Total não muda (ela já está nele).
  const recovery =
    split.recovery === undefined ? "" : frontRow(RECOVERY_LABEL, split.recovery, frontGoals?.recovery);
  // Sem rótulo, a primeira frente não tem linha (Comercial sem dado na Leste); o Total continua o mesmo.
  return `${labels[0] === null ? "" : frontRow(labels[0], split.services, frontGoals?.services)}${recovery}${frontRow(
    labels[1],
    split.vcg,
    frontGoals?.vcg,
  )}${hasOther ? frontRow(other.label, other.value, otherGoal) : ""}<tr class="total"><td>Total</td><td class="n">${escapeHtml(
    number(totalRealized),
  )}</td><td class="n goal">${escapeHtml(totalGoalLabel)}</td><td class="n v">${escapeHtml(
    total.missing,
  )}</td><td class="n">${escapeHtml(total.share)}</td></tr>`;
}
function goalTable(
  labels: [string | null, string],
  split: SummaryFrontSplit,
  goal: number | null,
  frontGoals?: SummaryFrontGoals,
  className = "",
  other?: SummaryOtherChannels,
  showZeroTotal = false,
) {
  return `<table${className ? ` class="${className}"` : ""}><thead><tr><th>Frente</th><th class="n">Realizado</th><th class="n">Meta</th><th class="n">A Realizar</th><th class="n">A Realizar (%)</th></tr></thead><tbody>${goalRows(
    labels,
    split,
    goal,
    frontGoals,
    other,
    showZeroTotal,
  )}</tbody></table>`;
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
  labels: [string | null, string],
  split: SummaryFrontSplit,
  goal: number | null,
  frontGoals?: SummaryFrontGoals,
  other?: SummaryOtherChannels,
  showZeroTotal = false,
) {
  return goalTable(labels, split, goal, frontGoals, "goals-only", other, showZeroTotal);
}

// O quadro do serviço no PDF 2: a árvore (o nome dela já é o título) e, embaixo, a meta e o que falta
// realizar, com o número fora do total ao lado da meta quando existe.
function treePart(
  tree: SummaryTree,
  labels: [string | null, string],
  split: SummaryFrontSplit,
  goal: number | null,
  frontGoals?: SummaryFrontGoals,
  other?: SummaryOtherChannels,
  showZeroTotal = false,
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
    showZeroTotal,
  )}</div></div>`;
}

function resultPart(
  labels: [string | null, string],
  split: SummaryFrontSplit,
  goal: number | null,
  other?: SummaryOtherChannels,
  frontGoals?: SummaryFrontGoals,
  pending = "",
  showZeroTotal = false,
) {
  // Os pendentes de Outros canais (só em Vendas) ficam na linha do título "Resultado", à direita: assim não aumentam a
  // altura do bloco e o PDF 1 continua numa folha só (embaixo do quadro, a linha passava a folha no caso mais pesado).
  const heading = pending ? `<div class="part-head"><h3>Resultado</h3>${pending}</div>` : "<h3>Resultado</h3>";
  // O número fora do total (hoje, as vendas de outros canais) fica numa linha embaixo do quadro; quando
  // o Metas.xlsx traz a meta dele, vira uma linha do próprio quadro (realizado, meta e A Realizar).
  return `<div class="part">${heading}${goalTable(labels, split, goal, frontGoals, "", other, showZeroTotal)}${
    other && (other.goal ?? null) === null
      ? `<p class="outros">${escapeHtml(other.label)}: <b>${escapeHtml(number(other.value))}</b> · fora do total</p>`
      : ""
  }</div>`;
}

// Os pendentes de Outros canais, no quadro de Vendas: o total e só as partes que existem, e o aviso de que não entram na
// conta. Sem pendente, nada.
function otherChannelPendingLine(pending: SummaryReportData["production"]["otherChannelPending"]) {
  if (!pending || !(pending.total > 0)) return "";
  // Cada parte fica inteira numa linha (a quebra, quando a coluna é estreita como no PDF em paisagem, é entre as partes).
  const part = (value: number, one: string, many: string) =>
    value > 0 ? ` · <span>${escapeHtml(number(value))} ${escapeHtml(value === 1 ? one : many)}</span>` : "";
  return `<p class="pendentes" data-other-pending-pdf><span>Pendentes de Outros canais <b>${escapeHtml(
    number(pending.total),
  )}</b></span>${part(pending.notScheduled, "não programada", "não programadas")}${part(
    pending.scheduled,
    "programada",
    "programadas",
  )} <i>não entram na conta</i></p>`;
}

function salesSection(data: SummaryReportData, asTrees = false) {
  const { production } = data;
  // Na Leste, a frente sem nenhum dado (nem venda nem meta) não aparece: Comercial e Outros canais (07/12/2026).
  const hideEmpty = data.hideEmptySalesFronts === true;
  const commercialEmpty =
    hideEmpty && production.sales.services === 0 && !((production.frontGoals?.sales?.services ?? 0) > 0);
  const otherEmpty = hideEmpty && production.otherChannelSales === 0 && !((production.otherChannelGoal ?? 0) > 0);
  const labels: [string | null, string] = [commercialEmpty ? null : "Comercial", "Faturável (VCG)"];
  // Na Leste, a meta de Vendas que falta vale 0, e com a meta (mesmo zero) Outros canais vira linha do quadro (10/12/2026).
  const zeroGoals = data.zeroMissingSalesGoals === true;
  const salesGoal = zeroGoals ? (production.goals.sales ?? 0) : production.goals.sales;
  const salesFrontGoals: SummaryFrontGoals | undefined = zeroGoals
    ? {
        ...production.frontGoals?.sales,
        services: production.frontGoals?.sales?.services ?? 0,
        vcg: production.frontGoals?.sales?.vcg ?? 0,
      }
    : production.frontGoals?.sales;
  const other: SummaryOtherChannels | undefined = otherEmpty
    ? undefined
    : {
        label: "Outros canais",
        value: production.otherChannelSales,
        goal: zeroGoals ? (production.otherChannelGoal ?? 0) : production.otherChannelGoal,
      };
  const pending = otherChannelPendingLine(production.otherChannelPending);
  const salesTree = data.trees?.sales;
  const tree =
    salesTree && hideEmpty
      ? {
          ...salesTree,
          branches: salesTree.branches.filter((branch) => !(commercialEmpty && branch.front === "services")),
          apart: otherEmpty ? undefined : salesTree.apart,
        }
      : salesTree;
  const result =
    asTrees && tree
      ? treePart(
          tree,
          labels,
          production.sales,
          salesGoal,
          salesFrontGoals,
          // O número fora do total já está no quadro ao lado da árvore; só a meta dele entra na tabela.
          other,
          zeroGoals,
        )
      : resultPart(
          labels,
          production.sales,
          salesGoal,
          // As vendas de outros canais ficam numa coluna à parte: não somam no total.
          other,
          salesFrontGoals,
          pending,
          zeroGoals,
        );
  // No PDF das árvores (fora de uso) não há o título "Resultado": os pendentes vão embaixo do quadro.
  return `<section class="block s-sales"><h2>Vendas</h2>${result}${asTrees && tree ? pending : ""}</section>`;
}

function implantationSection(data: SummaryReportData, asTrees = false) {
  const { production, billing, implantationFronts: fronts } = data;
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
  return `<section class="block s-impl"><h2>Implantações</h2>${result}<div class="part">${billingCard(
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
  const { production, billing } = data;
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
  return `<section class="block s-terms"><h2>Termos</h2>${result}${termsByFrontTable(
    data.termsByFront,
    data.termsUnmappedTeams,
  )}<div class="part">${billingCard(
    "Termos · valor total faturado",
    currency(billing.termsValue),
    billing.termsCount,
    billing.termsCount === 1 ? "termo faturado" : "termos faturados",
  )}</div></section>`;
}

const STYLES = `
@page { size: A4 portrait; margin: 12mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 11px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #1f2d3d; background: #f3f6f9; }
/* Padrão de cores dos painéis da empresa SÓ NO TOPO (pedido do usuário, 07/12/2026: "Aprovado, pode publicar e aplicar
   nos PDFs também" e, ao ver os PDFs com as tabelas pintadas: "Volte as cores que eram antes nos quadros e deixe essa cor
   nova somente nos topos"). A barra do alto e o cabeçalho da folha levam a cor da região: o Interior em azul-marinho
   #102840, faixa em degradê 135° #0B2447 → #14375E → #1B4A76; a Leste em ciano #0E7482, faixa #0E7482 → #16A5B8. Os quadros
   (Vendas, Implantações, Termos, tabelas, árvores) têm as cores de antes, iguais nas duas regiões. */
main { --marca: #102840; --topo: linear-gradient(135deg, #0b2447 0%, #14375e 50%, #1b4a76 100%); }
main.leste { --marca: #0e7482; --topo: linear-gradient(135deg, #0e7482 0%, #16a5b8 100%); }
.toolbar { position: sticky; top: 0; z-index: 1; display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 12px 16px; background: #102840; color: #fff; }
body.leste .toolbar { background: #0e7482; }
.toolbar strong { margin-right: auto; font-size: 14px; }
.toolbar button { border: 1px solid #8caac2; border-radius: 6px; padding: 8px 12px; font: 600 13px system-ui, sans-serif; cursor: pointer; }
.toolbar button:focus-visible { outline: 3px solid #176b9c; }
main { max-width: 794px; margin: 16px auto; padding: 28px 32px; background: #fff; }
header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 8px 12px 10px; margin-bottom: 4px; border-radius: 8px; background: var(--topo); color: #fff; }
h1 { margin: 2px 0 4px; font-size: 20px; color: #0b3b66; }
header h1 { color: #fff; }
header p { margin: 0; color: rgb(255 255 255 / 0.85); }
/* A região em destaque, à direita do título (pedido do usuário, 04/12/2026: "a gente vai ter que deixar mais claro
   que trata-se do PDF da leste… Pode botar bem grande… não precisa colocar interior Lagos ou interior leste. Pode
   botar Lagos e leste"). É o maior texto do cabeçalho. */
header .region-tag { flex: 0 0 auto; margin: 0; padding: 2px 16px; border: 2px solid #fff; border-radius: 10px; font-size: 30px; font-weight: 800; line-height: 1.15; letter-spacing: .08em; color: var(--marca); background: #fff; }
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
section.block { break-inside: avoid; page-break-inside: avoid; }
.part { break-inside: avoid; page-break-inside: avoid; }
h2 { margin: 0 0 8px; padding-bottom: 4px; border-bottom: 1px solid #cbd5e1; font-size: 14px; color: #0b3b66; }
h3 { margin: 6px 0 3px; font-size: 11px; color: #334155; break-after: avoid; page-break-after: avoid; }
.bill { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-top: 10px; padding: 9px 16px; border: 1px solid var(--accent); border-left-width: 5px; border-radius: 8px; background: var(--band); }
.bill-main span { display: block; font-size: 9.5px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--accent); }
.bill-main strong { display: block; margin-top: 1px; font-size: 25px; line-height: 1.1; color: var(--accent); font-variant-numeric: tabular-nums; }
.bill-count { text-align: right; }
.bill-count b { display: block; font-size: 17px; line-height: 1.1; color: var(--accent); font-variant-numeric: tabular-nums; }
.bill-count small { color: #475569; font-size: 9.5px; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th, td { padding: 2px 6px; border-bottom: 1px solid #e2e8f0; text-align: left; }
th { font-size: 9.5px; text-transform: uppercase; letter-spacing: .03em; color: #64748b; background: #f8fafc; }
.n { text-align: right; }
tr.total td { font-weight: 700; border-top: 1px solid #94a3b8; }
td.v { font-weight: 700; color: #0b3b66; }
td.goal { color: #475569; }
.outros { margin: 3px 0 0; font-size: 9px; color: #64748b; }
.outros b { color: #475569; }
.part-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; column-gap: 12px; margin: 6px 0 3px; }
.part-head h3 { margin: 0; }
.pendentes { margin: 0; padding-left: 6px; border-left: 2px solid #d97706; font-size: 9px; line-height: 1.3; color: #64748b; }
.pendentes b { color: #475569; }
.pendentes span, .pendentes i { white-space: nowrap; }
.pendentes i { font-style: normal; color: #94a3b8; margin-left: 4px; }
.t-foot + .pendentes, .part + .pendentes { margin-top: 4px; }
.part + .part { margin-top: 6px; }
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

// O PDF 1 numa folha A4 só (pedido do usuário, 15/10/2026: "Coloque tudo em uma folha só"). Sem as matrizes
// por dia, os três blocos ocupam 1040 px contra 1032 px úteis da folha: o último (Termos) ia inteiro para a
// segunda página. Na impressão o conteúdo todo encolhe 12% (zoom, que refaz o layout, então o texto continua
// nítido): cabe com folga até com 13 frentes de termos e 5 equipes sem frente (o pior caso medido cabia em
// 0,88; com 0,95 já passava). Só na impressão: a prévia na tela não muda. O PDF 2 (árvores) não leva isto.
const ONE_SHEET_STYLES = `
@media print { main { zoom: 0.88; } }
`;

// O cabeçalho do PDF da Interior Leste. Foi lilás (pedido do usuário, 04/12/2026: "na leste, coloca o roxozinho… Só lá
// em cima, no cabeçalho"); desde o padrão de cores da empresa (07/12/2026) as cores da Leste vêm das variáveis de
// main.leste (faixa do topo ciano, títulos e tabelas em ciano). Aqui fica só o que é da Leste fora da folha.
const LESTE_HEADER_STYLES = `
body.leste .toolbar { background: #0e7482; }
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
.t-node.recovery { border-color: #f3d19c; background: #fff8eb; color: #7c4a03; }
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

function isLesteReport(data: SummaryReportData) {
  return data.region === "leste" || /\bleste\b/i.test(data.regionLabel ?? "");
}

// O relatório de uma região: o cabeçalho (com a região em destaque) e os três blocos. Com `withSwitch` (o arquivo das
// duas regiões, buildSummaryReportSwitchHtml), a etiqueta da região vira o interruptor LAGOS | LESTE e o relatório ganha
// o id da região, que o interruptor mostra.
function reportMain(data: SummaryReportData, asTrees: boolean, withSwitch = false, withJump = false) {
  const leste = isLesteReport(data);
  // O nome da região, grande, no cabeçalho: "INTERIOR" ou "LESTE" (era "LAGOS"; pedido do usuário, 07/12/2026: "Mude de
  // Lagos para Interior").
  const tag = withSwitch
    ? `<nav class="region-switch" aria-label="Trocar de região"><a class="sw-lagos${leste ? "" : " on"}" href="#regiao-lagos"${leste ? "" : ' aria-current="page" data-region-tag'}>INTERIOR</a><a class="sw-leste${leste ? " on" : ""}" href="#regiao-leste"${leste ? ' aria-current="page" data-region-tag' : ""}>LESTE</a></nav>`
    : withJump
      ? // O PDF das duas regiões (buildSummaryReportBothHtml): embaixo da etiqueta, o botão que pula para a outra folha.
        `<div class="region-box"><p class="region-tag" data-region-tag>${leste ? "LESTE" : "INTERIOR"}</p><a class="region-jump" href="#regiao-${
          leste ? "lagos" : "leste"
        }" data-region-jump>${leste ? "‹ Ver INTERIOR" : "Ver LESTE ›"}</a></div>`
      : `<p class="region-tag" data-region-tag>${leste ? "LESTE" : "INTERIOR"}</p>`;
  const mainClass = [withSwitch ? "region-page" : "", leste ? "leste" : ""].filter(Boolean).join(" ");
  return `<main${withSwitch || withJump ? ` id="regiao-${leste ? "leste" : "lagos"}"` : ""}${mainClass ? ` class="${mainClass}"` : ""}><header${leste ? ' class="region-leste"' : ""}><div class="head-text"><h1>Painel Executivo</h1><p>${data.filters
    .map(escapeHtml)
    .join(" · ")}</p><p>Gerado em ${escapeHtml(
    data.generatedAt.toLocaleString("pt-BR"),
  )} · ${escapeHtml(number(data.businessDaysRemaining))} dias úteis restantes no mês</p></div>${tag}</header>${data.hideSales ? "" : salesSection(
    data,
    asTrees,
  )}${implantationSection(data, asTrees)}${termsSection(data, asTrees)}</main>`;
}

function reportDocument(title: string, heading: string, styles: string, mains: string, leste = false, fitSheet = false) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(
    title,
  )}</title><style>${styles}</style></head><body${leste ? ' class="leste"' : ""}${fitSheet ? " data-fit-sheet" : ""}><nav class="toolbar" aria-label="Ações do relatório"><strong>${heading}</strong><button type="button" data-action="print">Imprimir / Salvar PDF</button><button type="button" data-action="close">Voltar ao painel</button></nav>${mains}</body></html>`;
}

function renderReport(data: SummaryReportData, title: string, asTrees: boolean) {
  const heading = asTrees ? "Resumo executivo · versão em árvores" : "Resumo executivo";
  const leste = isLesteReport(data);
  return reportDocument(
    title,
    heading,
    `${STYLES}${asTrees ? TREE_STYLES : ONE_SHEET_STYLES}${leste ? LESTE_HEADER_STYLES : ""}`,
    reportMain(data, asTrees),
    leste,
  );
}

// As duas regiões num arquivo só, com um interruptor (pedido do usuário, 04/12/2026: "Preciso compartilhar um só PDF das
// duas superintendências… Primeiro o da Lagos como está e nele terá um botão para mudar para o da Leste" e, ao ver as duas
// folhas uma embaixo da outra: "Quero uma só folha e ao clicar no botão, aparece uma folha da outra superintendência. Como
// se fosse um interruptor."). Um PDF não troca o conteúdo da folha (todas as folhas ficam sempre à mostra), então é um
// arquivo de página (.html), que o painel baixa: abre com a folha da Lagos (o PDF 1 dela) e o interruptor LAGOS | LESTE no
// cabeçalho troca, na mesma folha, pela da Leste, e volta. É só CSS (:target), sem JavaScript: funciona no arquivo baixado,
// sem internet. A Leste vem antes no HTML para a regra "Leste escolhida esconde a Lagos" (~) funcionar sem :has(). Imprimir
// sai só a região que está na tela, numa folha A4 (o zoom do PDF 1), com a etiqueta dela no lugar do interruptor. Os PDFs
// de uma região só não mudam.
// A folha deitada, com os quadros em duas colunas (o PDF em paisagem e o arquivo das duas regiões no computador).
const LANDSCAPE_GRID = `
main { max-width: 1123px; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: auto auto 1fr; column-gap: 12px; align-items: start; }
main > header { grid-column: 1 / -1; }
main > section.s-sales, main > section.s-impl { grid-column: 1; }
main > section.s-terms { grid-column: 2; grid-row: 2 / span 2; }
main > section { margin-top: 8px; }
`;

const SWITCH_STYLES = `
.region-page { display: none; scroll-margin-top: 80px; }
#regiao-lagos { display: block; }
#regiao-leste:target { display: block; }
#regiao-leste:target ~ #regiao-lagos { display: none; }
.region-switch { flex: 0 0 auto; display: flex; border: 2px solid #cbd5e1; border-radius: 12px; overflow: hidden; background: #fff; }
.region-switch a { padding: 4px 16px; font-size: 26px; font-weight: 800; line-height: 1.15; letter-spacing: .08em; text-decoration: none; }
.region-switch a.sw-lagos { color: #102840; }
.region-switch a.sw-leste { color: #0e7482; }
.region-switch a.sw-lagos.on { background: #102840; color: #fff; }
.region-switch a.sw-leste.on { background: #0e7482; color: #fff; }
.region-switch a:not(.on):hover { background: #f1f5f9; }
/* A barra fixa do alto diz, no meio, de qual região é a folha na tela: "RESUMO LAGOS" ou "RESUMO LESTE" (pedido do usuário,
   04/12/2026: "O botão ficou duplicado! Coloque no meio dessa barra superior 'RESUMO LAGOS' quando for da lagos e 'RESUMO
   LESTE' quando for da leste… Esse botão de Lagos/Leste que está na barra pode tirar e deixa somente o que está no
   cabeçalho"). O interruptor fica só no cabeçalho da folha. A troca do título é por :has (a barra fica fora das folhas). */
.toolbar.switch-bar { justify-content: flex-end; min-height: 58px; }
.toolbar.switch-bar .tb-title { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); margin: 0; font-size: 18px; font-weight: 800; letter-spacing: .1em; white-space: nowrap; }
.toolbar.switch-bar button { white-space: nowrap; }
.toolbar .tb-leste { display: none; }
body:has(#regiao-leste:target) .toolbar .tb-lagos { display: none; }
body:has(#regiao-leste:target) .toolbar .tb-leste { display: inline; }
body:has(#regiao-leste:target) .toolbar { background: #0e7482; }
/* No celular (tela de toque) a folha aparece inteira, como um PDF na tela (viewport de 860 px, ver o <meta>), e por isso
   fica menor: a barra do alto cresce. */
@media (pointer: coarse) {
  .toolbar { padding: 16px 20px; gap: 16px; }
  .toolbar.switch-bar { min-height: 96px; }
  .toolbar.switch-bar .tb-title { font-size: 28px; }
  .toolbar button { padding: 12px 14px; font-size: 18px; }
  .region-page { scroll-margin-top: 130px; }
}
@media print {
  .region-switch { border: 0; }
  .region-switch a:not(.on) { display: none; }
  .region-switch a.on { border-radius: 10px; }
}
`;

// O arquivo das duas regiões se ajusta à tela de quem abre (pedido do usuário, 08/12/2026: "Tem como fazer para computador
// 'Paisagem' e celular 'Retrato'?" e "Estava me referindo a um só que se adeque as telas dos dispositivos"). No computador (tela
// com 1.100 px ou mais) a folha fica deitada, com os quadros em duas colunas, como o PDF em paisagem; no celular (a folha de
// 860 px do <meta viewport>) e em janela estreita, fica em pé, um quadro embaixo do outro, como o PDF 1. A impressão não muda
// (folha A4 em pé, a região da tela). O interruptor continua só CSS: as regras de mostrar/esconder a região são refeitas aqui
// com "grid" no lugar de "block".
const ADAPTIVE_SWITCH_STYLES = `
@media screen and (min-width: 1100px) {
${LANDSCAPE_GRID.replace(/^main \{/m, "main.region-page {").replace("display: grid; ", "")}
  #regiao-lagos, #regiao-leste:target { display: grid; }
  #regiao-leste:target ~ #regiao-lagos { display: none; }
}
`;

export function buildSummaryReportSwitchHtml(
  lagos: SummaryReportData,
  leste: SummaryReportData,
  title: string,
) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=860"><title>${escapeHtml(
    title,
  )}</title><style>${STYLES}${ONE_SHEET_STYLES}${LESTE_HEADER_STYLES}${SWITCH_STYLES}${ADAPTIVE_SWITCH_STYLES}</style></head><body><nav class="toolbar switch-bar" aria-label="Ações do relatório"><p class="tb-title"><span class="tb-lagos">RESUMO INTERIOR</span><span class="tb-leste">RESUMO LESTE</span></p><button type="button" onclick="window.print()">Imprimir / Salvar PDF</button></nav>${reportMain(
    { ...leste, region: "leste", regionLabel: "Interior Leste" },
    false,
    true,
  )}${reportMain({ ...lagos, region: "lagos", regionLabel: "Interior" }, false, true)}</body></html>`;
}

// O "Baixar PDF": as duas regiões num PDF só (pedido do usuário, 08/12/2026, apontando o botão "Baixar PDF": "Faça aqui,
// aquele pdf com botão para mudar de interior para leste que você havia feito antes mas, preserve o Baixar Interior +
// Leste"). É o PDF de duas folhas de 04/12/2026 (#182), agora com as cores e os nomes de hoje: o Interior na primeira folha
// e a Leste na segunda, cada uma o PDF 1 da região (o mesmo quadro, o mesmo zoom de uma folha), e embaixo da etiqueta da
// região um botão que pula para a outra ("Ver LESTE ›" no Interior, "‹ Ver INTERIOR" na Leste). É um link interno do PDF:
// continua funcionando no arquivo salvo. O arquivo de página com o interruptor ("Baixar Interior + Leste",
// buildSummaryReportSwitchHtml) e o PDF 2 não mudam.
const BOTH_REGIONS_STYLES = `
.region-box { flex: 0 0 auto; display: flex; flex-direction: column; align-items: stretch; gap: 6px; }
.region-jump { display: block; padding: 4px 12px; border: 2px solid #fff; border-radius: 8px; background: #0e7482; color: #fff; font-size: 13px; font-weight: 800; letter-spacing: .06em; text-align: center; text-decoration: none; }
main.leste .region-jump { background: #102840; }
main + main { break-before: page; page-break-before: always; }
/* Ao clicar no botão, a folha para logo abaixo da barra fixa do alto, sem o cabeçalho ficar escondido atrás dela (pedido do
   usuário, 08/12/2026, com o print da folha da Leste cortada em cima: "Faça o alinhamento após apertar o botão pois está ficando
   desalinhado"). Só na tela: a impressão não tem a barra. */
main { scroll-margin-top: 74px; }
@media (pointer: coarse) { main { scroll-margin-top: 110px; } }
`;

export function buildSummaryReportBothHtml(
  interior: SummaryReportData,
  leste: SummaryReportData,
  title: string,
) {
  return reportDocument(
    title,
    "Resumo executivo · Interior e Leste",
    `${STYLES}${ONE_SHEET_STYLES}${LESTE_HEADER_STYLES}${BOTH_REGIONS_STYLES}`,
    `${reportMain({ ...interior, region: "lagos", regionLabel: "Interior" }, false, false, true)}${reportMain(
      { ...leste, region: "leste", regionLabel: "Interior Leste" },
      false,
      false,
      true,
    )}`,
  );
}

// O "Baixar PDF 2" em paisagem (pedido do usuário, 08/12/2026: ao ver a prévia do PDF deitado, "Faça no lugar do pdf de
// árvore"): o mesmo PDF das duas regiões do "Baixar PDF" (o Interior na primeira folha e a Leste na segunda, com o botão que
// pula de uma para a outra), mas em A4 paisagem, com os quadros em duas colunas: Vendas e, embaixo, Implantações à esquerda;
// Termos à direita. Os quadros e os números são os mesmos do PDF 1 (reportMain); muda só a posição. Sem o zoom do PDF 1: em
// paisagem cada região cabe numa folha com a letra do tamanho da tela (medido também com 13 frentes de termos). Sem Vendas
// (a Leste sem venda), Implantações sobe para o alto da coluna da esquerda.
// Na tela, uma folha de cada vez (pedido do usuário, 08/12/2026, com o print da Leste e o fim da folha do Interior aparecendo
// em cima: "Ficou aparecendo uma parte do outro em cima"). A folha encolhe para caber na janela (fitSheetsToWindow), então a
// página não tinha para onde rolar e o fim do Interior ficava em cima da Leste. Agora o botão troca a folha: "Ver LESTE ›"
// mostra só a Leste e "‹ Ver INTERIOR" só o Interior. Só na tela: o PDF salvo segue com as duas folhas e os links internos.
const LANDSCAPE_STYLES = `
@page { size: A4 landscape; margin: 10mm; }
@media screen {
  #regiao-leste:not(:target) { display: none; }
  body:has(#regiao-leste:target) #regiao-lagos { display: none; }
}
${LANDSCAPE_GRID}`;

export function buildSummaryReportLandscapeHtml(
  interior: SummaryReportData,
  leste: SummaryReportData,
  title: string,
) {
  return reportDocument(
    title,
    "Resumo executivo · Interior e Leste · paisagem",
    `${STYLES}${LESTE_HEADER_STYLES}${BOTH_REGIONS_STYLES}${LANDSCAPE_STYLES}`,
    `${reportMain({ ...interior, region: "lagos", regionLabel: "Interior" }, false, false, true)}${reportMain(
      { ...leste, region: "leste", regionLabel: "Interior Leste" },
      false,
      false,
      true,
    )}`,
    false,
    // Na prévia, a folha deitada aparece inteira na janela (lib/print-dashboard.ts, fitSheetsToWindow).
    true,
  );
}

export function buildSummaryReportHtml(data: SummaryReportData, title: string) {
  return renderReport(data, title, false);
}

// O "Baixar PDF 2": o mesmo resumo, com os totais de Vendas, Implantações e Termos no formato das
// árvores das abas (pedido do usuário, 14/10/2026). Sem as árvores nos dados, cai no quadro Resultado.
export function buildSummaryReportTreesHtml(data: SummaryReportData, title: string) {
  return renderReport(data, title, true);
}
