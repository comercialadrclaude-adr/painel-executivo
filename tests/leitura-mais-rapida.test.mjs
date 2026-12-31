// Leitura mais rápida (pedido do usuário, 31/12/2026: "otimizar o máximo possível o carregamento dos arquivos"): as colunas que
// a leitura descarta saem do arquivo antes de o SheetJS abrir, a leitura roda em segundo plano e a Leste aproveita o que o
// Interior já leu. A regra que estes testes guardam: as linhas são AS MESMAS da leitura inteira.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import vm from "node:vm";
import { build } from "esbuild";

const root = new URL("../", import.meta.url);
vm.runInThisContext(await readFile(new URL("public/vendor/xlsx.full.min.js", root), "utf8"));
const XLSX = globalThis.XLSX;
const folder = await mkdtemp(join(tmpdir(), "leitura-"));
test.after(() => rm(folder, { recursive: true, force: true }));
async function load(path) {
  const outfile = join(folder, `${path.replace(/\W/g, "_")}.mjs`);
  await build({ entryPoints: [new URL(path, root).pathname], outfile, bundle: true, format: "esm", logLevel: "error" });
  return import(pathToFileURL(outfile));
}
const { slimXlsx, slimCsv, skippedColumns, INTACT_ROWS } = await load("lib/planilha-enxuta.ts");
const { readInParallel, readerCount } = await load("lib/leitores.ts");
const read = new Set(["Cidade", "Data", "Matrícula", "Observação", "N° da Ligação"]);
const isRead = (header) => read.has(header);
const options = { type: "array", cellDates: true, cellHTML: false, cellFormula: false };
const pick = (rows) => rows.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => read.has(key))));

// As linhas como parseSelectedFile as lê: sem as vazias, contadas; só com as colunas lidas.
function rowsOf(sheet, slim) {
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  const skipped = slim ? skippedColumns(sheet, range, isRead) : null;
  if (skipped) sheet["!cols"] = skipped;
  const rows = XLSX.utils
    .sheet_to_json(sheet, { defval: null, raw: true, range, skipHidden: Boolean(skipped) })
    .filter((row) => Object.values(row).some((value) => value !== null && String(value).trim() !== ""));
  return { rows: pick(rows), keys: rows.length ? Object.keys(rows[0]).length : 0 };
}

const header = ["Campo 1", "Cidade", "Campo 2", "Data", "Matrícula", "Observação", "Campo 3", "Cidade", "Campo 4"];
const line = (index) => [
  `texto que não é lido ${index}`,
  index % 5 ? "SÃO GONÇALO" : "",
  index * 1.5,
  new Date(Date.UTC(2026, 11, 1 + (index % 28))),
  index % 3 ? 109900000 + index : String(109900000 + index),
  index % 4 ? `linha\nquebrada & "aspas" <b> ç ${index}` : null,
  true,
  "repetida",
  index % 2 ? "x" : null,
];
const lines = Array.from({ length: 200 }, (_, index) => line(index));
lines[60] = ["só coluna descartada", null, null, null, null, null, null, null, null];
lines[61] = Array(9).fill(null);
lines[62] = [null, null, null, null, null, "   ", null, null, "conta no total"];

function workbook(sheets, write = {}) {
  const book = XLSX.utils.book_new();
  for (const [name, content] of Object.entries(sheets))
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(content, { cellDates: true }), name);
  return new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx", ...write }));
}

for (const [title, write] of [
  ["textos compartilhados", { bookSST: true }],
  ["textos na própria célula", { bookSST: false }],
  ["zip sem compressão", { bookSST: true, compression: false }],
  ["zip comprimido", { bookSST: true, compression: true }],
])
  test(`xlsx enxuto dá as mesmas linhas da leitura inteira: ${title}`, async () => {
    const bytes = workbook(
      { Dados: [["Relatório de atividades"], [], header, ...lines], Resumo: [["nada", "aqui"], [1, 2]] },
      write,
    );
    const slim = await slimXlsx(bytes, isRead);
    assert.ok(slim, "o arquivo é enxugado");
    const whole = XLSX.read(bytes, options);
    const light = XLSX.read(slim, options);
    assert.deepEqual(light.SheetNames, whole.SheetNames);
    for (const name of whole.SheetNames) {
      whole.Sheets[name]["!ref"] = whole.Sheets[name]["!ref"].replace(/^A1/, name === "Dados" ? "A3" : "A1");
      light.Sheets[name]["!ref"] = whole.Sheets[name]["!ref"];
      assert.deepEqual(rowsOf(light.Sheets[name], true).rows, rowsOf(whole.Sheets[name], false).rows);
    }
    const cells = (book) => Object.keys(book.Sheets.Dados).length;
    assert.ok(cells(light) < cells(whole) * 0.8, "as colunas descartadas não viram célula");
  });

