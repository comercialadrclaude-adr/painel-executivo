import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// "Clientes sem cadastro" chegou a 43 de 48 implantações VCG. O rótulo
// decidia pelo NOME na O.S.: sem nome válido, sem cadastro. Mas a matrícula
// que existe na base comercial TEM cliente cadastrado — o que falta é o nome
// na ordem de serviço, não o cadastro. Eram 43 trabalhos mandados para o
// balde de "não dá para cobrar" quando o que precisavam era ser cobrados.
//
// E o "Social" da implantação usava includes("SOCIAL"), a mesma regra estreita
// que já tinha escondido cinco das oito isentas nas faturáveis.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

const decisao = source.slice(
  source.indexOf("      consulta = consultaClienteByConnection.get(record.connection),"),
  source.indexOf('              : "Clientes sem cadastro";'),
);
assert.ok(decisao.length > 0, "trecho da decisão não encontrado");

test("uses the sub-category list for Social, not just the word", () => {
  // A categoria da O.S. só diz Social quando alguém preencheu assim; a base
  // comercial sabe que CAD UNICO, PROJETOS e BAIXA RENDA também não faturam.
  assert.match(decisao, /norm\(category\)\.includes\("SOCIAL"\) \|\|/);
  assert.match(decisao, /NON_BILLING_SUB_CATEGORIES\.has\(consulta\.subCategory\)/);
});

test("demands proof of a customer, not the mere existence of the matrícula", () => {
  // O primeiro corte desta mudança promovia qualquer matrícula encontrada na
  // base. Mas 12.411 das 26.416 linhas de Rio Bonito — 47% — estão lá com
  // nome genérico, esperando exatamente a mesma tratativa: existir não prova
  // cadastro. Dezenas de casos "LOTE NAO CADASTRADO · Inativa" foram parar em
  // Backlog, onde não deviam estar.
  assert.match(decisao, /validCustomer \|\| isTreatedConsultaCliente\(consulta\)/);
  assert.doesNotMatch(decisao, /validCustomer \|\| consulta\b/);

  const prova = source.slice(
    source.indexOf("function isTreatedConsultaCliente"),
    source.indexOf("function consolidateImplantationBillingRows"),
  );
  assert.ok(prova.length > 0, "função de prova não encontrada");
  // As duas condições que o usuário nomeou: nome de verdade e ligação em
  // serviço. O validador de nome já existia e já rejeita LOTE NAO CADASTRADO.
  assert.match(prova, /isValidImplantationCustomerName\(consulta\.customerName\)/);
  assert.match(prova, /!UNTREATED_CONNECTION_STATUSES\.has\(consulta\.connectionStatus\)/);

  // E o nome da base só é aproveitado quando é um nome de verdade.
  assert.match(
    source,
    /isValidImplantationCustomerName\(consulta\?\.customerName\)/,
  );
});

test("counts a cut connection as a customer, because it is one", () => {
  const lista = source.slice(
    source.indexOf("const UNTREATED_CONNECTION_STATUSES"),
    source.indexOf("function isTreatedConsultaCliente"),
  );
  // Inativa, Desativada e Provisória: não houve tratativa.
  for (const estado of ["INATIVA", "DESATIVADA", "PROVISORIA"])
    assert.match(lista, new RegExp(`"${estado}"`));
  // Cortada e Corte Pedido ficam de fora: ali existe cliente, com dívida, e é
  // justamente alguém a cobrar.
  assert.doesNotMatch(lista, /"CORTADA"/);
  assert.doesNotMatch(lista, /"CORTE PEDIDO"/);
});

test("only ever promotes — never invents a cadastro that is missing", () => {
  // Quando a consulta não encontra, o critério antigo continua valendo. Fora
  // das cidades cobertas a ausência não prova nada, então nada é rebaixado.
  const ordem = [
    'billedByServiceAvulso || billedByLegacy',
    '"Não faturada — Social"',
    'validCustomer || isTreatedConsultaCliente(consulta)',
    '"Clientes sem cadastro"',
  ];
  let anterior = -1;
  for (const marca of ordem) {
    const posicao = source.indexOf(marca, anterior + 1);
    assert.ok(posicao > anterior, `fora de ordem: ${marca}`);
    anterior = posicao;
  }
});

test("passes the lookup into both places that build the records", () => {
  // Uma é a coorte do mês corrente, a outra congela os meses fechados. Se só
  // uma recebesse o cruzamento, o mesmo mês mudaria de número ao fechar. A
  // terceira lê as implantações de outro mês para o Backlog da venda faturável,
  // pela mesma regra, e também recebe o cruzamento.
  const chamadas = source.split("buildRealizedImplantationRecords(").length - 1;
  assert.equal(chamadas, 4, "esperadas a definição e três chamadas");
  assert.equal(
    source.split("consultaClienteByConnection,\n").length - 1 >= 3,
    true,
    "o índice precisa ser passado nas três chamadas",
  );
});
