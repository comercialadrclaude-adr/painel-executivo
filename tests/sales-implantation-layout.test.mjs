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
  assert.match(combinedTab, /label="Total de vendas"/);
  assert.match(combinedTab, /label="Implantações"/);
  assert.match(combinedTab, /label="Implantações Faturadas no Mês"/);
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

test("renders sales origins as a column chart", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const panelStart = dashboard.indexOf('title="Vendas por origem"');
  const panel = dashboard.slice(
    panelStart,
    dashboard.indexOf("</Panel>", panelStart),
  );

  assert.match(panel, /data=\{model\.salesByFront\}/);
  assert.doesNotMatch(panel, /layout="vertical"/);
  assert.match(panel, /<XAxis[\s\S]*dataKey="name"[\s\S]*type="category"/);
  assert.match(panel, /<YAxis type="number"/);
  assert.match(panel, /radius=\{\[8, 8, 0, 0\]\}/);
  assert.match(panel, /position="top"/);
});

test("uses fluid card grids without squeezing status labels", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const css = await readFile(`${root}/app/globals.css`, "utf8");

  assert.match(dashboard, /front-status-layout grid gap-3/);
  assert.match(dashboard, /front-status-metrics mt-3 grid gap-2/);
  // A aba Implantação usa sua própria grade fluida (mesma técnica auto-fit),
  // restaurada intencionalmente ("Restaura visuais e integra metas por
  // frente") em paralelo à grade front-status-* usada em Termos.
  assert.match(dashboard, /implantation-summary-metrics mt-3 grid gap-3/);
  assert.match(css, /\.implantation-summary-metrics[\s\S]*auto-fit[\s\S]*7rem/);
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
  assert.match(dashboard, /data-cards="3"/);
  assert.match(dashboard, /data-cards="2"/);
  const resumo = dashboard.slice(
    dashboard.indexOf('data-print-title="1. Resumo Executivo"'),
    dashboard.indexOf('data-print-title="2. Insights'),
  );
  assert.ok(
    resumo.indexOf('data-cards="3"') <
      resumo.indexOf('label="Implantações Faturadas no Mês"'),
  );
  assert.ok(
    resumo.indexOf('data-cards="2"') <
      resumo.indexOf('label="Implantações Faturadas no Mês"'),
  );
  assert.ok(
    resumo.indexOf('data-cards="3"') < resumo.indexOf('data-cards="2"'),
  );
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
  assert.match(summary, /Comercial \+.*Faturável/);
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

  // Vendas e Implantação compartilham a mesma grade para que os cards das
  // duas faixas tenham a mesma largura na mesma tela.
  assert.equal(
    dashboard.match(/dashboard-kpi-grid-quad grid gap-3/g)?.length,
    2,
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
    "Verificação cadastral do VCG",
  ];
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
    ["O que o time já converteu", "Verificação cadastral do VCG"],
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

test("shows what makes up the sales total before ranking who sold it", async () => {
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

  // "Vendas por origem" decompõe o número do card do topo. Vinha depois dos
  // dois rankings, ou seja: o leitor via o recorte por equipe e por cidade
  // antes de saber de que partes o total era feito.
  assert.ok(posicao("Vendas por origem") > 0);
  assert.ok(
    posicao("Vendas por origem") < posicao("Ranking de vendas por equipe"),
  );
  assert.ok(
    posicao("Ranking de vendas por equipe") <
      posicao("Ranking de vendas por cidade"),
  );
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
