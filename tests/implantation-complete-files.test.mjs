import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Dois ajustes de contagem das implantações:
// 1) Pelo VCG, quem implanta é só a equipe RIOVCGEXTIN. As outras equipes com
//    nome de VCG (RIOVCGPOPIN, RIOVCGVENIN, RIOVCGVARTIN…) não implantam: uma
//    Ligação de Água delas não é implantação, nem de VCG nem de Serviços.
// 2) Um arquivo exportado pela metade e substituído depois pelo completo tem
//    que valer: a mesma atividade em dois arquivos fica com o modificado por
//    último, e a coorte de um mês já encerrado recebe os casos que ela ainda
//    não tinha.

const source = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const lines = source.split("\n");

function declaration(name) {
  const start = lines.findIndex(
    (line) => line.startsWith(`function ${name}(`) || line.startsWith(`const ${name} = `),
  );
  assert.ok(start >= 0, `declaração de ${name} não encontrada`);
  let depth = 0;
  for (let index = start; index < lines.length; index += 1) {
    for (const character of lines[index]) {
      if ("{([".includes(character)) depth += 1;
      if ("})]".includes(character)) depth -= 1;
    }
    if (index > start && depth <= 0) return lines.slice(start, index + 1).join("\n");
  }
  throw new Error(`fim da declaração de ${name} não encontrado`);
}

function load(names, globals = {}) {
  const context = vm.createContext({ console, Map, Set, Number, String, Date, ...globals });
  const code = names.map(declaration).join("\n");
  const exports = names.map((name) => `${name}`).join(", ");
  vm.runInContext(
    ts.transpileModule(`${code}\nglobalThis.__out = { ${exports} };`, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
    }).outputText,
    context,
  );
  return context.__out;
}

const plain = (value) => JSON.parse(JSON.stringify(value));

test("only the RIOVCGEXTIN team implants for the VCG; other VCG-named teams do not implant", () => {
  const { isImplantationTeam } = load(["norm", "LESTE_VCG_IMPLANTATION_PREFIXES", "isImplantationTeam"]);
  assert.equal(isImplantationTeam("RIOVCGEXTIN-013"), true);
  assert.equal(isImplantationTeam("riovcgextin-001"), true);
  // As demais equipes VCG são de venda, cadastro ou varredura.
  assert.equal(isImplantationTeam("RIOVCGPOPIN-001"), false);
  assert.equal(isImplantationTeam("RIOVCGVENIN-002"), false);
  assert.equal(isImplantationTeam("RIOVCGVARTIN-003"), false);
  assert.equal(isImplantationTeam("VCG - IN 004"), false);
  // As equipes de Serviços e as de venda seguem como antes.
  assert.equal(isImplantationTeam("RIOFSCIN-001"), true);
  assert.equal(isImplantationTeam("RIOCERIN-002"), true);
  assert.equal(isImplantationTeam("RIOVENIN-001"), true);
  assert.equal(isImplantationTeam(""), true);
  // E a regra vale em toda implantação: o filtro mora em isImplantation.
  const block = declaration("isImplantation");
  assert.match(block, /isImplantationTeam\(activityTeam\(row\)\)/);
  assert.match(block, /activityType\(row\) === "LIGACAO DE AGUA"/);
  assert.match(block, /activityStatus\(row\) === "FINALIZADA"/);
});

