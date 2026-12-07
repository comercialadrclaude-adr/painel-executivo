import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

test("combines sales and implantation while preserving separate sections", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const combinedStart = dashboard.indexOf(
    'data-print-title="3. Vendas e Implantação"',
  );
  const combinedTab = dashboard.slice(
    combinedStart,
    dashboard.indexOf('value="termos"', combinedStart),
  );

  assert.match(dashboard, /Vendas e Implantação/);
  assert.doesNotMatch(dashboard, /value="implantacoes"/);
  assert.match(combinedTab, /id="sales-section-title"/);
  assert.match(combinedTab, /id="implantation-section-title"/);
  // Os quatro cards de Vendas viraram a árvore das vendas (14/10/2026).
  assert.match(combinedTab, /<SalesTreeView\s+tree=\{region === "leste" \? lesteSalesTree\(model\.salesTree\) : model\.salesTree\}/);
  assert.doesNotMatch(combinedTab, /label="Total de vendas"/);
  // Os cards "Implantações", "Implantação Serviços" e "Implantação VCG" viraram uma mini árvore.
  assert.match(combinedTab, /data-implantation-summary-tree/);
  assert.match(combinedTab, /ariaLabel="Mini árvore das implantações"/);
  // O card "Implantações Faturadas no Mês" da grade saiu (14/10/2026): o total fica só no card em
  // destaque de "Situação das implantações finalizadas".
  assert.doesNotMatch(combinedTab, /label="Implantações Faturadas no Mês"/);
  assert.match(combinedTab, /data-billed-highlight/);
  assert.match(combinedTab, /Faturamento deste mês/);
});

test("moves daily averages into the compact supervisor area", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  assert.doesNotMatch(dashboard, /label="Média venda \/ dia"/);
  assert.doesNotMatch(dashboard, /label="Média Serviços \/ dia"/);
  assert.doesNotMatch(dashboard, /label="Média VCG \/ dia"/);
  assert.match(dashboard, /id="supervisor-metrics-title"/);
  assert.match(dashboard, /\["Vendas \/ dia", model\.avgSalesDay\]/);
  assert.match(
    dashboard,
    /\["Implantação Serviços \/ dia", model\.avgImplServicesDay\]/,
  );
  assert.match(
    dashboard,
    /\["Implantação VCG \/ dia", model\.avgImplVcgDay\]/,
  );
});

test("renders social implantations as a grouped column chart", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const panelStart = dashboard.indexOf(
    'title="Implantações Social por cidade"',
  );
  const panel = dashboard.slice(
    panelStart,
    dashboard.indexOf("</Panel>", panelStart),
  );

  assert.match(panel, /data=\{model\.socialImplantationsByCity\}/);
  assert.doesNotMatch(panel, /layout="vertical"/);
  assert.match(panel, /<XAxis[\s\S]*dataKey="city"[\s\S]*type="category"/);
  assert.match(panel, /<YAxis type="number"/);
  assert.match(panel, /dataKey="services"[\s\S]*radius=\{\[6, 6, 0, 0\]\}/);
  assert.match(panel, /dataKey="vcg"[\s\S]*radius=\{\[6, 6, 0, 0\]\}/);
  assert.match(panel, /position="top"/);
});

test("no longer draws the sales-by-origin chart", async () => {
  // O usuário pediu para tirar o gráfico "Vendas por origem" (07/10/2026). Os
  // cards do topo já dizem quanto é Comercial, Faturável e Outros Canais.
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  assert.doesNotMatch(dashboard, /Vendas por origem/);
  assert.doesNotMatch(dashboard, /salesByFront/);
});

