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
  const vendas = trecho('id="sales-section-title"', 'id="implantation-section-title"');
  for (const label of [
    "Total de vendas",
    "Venda comercial",
    "Venda Faturável",
    "Venda Outros Canais",
  ])
    assert.doesNotMatch(card(vendas, label), /\bnote=/, `Vendas: ${label}`);

  const implantacao = trecho('id="implantation-section-title"', 'label="Social"');
  for (const label of [
    "Implantações",
    "Implantação Serviços",
    "Implantação VCG",
    "Faturadas",
  ])
    assert.doesNotMatch(card(implantacao, label), /\bnote=/, `Implantação: ${label}`);

  const termos = trecho('id="terms-production-title"', "<Panel");
  for (const label of ["Termos aplicados", "Serviços", "VCG"])
    assert.doesNotMatch(card(termos, label), /\bnote=/, `Termos: ${label}`);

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
  ])
    assert.ok(!dashboard.includes(texto), `a legenda "${texto}" voltou`);
});

test("a legenda do Social das Implantações, que não foi citada, continua", () => {
  const implantacao = trecho(
    'id="implantation-section-title"',
    'label="Backlog de faturamento"',
  );
  assert.match(
    card(implantacao, "Social"),
    /Categoria Social, Cad Único, Projetos ou Baixa Renda/,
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
