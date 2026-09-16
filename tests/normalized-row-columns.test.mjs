import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

async function dashboardSource() {
  return readFile(`${root}/app/dashboard-client.tsx`, "utf8");
}

// Mirrors the dashboard's own norm() exactly (built from code points, not
// a literal escape, so there is no ambiguity about which two characters
// bound the combining-diacritical-marks block being stripped: U+0300 and
// U+036F) — this test needs to classify aliases into the same normalized
// keys the app uses at runtime.
const COMBINING_MARKS = new RegExp(
  `[${String.fromCodePoint(0x0300)}-${String.fromCodePoint(0x036f)}]`,
  "g",
);
function norm(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(COMBINING_MARKS, "")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .toUpperCase();
}

// Finds every call to `name(` in `source` — skipping the function's own
// definition line — and returns each call's full, balanced-parenthesis
// argument list text, however many lines it spans.
function findCalls(source, name) {
  const calls = [];
  const callRe = new RegExp(`(?<![\\w.])${name}\\(`, "g");
  let m;
  while ((m = callRe.exec(source))) {
    const start = m.index;
    const lineStart = source.lastIndexOf("\n", start) + 1;
    const linePrefix = source.slice(lineStart, start);
    if (/function\s*$/.test(linePrefix)) continue;
    let depth = 1;
    let i = start + name.length + 1;
    while (i < source.length && depth > 0) {
      if (source[i] === "(") depth += 1;
      else if (source[i] === ")") depth -= 1;
      i += 1;
    }
    calls.push(source.slice(start, i));
  }
  return calls;
}