test("the same activity in two files keeps the row of the file modified last", () => {
  const { deduplicateActivities } = load(["numeric", "deduplicateActivities"], {
    activityDedupKey: (row) => row.id,
  });
  // A cópia parcial (meio do dia) e a completa (dia seguinte) da mesma
  // atividade, nas duas ordens em que a pasta pode ser lida.
  const parcial = { id: "A1", status: "Em andamento", __FILE_MODIFIED: 100 };
  const completa = { id: "A1", status: "Finalizada", __FILE_MODIFIED: 200 };
  const outra = { id: "B2", status: "Finalizada", __FILE_MODIFIED: 50 };
  for (const rows of [
    [parcial, completa, outra],
    [completa, parcial, outra],
  ]) {
    const result = plain(deduplicateActivities(rows));
    assert.equal(result.length, 2);
    assert.equal(result.find((row) => row.id === "A1").status, "Finalizada");
    assert.equal(result.find((row) => row.id === "B2").status, "Finalizada");
  }
  // No empate de data de modificação, vale a última linha lida (o de sempre).
  const a = { id: "C3", status: "x", __FILE_MODIFIED: 10 };
  const b = { id: "C3", status: "y", __FILE_MODIFIED: 10 };
  assert.equal(plain(deduplicateActivities([a, b]))[0].status, "y");
  // O dedupe da lista de atividades continua sendo o da base inteira.
  assert.match(source, /const dedupedActivities = deduplicateActivities\(/);
  assert.match(source, /const scopedActivities = markDesdobroMatriculas\(\s*dedupedActivities,\s*desdobroConnections,\s*\);/);
});

const closed = (key, status, { value = 0, team = "RIOVCGEXTIN-001", front = "VCG" } = {}) => ({
  key,
  status,
  value,
  team,
  front,
  connection: key.split("|")[1],
});
const snapshot = (...records) => ({ version: 1, month: "2026-09", capturedAt: "t0", updatedAt: "t0", records });

function loadMerge() {
  return load(["norm", "LESTE_VCG_IMPLANTATION_PREFIXES", "isImplantationTeam", "closedImplantationStatus", "mergeClosedImplantationSnapshot"]);
}

test("a closed month receives the cases that only showed up after it closed", () => {
  const { mergeClosedImplantationSnapshot } = loadMerge();
  // O mês fechou com o arquivo de 30/09 pela metade (1 caso); o arquivo
  // completo chegou depois e trouxe os outros.
  const salvo = snapshot(closed("VCG|100000001", "Backlog"));
  const atual = [
    closed("VCG|100000001", "Backlog"),
    closed("VCG|100000002", "Backlog"),
    closed("VCG|100000003", "Clientes sem cadastro"),
  ];
  const merged = mergeClosedImplantationSnapshot(salvo, atual);
  assert.deepEqual(
    plain(merged.records.map((record) => record.key)),
    ["VCG|100000001", "VCG|100000002", "VCG|100000003"],
  );
  assert.notEqual(merged, salvo);
  assert.notEqual(merged.updatedAt, "t0");
  // Rodando de novo com o mesmo dado, nada muda: devolve o mesmo objeto (é isso
  // que impede a gravação repetida).
  assert.equal(mergeClosedImplantationSnapshot(merged, atual), merged);
});

test("a closed month still only leaves the Backlog and never goes back to it", () => {
  const { mergeClosedImplantationSnapshot } = loadMerge();
  const salvo = snapshot(
    closed("VCG|100000001", "Backlog"),
    closed("VCG|100000002", "Faturada", { value: 1272.96 }),
  );
  const atual = [
    closed("VCG|100000001", "Faturada", { value: 30.66 }),
    closed("VCG|100000002", "Backlog"),
  ];
  const merged = plain(mergeClosedImplantationSnapshot(salvo, atual));
  assert.deepEqual(
    merged.records.map((record) => [record.key, record.status, record.value]),
    [
      ["VCG|100000001", "Faturada", 30.66],
      ["VCG|100000002", "Faturada", 1272.96],
    ],
  );
});

test("a frozen cohort drops the cases of teams that do not implant", () => {
  const { mergeClosedImplantationSnapshot } = loadMerge();
  // Foi gravado com a regra antiga, que contava qualquer equipe com nome VCG.
  const salvo = snapshot(
    closed("VCG|100000001", "Backlog"),
    closed("VCG|100000009", "Backlog", { team: "RIOVCGPOPIN-001" }),
    closed("Serviços|100000010", "Faturada", { team: "RIOFSCIN-002", front: "Serviços", value: 90 }),
  );
  const atual = [closed("VCG|100000001", "Backlog")];
  const merged = plain(mergeClosedImplantationSnapshot(salvo, atual));
  assert.deepEqual(
    merged.records.map((record) => record.key),
    ["VCG|100000001", "Serviços|100000010"],
  );
  // Um caso de Serviços já faturado, que o dado atual nem lista mais (arquivo
  // antigo tirado da pasta), continua na coorte.
  assert.equal(merged.records[1].status, "Faturada");
});

test("the closed-month cohort is completed by the merge, and the card says so", () => {
  const block = declaration("mergeClosedImplantationSnapshot");
  assert.match(block, /currentRecords\.filter\(\(record\) => !known\.has\(record\.key\)\)/);
  assert.match(block, /isImplantationTeam\(saved\.team\)/);
  assert.match(source, /Mês fechado · diminui com o faturamento · arquivos novos completam o mês/);
  assert.doesNotMatch(source, /Mês fechado · só diminui quando houver faturamento/);
});