test("a linha só com coluna descartada continua contando no total", async () => {
  const bytes = workbook({ Dados: [header, ...lines] }, { bookSST: true });
  const whole = rowsOf(XLSX.read(bytes, options).Sheets.Dados, false);
  const light = rowsOf(XLSX.read(await slimXlsx(bytes, isRead), options).Sheets.Dados, true);
  assert.equal(light.rows.length, whole.rows.length);
  assert.equal(whole.rows.length, 199);
  assert.ok(light.keys < whole.keys);
});

test("arquivo sem coluna conhecida, que não é zip ou quebrado segue inteiro", async () => {
  assert.equal(await slimXlsx(workbook({ A: [["x", "y"], [1, 2]] }), isRead), null);
  assert.equal(await slimXlsx(new TextEncoder().encode("Cidade;Data"), isRead), null);
  assert.equal(await slimXlsx(workbook({ Dados: [header, ...lines] }).slice(0, 900), isRead), null);
});

for (const [title, separator, newline] of [["; e CRLF", ";", "\r\n"], [", e LF", ",", "\n"], ["tabulação e CR", "\t", "\r"]])
  test(`csv enxuto dá as mesmas linhas da leitura inteira: ${title}`, () => {
    const content = [header.map((name) => name.replace("ã", "a").replace("í", "i"))]
      .concat(
        lines.map((fields, index) =>
          fields.map((value, column) =>
            value === null || value instanceof Date
              ? index % 2 && value ? "01/12/2026" : ""
              : column === 5 || index % 7 === 0
                ? `"${String(value).replaceAll('"', '""')}${separator} fim"`
                : column === 0 && index % 9 === 0 ? `3/4" solto` : String(value),
          ),
        ),
      )
      .map((fields) => fields.join(separator))
      .join(newline);
    const names = new Set(["Cidade", "Data", "Matricula", "Observacao"]);
    for (const prefix of ["", "\uFEFF"]) {
      const bytes = new TextEncoder().encode(prefix + content);
      const slim = slimCsv(bytes, (name) => names.has(name));
      assert.ok(slim && slim.length < bytes.length * 0.9);
      const rows = (data) =>
        XLSX.utils
          .sheet_to_json(XLSX.read(data, { ...options, raw: true }).Sheets.Sheet1, { defval: null, raw: true })
          .filter((row) => Object.values(row).some((value) => value !== null && String(value).trim() !== ""))
          .map((row) => Object.fromEntries([...names].map((name) => [name, row[name] ?? null])));
      assert.deepEqual(rows(slim), rows(bytes));
    }
  });

test("csv curto, sem coluna conhecida ou sem separador claro segue inteiro", async () => {
  const encode = (text) => new TextEncoder().encode(text);
  assert.equal(slimCsv(encode("Cidade;Data\nA;B\n"), isRead), null);
  assert.equal(slimCsv(encode("a;b;c\n".repeat(3000)), isRead), null);
  assert.equal(slimCsv(encode("uma palavra\n".repeat(3000)), isRead), null);
  const source = await readFile(new URL("app/dashboard-client.tsx", root), "utf8");
  assert.equal(Number(source.match(/const HEADER_SEARCH_ROWS = (\d+);/)[1]), INTACT_ROWS);
  assert.match(source, /headerRow < HEADER_SEARCH_ROWS;/);
});

test("a leitura enxuta dá as mesmas linhas: isReadColumn conhece toda coluna que normalizedRow olha", async () => {
  const source = await readFile(new URL("app/dashboard-client.tsx", root), "utf8");
  const start = source.indexOf("function normalizedRow(");
  const block = source.slice(start, source.indexOf("\n}\n", start)) + source.slice(source.indexOf("function isPaquetaRow("), source.indexOf("function normalizedRow("));
  const test = source.slice(source.indexOf("function isReadColumn("), start);
  const looked = new Set(block.match(/\b[A-Z_]+(?:_KEYS|_COLUMN_KEYS?|_COLUMN_KEY)\b/g));
  assert.ok(looked.size >= 8);
  for (const name of looked) assert.ok(test.includes(name), `${name} falta em isReadColumn`);
  for (const word of ["BAIRRO", "DISTRITO"]) assert.ok(test.includes(`words.includes("${word}")`));
});

