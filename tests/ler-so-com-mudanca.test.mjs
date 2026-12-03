import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// "Ele só deve ler se houver alguma mudança nas pastas." (pedido do usuário, 03/12/2026, depois de ver o painel
// "carregar novamente" a cada troca de região). Os dados salvos aparecem na hora; a pasta é conferida em silêncio pela
// assinatura (caminho, tamanho e data de cada planilha) e só é lida quando um arquivo entrou, mudou ou saiu.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const dashboard = await read("app/dashboard-client.tsx");
const watchSource = await read("lib/folder-watch.ts");

function load() {
  const context = vm.createContext({ exports: {} });
  vm.runInContext(
    ts.transpileModule(watchSource, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  const start = dashboard.indexOf("function cachedFolderSignature(");
  const code = dashboard.slice(start, dashboard.indexOf("\n}\n", start) + 2);
  vm.runInContext(
    `${ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText}\nglobalThis.cachedFolderSignature = cachedFolderSignature;`,
    Object.assign(context, { folderSignature: context.exports.folderSignature }),
  );
  return context;
}
const { exports: watch, cachedFolderSignature } = load();

const cached = [
  { path: "Interior/Atividades-INTERIOR_01_12_26.xlsx", name: "Atividades-INTERIOR_01_12_26.xlsx", size: 1693, lastModified: 100 },
  { path: "Metas/Metas.xlsx", name: "Metas.xlsx", size: 20, lastModified: 50 },
];
const folderOf = (files) =>
  files.map(({ path, name, size, lastModified }) => ({ path, file: { name, size, lastModified } }));

async function detect(loaded, folder, settleMs = 5000) {
  let scans = 0;
  let waited = 0;
  const result = await watch.detectStableFolderChange({
    loadedSignature: loaded,
    scan: async () => {
      scans += 1;
      return { files: folder, signature: watch.folderSignature(folder) };
    },
    wait: async (ms) => {
      waited += ms;
    },
    settleMs,
  });
  return { result, scans, waited };
}

test("the saved copy and an unchanged folder have the same signature, so nothing is read", async () => {
  const assinatura = cachedFolderSignature(cached);
  // A ordem em que o navegador lista os arquivos não importa.
  assert.equal(assinatura, watch.folderSignature(folderOf([...cached].reverse())));
  const { result, scans, waited } = await detect(assinatura, folderOf(cached));
  assert.equal(result.status, "unchanged");
  // Uma conferência só, sem a espera de 5 s e sem leitura.
  assert.equal(scans, 1);
  assert.equal(waited, 0);
});

test("a new, changed or removed spreadsheet is a change, and only then the folder is read", async () => {
  const assinatura = cachedFolderSignature(cached);
  const novo = [...cached, { path: "Interior/Atividades-INTERIOR_02_12_26.xlsx", name: "Atividades-INTERIOR_02_12_26.xlsx", size: 1646, lastModified: 200 }];
  const mudou = [{ ...cached[0], size: 1700, lastModified: 300 }, cached[1]];
  const saiu = [cached[0]];
  for (const pasta of [novo, mudou, saiu]) {
    const { result, waited } = await detect(assinatura, folderOf(pasta));
    assert.equal(result.status, "changed");
    // Espera a pasta parar de mudar antes de ler (o OneDrive pode estar gravando).
    assert.equal(waited, 5000);
  }
  // Sem cópia guardada (primeira vez), a pasta com arquivos é lida — sem a espera.
  const { result, waited } = await detect(cachedFolderSignature([]), folderOf(cached), 0);
  assert.equal(result.status, "changed");
  assert.equal(waited, 0);
});

test("opening the dashboard shows the saved data at once and reads the folder only when it changed", () => {
  const inicio = dashboard.indexOf("if (permission === \"granted\" && window.XLSX) {\n            setAutoSyncActive(true);");
  const bloco = dashboard.slice(inicio, dashboard.indexOf("if (cached.files.length)\n            setCacheStatus(\"Dados salvos · clique", inicio));
  assert.ok(bloco.length > 0);
  // Sem "carregando" durante a conferência.
  assert.match(bloco, /setLoading\(false\);\s*autoSyncBusyRef\.current = true;/);
  // A referência é a assinatura da cópia guardada; a pasta é a da região deste painel.
  assert.match(bloco, /loadedSignature: cachedFolderSignature\(cached\.files\)/);
  assert.match(bloco, /await collectDirectoryFiles\(handle, region\)/);
  // Igual: não lê nada.
  assert.match(bloco, /if \(change\.status === "unchanged"\) \{\s*folderSignatureRef\.current = cachedFolderSignature\(cached\.files\);/);
  assert.match(bloco, /Tudo em dia · nenhum arquivo novo ou alterado na pasta/);
  // Só a pasta que mudou vai para a leitura, aproveitando a cópia já aberta.
  assert.match(bloco, /await loadFiles\(change\.scan\.files, \{\s*rootName: handle\.name,\s*background: true,\s*existingCache: cached,\s*\}\);/);
  assert.doesNotMatch(bloco, /Verificando arquivos novos ou alterados/);
});

test("the periodic check and the return to a region are silent: no loading unless something is read", () => {
  const inicio = dashboard.indexOf("async function autoSyncFolder(");
  const bloco = dashboard.slice(inicio, dashboard.indexOf("\n  }\n", inicio));
  assert.doesNotMatch(bloco, /setLoading\(/);
  // Se a região foi trocada no meio da conferência, o painel que ficou escondido não lê.
  assert.match(bloco, /if \(change\.status === "unstable"\) return "deferred";\s*\/\/ Trocou de região[^\n]*\n\s*if \(!visibleRef\.current\) return "deferred";/);
  // Quem mostra o "carregando" é a leitura de verdade.
  const load = dashboard.slice(dashboard.indexOf("async function loadFiles("));
  assert.match(load.slice(0, 4000), /setLoading\(true\);/);
});