test("uses fluid card grids without squeezing status labels", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const css = await readFile(`${root}/app/globals.css`, "utf8");

  assert.match(dashboard, /front-status-layout grid gap-3/);
  assert.match(dashboard, /front-status-metrics mt-3 grid gap-2/);
  // Os quatro números de cada frente saíram dos cards e foram para a mini árvore das implantações
  // (pedido do usuário, 09/10/2026): a grade própria deles não existe mais.
  assert.doesNotMatch(dashboard, /implantation-summary-metrics/);
  assert.doesNotMatch(css, /\.implantation-summary-metrics/);
  assert.match(dashboard, /dashboard-kpi-grid/);
  assert.match(css, /\.front-status-layout[\s\S]*auto-fit[\s\S]*28rem/);
  // Duas colunas fixas: os quatro indicadores de cada frente ficam 2 em cima
  // e 2 embaixo. Com auto-fit cabiam três na primeira linha e um sozinho na
  // segunda, deixando os blocos Serviços e VCG visualmente desiguais.
  assert.match(
    css,
    /\.front-status-metrics \{[^}]*repeat\(2, minmax\(0, 1fr\)\)/,
  );
  assert.doesNotMatch(css, /\.front-status-metrics \{[^}]*auto-fit/);
  // Os cards de indicador usam colunas de 1fr, não auto-fit com grow: todo
  // card tem exatamente a largura da coluna, inclusive na última linha
  // incompleta. Com flex-grow, o quinto card do Resumo esticava para 992px
  // em 1024px de tela, ao lado de quatro de 239px.
  assert.match(css, /\.dashboard-kpi-grid \{[\s\S]*?repeat\(1, minmax\(0, 1fr\)\)/);
  assert.doesNotMatch(css, /\.dashboard-kpi-grid \{[^}]*flex/);
  // data-cards limita as colunas à quantidade de cards da faixa, para que
  // uma faixa de dois ou três ocupe a largura toda dividida entre eles.
  assert.match(
    css,
    /@media \(min-width: 640px\)[\s\S]*?\.dashboard-kpi-grid\[data-cards="2"\],\s*\.dashboard-kpi-grid\[data-cards="3"\][\s\S]*?repeat\(2,/,
  );
  assert.match(
    css,
    /@media \(min-width: 960px\)[\s\S]*?\.dashboard-kpi-grid\[data-cards="3"\][\s\S]*?repeat\(3,/,
  );
  // No Resumo, os três indicadores de produção ficam em cima e os dois
  // valores faturados numa faixa própria embaixo.
  // (Na Leste sem venda no período a faixa de cima fica com dois cards, sem o Total de vendas: 07/12/2026.)
  const tres = 'data-cards={showSales ? "3" : "2"}';
  assert.ok(dashboard.includes(tres));
  assert.match(dashboard, /data-cards="2"/);
  const resumo = dashboard.slice(
    dashboard.indexOf('data-print-title="1. Resumo Executivo"'),
    dashboard.indexOf('data-print-title="2. Insights'),
  );
  assert.ok(
    resumo.indexOf(tres) >= 0 &&
      resumo.indexOf(tres) < resumo.indexOf('label="Implantações Faturadas no Mês"'),
  );
  assert.ok(
    resumo.indexOf('data-cards="2"') <
      resumo.indexOf('label="Implantações Faturadas no Mês"'),
  );
  assert.ok(resumo.indexOf(tres) < resumo.indexOf('data-cards="2"'));
  assert.match(css, /word-break:\s*normal/);
});

test("counts Faturável in the executive sales total", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const summaryStart = dashboard.indexOf('data-print-title="1. Resumo Executivo"');
  const summary = dashboard.slice(
    summaryStart,
    dashboard.indexOf('data-print-title="2. Insights e oportunidades"', summaryStart),
  );

  assert.match(summary, /label="Total de vendas"/);
  assert.match(summary, /value=\{brNumber\(model\.salesTotal\)\}/);
  // O total é Comercial + Faturável (VCG) + Venda Outros Canais (21/10/2026: "Pode juntar vendas de outros canais nos
  // totais igual ao pdf"): a conta continua no modelo (monthlyEvolution e a tabela de metas).
  assert.match(dashboard, /salesTotal: salesCommercial \+ salesVcg \+ salesOther,/);
  // Pedido do usuário (21/10/2026, "Pode tirar essas legendas"): os três cards de produção do Resumo (Total de
  // vendas, Implantações e Termos aplicados) não têm a legenda abaixo do número. Não recoloque.
  // Três cards; na Leste sem venda no período, o Total de vendas some e ficam dois (07/12/2026).
  const cartoes = summary.slice(summary.indexOf('data-cards={showSales ? "3" : "2"}'), summary.indexOf('data-cards="2"'));
  assert.ok(cartoes.length > 0);
  assert.equal((cartoes.match(/<KpiCard/g) ?? []).length, 3);
  assert.doesNotMatch(cartoes, /note=/);
  assert.doesNotMatch(cartoes, /fora do total/);
});

test("turns operational data into prioritized process and revenue insights", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const insightsStart = dashboard.indexOf(
    'data-print-title="2. Insights e oportunidades"',
  );
  const insights = dashboard.slice(
    insightsStart,
    dashboard.indexOf('data-print-title="3. Vendas e Implantação"', insightsStart),
  );

  assert.match(dashboard, /value="insights"/);
  assert.match(insights, /Plano de ação priorizado/);
  assert.match(insights, /Casos com receita destravável/);
  assert.match(insights, /Estimativa: casos recuperáveis × ticket médio faturado/);
  assert.match(insights, /Causa observada, ação recomendada e impacto esperado/);
  // O ticket médio divide o valor de todas as cobranças pelas implantações com cobrança.
  assert.match(dashboard, /realizedBilledValue \/ model\.realizedCharged/);
});

