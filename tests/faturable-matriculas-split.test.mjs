import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// A repartição do card "Matrículas únicas faturáveis" precisa SOMAR o total.
//
// A parcela do Forms contava toda matrícula presente no Forms, inclusive as
// que também estavam no Field. Ao lado de "Só Field" e "Nas duas" — uma
// exclusiva, outra um subconjunto dela mesma — as três não eram comparáveis:
// 18 + 11 + 5 dava 34 para um total de 29, e quem somava chegava a um número
// que não existe em lugar nenhum.
//
// Agora as três são exclusivas entre si. Este arquivo trava a identidade.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

const bloco = source.slice(
  source.indexOf("    const vcgFaturableOverlap = "),
  source.indexOf("    // O card mostra o total e a repartição por fonte"),
);
assert.ok(bloco.includes("vcgFaturableFormsOnly"), "trecho não encontrado");

function calcular(fieldKeys, formKeys) {
  const context = vm.createContext({
    Set,
    vcgFaturableOsKeys: new Set(fieldKeys),
    vcgFaturableFormKeys: new Set(formKeys),
  });
  vm.runInContext(
    ts.transpileModule(bloco, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.None,
      },
    }).outputText +
      "\nglobalThis.__out = { vcgFaturableOverlap, vcgFaturableFieldOnly," +
      " vcgFaturableFormsOnly, vcgFaturable };",
    context,
  );
  return context.__out;
}

test("adds the three parts up to the total, always", () => {
  const casos = [
    // Field: A B C D E F · Forms: E F G H — sobreposição de 2.
    [["A", "B", "C", "D", "E", "F"], ["E", "F", "G", "H"]],
    // Nenhuma sobreposição.
    [["A", "B"], ["C", "D"]],
    // Sobreposição total: as mesmas matrículas nas duas fontes.
    [["A", "B"], ["A", "B"]],
    // Uma fonte vazia, dos dois lados.
    [["A", "B"], []],
    [[], ["A", "B"]],
    // Nada em lugar nenhum.
    [[], []],
  ];
  for (const [field, forms] of casos) {
    const r = calcular(field, forms);
    assert.equal(
      r.vcgFaturableFormsOnly + r.vcgFaturableFieldOnly + r.vcgFaturableOverlap,
      r.vcgFaturable,
      `não fecha para Field=[${field}] Forms=[${forms}]`,
    );
  }
});

test("names each part by what it actually holds", () => {
  const r = calcular(["A", "B", "C", "D", "E", "F"], ["E", "F", "G", "H"]);
  assert.equal(r.vcgFaturable, 8);
  // Só Field: A B C D. Só Forms: G H. Nas duas: E F.
  assert.equal(r.vcgFaturableFieldOnly, 4);
  assert.equal(r.vcgFaturableFormsOnly, 2);
  assert.equal(r.vcgFaturableOverlap, 2);
});

test("keeps the inclusive count available where it stands alone", () => {
  // vcgFaturableForms segue existindo e segue inclusivo: no Resumo Executivo
  // "Faturáveis VCG — Forms (matrículas únicas)" é um número sozinho, e ali a
  // resposta certa é quantas matrículas o Forms tem — com ou sem Field.
  assert.match(source, /vcgFaturableForms: vcgFaturableFormKeys\.size,/);
  assert.match(
    source,
    /Indicador: "Faturáveis VCG — Forms \(matrículas únicas\)",\s*Valor: model\.vcgFaturableForms,/,
  );
});

test("keeps the exclusive source split where it is still read", () => {
  // A repartição por fonte saiu do card, que passou a carregar a situação
  // real de cada matrícula — sete números num card só não seria "claro e de
  // fácil entendimento". Ela continua no Resumo do Excel, com os mesmos
  // rótulos exclusivos da coluna Fonte.
  assert.match(source, /\{ Indicador: "Só no Forms", Valor: model\.vcgFaturableFormsOnly \}/);
  assert.match(source, /\{ Indicador: "Só no Field", Valor: model\.vcgFaturableFieldOnly \}/);
  assert.match(source, /\{ Indicador: "Nas duas fontes", Valor: model\.vcgFaturableOverlap \}/);

  // E o número inclusivo não pode voltar para perto dos exclusivos: é ele que
  // estourava a soma.
  // O fecho tem de ser procurado A PARTIR do início: "Resumo" é o nome da
  // primeira aba de todos os Excel do painel, e indexOf sem posição inicial
  // devolveria um trecho vazio — um teste que passa sem olhar nada.
  const inicioResumo = source.indexOf('{ Indicador: "Apuradas no Forms + Field"');
  const resumo = source.slice(
    inicioResumo,
    source.indexOf(
      'XLSX.utils.book_append_sheet(workbook, summary, "Resumo")',
      inicioResumo,
    ),
  );
  assert.ok(resumo.length > 0, "trecho do Resumo não encontrado");
  assert.doesNotMatch(resumo, /model\.vcgFaturableForms\b/);
});