function extractStringLiterals(text) {
  const out = [];
  const stringRe = /"((?:[^"\\]|\\.)*)"/g;
  let sm;
  while ((sm = stringRe.exec(text))) out.push(sm[1].replace(/\\"/g, '"'));
  return out;
}

test("keeps every column val()/text()/classifyRows() actually reads", async () => {
  const dashboard = await dashboardSource();

  // Collect every normalized alias read through val()/text() — these look
  // up row[norm(alias)] — anywhere in the file.
  const usedAliases = new Set();
  for (const name of ["val", "text"])
    for (const call of findCalls(dashboard, name))
      extractStringLiterals(call).forEach((raw) => {
        const key = norm(raw);
        if (key) usedAliases.add(key);
      });

  // classifyRows() decides a file's kind from column *presence* alone,
  // through its own local has() helper (`keys.has(norm(alias))`), not
  // val()/text() — so its aliases live outside the scan above and have to
  // be pulled in separately, or trimming could silently break recognition
  // of a file's source kind even though every column val()/text() reads
  // stays intact.
  const classifyStart = dashboard.indexOf("function classifyRows(");
  const classifyEnd = dashboard.indexOf(
    "\nfunction resolveTermSourceKind(",
    classifyStart,
  );
  assert.ok(classifyStart > 0, "classifyRows() not found");
  assert.ok(classifyEnd > classifyStart, "resolveTermSourceKind() not found");
  const classifyBody = dashboard.slice(classifyStart, classifyEnd);
  for (const call of findCalls(classifyBody, "has"))
    extractStringLiterals(call).forEach((raw) => {
      const key = norm(raw);
      if (key) usedAliases.add(key);
    });

  const keepStart = dashboard.indexOf(
    "const NORMALIZED_ROW_KEEP_KEYS = new Set([",
  );
  assert.ok(keepStart > 0, "NORMALIZED_ROW_KEEP_KEYS not found");
  const keepEnd = dashboard.indexOf("]);", keepStart);
  assert.ok(keepEnd > keepStart, "NORMALIZED_ROW_KEEP_KEYS is not closed");
  const keptKeys = new Set(
    extractStringLiterals(dashboard.slice(keepStart, keepEnd)),
  );

  // A held-out sanity check: if this list ever came back empty or tiny
  // (e.g. the markers above stopped matching after a refactor), the
  // "missing" comparison below would trivially pass with nothing to
  // compare against. Guard against that silently vacuous pass.
  assert.ok(
    usedAliases.size > 50,
    `expected to find dozens of val()/text()/has() aliases, only found ${usedAliases.size} — the extraction above may be broken`,
  );
  assert.ok(
    keptKeys.size > 50,
    `expected NORMALIZED_ROW_KEEP_KEYS to hold dozens of entries, only found ${keptKeys.size}`,
  );

  const missing = [...usedAliases]
    .filter((key) => !keptKeys.has(key))
    .sort();
  assert.deepEqual(
    missing,
    [],
    `normalizedRow() would silently drop columns that val()/text()/classifyRows() read: ${missing.join(", ")}`,
  );
});

test("normalizedRow only forwards allowlisted columns, keeping export metadata separate", async () => {
  const dashboard = await dashboardSource();
  const start = dashboard.indexOf("function normalizedRow(");
  const block = dashboard.slice(start, dashboard.indexOf("\n}\n", start));

  assert.match(block, /const normalizedKey = norm\(key\)/);
  assert.match(block, /NORMALIZED_ROW_KEEP_KEYS\.has\(normalizedKey\)/);
  // As colunas que carregam o código do termo são, em duas delas, blobs
  // inteiros de JSON/XML. Só os marcadores que as regras leem ficam
  // guardados; o resto da coluna não entra na memória nem no cache.
  assert.match(
    block,
    /TERM_SERVICE_COLUMN_KEYS\.has\(normalizedKey\)\s*\?\s*preservedServiceMarkers\(value\)\s*:\s*value/,
  );
  // The four source-tracking fields are set unconditionally, outside the
  // allowlisted copy loop — they must never depend on the keep list.
  assert.match(block, /__FILE: file/);
  assert.match(block, /__SHEET: sheet/);
  assert.match(block, /__PATH: path/);
  assert.match(block, /__FILE_MODIFIED: fileModified/);
});

test("reads the applied-term code from every column that can carry it", async () => {
  const dashboard = await dashboardSource();

  // O código do termo (110013/210013 para Serviços, 310013 para VCG) não
  // vem sempre na mesma coluna: conferido linha a linha numa base de 2026,
  // janeiro a junho traziam só em "Resposta Adicional Posterior JSON",
  // julho só em "Body Adicional Executado" e agosto/setembro em ambas.
  // Ler apenas "Serviço adicionais resposta" perdia 64 termos do ano.
  const start = dashboard.indexOf("function termServiceResponse(row: Row) {");
  assert.ok(start > 0, "termServiceResponse not found");
  const block = dashboard.slice(start, dashboard.indexOf("\n}\n", start));
  assert.match(block, /"Serviço adicionais resposta", "Servicos adicionais resposta"/);
  assert.match(block, /"Resposta Adicional Posterior JSON"/);
  assert.match(block, /"Body Adicional Executado"/);
  assert.match(block, /\.join\(" "\)/);

  // As três regras que dependem desse código têm de usar o mesmo helper,
  // para não voltarem a divergir entre si.
  for (const fn of [
    "function appliedTermFront",
    "function isTermService",
    "function isTermVcg",
  ]) {
    const fnStart = dashboard.indexOf(fn);
    assert.ok(fnStart > 0, `${fn} not found`);
    const fnBlock = dashboard.slice(fnStart, dashboard.indexOf("\n}\n", fnStart));
    assert.match(fnBlock, /termServiceResponse\(row\)/);
  }

  // Guardar esses blobs inteiros custaria mais memória que o resto da base
  // junta, então só os marcadores lidos pelas regras ficam retidos.
  // A lista cresceu para incluir 218003: um código fora dela é APAGADO na
  // leitura do arquivo, antes de qualquer filtro ver a linha. Foi assim que a
  // aba de esgoto ficou zerada. Ao reconhecer um serviço novo por esta
  // coluna, o código entra aqui primeiro.
  assert.ok(
    dashboard.includes(
      String.raw`const PRESERVED_SERVICE_MARKERS =
  /\b(?:110013|210013|310013|218003|RIOVCGEXTIN)\b/g;`,
    ),
  );
  assert.match(dashboard, /"RESPOSTA ADICIONAL POSTERIOR JSON", "BODY ADICIONAL EXECUTADO",/);
});
