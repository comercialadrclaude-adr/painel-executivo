// O texto de "Copiar Resumo" e "Baixar Resumo": a versão em texto do PDF, no
// formato que a equipe cola no grupo (WhatsApp — os *asteriscos* e _sublinhados_
// são o negrito e o itálico do próprio WhatsApp, não Markdown).
//
// Ele é montado a partir dos MESMOS dados do PDF (`SummaryReportData`), com os
// mesmos blocos na mesma ordem — Vendas, Implantações, Termos, Cadastro e Venda
// VCG — e os mesmos formatos de número, então o texto, o PDF e os cards da tela
// sempre batem. A produção por dia (a matriz) só existe no PDF
// e na tela: em texto, cada bloco leva a meta por dia útil.

import { goalPerBusinessDay } from "./daily-matrix";
import { currency, decimal, missingToGoal, number, percent } from "./summary-format";
import type { SummaryDailyChart, SummaryFrontSplit, SummaryReportData } from "./summary-report";

// Nomes de cidade, equipe e ação vêm das planilhas: espaços e quebras de linha
// são colapsados para um nome nunca quebrar o texto em duas linhas.
const clean = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();

const line = (label: string, value: string) => `*${label}:* ${value}`;
const title = (name: string) => `*${name.toUpperCase()}*`;
const subtitle = (name: string) => `_${name}_`;

// A meta por dia útil: a do total e, abaixo, a de cada frente que tem meta no
// Metas.xlsx (a frente sem meta não ganha linha).
function dailyGoalLines(chart: SummaryDailyChart) {
  const goal = goalPerBusinessDay(chart);
  if (!goal) return [];
  const fronts = [
    { label: chart.servicesLabel, value: goal.services },
    { label: chart.vcgLabel, value: goal.vcg },
  ]
    .filter((front): front is { label: string; value: number } => front.value !== null && front.value > 0)
    .map((front) => `${clean(front.label)} ${decimal(front.value)}`);
  return [
    line(
      "Meta por dia útil",
      `${decimal(goal.total)} (${clean(chart.goalMonthLabel)}: ${number(goal.monthGoal)} ÷ ${number(goal.businessDays)} dias úteis)`,
    ),
    ...(fronts.length ? [subtitle(`Por frente: ${fronts.join(" · ")}`)] : []),
  ];
}

// O quadro Resultado: realizado por frente, total, meta e o que falta realizar.
// `other` é um número que NÃO entra no total (vendas de outros canais).
function resultLines(
  labels: [string, string],
  split: SummaryFrontSplit,
  goal: number | null,
  chart: SummaryDailyChart,
  other?: { label: string; value: number },
) {
  const missing = missingToGoal(split.total, goal);
  return [
    line(labels[0], number(split.services)),
    line(labels[1], number(split.vcg)),
    line("Total", number(split.total)),
    line("Meta", missing.goal),
    // Sem meta no Metas.xlsx não há o que realizar.
    ...(goal === null || goal <= 0
      ? []
      : [
          line(
            "A Realizar",
            split.total >= goal ? "0 (Meta atingida)" : `${missing.missing} (${missing.share})`,
          ),
        ]),
    ...(other ? [line(`${other.label} (fora do total)`, number(other.value))] : []),
    ...dailyGoalLines(chart),
  ];
}

function salesBlock(data: SummaryReportData) {
  const { production, daily } = data;
  return [
    title("Vendas"),
    ...resultLines(
      ["Comercial", "Faturável (VCG)"],
      production.sales,
      production.goals.sales,
      daily.sales,
      { label: "Outros canais", value: production.otherChannelSales },
    ),
  ];
}

function implantationBlock(data: SummaryReportData) {
  const { production, daily, billing, implantationFronts: fronts } = data;
  const sum = (
    key: "implanted" | "billed" | "socialBilled" | "social" | "withoutRegistration",
  ) =>
    fronts.reduce((total, front) => total + front[key], 0);
  const row = (
    name: string,
    front: {
      implanted: number;
      billed: number;
      socialBilled: number;
      social: number;
      withoutRegistration: number;
    },
  ) =>
    `${clean(name)}: ${number(front.implanted)} implantadas · ${number(front.billed)} faturadas${
      front.implanted ? ` (${percent(front.billed / front.implanted)})` : ""
    } · ${number(front.socialBilled)} Social faturado · ${number(front.social)} Social${
      front.implanted ? ` (${percent(front.social / front.implanted)})` : ""
    } · ${number(front.withoutRegistration)} sem cadastro`;
  return [
    title("Implantações"),
    ...resultLines(["Serviços", "VCG"], production.implantation, production.goals.implantation, daily.implantation),
    line(
      "Valor total faturado",
      `${currency(billing.implantationValue)} (${number(billing.implantationLaunches)} ${
        billing.implantationLaunches === 1 ? "lançamento" : "lançamentos"
      })`,
    ),
    subtitle("Situação das implantações finalizadas"),
    ...fronts.map((front) => row(front.name, front)),
    ...(fronts.length > 1
      ? [
          row("Total", {
            implanted: sum("implanted"),
            billed: sum("billed"),
            socialBilled: sum("socialBilled"),
            social: sum("social"),
            withoutRegistration: sum("withoutRegistration"),
          }),
        ]
      : []),
  ];
}

function termsBlock(data: SummaryReportData) {
  const { production, daily, billing, termsByFront, termsUnmappedTeams } = data;
  const total = termsByFront.reduce((sum, item) => sum + item.count, 0);
  return [
    title("Termos"),
    ...resultLines(["Serviços", "VCG"], production.terms, production.goals.terms, daily.terms),
    subtitle("Termos aplicados por frente de serviço"),
    ...(termsByFront.length
      ? [
          ...termsByFront.map(
            (item) =>
              `${clean(item.name)}: ${number(item.count)} (${percent(total ? item.count / total : 0)})`,
          ),
          `Total: ${number(total)}`,
        ]
      : ["Sem termos aplicados no período."]),
    ...(termsUnmappedTeams.length
      ? [subtitle(`Sem frente cadastrada: ${termsUnmappedTeams.map(clean).join(", ")}`)]
      : []),
    line(
      "Valor total faturado",
      `${currency(billing.termsValue)} (${number(billing.termsCount)} ${
        billing.termsCount === 1 ? "termo faturado" : "termos faturados"
      })`,
    ),
  ];
}

function vcgBlock(vcg: SummaryReportData["vcg"]) {
  return [
    title("Cadastro e Venda VCG"),
    line("O.S. percorridas", number(vcg.visited)),
    line("Resultado", number(vcg.results)),
    line("Efetividade", percent(vcg.effectiveness)),
    line(
      "Venda faturável VCG",
      `${number(vcg.faturable)} · ${number(vcg.billed)} faturadas · ${number(vcg.backlog)} backlog (${number(vcg.social)} Social)`,
    ),
  ];
}

export function buildSummaryText(data: SummaryReportData) {
  const header = [
    "*ACOMPANHAMENTO EXECUTIVO*",
    subtitle(data.filters.map(clean).join(" · ")),
    subtitle(
      `Gerado em ${data.generatedAt.toLocaleString("pt-BR")} · ${number(data.businessDaysRemaining)} dias úteis restantes no mês`,
    ),
  ];
  return [
    header,
    salesBlock(data),
    implantationBlock(data),
    termsBlock(data),
    vcgBlock(data.vcg),
  ]
    .map((block) => block.join("\n"))
    .join("\n\n");
}
