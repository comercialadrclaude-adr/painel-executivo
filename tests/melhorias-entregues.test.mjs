import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

// Inventário das melhorias entregues. Cada teste específico desta pasta trava
// COMO uma melhoria funciona; este arquivo trava QUE ela existe.
//
// A diferença importa: um teste específico some junto com o arquivo dele numa
// limpeza mal calibrada, e aí a melhoria fica sem guarda nenhuma. Este
// inventário é um só, enumera tudo o que foi entregue e falha nomeando
// exatamente o que sumiu — mesmo que o teste detalhado correspondente tenha
// sido apagado.
//
// Ao acrescentar uma melhoria ao painel, acrescente uma linha aqui. Ao
// remover uma de propósito, remova a linha no mesmo commit: a lista é o
// registro de quais decisões foram tomadas, e mexer nela deve ser deliberado.

const root = fileURLToPath(new URL("..", import.meta.url));
const [dashboard, css, wrangler, page] = await Promise.all([
  readFile(`${root}/app/dashboard-client.tsx`, "utf8"),
  readFile(`${root}/app/globals.css`, "utf8"),
  readFile(`${root}/wrangler.jsonc`, "utf8"),
  readFile(`${root}/app/page.tsx`, "utf8"),
]);

const contem = (texto, ...partes) => partes.every((parte) => texto.includes(parte));

