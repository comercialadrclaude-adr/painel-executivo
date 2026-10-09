// O PDF do painel é um resumo de números para a diretoria, montado a partir dos
// MESMOS campos que os cards da tela mostram — nenhum número do PDF tem fonte
// própria, para que painel e PDF batam sempre. Pedido do usuário (09/10/2026):
// "somente o principal de forma que meu Diretor entenda e não perca tempo com
// informações sem serventia para ele". Por isso cada serviço (Vendas,
// Implantações e Termos) é um bloco curto: o resultado contra a meta e o valor
// faturado, e só. O detalhe — produção por dia, meta por dia útil, termos por
// frente de serviço, situação de cada frente, listas de casos — fica no painel e
// no Excel, para o analista.

import { currency, missingToGoal, number, percent } from "./summary-format";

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
  // O valor TOTAL faturado de Implantações e de Termos (não só o do mês).
  billing: {
    implantationValue: number;
    termsValue: number;
  };
  // A situação das implantações finalizadas, por frente; o PDF e o texto levam
  // só o total delas.
  implantationFronts: SummaryImplantationFront[];
  vcg: {
    visited: number;
    results: number;
    effectiveness: number;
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
// bloco. Sem a quantidade de lançamentos (ou termos): é detalhe do analista.
const billingCard = (label: string, value: string) =>
  `<div class="bill"><div class="bill-main"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div></div>`;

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
  // Sem vendas de outros canais não há o que mostrar: a coluna só aparece quando existe.
  if (other && other.value <= 0) other = undefined;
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

function resultPart(
  labels: [string, string],
  split: SummaryFrontSplit,
  goal: number | null,
  other?: { label: string; value: number },
) {
  return `<div class="part"><h3>Resultado</h3>${resultTable(labels, split, goal, other)}</div>`;
}

function salesSection(data: SummaryReportData) {
  const { production } = data;
  return `<section class="block s-sales"><h2>Vendas</h2>${resultPart(
    ["Comercial", "Faturável (VCG)"],
    production.sales,
    production.goals.sales,
    // As vendas de outros canais ficam numa coluna à parte (só quando existem):
    // não somam no total.
    { label: "Outros canais", value: production.otherChannelSales },
  )}</section>`;
}

function implantationSection(data: SummaryReportData) {
  const { production, billing, implantationFronts: fronts } = data;
  const sum = (key: keyof Omit<SummaryImplantationFront, "name">) =>
    fronts.reduce((total, front) => total + front[key], 0);
  const implanted = sum("implanted");
  // A situação do total implantado (as frentes somadas), com as Faturadas e o
  // Social em % do que foi implantado. A matrícula Social conta só como Social.
  const situation = fronts.length
    ? `<div class="part"><h3>Situação das implantações finalizadas</h3>${table(
        ["Implantadas", "Faturadas", "% Faturadas", "Social", "% Social", "Sem cadastro"],
        [
          [
            number(implanted),
            number(sum("billed")),
            implanted ? percent(sum("billed") / implanted) : "—",
            number(sum("social")),
            implanted ? percent(sum("social") / implanted) : "—",
            number(sum("withoutRegistration")),
          ],
        ],
        0,
      )}</div>`
    : "";
  return `<section class="block s-impl"><h2>Implantações</h2>${resultPart(
    ["Serviços", "VCG"],
    production.implantation,
    production.goals.implantation,
  )}<div class="part">${billingCard(
    "Implantações · valor total faturado",
    currency(billing.implantationValue),
  )}</div>${situation}</section>`;
}

function termsSection(data: SummaryReportData) {
  const { production, billing } = data;
  return `<section class="block s-terms"><h2>Termos</h2>${resultPart(
    ["Serviços", "VCG"],
    production.terms,
    production.goals.terms,
  )}<div class="part">${billingCard("Termos · valor total faturado", currency(billing.termsValue))}</div></section>`;
}

function vcgSection(vcg: SummaryReportData["vcg"]) {
  return `<section class="block s-vcg"><h2>Cadastro e Venda VCG</h2><div class="kpis">${kpi(
    "O.S. percorridas",
    number(vcg.visited),
  )}${kpi("Resultado", number(vcg.results))}${kpi(
    "Efetividade",
    percent(vcg.effectiveness),
    "Resultado ÷ O.S. percorridas",
  )}</div></section>`;
}

const STYLES = `
@page { size: A4 portrait; margin: 12mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 13px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; background: #f1f5f9; }
.toolbar { position: sticky; top: 0; z-index: 1; display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 12px 16px; background: #0b3b66; color: #fff; }
.toolbar strong { margin-right: auto; font-size: 14px; }
.toolbar button { border: 1px solid #8caac2; border-radius: 6px; padding: 8px 12px; font: 600 13px system-ui, sans-serif; cursor: pointer; }
.toolbar button:focus-visible { outline: 3px solid #17c7b5; }
/* O resumo é curto e ocupa a folha A4 inteira (pedido do usuário, 09/10/2026: "para não
   parecer que está faltando informação"): letras maiores e o espaço que sobra repartido
   entre o cabeçalho e os quadros, do topo ao rodapé da página. */
main { max-width: 794px; min-height: 297mm; margin: 16px auto; padding: 28px 32px; background: #fff; display: flex; flex-direction: column; justify-content: space-between; }
header { border-bottom: 2px solid #0b3b66; padding-bottom: 10px; margin-bottom: 6px; }
.brand { margin: 0; font-size: 11px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #0f766e; }
h1 { margin: 3px 0 5px; font-size: 26px; color: #0b3b66; }
header p { margin: 0; color: #475569; font-size: 12px; }
section { margin-top: 8px; }
/* Cada serviço (aba do painel) num quadro próprio, com faixa de título e cor
   de destaque, para as seções não se misturarem na leitura. Um quadro nunca é
   cortado entre duas páginas: se não cabe no que sobrou, vai inteiro para a
   próxima. */
section.block { --accent: #0b3b66; --band: #eef4f9; border: 1px solid #cbd5e1; border-left: 6px solid var(--accent); border-radius: 10px; padding: 0 16px 12px; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
section.block > h2 { margin: 0 -16px 8px; padding: 7px 16px; border-bottom: 1px solid #dbe3ec; border-radius: 0 9px 0 0; background: var(--band); color: var(--accent); font-size: 17px; break-after: avoid; page-break-after: avoid; }
section.s-sales { --accent: #0b3b66; --band: #eef4f9; }
section.s-impl { --accent: #047857; --band: #ecfdf5; }
section.s-terms { --accent: #5b21b6; --band: #f5f3ff; }
section.s-vcg { --accent: #0f766e; --band: #effcfa; }
section.block { break-inside: avoid; page-break-inside: avoid; }
.part { break-inside: avoid; page-break-inside: avoid; }
h2 { margin: 0 0 8px; padding-bottom: 4px; border-bottom: 1px solid #cbd5e1; font-size: 16px; color: #0b3b66; }
h3 { margin: 8px 0 4px; font-size: 12px; color: #334155; break-after: avoid; page-break-after: avoid; }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
.bill { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-top: 10px; padding: 11px 20px; border: 1px solid var(--accent); border-left-width: 6px; border-radius: 10px; background: var(--band); }
.bill-main span { display: block; font-size: 11px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--accent); }
.bill-main strong { display: block; margin-top: 2px; font-size: 34px; line-height: 1.1; color: var(--accent); font-variant-numeric: tabular-nums; }
.kpi { border: 1px solid #e2e8f0; border-radius: 10px; padding: 9px 14px; }
.kpi span { display: block; font-size: 10.5px; font-weight: 600; text-transform: uppercase; letter-spacing: .03em; color: #64748b; }
.kpi strong { display: block; margin-top: 2px; font-size: 26px; line-height: 1.15; color: #0b3b66; font-variant-numeric: tabular-nums; }
.kpi small { display: block; margin-top: 2px; font-size: 11px; color: #64748b; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th, td { padding: 6px 10px; border-bottom: 1px solid #e2e8f0; text-align: left; }
th { font-size: 10.5px; text-transform: uppercase; letter-spacing: .03em; color: #64748b; background: #f8fafc; }
td { font-size: 17px; }
.n { text-align: right; }
tr.total td { font-weight: 700; border-top: 1px solid #94a3b8; }
td.v { font-weight: 700; color: #0b3b66; }
th.sep, td.sep { border-left: 1px dashed #cbd5e1; }
th.sep small { display: block; font-size: 9px; font-weight: 400; letter-spacing: 0; text-transform: none; color: #94a3b8; }
td.sep { color: #475569; font-weight: 600; }
.part + .part { margin-top: 8px; }
.note { margin: 6px 0 0; }
.note { color: #475569; }
.note.lead { margin: 0 0 4px; }
@media print {
  body { background: #fff; }
  .toolbar { display: none; }
  /* A folha A4 menos as margens de 12 mm (273 mm), com uma folga para nunca sobrar uma 2ª página em branco. */
  main { max-width: none; min-height: 270mm; margin: 0; padding: 0; }
}
`;

export function buildSummaryReportHtml(data: SummaryReportData, title: string) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(
    title,
  )}</title><style>${STYLES}</style></head><body><nav class="toolbar" aria-label="Ações do relatório"><strong>Resumo executivo</strong><button type="button" data-action="print">Imprimir / Salvar PDF</button><button type="button" data-action="close">Voltar ao painel</button></nav><main><header><p class="brand">Interior Lagos · Painel Executivo</p><h1>Resumo executivo</h1><p>${data.filters
    .map(escapeHtml)
    .join(" · ")}</p><p>Gerado em ${escapeHtml(
    data.generatedAt.toLocaleString("pt-BR"),
  )} · ${escapeHtml(number(data.businessDaysRemaining))} dias úteis restantes no mês</p></header>${salesSection(data)}${implantationSection(data)}${termsSection(data)}${vcgSection(data.vcg)}</main></body></html>`;
}
