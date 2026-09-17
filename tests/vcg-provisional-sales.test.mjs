import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// A venda de ligação nova nasce com uma matrícula provisória de 11 dígitos
// começando em 92. Depois da tratativa ela vira uma matrícula real de 9
// dígitos, com OUTRA numeração, e o número provisório não fica guardado em
// campo nenhum — nem no Forms, nem no Field, nem na base comercial.
//
// Por isso este painel conta o que é certo — quantas entraram e há quanto
// tempo esperam — e NÃO inventa uma contagem de tratadas. O risco que ele
// existe para evitar é o de as provisórias virarem um bloco sem idade, que
// parece um problema eterno em vez de uma fila com prazo.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

test("separates the sale provisional from the provisional connection", () => {
  // Duas coisas diferentes caem em "Provisória": o número 92... que ainda vai
  // nascer como matrícula, e a matrícula real cuja ligação está provisória.
  // Só a primeira é uma venda sem cadastro.
  assert.match(
    source,
    /vcgProvisionalSaleRecords = vcgFaturableRecords\.filter\(\s*\(record\) =>\s*record\.status === "Provisória" &&\s*isProvisionalConnectionNumber\(record\.connection\),/,
  );
  assert.match(
    source,
    /vcgProvisionalConnectionRecords = vcgFaturableRecords\.filter\(\s*\(record\) =>\s*record\.status === "Provisória" &&\s*!isProvisionalConnectionNumber\(record\.connection\),/,
  );
  // As duas somam a parcela "Provisória" do card, que não mudou.
  assert.match(source, /vcgProvisionalSale: vcgProvisionalSaleRecords\.length/);
  assert.match(
    source,
    /vcgProvisionalConnection: vcgProvisionalConnectionRecords\.length/,
  );
});

test("counts entries per month and the age of the oldest", () => {
  assert.match(source, /vcgProvisionalByMonth = \[/);
  assert.match(source, /current\.oldestDays = Math\.max\(/);
  assert.match(source, /a\.month\.localeCompare\(b\.month\)/);
  assert.match(source, /<th className="py-2 pr-3 font-bold">Mês da venda<\/th>/);
  assert.match(source, /Entraram/);
  assert.match(source, /Mais antiga/);
});

test("ages them in four bands, with the oldest called out in red", () => {
  const faixas = source.slice(
    source.indexOf("const vcgProvisionalAging = ["),
    source.indexOf("const vcgFaturableConfirmed"),
  );
  assert.ok(faixas.length > 0, "faixas não encontradas");
  for (const rotulo of [
    "Até 30 dias",
    "31 a 60 dias",
    "61 a 90 dias",
    "Mais de 90 dias",
  ])
    assert.match(faixas, new RegExp(`"${rotulo}"`));
  // A faixa mais velha é a que interessa: ali a tratativa emperrou ou a venda
  // se perdeu. Ela não pode ter a mesma cor das outras.
  assert.match(source, /faixa\.min >= 91\s*\? "text-red-700"/);
});

test("says on screen why there is no count of treated ones", () => {
  // O painel não pode deixar a ausência parecer esquecimento: sem essa
  // explicação, quem lê vai procurar a coluna que falta.
  assert.match(source, /Por que não existe uma contagem de “tratadas”/);
  assert.match(source, /não fica guardado\s*\n?\s*em campo nenhum/);
  assert.match(source, /quantas entraram e há quanto tempo esperam/);
});

test("hands over the list, because the panel only gives the size of the pile", () => {
  assert.match(source, /void exportProvisionalSalesExcel\(\)/);
  const funcao = source.slice(
    source.indexOf("  async function exportProvisionalSalesExcel() {"),
    source.indexOf("  // A tabela de faturáveis por mês na forma em que ela é lida"),
  );
  assert.ok(funcao.length > 0, "função não encontrada");
  assert.match(funcao, /"Provisorias_De_Venda"/);
  // Número, equipe e data: é com isso que se cobra a tratativa de quem vendeu.
  assert.match(funcao, /"Matrícula provisória": record\.connection/);
  assert.match(funcao, /"Dias esperando"/);
  assert.match(funcao, /Equipe: record\.team/);
  // E o Resumo carrega a mesma ressalva da tela.
  assert.match(funcao, /"Por que não há contagem de tratadas"/);
});