const MELHORIAS = [
  // --- Produção ---------------------------------------------------------
  {
    area: "Produção",
    nome: "worker.js e Durable Object no wrangler",
    porque:
      "sem isso o deploy volta a falhar em orphaned_provisioned_namespace e a produção congela numa versão antiga",
    presente: () =>
      contem(wrangler, '"main": "./worker.js"', "DashboardUpdate", '"storage": "sqlite"'),
  },
  {
    area: "Produção",
    nome: "Reset de cache por versão publicada",
    porque: "é o que faz o navegador largar a versão antiga do painel",
    presente: () => contem(page, "APP_BUILD", "dashboard-cache-reset", "_appv"),
  },

  // --- Visual e navegação -----------------------------------------------
  {
    area: "Visual e navegação",
    nome: "Tabela de ciclo igual em qualquer largura de tela",
    porque:
      "era o layout alternativo por viewport que fazia o mesmo link parecer diferente para cada pessoa",
    presente: () => contem(dashboard, "min-w-[860px] table-fixed"),
  },
  {
    area: "Visual e navegação",
    nome: "Badge de dias úteis restantes ao lado das abas",
    presente: () =>
      contem(dashboard, "dias úteis restantes", "remainingBusinessDays"),
  },
  {
    area: "Visual e navegação",
    nome: "Card duplicado de dias úteis removido do Resumo",
    presente: () => !dashboard.includes('label="Dias úteis restantes"'),
  },
  {
    area: "Visual e navegação",
    nome: "Filtro de dia, só com dias que tiveram serviço",
    presente: () =>
      contem(dashboard, "dayOptions", "CalendarClock", 'day: "all"'),
  },
  {
    area: "Visual e navegação",
    nome: "Lista completa dos casos VCG sem faturamento",
    presente: () => contem(dashboard, "vcgReviewExpanded"),
  },
  {
    area: "Visual e navegação",
    nome: "Rodapé Desenvolvido por AnalistaFJP",
    presente: () => contem(dashboard, "Desenvolvido por AnalistaFJP"),
  },
  {
    area: "Visual e navegação",
    nome: "Legenda do card de termos sem o jargão “coorte”",
    presente: () =>
      contem(dashboard, "Termos aplicados no período") &&
      !dashboard.includes("Coorte de aplicação"),
  },

  // --- Faturamento -------------------------------------------------------
  {
    area: "Faturamento",
    nome: "VCG creditado mesmo quando faturado sob o departamento de Serviços",
    porque:
      "a frente da implantação vem da equipe que executou; a do faturamento, do departamento. Exigir que batessem fazia o VCG perder faturamento",
    presente: () =>
      contem(dashboard, "billingForRecord", "realizedFrontsByConnection"),
  },
  {
    area: "Faturamento",
    nome: "Data de implantação procurada nas duas frentes",
    presente: () => contem(dashboard, 'datesFor(["Serviços", "VCG"])'),
  },
  {
    area: "Faturamento",
    nome: "Diagnóstico de por que uma implantação não consta como faturada",
    presente: () =>
      contem(
        dashboard,
        "billingReconciliationSummary",
        "Conciliacao_Faturamento",
        "billingRejectionReason",
      ),
  },
  {
    area: "Faturamento",
    nome: "Painel de faturamento do período por mês de implantação",
    presente: () =>
      contem(
        dashboard,
        "Faturamento do período por mês de implantação",
        "billingByImplantationMonth",
        "Faturamento_Por_Mes_Implantacao",
      ),
  },
  {
    area: "Faturamento",
    nome: "Faturado de outros meses, separado por frente",
    presente: () =>
      contem(
        dashboard,
        "billingFromOtherMonthsServices",
        "billingFromOtherMonthsVcg",
      ),
  },
  {
    area: "Faturamento",
    nome: "Parcela sem implantação localizada creditada ao VCG",
    porque:
      "o Vem Com a Gente cobra a implantação em 48x; o limiar sai da mediana dos próprios dados",
    presente: () =>
      contem(dashboard, "isServiceAvulsoInstallment", "serviceAvulsoFullCharge"),
  },
  {
    area: "Faturamento",
    nome: "Parcela destacada em vez de somar como cobrança cheia",
    porque:
      "R$ 30,66 não pode entrar no mesmo total que R$ 1.272,96 sem aviso — e devolver o caso ao Backlog faria o VCG parecer não faturado de novo",
    presente: () =>
      contem(
        dashboard,
        "billedByInstallment",
        "installmentValue",
        "em parcelas de 48x",
        '"Cobrança parcelada"',
      ),
  },
  {
    area: "Faturamento",
    nome: "Rótulos dizendo de qual mês é cada faturamento",
    presente: () =>
      contem(dashboard, "billedThisPeriodLabel", "billedOtherPeriodLabel"),
  },
  {
    area: "Faturamento",
    nome: "Caso de mês fechado sai do Backlog ao ser faturado depois",
    presente: () =>
      contem(dashboard, "closedImplantationStatus", "mergeClosedImplantationSnapshot"),
  },
  {
    area: "Faturamento",
    nome: "Contador de termos nomeado pelo que calcula",
    porque:
      "a conta é de desigualdade (“outro mês”), não de mês posterior; o nome antigo prometia uma ordem que ela não garante",
    presente: () =>
      contem(dashboard, "termAppliedBilledOtherMonth") &&
      !dashboard.includes("const termAppliedBilledLaterMonth"),
  },

  // --- Layout dos cards --------------------------------------------------
  {
    area: "Layout dos cards",
    nome: "Cards em colunas de 1fr, sem flex-grow",
    porque:
      "com flex-grow o card órfão da última linha esticava — 992px ao lado de 239px em 1024px de tela",
    presente: () =>
      /\.dashboard-kpi-grid \{[^}]*repeat\(1, minmax\(0, 1fr\)\)/.test(css) &&
      !/\.dashboard-kpi-grid \{[^}]*flex/.test(css),
  },
  {
    area: "Layout dos cards",
    nome: "data-cards limitando as colunas à quantidade de cards",
    presente: () =>
      contem(css, '[data-cards="2"]', '[data-cards="3"]', '[data-cards="5"]'),
  },
  {
    area: "Layout dos cards",
    nome: "Vendas e Implantação compartilhando a mesma grade",
    presente: () =>
      (dashboard.match(/dashboard-kpi-grid-quad grid gap-3/g) ?? []).length === 2,
  },
  {
    area: "Layout dos cards",
    nome: "Resumo com três indicadores em cima e dois valores embaixo",
    presente: () => contem(dashboard, 'data-cards="3"', 'data-cards="2"'),
  },
  {
    area: "Layout dos cards",
    nome: "Indicadores de cada frente em duas colunas",
    presente: () =>
      /\.front-status-metrics \{[^}]*repeat\(2, minmax\(0, 1fr\)\)/.test(css),
  },
  {
    area: "Layout dos cards",
    nome: "Ranking por cidade como penúltimo painel da aba",
    presente: () =>
      dashboard.indexOf('title="Ranking de implantações por cidade"') >
        dashboard.indexOf('title="Situação das implantações finalizadas"') &&
      dashboard.indexOf('title="Ranking de implantações por cidade"') <
        dashboard.indexOf('title="Implantações Social por cidade"'),
  },
  {
    area: "Layout dos cards",
    nome: "Card de faturamento sem o detalhamento que desalinhava a faixa",
    presente: () =>
      !/detail=\{[\s\S]{0,200}Implantações de outros meses/.test(dashboard),
  },
];

test("todas as melhorias entregues continuam no painel", () => {
  const ausentes = MELHORIAS.filter((item) => !item.presente()).map((item) =>
    [item.area, item.nome, item.porque && `— ${item.porque}`]
      .filter(Boolean)
      .join(" · "),
  );

  assert.deepEqual(
    ausentes,
    [],
    `Melhoria(s) que sumiram do painel:\n  ${ausentes.join("\n  ")}\n\n` +
      "Se a remoção foi de propósito, tire a linha correspondente de " +
      "tests/melhorias-entregues.test.mjs no mesmo commit.",
  );
});

test("o inventário cobre as quatro áreas e não tem nome repetido", () => {
  const nomes = MELHORIAS.map((item) => item.nome);
  assert.equal(new Set(nomes).size, nomes.length, "há melhoria repetida");

  const areas = [...new Set(MELHORIAS.map((item) => item.area))];
  assert.deepEqual(areas, [
    "Produção",
    "Visual e navegação",
    "Faturamento",
    "Layout dos cards",
  ]);
});