test("uses a balanced implantation card grid", async () => {
  const [dashboard, css] = await Promise.all([
    readFile(`${root}/app/dashboard-client.tsx`, "utf8"),
    readFile(`${root}/app/globals.css`, "utf8"),
  ]);

  // A grade de quatro colunas segue na faixa da Implantação; a de Vendas virou a
  // árvore das vendas (14/10/2026).
  assert.equal(
    dashboard.match(/dashboard-kpi-grid-quad grid gap-3/g)?.length,
    1,
  );
  assert.match(
    css,
    /@media \(min-width: 1024px\)[\s\S]*?\.dashboard-kpi-grid-quad[\s\S]*?repeat\(4,/,
  );
});

test("renders the implantation city ranking as vertical columns", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const panelStart = dashboard.indexOf(
    'title="Ranking de implantações por cidade"',
  );
  const panel = dashboard.slice(
    panelStart,
    dashboard.indexOf("</Panel>", panelStart),
  );

  assert.match(panel, /data=\{model\.byCity\}/);
  assert.doesNotMatch(panel, /layout="vertical"/);
  assert.match(panel, /<XAxis[\s\S]*dataKey="city"[\s\S]*type="category"/);
  assert.match(panel, /<YAxis[\s\S]*type="number"/);
  assert.match(panel, /radius=\{\[8, 8, 0, 0\]\}/);
  assert.match(panel, /position="top"/);
});

test("reads the implantation panels as one narrative, not a stack of charts", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  // O value="termos" do botão da aba aparece antes do conteúdo, então o
  // fim do recorte precisa ser procurado a partir do início da seção.
  const inicio = dashboard.indexOf(
    'data-print-title="3. Vendas e Implantação"',
  );
  const secao = dashboard.slice(
    inicio,
    dashboard.indexOf('value="termos"', inicio),
  );
  const posicao = (titulo) => secao.indexOf(`title="${titulo}"`);

  // O quê → quando virou dinheiro → onde → por que o resto não faturou →
  // o que falta tratar → o que já foi tratado. Antes os dois rankings por
  // cidade ficavam depois dos painéis de diagnóstico do VCG, e o leitor
  // atravessava três recortes estreitos antes de saber onde as implantações
  // aconteciam.
  const ordem = [
    "Situação das implantações finalizadas",
    "Faturamento do período por mês de implantação",
    "Ranking de implantações por cidade",
    "Implantações Social por cidade",
    "Revisão dos casos VCG sem faturamento",
    "Matrículas provisórias de venda",
  ];
  // A "Verificação cadastral do VCG" saiu desta aba para a aba Cadastro - VCG (14/10/2026).
  assert.ok(posicao("Verificação cadastral do VCG") < 0, "a verificação cadastral não é mais desta aba");
  ordem.forEach((titulo) => assert.ok(posicao(titulo) > 0, titulo));
  ordem.slice(1).forEach((titulo, indice) =>
    assert.ok(
      posicao(ordem[indice]) < posicao(titulo),
      `${ordem[indice]} deveria vir antes de ${titulo}`,
    ),
  );
});

