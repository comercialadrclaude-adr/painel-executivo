import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

// Pedido do usuário (07/10/2026): tirar as legendas que ficavam abaixo do
// número de alguns cards das abas Vendas, Implantação e Termos, e tirar o
// gráfico "Vendas por origem". As legendas que NÃO foram citadas (Social,
// Backlog, Sem cadastro…) continuam onde estavam.

const root = fileURLToPath(new URL("..", import.meta.url));
const dashboard = await readFile(`${root}/app/dashboard-client.tsx`, "utf8");

// Pedaço do código que vai do rótulo do card até o ícone dele: é onde ficam a
// legenda (`note=`) e o detalhe do card.
function card(secao, label) {
  const inicio = secao.indexOf(`label="${label}"`);
  assert.ok(inicio > 0, `card "${label}" não encontrado`);
  const fim = secao.indexOf("icon={", inicio);
  assert.ok(fim > inicio, `card "${label}" sem ícone`);
  return secao.slice(inicio, fim);
}
function trecho(inicio, fim) {
  const a = dashboard.indexOf(inicio);
  assert.ok(a > 0, `não achei ${inicio}`);
  const b = dashboard.indexOf(fim, a);
  assert.ok(b > a, `não achei ${fim} depois de ${inicio}`);
  return dashboard.slice(a, b);
}

test("Vendas, Implantação e Termos: os cards citados ficam sem legenda", () => {
  // Os quatro cards de Vendas (Total de vendas, Venda comercial, Base Faturável e Venda Outros
  // Canais) viraram a árvore das vendas em 14/10/2026: sem card e sem legenda.
  const vendas = trecho('id="sales-section-title"', 'title="Vendas por dia"');
  assert.doesNotMatch(vendas, /<KpiCard/);
  assert.doesNotMatch(vendas, /\bnote=/);

  const implantacao = trecho('id="implantation-section-title"', 'label="Social"');
  // Os três cards "Implantações", "Implantação Serviços" e "Implantação VCG" viraram a mini árvore.
  for (const label of ["Faturadas"])
    assert.doesNotMatch(card(implantacao, label), /\bnote=/, `Implantação: ${label}`);

  // Os três cards de Termos (Termos aplicados, Serviços e VCG) viraram a árvore dos termos
  // em 14/10/2026: sem card e sem legenda.
  const termos = trecho('id="terms-production-title"', "<Panel");
  assert.doesNotMatch(termos, /<KpiCard/);
  assert.doesNotMatch(termos, /\bnote=/);

  // Os textos em si não voltam em lugar nenhum.
  for (const texto of [
    "Faturável · Outros Canais fica fora",
    "· Finalizada`",
    "313001 + Forms · matrícula única",
    "separado do Total de vendas",
    'note="Matrícula distinta"',
    "Finalizadas e localizadas com valor",
    "Frente pela equipe (prefixo do Recurso)",
    "Equipes que não são da frente VCG",
    "Equipes VCG (RIOVCGEXTIN",
    // As duas frases dos cards "Base Faturável" (aba Vendas e Implantação e aba
    // Cadastro - VCG) que o usuário mandou tirar (07/10/2026).
    "Social: a mesma regra das Implantações (Consulta Cliente, O.S. ou Cadastro).",
    "Venda: O.S. de venda VCG (313001) ou &quot;Venda factível&quot; do Forms.",
    "Tratativa cadastral: &quot;Lote não cadastrado — novo cliente&quot; do",
  ])
    assert.ok(!dashboard.includes(texto), `a legenda "${texto}" voltou`);
});

test("a Base Faturável (card da aba Cadastro - VCG e detalhe da árvore das vendas) não explica o Social nem a Venda × Tratativa cadastral", () => {
  const cards = [];
  for (
    let i = dashboard.indexOf('label="Base Faturável"');
    i > 0;
    i = dashboard.indexOf('label="Base Faturável"', i + 1)
  )
    cards.push(dashboard.slice(i, dashboard.indexOf("icon={", dashboard.indexOf("detail={", i))));
  assert.equal(cards.length, 1, "esperado o card Base Faturável da aba Cadastro - VCG");
  // E o detalhe que fica embaixo da árvore das vendas.
  cards.push(
    trecho("data-sales-tree-detail", 'title="Vendas por dia"'),
  );
  for (const card of cards) {
    assert.doesNotMatch(card, /a mesma regra das Implantações/);
    assert.doesNotMatch(card, /Consulta Cliente, O\.S\. ou Cadastro/);
    assert.match(card, /<FaturableKinds /);
  }
  assert.match(cards[0], /<BacklogStages /);
  // O componente que desenha Venda e Tratativa cadastral só traz os números.
  const kinds = dashboard.slice(
    dashboard.indexOf("function FaturableKinds("),
    dashboard.indexOf("function SocialSplitNote("),
  );
  assert.doesNotMatch(kinds, /313001|Venda factível|Lote não cadastrado/);
  assert.doesNotMatch(kinds, /<p /);
});

test("a legenda do Social das Implantações, que não foi citada, continua", () => {
  const implantacao = trecho(
    'id="implantation-section-title"',
    'label="Backlog de faturamento"',
  );
  assert.match(
    card(implantacao, "Social"),
    /Categoria Social, Cad Único, Projetos, Baixa Renda, Bairro Legal ou IBGE/,
  );
});

test("o card só desenha a legenda quando ela existe", () => {
  const inicio = dashboard.indexOf("function KpiCard(");
  const funcao = dashboard.slice(inicio, dashboard.indexOf("\nfunction FrontSplit", inicio));
  assert.match(funcao, /note\?: string;/);
  assert.match(funcao, /\{note \? \(\s*<p className="dashboard-kpi-note/);
});

test("o gráfico Vendas por origem saiu e a aba Vendas segue com seus painéis", () => {
  assert.ok(!dashboard.includes("Vendas por origem"));
  assert.ok(!dashboard.includes("salesByFront"));
  const vendas = trecho('id="sales-section-title"', 'id="implantation-section-title"');
  for (const titulo of [
    "Vendas por dia",
    "Ranking de vendas por equipe",
    "Ranking de vendas por cidade",
  ])
    assert.ok(vendas.includes(`title="${titulo}"`), `Vendas perdeu "${titulo}"`);
});
