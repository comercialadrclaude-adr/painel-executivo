import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Pedido do usuário (14/10/2026): "Como faço para que quando eu ou alguém atualizar a pasta com um
// novo arquivo ou modificar um existente a atualização aconteça simultaneamente para todos neste
// painel?" e, à proposta (opção A), "Pode fazer a opção A".
//
// Antes: cada navegador lia a PRÓPRIA cópia da pasta; clicar em "Atualizar dashboard" gravava só um
// aviso, e os outros mostravam a faixa "Nova atualização disponível" para cada um clicar. Agora o
// painel confere a pasta sozinho (assinatura = caminho + tamanho + data de cada planilha), recarrega
// quando ela muda, avisa os outros, e o aviso de outra pessoa também recarrega sozinho. Nenhum dado de
// planilha sai do computador.

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [folderWatchSource, dashboard, claude, readme] = await Promise.all([
  read("../lib/folder-watch.ts"),
  read("../app/dashboard-client.tsx"),
  read("../CLAUDE.md"),
  read("../README.md"),
]);

function run(code) {
  const context = vm.createContext({ exports: {} });
  vm.runInContext(
    ts.transpileModule(code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  return context.exports;
}
const { isDataFileName, folderSignature, detectStableFolderChange } = run(folderWatchSource);
const plain = (value) => JSON.parse(JSON.stringify(value));

const arquivo = (path, size, lastModified) => ({
  path,
  file: { name: path.split("/").at(-1), size, lastModified },
});

test("only spreadsheets and texts count, never the Excel temporary files", () => {
  for (const nome of ["a.xlsx", "A.XLSX", "b.xls", "c.xlsm", "d.csv", "e.txt"]) assert.equal(isDataFileName(nome), true, nome);
  for (const nome of ["~$a.xlsx", "foto.png", "a.xlsx.tmp", "leia-me.docx", "pasta"]) assert.equal(isDataFileName(nome), false, nome);
});

test("the folder signature changes when a file enters, changes or leaves, and ignores order and noise", () => {
  const base = [
    arquivo("Atividades/set.xlsx", 100, 1),
    arquivo("Metas/Metas.xlsx", 50, 2),
  ];
  const assinatura = folderSignature(base);
  // A ordem em que o navegador lista os arquivos não muda nada.
  assert.equal(folderSignature([...base].reverse()), assinatura);
  // Arquivo novo, tamanho diferente, data diferente, nome diferente e arquivo que sai: tudo muda a assinatura.
  assert.notEqual(folderSignature([...base, arquivo("Atividades/out.xlsx", 10, 3)]), assinatura);
  assert.notEqual(folderSignature([arquivo("Atividades/set.xlsx", 101, 1), base[1]]), assinatura);
  assert.notEqual(folderSignature([arquivo("Atividades/set.xlsx", 100, 9), base[1]]), assinatura);
  assert.notEqual(folderSignature([arquivo("Atividades/set2.xlsx", 100, 1), base[1]]), assinatura);
  assert.notEqual(folderSignature([base[0]]), assinatura);
  // Temporário do Excel, foto e outros arquivos não contam: não disparam recarga à toa.
  assert.equal(
    folderSignature([...base, arquivo("Atividades/~$set.xlsx", 5, 7), arquivo("Fotos/a.png", 5, 7)]),
    assinatura,
  );
  assert.equal(folderSignature([]), "");
});

// Duas "leituras" da pasta, uma depois da outra.
const leituras = (...assinaturas) => {
  let chamadas = 0;
  const esperas = [];
  return {
    scan: async () => {
      const signature = assinaturas[Math.min(chamadas, assinaturas.length - 1)];
      chamadas += 1;
      return { signature, files: [`arquivos de ${signature}`] };
    },
    wait: async (ms) => esperas.push(ms),
    get chamadas() { return chamadas; },
    esperas,
  };
};

test("without change it reads the folder once and never waits", async () => {
  const pasta = leituras("A");
  const resultado = await detectStableFolderChange({ loadedSignature: "A", scan: pasta.scan, wait: pasta.wait, settleMs: 5000 });
  assert.deepEqual(plain(resultado), { status: "unchanged" });
  assert.equal(pasta.chamadas, 1);
  assert.deepEqual(pasta.esperas, []);
});

test("a change is only accepted after the folder stays the same in two readings", async () => {
  const pasta = leituras("B", "B");
  const resultado = await detectStableFolderChange({ loadedSignature: "A", scan: pasta.scan, wait: pasta.wait, settleMs: 5000 });
  assert.equal(resultado.status, "changed");
  // A segunda leitura é a que segue para o recarregamento (os arquivos dela).
  assert.deepEqual(plain(resultado.scan), { signature: "B", files: ["arquivos de B"] });
  assert.equal(pasta.chamadas, 2);
  assert.deepEqual(pasta.esperas, [5000]);
});

test("a folder that is still changing (OneDrive writing a file) is not read yet", async () => {
  const pasta = leituras("B", "C");
  const resultado = await detectStableFolderChange({ loadedSignature: "A", scan: pasta.scan, wait: pasta.wait, settleMs: 5000 });
  assert.deepEqual(plain(resultado), { status: "unstable" });
});

test("a change that was undone between the two readings is not a change", async () => {
  const pasta = leituras("B", "A");
  const resultado = await detectStableFolderChange({ loadedSignature: "A", scan: pasta.scan, wait: pasta.wait, settleMs: 5000 });
  assert.deepEqual(plain(resultado), { status: "unchanged" });
});

test("a folder that suddenly looks empty keeps the saved data, and an empty start loads nothing", async () => {
  // Tinha arquivos e de repente não tem nenhum (rede, OneDrive pausado): não recarrega para o vazio.
  const vazia = leituras("", "");
  assert.deepEqual(
    plain(await detectStableFolderChange({ loadedSignature: "A", scan: vazia.scan, wait: vazia.wait, settleMs: 5000 })),
    { status: "unstable" },
  );
  // Nada carregado e pasta vazia: nada a fazer.
  const nada = leituras("");
  assert.deepEqual(
    plain(await detectStableFolderChange({ loadedSignature: "", scan: nada.scan, wait: nada.wait, settleMs: 5000 })),
    { status: "unchanged" },
  );
  // Nada carregado e a pasta tem arquivos (o leitor de Excel ainda não estava pronto na abertura): lê.
  const primeira = leituras("A", "A");
  assert.equal(
    (await detectStableFolderChange({ loadedSignature: "", scan: primeira.scan, wait: primeira.wait, settleMs: 5000 })).status,
    "changed",
  );
});

test("the dashboard checks the folder every minute, on tab and window focus, and respects busy states", () => {
  assert.match(dashboard, /const FOLDER_POLL_MS = 60_000;/);
  assert.match(dashboard, /const FOLDER_SETTLE_MS = 5_000;/);
  assert.match(dashboard, /const FOLDER_MIN_GAP_MS = 15_000;/);
  const efeito = dashboard.slice(
    dashboard.indexOf("// Conferência periódica da pasta"),
    dashboard.indexOf("// O preparo das fontes depende somente"),
  );
  assert.ok(efeito.length > 0, "o efeito da conferência periódica foi encontrado");
  assert.match(efeito, /window\.setInterval\(run, FOLDER_POLL_MS\)/);
  assert.match(efeito, /document\.addEventListener\("visibilitychange", onVisibilityChange\)/);
  assert.match(efeito, /window\.addEventListener\("focus", run\)/);
  assert.match(efeito, /void autoSyncRef\.current\("poll"\)/);
  assert.match(efeito, /now - lastRun < FOLDER_MIN_GAP_MS/);
  // A conferência sai limpa ao desmontar.
  assert.match(efeito, /window\.removeEventListener\("focus", run\)/);
  assert.match(efeito, /window\.clearInterval\(timer\)/);
  // Carregando, gerando PDF ou Excel: espera.
  assert.match(dashboard, /busyRef\.current = loading \|\| exportingPdf \|\| exportingExcel;/);
});

test("the automatic read needs the folder authorization, reads only a stable change and publishes only what it found", () => {
  const inicio = dashboard.indexOf("async function autoSyncFolder(");
  const bloco = dashboard.slice(inicio, dashboard.indexOf("\n  }\n", inicio));
  assert.ok(bloco.length > 0, "autoSyncFolder foi encontrada");
  // Ocupado, aba escondida ou sem leitor de Excel: não mexe.
  assert.match(bloco, /if \(autoSyncBusyRef\.current \|\| busyRef\.current\) return "deferred";/);
  assert.match(bloco, /document\.visibilityState !== "visible"\) return "deferred"/);
  // Só lê sozinho com a pasta guardada e autorizada; senão avisa que não dá (cai na faixa com clique).
  assert.match(bloco, /root\.queryPermission\?\.\(\{ mode: "read" \}\)/);
  assert.match(bloco, /permission !== "granted"/);
  assert.match(bloco, /setAutoSyncActive\(false\);\s*return "unavailable";/);
  // Mudança estável, e só então lê (o cache reaproveita o que não mudou).
  assert.match(bloco, /detectStableFolderChange\(\{/);
  assert.match(bloco, /settleMs: FOLDER_SETTLE_MS/);
  assert.match(bloco, /if \(change\.status === "unstable"\) return "deferred";/);
  assert.match(bloco, /loadFiles\(change\.scan\.files, \{/);
  // Desde a sincronização interrompível (30/11/2026) a mesma linha também confere a geração da leitura.
  assert.match(bloco, /if \(generation !== syncGenerationRef\.current \|\| !result\.ok\) return "failed";/);
  // A mudança descoberta aqui é avisada aos outros; o recarregamento por aviso de outra pessoa não
  // publica de volta (senão cada recarga viraria um aviso novo para todos).
  assert.match(bloco, /if \(trigger === "poll" && result\.changed\) await publishSharedUpdate\(\);/);
  // A leitura libera a trava mesmo se falhar.
  // Desde a sincronização interrompível (30/11/2026): a leitura da vez libera no finally, e a interrupção
  // (que avança a geração) libera na hora.
  assert.match(bloco, /finally \{\s*if \(generation === syncGenerationRef\.current\) \{\s*autoSyncBusyRef\.current = false;/);
  assert.match(dashboard, /syncGenerationRef\.current \+= 1;\s*autoSyncBusyRef\.current = false;/);
});

test("a shared update from someone else reloads by itself, and only falls back to the banner when it cannot", () => {
  const inicio = dashboard.indexOf("async function checkSharedUpdate()");
  const bloco = dashboard.slice(inicio, dashboard.indexOf("  // A atualização automática: confere a pasta", inicio));
  assert.ok(bloco.length > 0, "checkSharedUpdate foi encontrada");
  assert.match(bloco, /const outcome = await autoSyncRef\.current\("shared"\);/);
  // Ocupado ou pasta ainda sendo gravada: a revisão não é marcada como vista e a próxima verificação tenta de novo.
  assert.match(bloco, /if \(outcome === "deferred"\) return;\s*lastSharedRevisionRef\.current = latest\.revision;/);
  // Só sem autorização (ou se a leitura falhou) aparece a faixa para clicar.
  assert.match(bloco, /if \(outcome === "unavailable" \|\| outcome === "failed"\) \{\s*setPendingSharedUpdate\(latest\);/);
  assert.match(bloco, /setPendingSharedUpdate\(null\);/);
  // O próprio aviso publicado por este navegador nunca o faz recarregar (a revisão já é conhecida).
  assert.match(bloco, /if \(lastSharedRevisionRef\.current === latest\.revision\) return;/);
  // Aviso mais antigo que os dados deste computador: só marca como visto.
  assert.match(bloco, /sharedTime > localLoadedAt\.getTime\(\) \+ 1_000/);
  // O aviso continua sendo verificado a cada 20 segundos.
  assert.match(dashboard, /const timer = window\.setInterval\(check, 20_000\);/);
});

test("loadFiles reports what happened and only trusts a folder after the read succeeded", () => {
  const inicio = dashboard.indexOf("async function loadFiles(");
  const bloco = dashboard.slice(inicio, dashboard.indexOf("\n  }\n", inicio));
  assert.match(bloco, /\): Promise<\{ ok: boolean; changed: boolean \}> \{/);
  // O filtro de arquivos é o mesmo da assinatura.
  assert.match(bloco, /\.filter\(\(\{ file \}\) => isDataFileName\(file\.name\)\);/);
  assert.match(bloco, /const readSignature = folderSignature\(selected\);/);
  // A assinatura de referência só é gravada ao fim de uma leitura bem-sucedida, e a que falhou não conta.
  assert.match(bloco, /folderSignatureRef\.current = readSignature;\s*return \{ ok: true, changed: !nothingChanged \};/);
  assert.match(bloco, /setCacheStatus\("Últimos dados salvos mantidos"\);\s*return \{ ok: false, changed: false \};/);
  // Um clique manual durante a leitura automática é recusado (duas leituras gravariam o cache duas vezes).
  assert.match(dashboard, /if \(autoSyncBusyRef\.current\) \{\s*setMessage\(\s*"A atualização automática está em andamento/);
});

test("the header says when the automatic update is on, and the banner explains the click", () => {
  assert.match(dashboard, /data-auto-sync/);
  assert.match(dashboard, /Atualização automática ligada/);
  // A faixa só aparece sem autorização: o texto diz que um clique autoriza e que dali em diante é automático.
  assert.match(dashboard, /depois\s+disso a atualização passa a ser automática/);
  // Ligada quando a pasta é lida com autorização (abertura e clique manual).
  // Na abertura (desde 03/12/2026 a conferência é silenciosa e só lê se a pasta mudou).
  assert.match(dashboard, /setAutoSyncActive\(true\);\s*\/\/ Só lê se a pasta mudou/);
  // Desde a sincronização interrompível (30/11/2026) a lista de arquivos é lida antes, e a leitura pode ser interrompida.
  assert.match(dashboard, /setAutoSyncActive\(true\);\s*setLoading\(true\);\s*const \{ handle, notice \} = await findPanelFolder\(root, true\);[\s\S]{0,160}?const files = await collectDirectoryFiles\(handle, region\);[\s\S]{0,120}?await loadFiles\(files, \{\s*rootName: handle\.name,/);
});

test("the docs record the automatic update and its limits", () => {
  assert.match(claude, /Atualização automática da pasta/);
  assert.match(claude, /cada computador lê a sua pasta/);
  assert.match(claude, /nenhum dado de planilha vai para o\s+servidor/);
  assert.match(readme, /### Atualização automática/);
  assert.match(readme, /Atualização automática ligada/);
});