test("names the reading step of every implantation panel", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const inicio = dashboard.indexOf(
    'data-print-title="3. Vendas e Implantação"',
  );
  const secao = dashboard.slice(
    inicio,
    dashboard.indexOf('value="termos"', inicio),
  );

  // Os três últimos painéis são condicionais, então uma numeração fixa
  // ("Passo 5") mentiria no mês em que um deles não aparecesse. O rótulo diz
  // o que o painel responde, e a sequência se lê sozinha.
  const passos = [
    ["O que foi implantado", "Situação das implantações finalizadas"],
    ["Quando a cobrança saiu", "Faturamento do período por mês de implantação"],
    ["Onde as implantações acontecem", "Ranking de implantações por cidade"],
    ["Onde não há o que faturar", "Implantações Social por cidade"],
    ["Por que o restante não faturou", "Revisão dos casos VCG sem faturamento"],
    ["O que ainda espera tratativa", "Matrículas provisórias de venda"],
  ];
  for (const [passo, titulo] of passos) {
    assert.ok(
      secao.includes(`step="${passo}"\n                  title="${titulo}"`) ||
        secao.includes(`step="${passo}"\n                title="${titulo}"`),
      `${titulo} deveria abrir com o passo "${passo}"`,
    );
  }
  assert.ok(!/step="Passo \d/.test(secao), "numeração fixa quebra com painel condicional");
});

test("keeps the sales rankings in order: by team, then by city", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const inicio = dashboard.indexOf('id="sales-section-title"');
  const secao = dashboard.slice(
    inicio,
    dashboard.indexOf('id="implantation-section-title"', inicio),
  );
  const posicao = (titulo) => secao.indexOf(`title="${titulo}"`);

  // O gráfico "Vendas por origem" saiu a pedido do usuário; sobram os dois
  // rankings, primeiro por equipe e depois por cidade.
  assert.ok(posicao("Ranking de vendas por equipe") > 0);
  assert.ok(
    posicao("Ranking de vendas por equipe") <
      posicao("Ranking de vendas por cidade"),
  );
  assert.equal(posicao("Vendas por origem"), -1);
});

test("keeps the terms status chart inside the terms status section", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const inicio = dashboard.indexOf('aria-labelledby="terms-status-title"');
  const secao = dashboard.slice(
    inicio,
    dashboard.indexOf('aria-labelledby="terms-billable-title"', inicio),
  );

  // O gráfico de situação e o de prazo até o faturamento pertencem à seção
  // "Situação e prazos", mas estavam duas seções abaixo — depois do recorte
  // de faturáveis por mês, que é um corte da mesma população.
  assert.ok(secao.includes('title="Situação dos termos aplicados"'));
  assert.ok(secao.includes('title="Tempo até o faturamento"'));
});

test("the Verificação cadastral do VCG panel lives in the Cadastro - VCG tab (moved on 14/10/2026), with the same content", async () => {
  const dashboard = await readFile(`${root}/app/dashboard-client.tsx`, "utf8");
  assert.equal((dashboard.match(/title="Verificação cadastral do VCG"/g) ?? []).length, 1);
  const inicio = dashboard.indexOf('data-print-title="5. Cadastro e Venda VCG"');
  const fim = dashboard.indexOf('value="auditoria"', inicio);
  const aba = dashboard.slice(inicio, fim);
  assert.ok(aba.includes('step="O que o time já converteu"\n                  title="Verificação cadastral do VCG"'));
  // O mesmo conteúdo de antes: os quatro números, a tabela por equipe e o Excel das pendentes.
  for (const parte of [
    "model.vcgCadastralDone",
    "model.vcgCadastralOwnerChange",
    "model.vcgCadastralPending",
    "model.vcgCadastralByTeam",
    "exportCadastralPendingExcel",
    "Baixar as pendentes",
  ])
    assert.ok(aba.includes(parte), parte);
  // E ela segue condicional: só aparece quando há matrículas tocadas pelo VCG.
  assert.match(aba, /\{model\.vcgCadastralTotal \? \(\s*<Panel\s+step="O que o time já converteu"/);
  // Na aba Vendas e Implantação não sobrou nada dela.
  const vendas = dashboard.slice(
    dashboard.indexOf('data-print-title="3. Vendas e Implantação"'),
    dashboard.indexOf('value="termos"', dashboard.indexOf('data-print-title="3. Vendas e Implantação"')),
  );
  assert.ok(!vendas.includes("vcgCadastral"));
});