// ---------------------------------------------------------------- leitores em segundo plano
const files = [3, 9, 1, 7].map((size) => ({ path: `f${size}`, file: { size, name: `f${size}` } }));
function fakeWorker(behavior) {
  return () => {
    const worker = { terminated: false, terminate: () => (worker.terminated = true) };
    worker.postMessage = ({ id, path }) => setTimeout(() => behavior(worker, id, path), 1);
    setTimeout(() => worker.onmessage?.({ data: { id: 0, version: 33 } }), 1);
    return worker;
  };
}
async function run(createWorker, extra = {}) {
  const done = [];
  const onPage = [];
  await readInParallel({
    inputs: files, processors: 8, library: "x", version: 33, createWorker,
    fallback: async ({ path }) => (onPage.push(path), `página ${path}`),
    started: () => {}, done: (input, parsed) => void done.push([input.path, parsed]), cancelled: () => false, ...extra,
  });
  return { done, onPage };
}

test("os leitores leem todos os arquivos, os maiores primeiro", async () => {
  const { done, onPage } = await run(fakeWorker((worker, id, path) => worker.onmessage({ data: { id, parsed: path } })), { processors: 2 });
  assert.deepEqual(done.map(([path]) => path), ["f9", "f7", "f3", "f1"]);
  assert.equal(onPage.length, 0);
  assert.deepEqual([readerCount(10, 2), readerCount(10, 4), readerCount(10, 16), readerCount(1, 16), readerCount(5, 1)], [1, 2, 3, 1, 1]);
});

test("leitor que não abre, cai, dá erro ou é de outra versão: a página lê o arquivo", async () => {
  const cases = [
    () => { throw new Error("sem Worker"); },
    fakeWorker((worker) => worker.onerror({ preventDefault() {} })),
    fakeWorker((worker, id) => worker.onmessage({ data: { id, error: "memória" } })),
    () => { const worker = { terminate() {}, postMessage() { assert.fail("não pode usar"); } }; setTimeout(() => worker.onmessage({ data: { id: 0, version: 32 } }), 1); return worker; },
  ];
  for (const create of cases) {
    const { done, onPage } = await run(create);
    assert.equal(done.length, 4);
    assert.deepEqual([...onPage].sort(), ["f1", "f3", "f7", "f9"]);
  }
});

test("interromper encerra os leitores sem entregar mais nada", async () => {
  let stop = false;
  const workers = [];
  const create = fakeWorker(() => (stop = true));
  const { done } = await run(() => { const worker = create(); workers.push(worker); return worker; }, { cancelled: () => stop });
  assert.equal(done.length, 0);
  assert.ok(workers.length && workers.every((worker) => worker.terminated));
});

test("o leitor publicado é gerado do código atual e não leva as telas", async () => {
  const { buildReader } = await import("../scripts/build-reader.mjs");
  const outfile = join(folder, "leitor.js");
  await buildReader(outfile);
  const fresh = await readFile(outfile, "utf8");
  assert.equal(await readFile(new URL("public/leitor.worker.js", root), "utf8"), fresh);
  assert.equal(await readFile(new URL("leitor.worker.js", root), "utf8"), fresh, "rode npm run build:pages");
  assert.doesNotMatch(fresh, /react\.transitional|recharts-/);
  assert.match(await readFile(new URL("public/sw.js", root), "utf8"), /"leitor\.worker\.js"/);
});

test("a Leste aproveita o arquivo que o Interior já leu, com a mesma versão, tamanho e data", async () => {
  const source = await readFile(new URL("app/dashboard-client.tsx", root), "utf8");
  const start = source.indexOf("async function getFilesReadByOtherRegion(");
  const block = source.slice(start, source.indexOf("\n}\n", start));
  assert.match(block, /region === "leste" \? "lagos" : "leste"/);
  assert.match(block, /parserVersion === PARSER_VERSION &&\s+cached\.size === file\.size &&\s+cached\.lastModified === file\.lastModified/);
  assert.match(source, /const nothingChanged = processed === 0 && readElsewhere\.size === 0 && removed\.length === 0;/);
});
