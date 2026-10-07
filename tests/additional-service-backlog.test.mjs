import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// A coluna "Serviço adicionais resposta" preenchida marca a implantação com
// serviço adicional. A coluna é reduzida aos códigos de termo já na leitura,
// então a marca de "veio preenchida" tem de nascer ali. Na contagem, essas
// implantações não têm situação própria: em Serviços entram no Backlog e na VCG
// entram em Clientes sem cadastro (countImplantationSituations).

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

const trecho = source.slice(
  source.indexOf("const ADDITIONAL_SERVICE_FLAG"),
  source.indexOf("function val("),
);
const context = vm.createContext({
  Set,
  // isDesdobroResponse (no mesmo trecho) poupa o texto que é só código reconhecido.
  PRESERVED_SERVICE_MARKERS: vm.runInNewContext(
    source.match(/const PRESERVED_SERVICE_MARKERS =\s*(\/.+\/g);/)[1],
  ),
  norm: (value) =>
    String(value ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9]+/g, " ")
      .trim()
      .toUpperCase(),
  NORMALIZED_ROW_KEEP_KEYS: new Set(["SERVICO ADICIONAIS RESPOSTA", "MATRICULA"]),
  TERM_SERVICE_COLUMN_KEYS: new Set(["SERVICO ADICIONAIS RESPOSTA"]),
  preservedServiceMarkers: (value) => (String(value ?? "").trim() ? "SEM CODIGO DE TERMO" : null),
});
vm.runInContext(
  ts.transpileModule(trecho, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText + "\nglobalThis.__out = { normalizedRow, hasAdditionalService };",
  context,
);
const { normalizedRow, hasAdditionalService } = context.__out;

test("marks the row whose additional-services column came filled", () => {
  const vistoria = normalizedRow(
    { Matrícula: "101733606", "Serviço adicionais resposta": "VISTORIA DE IRREGULARIDADE - PÓS VARREDURA" },
    "a.xlsx", "s", "p", 0,
  );
  const hd = normalizedRow(
    { Matrícula: "1", "Servicos adicionais resposta": "SUBSTITUIÇÃO DE HD (SEM CUSTO)" },
    "a.xlsx", "s", "p", 0,
  );
  const vazia = normalizedRow(
    { Matrícula: "2", "Serviço adicionais resposta": "  " },
    "a.xlsx", "s", "p", 0,
  );
  const semColuna = normalizedRow({ Matrícula: "3" }, "a.xlsx", "s", "p", 0);
  assert.equal(hasAdditionalService(vistoria), true);
  assert.equal(hasAdditionalService(hd), true);
  assert.equal(hasAdditionalService(vazia), false);
  assert.equal(hasAdditionalService(semColuna), false);
  // A coluna continua reduzida aos códigos de termo, como antes.
  assert.equal(vistoria["SERVICO ADICIONAIS RESPOSTA"], "SEM CODIGO DE TERMO");
});

test("rereads the cached folder so the new mark reaches every row", () => {
  assert.ok(Number(source.match(/const PARSER_VERSION = (\d+);/)[1]) >= 19);
});

test("counts the implantations with an additional service inside the Backlog, not apart from it", () => {
  // Sem linha própria nos cards de ações: o Backlog e os sem cadastro já as contêm.
  assert.doesNotMatch(source, /Com serviço adicional — não é Backlog/);
  // O Excel as mostra só como informação, dizendo onde elas já estão contadas.
  assert.match(
    source,
    /Indicador: "Com serviço adicional \(já dentro do Backlog de Serviços e dos sem cadastro da VCG\)", Valor: model\.realizedAdditionalService/,
  );
  // O cartão e o texto de ajuda do Backlog não dizem mais "sem serviço adicional".
  assert.doesNotMatch(source, /não Social · sem serviço adicional/);
  assert.doesNotMatch(source, /Backlog = finalizadas, não Social, com nome válido, sem serviço adicional/);
});
