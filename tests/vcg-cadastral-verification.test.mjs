import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// O VCG só visita matrícula que precisa de cadastro — é o trabalho dele.
// Então o TOQUE do VCG serve de marcador: se a matrícula que ele tocou hoje
// tem nome de cliente de verdade na base comercial, o cadastro foi feito.
//
// Em set/26 foram 18 de 20 cadastradas, contra 47% da cidade inteira SEM
// cadastro. É a comparação com a cidade que dá sentido ao número: sozinho,
// "18 de 20" não diz se foi o VCG que fez ou se Rio Bonito já era assim.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

const bloco = source.slice(
  source.indexOf("const vcgCadastralRecords = vcgFaturableRecords.filter("),
  source.indexOf("// As provisórias de VENDA, separadas das outras."),
);
assert.ok(bloco.includes("vcgCadastralByTeam"), "trecho não encontrado");

test("measures only what it can measure", () => {
  // A provisória de venda não existe na base comercial e a matrícula fora das
  // cidades cobertas não pode ser avaliada. Nos dois casos a ausência não é
  // resposta, então nenhuma das duas entra no denominador.
  assert.match(bloco, /!isProvisionalConnectionNumber\(record\.connection\) &&/);
  assert.match(
    bloco,
    /consultaClienteByConnection\.has\(record\.connection\)/,
  );
});

test("reuses the validator the dashboard already trusts", () => {
  // O mesmo isValidImplantationCustomerName que rejeita LOTE NAO CADASTRADO
  // em todo o resto do painel. Uma segunda lista de nomes genéricos seria uma
  // segunda verdade, e elas divergiriam.
  assert.match(
    bloco,
    /isValidImplantationCustomerName\(record\.consultaCustomerName\)/,
  );
  assert.doesNotMatch(bloco, /LOTE NAO CADASTRADO/);
});

test("does not count an owner change as a registration made", () => {
  // "Troca de Titularidade" no Forms é a prova de que a matrícula JÁ TINHA
  // nome: não se troca o titular de um lote não cadastrado. Contá-la como
  // cadastro novo inflaria a conversão com trabalho que não criou cadastro.
  assert.match(source, /hadOwnerChange = \(connection: string\) =>/);
  assert.match(source, /\?\.has\("Troca de Titularidade"\)/);
  assert.match(
    bloco,
    /vcgCadastralOwnerChange = vcgCadastralRecords\.filter\(/,
  );
  assert.match(
    bloco,
    /vcgCadastralDone = vcgCadastralRecords\.filter\(\s*\(record\) =>\s*isValidImplantationCustomerName\(record\.consultaCustomerName\) &&\s*!hadOwnerChange\(record\.connection\),/,
  );
  // A repartição por equipe usa o mesmo critério, senão as duas discordariam.
  assert.match(bloco, /!hadOwnerChange\(record\.connection\)\s*\)\s*current\.done \+= 1;/);
  // E os três estados aparecem na tela e no Excel.
  assert.match(source, /Titularidade trocada/);
  assert.match(source, /já tinham nome · só atualizadas/);
  assert.match(source, /Indicador: "Troca de Titularidade"/);
});

test("asks the history, not the filtered day, whether the name existed", () => {
  // "Esta matrícula já tinha nome?" é pergunta sobre o histórico dela. Usar os
  // Forms filtrados por dia faria a resposta mudar conforme o filtro da tela.
  assert.match(source, /generalValidForms\.forEach\(\(row\) => \{/);
  const indice = source.slice(
    source.indexOf("const formTypesByConnection"),
    source.indexOf("const vcgCadastralRecords"),
  );
  assert.doesNotMatch(indice, /\bvalidForms\.forEach/);
});

test("puts the city rate next to it, or the number means nothing", () => {
  assert.match(source, /consultaClienteWithoutRegistration = \[/);
  assert.match(source, /A cidade, para comparar/);
  assert.match(
    source,
    /model\.consultaClienteWithoutRegistration \/ model\.consultaClienteTotal/,
  );
  assert.match(source, /estão sem cadastro/);
});

test("says on screen that it is a snapshot, not a before-and-after", () => {
  // Sem essa ressalva o número vira prova de causalidade, que ele não é.
  assert.match(
    source,
    /É o retrato de hoje, não uma medição antes e depois/,
  );
  assert.match(source, /Guardar\s*\n?\s*um Consulta Cliente por mês/);
});

test("breaks it down by team, and hands over the pending list", () => {
  assert.match(source, /vcgCadastralByTeam = \[/);
  assert.match(source, /b\.total - a\.total \|\| a\.team\.localeCompare\(b\.team\)/);

  const funcao = source.slice(
    source.indexOf("  async function exportCadastralPendingExcel() {"),
    source.indexOf("  // A lista das provisórias de venda."),
  );
  assert.ok(funcao.length > 0, "função não encontrada");
  assert.match(funcao, /"Cadastro_Pendente"/);
  assert.match(funcao, /"Nome na base": record\.consultaCustomerName/);
  // A ressalva da tela viaja com o arquivo.
  assert.match(funcao, /Indicador: "Ressalva"/);
});

test("uses the Field name as the before, which turns inference into proof", () => {
  // O Consulta Cliente diz o nome de HOJE; a O.S. do Field diz o nome que
  // estava lá quando a equipe chegou. Genérico na visita e nome de verdade
  // agora é conversão comprovada, não inferida.
  assert.match(source, /const fieldNameWasGeneric = \(connection: string\) => \{/);
  // Só Atividades serve de "antes": Cadastro e base de faturamento são
  // retratos de hoje, como o próprio Consulta Cliente.
  assert.match(source, /item\.source\.startsWith\("Atividades"\)/);
  // Sem registro no Field não há "antes" — e não se afirma conversão.
  assert.match(source, /if \(!doField\.length\) return false;/);
  assert.match(
    source,
    /vcgCadastralProven = vcgCadastralDone\.filter\(\(record\) =>\s*fieldNameWasGeneric\(record\.connection\),/,
  );
  assert.match(source, /com prova/);
  assert.match(source, /Indicador: "Cadastro feito — com prova no Field"/);
});
