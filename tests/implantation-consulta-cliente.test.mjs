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

test("stops calling registered customers unregistered", () => {
  assert.match(decisao, /validCustomer \|\| consulta/);
  // E o nome vem da base comercial quando a O.S. não trouxe um válido: um
  // Backlog sem nome de cliente não dá para trabalhar.
  assert.match(source, /name: consulta\.customerName, source: "Consulta Cliente"/);
});

test("only ever promotes — never invents a cadastro that is missing", () => {
  // Quando a consulta não encontra, o critério antigo continua valendo. Fora
  // das cidades cobertas a ausência não prova nada, então nada é rebaixado.
  const ordem = [
    'billedByServiceAvulso || billedByLegacy',
    '"Não faturada — Social"',
    'validCustomer || consulta',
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
  // uma recebesse o cruzamento, o mesmo mês mudaria de número ao fechar.
  const chamadas = source.split("buildRealizedImplantationRecords(").length - 1;
  assert.equal(chamadas, 3, "esperadas a definição e duas chamadas");
  assert.equal(
    source.split("consultaClienteByConnection,\n").length - 1 >= 2,
    true,
    "o índice precisa ser passado nas duas chamadas",
  );
});
