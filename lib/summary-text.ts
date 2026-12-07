// O texto de "Copiar Resumo" e "Baixar Resumo": a versão em texto do PDF, no
// formato que a equipe cola no grupo (WhatsApp — os *asteriscos* e _sublinhados_
// são o negrito e o itálico do próprio WhatsApp, não Markdown).
//
// Ele é montado a partir dos MESMOS dados do PDF (`SummaryReportData`), com os
// mesmos blocos — Vendas, Implantações, Termos, Cadastro e Venda VCG — e os mesmos
// formatos de número, então o texto, o PDF e os cards da tela sempre batem. (Nos PDFs o
// Cadastro e Venda VCG passou para cima de Termos em 15/10/2026; o texto manteve a ordem.)
//
// É um resumo para a diretoria (pedido do usuário, 09/10/2026: "somente o
// principal de forma que meu Diretor entenda"): o resultado de cada serviço
// contra a meta, o valor faturado e a situação das implantações numa linha. O
// detalhe (produção por dia, meta por dia útil, termos por frente de serviço,
// situação de cada frente) fica no painel e no Excel, para o analista.

import { RECOVERY_LABEL, currency, missingToGoal, number, percent } from "./summary-format";
import type { SummaryFrontGoals, SummaryFrontSplit, SummaryReportData } from "./summary-report";

const line = (label: string, value: string) => `*${label}:* ${value}`;
const title = (name: string) => `*${name.toUpperCase()}*`;
const subtitle = (name: string) => `_${name}_`;

// Nomes de cidade e de filtro vêm das planilhas: espaços e quebras de linha são
// colapsados para um nome nunca quebrar o texto em duas linhas.
const clean = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();

// A linha da meta. Com a meta de cada frente (Metas.xlsx) ela as separa e fecha com o total
// (pedido do usuário, 14/10/2026: "Serviços = 215 VCG = 270 Total Meta: 485"); sem meta por
// frente, ou quando a planilha só traz o total, é só o total, como era. A frente sem meta não entra.
function goalLine(
  labels: [string, string],
  total: string,
  fronts?: SummaryFrontGoals,
  other?: { label: string; goal: number },
) {
  const parts = [
    fronts?.services != null ? `${labels[0]} ${number(fronts.services)}` : null,
    fronts?.recovery != null ? `${RECOVERY_LABEL} ${number(fronts.recovery)}` : null,
    fronts?.vcg != null ? `${labels[1]} ${number(fronts.vcg)}` : null,
    other ? `${other.label} ${number(other.goal)}` : null,
  ].filter((part): part is string => part !== null);
  return line("Meta", parts.length ? `${parts.join(" · ")} · Total ${total}` : total);
}

// O quadro Resultado: realizado por frente, total, meta e o que falta realizar.
// `other` são as vendas de outros canais. Quando o Metas.xlsx traz a meta delas, viram uma linha do quadro e somam
// no Total, como no PDF (pedido do usuário, 21/10/2026: "Pode juntar vendas de outros canais nos totais igual ao
// pdf"); sem a meta, ficam "fora do total" e só aparecem quando existem.
function resultLines(
  labels: [string, string],
  split: SummaryFrontSplit,
  goal: number | null,
  frontGoals: SummaryFrontGoals | undefined,
  other?: { label: string; value: number; goal?: number | null },
) {
  const otherGoal = other?.goal ?? null;
  const hasOther = other !== undefined && otherGoal !== null;
  const realized = split.total + (hasOther ? other.value : 0);
  const totalGoal = goal !== null && hasOther ? goal + otherGoal : goal;
  const missing = missingToGoal(realized, totalGoal);
  return [
    line(labels[0], number(split.services)),
    // A Recuperação de Cortados (só nos Termos), entre Serviços e VCG, como no PDF.
    ...(split.recovery === undefined ? [] : [line(RECOVERY_LABEL, number(split.recovery))]),
    line(labels[1], number(split.vcg)),
    ...(hasOther ? [line(other.label, number(other.value))] : []),
    line("Total", number(realized)),
    goalLine(labels, missing.goal, frontGoals, hasOther ? { label: other.label, goal: otherGoal } : undefined),
    // Sem meta no Metas.xlsx não há o que realizar.
    ...(totalGoal === null || totalGoal <= 0
      ? []
      : [
          line(
            "A Realizar",
            realized >= totalGoal ? "0 (Meta atingida)" : `${missing.missing} (${missing.share})`,
          ),
        ]),
    ...(!hasOther && other && other.value > 0
      ? [line(`${other.label} (fora do total)`, number(other.value))]
      : []),
  ];
}

function salesBlock(data: SummaryReportData) {
  const { production } = data;
  return [
    title("Vendas"),
    ...resultLines(
      ["Comercial", "Faturável (VCG)"],
      production.sales,
      production.goals.sales,
      production.frontGoals?.sales,
      {
        label: "Outros canais",
        value: production.otherChannelSales,
        goal: production.otherChannelGoal,
      },
    ),
  ];
}

function implantationBlock(data: SummaryReportData) {
  const { production, billing, implantationFronts: fronts } = data;
  const sum = (key: "implanted" | "billed" | "social" | "withoutRegistration") =>
    fronts.reduce((total, front) => total + front[key], 0);
  const implanted = sum("implanted");
  // A situação do total implantado, as duas % sobre o que foi implantado.
  const situation = `${number(sum("billed"))} faturadas${
    implanted ? ` (${percent(sum("billed") / implanted)})` : ""
  } · ${number(sum("social"))} Social${
    implanted ? ` (${percent(sum("social") / implanted)})` : ""
  } · ${number(sum("withoutRegistration"))} sem cadastro`;
  return [
    title("Implantações"),
    ...resultLines(
      ["Serviços", "VCG"],
      production.implantation,
      production.goals.implantation,
      production.frontGoals?.implantation,
    ),
    // O faturamento é o valor TOTAL faturado, o mesmo cartão do PDF.
    line("Valor total faturado", currency(billing.implantationValue)),
    ...(fronts.length ? [line("Situação das implantações", situation)] : []),
  ];
}

function termsBlock(data: SummaryReportData) {
  const { production, billing } = data;
  return [
    title("Termos"),
    ...resultLines(
      ["Serviços", "VCG"],
      production.terms,
      production.goals.terms,
      production.frontGoals?.terms,
    ),
    line("Valor total faturado", currency(billing.termsValue)),
  ];
}

function vcgBlock(vcg: SummaryReportData["vcg"]) {
  return [
    title("Cadastro e Venda VCG"),
    line("O.S. percorridas", number(vcg.visited)),
    line("Resultado", number(vcg.results)),
    line("Efetividade", percent(vcg.effectiveness)),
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
    // Na Leste sem venda nem meta de venda no período, o texto sai sem o bloco Vendas, como a tela e os PDFs (pedido do
    // usuário, 07/12/2026: "Aplica a mesma regra no Copiar Resumo da Leste").
    ...(data.hideSales ? [] : [salesBlock(data)]),
    implantationBlock(data),
    termsBlock(data),
    vcgBlock(data.vcg),
  ]
    .map((block) => block.join("\n"))
    .join("\n\n");
}
