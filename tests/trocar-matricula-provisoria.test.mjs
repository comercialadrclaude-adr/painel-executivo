import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (21/10/2026): "Eu, todos os dias, tenho que editar as matrículas de venda que começam com
// 926, tanto no Forms como no Field. Teria algum jeito de eu editar no Forms e o painel já editar no Field?"
// e, à proposta de uma caixa no painel: "A caixa traz todas as matrículas que começam com 926, tanto do Forms
// como do Field, e é editada por ali mesmo ... Os arquivos baixados do painel trariam essa edição também". À
// pergunta se a troca podia ficar só no navegador: "Deve trocar em todos os painéis que forem acessados. Não só
// no meu."
//
// A troca é um par "926... → matrícula real", guardado no servidor (todos os painéis a veem) e aplicado nas
// linhas do Forms e do Field antes de qualquer conta: vale em todas as abas, nos PDFs e nos Excel, e junta o
// Forms e o Field numa venda só. Os arquivos do OneDrive não mudam.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [libSource, editorSource, workerSource, dashboard, page, claude, readme, arquitetura] = await Promise.all([
  read("lib/provisional-matricula.ts"),
  read("components/provisional-matricula-editor.tsx"),
  read("worker.js"),
  read("app/dashboard-client.tsx"),
  read("app/page.tsx"),
  read("CLAUDE.md"),
  read("README.md"),
  read("ARQUITETURA.md"),
]);

function run(code, require = () => ({})) {
  const context = vm.createContext({ exports: {}, require, React });
  vm.runInContext(
    ts.transpileModule(code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
    }).outputText,
    context,
  );
  return context.exports;
}
const lib = run(libSource);
const { ProvisionalMatriculaEditor } = run(editorSource, (name) =>
  name === "react" ? React : name === "@/lib/provisional-matricula" ? lib : name === "@/components/ui/button" ? { Button: (props) => React.createElement("button", props) } : {},
);
// Objetos criados dentro do vm têm outro protótipo: compara pela forma.
const plain = (value) => JSON.parse(JSON.stringify(value));
const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const h = loadDashboardHelpers([
  "norm",
  "collectProvisionalVcgSales",
  "activityFaturableKey",
  "formFaturableKey",
  "formMatricula",
  "isVcgSale",
  "MATRICULA_COLUMN_KEYS",
]);
const campo = (matricula, extra = {}) =>
  appRow(h, {
    MATRICULA: matricula,
    "TIPO DE ATIVIDADE": "Venda Potenciais/Factíveis",
    "STATUS DA ATIVIDADE": "Finalizada",
    RECURSO: "RIOVCGVENIN-004",
    "CODIGO DESCRICAO": "313001",
    CIDADE: "Rio Bonito",
    DATA: new Date(2026, 9, 15),
    "ID DA ATIVIDADE": `OS-${matricula}`,
    ...extra,
  });
const forms = (matricula, extra = {}) =>
  appRow(h, {
    ID: `F-${matricula}`,
    "Hora de conclusão": new Date(2026, 9, 16),
    "Matrícula ": matricula,
    Equipe: "RIOVCGVENIN 004",
    "Atualização realizada": "Venda factível",
    ...extra,
  });

// ---------------------------------------------------------------------------------------------------------
// A lógica de troca
// ---------------------------------------------------------------------------------------------------------

test("matrícula real é 9 dígitos começando em 1; o resto é provisória", () => {
  assert.equal(lib.isRealMatricula("103122699"), true);
  assert.equal(lib.isRealMatricula("92602876316"), false);
  assert.equal(lib.isRealMatricula("10312269"), false);
  assert.equal(lib.isProvisionalMatricula("92602876316"), true);
  assert.equal(lib.isProvisionalMatricula("103122699"), false);
  assert.equal(lib.isProvisionalMatricula(""), false);
  assert.equal(lib.matriculaDigits(" 926.028-76316 "), "92602876316");
});

test("só vale troca de provisória por real: o resto que vier do navegador ou do servidor é descartado", () => {
  const limpo = lib.sanitizeMatriculaEdits({
    "92602876316": { real: "103122699", updatedAt: "2026-10-21T12:00:00Z", updatedBy: "ana@empresa.com" },
    "103122699": { real: "103122700" }, // original já é real
    "92602881393": { real: "92602881394" }, // troca por outra provisória
    "92602887455": { real: "abc" },
    "92602880475": "103122701", // não é objeto
    "12": { real: "103122702" }, // curta demais
  });
  assert.deepEqual(plain(Object.keys(limpo)), ["92602876316"]);
  assert.equal(limpo["92602876316"].real, "103122699");
  assert.equal(limpo["92602876316"].updatedBy, "ana@empresa.com");
  assert.deepEqual(plain(lib.sanitizeMatriculaEdits(null)), {});
  assert.deepEqual(plain(lib.sanitizeMatriculaEdits("x")), {});
});

test("a troca copia só a linha trocada e a faz em todas as colunas de matrícula", () => {
  const trocada = campo("92602876316");
  const outra = campo("103122800");
  const rows = [trocada, outra];
  const result = lib.applyMatriculaEdits(rows, { "92602876316": "103122699" }, h.MATRICULA_COLUMN_KEYS);
  assert.notEqual(result[0], trocada, "a linha trocada é uma cópia");
  assert.equal(result[0][h.norm("Matrícula")] ?? result[0].MATRICULA, "103122699");
  assert.equal(trocada.MATRICULA, "92602876316", "a linha original não é alterada");
  assert.equal(result[1], outra, "a linha sem troca é a mesma, sem cópia");
  assert.equal(lib.applyMatriculaEdits(rows, {}, h.MATRICULA_COLUMN_KEYS), rows, "sem trocas devolve as mesmas linhas");
  // A matrícula escrita com pontuação ou espaço também é achada.
  const suja = appRow(h, { "Matrícula": " 926.028.763-16 " });
  assert.equal(
    lib.applyMatriculaEdits([suja], { "92602876316": "103122699" }, h.MATRICULA_COLUMN_KEYS)[0][h.norm("Matrícula")],
    "103122699",
  );
});

test("Forms e Field com a mesma 926 viram a mesma venda depois da troca (e já eram a mesma chave antes)", () => {
  const edits = { "92602876316": "103122699" };
  const [field] = lib.applyMatriculaEdits([campo("92602876316")], edits, h.MATRICULA_COLUMN_KEYS);
  const [form] = lib.applyMatriculaEdits([forms("92602876316")], edits, h.MATRICULA_COLUMN_KEYS);
  assert.equal(h.activityFaturableKey(field), "2026-10|MAT|103122699");
  assert.equal(h.formFaturableKey(form), "2026-10|MAT|103122699");
  assert.equal(h.activityFaturableKey(field), h.formFaturableKey(form), "uma venda só");
});

test("o Field já corrigido na planilha e o Forms ainda 926: a troca junta os dois numa venda só", () => {
  const field = campo("103122699");
  const form = forms("92602876316");
  assert.notEqual(h.activityFaturableKey(field), h.formFaturableKey(form), "sem a troca contam duas vendas");
  const [trocado] = lib.applyMatriculaEdits([form], { "92602876316": "103122699" }, h.MATRICULA_COLUMN_KEYS);
  assert.equal(h.activityFaturableKey(field), h.formFaturableKey(trocado));
});

test("o mapa de trocas lê o 'de-para' e devolve as 926 de cada matrícula real", () => {
  const edits = lib.sanitizeMatriculaEdits({
    "92602876316": { real: "103122699" },
    "92602881393": { real: "103122699" },
    "92602887455": { real: "103122700" },
  });
  assert.deepEqual(plain(lib.matriculaEditTargets(edits)), {
    "92602876316": "103122699",
    "92602881393": "103122699",
    "92602887455": "103122700",
  });
  const reverso = lib.originalsByReal(edits);
  assert.deepEqual(plain(reverso.get("103122699")), ["92602876316", "92602881393"]);
  assert.deepEqual(plain(reverso.get("103122700")), ["92602887455"]);
});

test("a troca do servidor vale; a pendente (só neste navegador) fica até chegar lá", () => {
  const servidor = lib.sanitizeMatriculaEdits({ "92602876316": { real: "103122699", updatedBy: "ana@empresa.com" } });
  const local = {
    "92602876316": { real: "103122699", updatedAt: "", updatedBy: "Neste navegador", pending: true },
    "92602881393": { real: "103122701", updatedAt: "", updatedBy: "Neste navegador", pending: true },
    "92602887455": { real: "103122702", updatedAt: "", updatedBy: "Neste navegador" }, // não pendente e não está no servidor: foi desfeita lá
  };
  const junto = lib.mergeSharedMatriculaEdits(servidor, local);
  assert.equal(junto["92602876316"].updatedBy, "ana@empresa.com", "o que o servidor tem vale mais que a cópia pendente");
  assert.equal(junto["92602876316"].pending, undefined);
  assert.equal(junto["92602881393"].pending, true, "a pendente continua pendente");
  assert.equal(junto["92602887455"], undefined, "a desfeita por outra pessoa some daqui");
});

// ---------------------------------------------------------------------------------------------------------
// A lista das 926 da caixa
// ---------------------------------------------------------------------------------------------------------

test("a caixa lista cada 926 uma vez, com a fonte (Forms, Field ou as duas) e a mais nova primeiro", () => {
  const { pending, realSources } = h.collectProvisionalVcgSales(
    [
      campo("92602876316"), // nos dois
      campo("92602881393", { DATA: new Date(2026, 9, 10) }), // só no Field
      campo("103122800"), // real: não entra na lista, mas conta como "já existe"
      campo("92609999999", { RECURSO: "RIOREC-001" }), // não é VCG: não entra
      campo("92608888888", { "STATUS DA ATIVIDADE": "Cancelada" }), // não finalizada: não entra
    ],
    [
      forms("92602876316"),
      forms("92602887455", { "Hora de conclusão": new Date(2026, 9, 18) }), // só no Forms
      forms("103122700"),
      forms("92607777777", { "Atualização realizada": "Ajuste de contato" }), // não é faturável: não entra
    ],
  );
  assert.deepEqual(
    plain(pending.map((item) => [item.matricula, item.sources.join("+")])),
    [
      ["92602887455", "Forms"],
      ["92602876316", "Field+Forms"],
      ["92602881393", "Field"],
    ],
  );
  const doisLados = pending.find((item) => item.matricula === "92602876316");
  assert.equal(doisLados.team, "RIOVCGVENIN 004");
  assert.equal(doisLados.city, "Rio Bonito");
  assert.deepEqual(plain(realSources["103122800"]), ["Field"]);
  assert.deepEqual(plain(realSources["103122700"]), ["Forms"]);
});

test("a mesma 926 repetida em arquivos diferentes aparece uma vez", () => {
  const { pending } = h.collectProvisionalVcgSales(
    [campo("92602876316"), campo("92602876316", { "__FILE_MODIFIED": 2 })],
    [forms("92602876316"), forms("92602876316")],
  );
  assert.equal(pending.length, 1);
});

// ---------------------------------------------------------------------------------------------------------
// A caixa na tela
// ---------------------------------------------------------------------------------------------------------

const entrada = (matricula, sources = ["Forms", "Field"]) => ({
  matricula,
  sources,
  date: new Date(2026, 9, 15),
  team: "RIOVCGVENIN 004",
  city: "Rio Bonito",
});
const noop = async () => true;
const props = (extra = {}) => ({
  pending: [entrada("92602876316"), entrada("92602881393", ["Field"])],
  edited: [],
  unused: [],
  realSources: {},
  realOriginals: {},
  message: null,
  onSave: noop,
  onUndo: noop,
  ...extra,
});

test("a caixa mostra a 926, onde ela está e um campo para a matrícula real", () => {
  const html = renderToStaticMarkup(React.createElement(ProvisionalMatriculaEditor, props()));
  assert.match(html, /data-provisional-editor/);
  assert.match(html, /data-provisional-row="92602876316"/);
  assert.match(html, /data-provisional-row="92602881393"/);
  const texto = textOf(html);
  assert.match(texto, /2 matrículas pendentes/);
  assert.match(texto, /Forms e Field/);
  assert.match(html, /aria-label="Matrícula real da 92602876316"/);
  assert.match(html, /aria-label="Salvar a troca da 92602876316"/);
  assert.match(texto, /vale para todo mundo que abrir o painel/);
  assert.match(texto, /não são alterados/);
});

test("o erro de uma tentativa antiga sai da tela assim que o número é mexido", () => {
  assert.match(
    editorSource,
    /setDrafts\(\(current\) => \(\{ \.\.\.current, \[entry\.matricula\]: typed \}\)\);\s*\/\/[^\n]*\n\s*setErrors\(\(current\) => \(\{ \.\.\.current, \[entry\.matricula\]: "" \}\)\);/,
  );
});

test("a caixa mostra as já trocadas (com quem trocou e Desfazer) e as trocas sem uso", () => {
  const edit = { real: "103122699", updatedAt: "2026-10-21T15:30:00Z", updatedBy: "ana@empresa.com" };
  const html = renderToStaticMarkup(
    React.createElement(
      ProvisionalMatriculaEditor,
      props({
        pending: [],
        edited: [{ ...entrada("92602876316"), edit }],
        unused: [{ original: "92602881393", edit: { ...edit, real: "103122700" } }],
      }),
    ),
  );
  const texto = textOf(html);
  assert.match(texto, /0 matrículas pendentes/);
  assert.match(texto, /1 já trocada/);
  assert.match(html, /data-provisional-edited-row="92602876316"/);
  assert.match(texto, /103122699/);
  assert.match(texto, /ana@empresa\.com/);
  assert.match(html, /aria-label="Desfazer a troca da 92602876316"/);
  assert.match(html, /data-provisional-unused-row="92602881393"/);
  assert.match(html, /aria-label="Remover a troca da 92602881393"/);
  assert.match(texto, /Nenhuma matrícula provisória pendente/);
});

test("a troca que ainda não chegou ao servidor diz que vale só neste navegador", () => {
  const html = renderToStaticMarkup(
    React.createElement(
      ProvisionalMatriculaEditor,
      props({
        pending: [],
        edited: [{ ...entrada("92602876316"), edit: { real: "103122699", updatedAt: "", updatedBy: "Neste navegador", pending: true } }],
        message: "O servidor não respondeu: a troca vale só neste navegador por enquanto.",
      }),
    ),
  );
  const texto = textOf(html);
  assert.match(texto, /só neste navegador \(envio pendente\)/);
  assert.match(html, /data-provisional-message/);
});

// ---------------------------------------------------------------------------------------------------------
// O servidor
// ---------------------------------------------------------------------------------------------------------

function loadWorker() {
  const source = workerSource
    .replace('import { DurableObject } from "cloudflare:workers";', "class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }")
    .replace("export class DashboardUpdate", "class DashboardUpdate")
    .replace("export default {", "const worker = {");
  const memory = new Map();
  const ctx = { storage: { get: async (key) => memory.get(key), put: async (key, value) => void memory.set(key, structuredClone(value)) } };
  const context = vm.createContext({ Response, Headers, URL, crypto, Object, Map, JSON, String, console });
  vm.runInContext(`${source}\nglobalThis.__worker = worker; globalThis.__DO = DashboardUpdate;`, context);
  const object = new context.__DO(ctx, {});
  const env = { DASHBOARD_UPDATES: { getByName: () => object }, ASSETS: { fetch: async () => new Response("asset") } };
  const call = async (method, body, headers = {}) => {
    const response = await context.__worker.fetch(
      new Request("https://painel.example/api/matriculas-editadas", {
        method,
        headers: { "content-type": "application/json", ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      env,
    );
    return { status: response.status, body: await response.json() };
  };
  return { call, memory };
}

test("o servidor guarda, lista e remove as trocas, e confere os números de novo", async () => {
  const { call } = loadWorker();
  assert.deepEqual(plain((await call("GET")).body), { edits: {} });

  const salvo = await call("POST", { original: "926.028.763-16", real: "103122699" }, {
    "Cf-Access-Jwt-Assertion": "x",
    "Cf-Access-Authenticated-User-Email": "Ana@Empresa.com",
  });
  assert.equal(salvo.status, 201);
  assert.equal(salvo.body.edits["92602876316"].real, "103122699");
  assert.equal(salvo.body.edits["92602876316"].updatedBy, "ana@empresa.com");
  assert.ok(Date.parse(salvo.body.edits["92602876316"].updatedAt));

  await call("POST", { original: "92602881393", real: "103122700" });
  assert.deepEqual(Object.keys((await call("GET")).body.edits).sort(), ["92602876316", "92602881393"]);

  // O servidor recusa o que a tela não deixaria passar.
  for (const body of [
    { original: "103122699", real: "103122700" }, // original já é real
    { original: "92602876316", real: "92602876317" }, // real não é real
    { original: "92602876316", real: "abc" },
    { original: "12", real: "103122699" },
    {},
  ]) {
    const recusado = await call("POST", body);
    assert.equal(recusado.status, 400, JSON.stringify(body));
  }
  assert.equal((await call("DELETE", { original: "abc" })).status, 400);

  const desfeito = await call("DELETE", { original: "92602876316" });
  assert.deepEqual(Object.keys(desfeito.body.edits), ["92602881393"]);
  assert.equal((await call("PUT", {})).status, 405);
});

test("o servidor limita o número de trocas guardadas", async () => {
  const { call, memory } = loadWorker();
  const cheio = {};
  for (let i = 0; i < 5000; i += 1)
    cheio[String(92600000000 + i)] = { real: "103122699", updatedAt: "", updatedBy: "x" };
  memory.set("matricula-edits", cheio);
  const recusado = await call("POST", { original: "92699999999", real: "103122699" });
  assert.equal(recusado.status, 409);
  // Trocar de novo uma que já existe continua valendo.
  assert.equal((await call("POST", { original: "92600000001", real: "103122700" })).status, 201);
});

test("a rota do aviso de atualização continua a mesma e o Durable Object segue declarado para RPC", () => {
  assert.match(workerSource, /url\.pathname === "\/api\/dashboard-update"/);
  assert.match(workerSource, /export class DashboardUpdate extends DurableObject/);
  assert.match(workerSource, /url\.pathname === "\/api\/matriculas-editadas"/);
});

// ---------------------------------------------------------------------------------------------------------
// A ligação com o painel
// ---------------------------------------------------------------------------------------------------------

test("o painel faz TODAS as contas a partir das linhas já trocadas (vale em todas as abas)", () => {
  const prepared = dashboard.slice(dashboard.indexOf("const prepared = useMemo(() => {"), dashboard.indexOf("  }, [store, editedActivities, editedForms]);"));
  assert.ok(prepared.length > 1000, "achei o preparo das fontes");
  assert.doesNotMatch(prepared, /store\.activities/, "o preparo não lê mais as atividades cruas");
  assert.doesNotMatch(prepared, /store\.forms/, "o preparo não lê mais o Forms cru");
  assert.match(prepared, /editedActivities/);
  assert.match(prepared, /editedForms/);
  assert.match(dashboard, /applyMatriculaEdits\(\s*store\.activities,\s*matriculaTargets,\s*MATRICULA_COLUMN_KEYS/);
  assert.match(dashboard, /applyMatriculaEdits\(\s*store\.forms,\s*matriculaTargets,\s*MATRICULA_COLUMN_KEYS/);
});

// Pedido do usuário (21/10/2026), ao ver a caixa na aba Vendas e Implantação: "Apareceu, mas tem que ser na aba
// Cadastro - VCG. Mude para lá."
test("a caixa fica na aba Cadastro - VCG, abaixo dos cards, e não na Vendas e Implantação", () => {
  const caixa = dashboard.indexOf("<ProvisionalMatriculaEditor");
  assert.ok(caixa > 0 && dashboard.indexOf("<ProvisionalMatriculaEditor", caixa + 1) < 0, "uma caixa só");
  const aba = dashboard.lastIndexOf("<TabsContent", caixa);
  assert.match(dashboard.slice(aba, aba + 80), /value="vcg"/, "é da aba Cadastro - VCG");
  // Não fica mais na aba Vendas e Implantação, que segue com o painel das provisórias (a idade das 926).
  const vendas = dashboard.slice(dashboard.indexOf('<TabsContent\n              value="vendas"'), dashboard.indexOf('<TabsContent\n              value="termos"'));
  assert.ok(vendas.length > 1000, "achei a aba Vendas e Implantação");
  assert.doesNotMatch(vendas, /ProvisionalMatriculaEditor/);
  assert.match(vendas, /title="Matrículas provisórias de venda"/);
  // Logo abaixo dos cards do topo e antes de "Produtividade e efetividade por equipe"; fora da impressão.
  assert.ok(dashboard.lastIndexOf('label="Efetividade"', caixa) > aba, "depois dos cards do topo");
  assert.ok(dashboard.indexOf('title="Produtividade e efetividade por equipe"', caixa) > caixa, "antes da produtividade por equipe");
  assert.match(dashboard.slice(dashboard.lastIndexOf("<div data-no-print>", caixa), caixa), /Trocar a matrícula provisória pela real/);
  assert.match(dashboard, /collectProvisionalVcgSales\(store\.activities, store\.forms\)/, "a lista lê as linhas como vieram dos arquivos");
  assert.match(dashboard, /onSave=\{saveMatriculaEdit\}/);
  assert.match(dashboard, /onUndo=\{undoMatriculaEdit\}/);
});

test("o painel confere o servidor a cada 30 s, ao voltar para a aba e reenvia as trocas pendentes", () => {
  assert.match(libSource, /MATRICULA_EDITS_POLL_MS = 30_000/);
  assert.match(dashboard, /window\.setInterval\(sync, MATRICULA_EDITS_POLL_MS\)/);
  assert.match(dashboard, /async function syncMatriculaEdits\(\)/);
  assert.match(dashboard, /if \(!edit\.pending\) continue;/);
  assert.match(dashboard, /saveCachedMatriculaEdits\(next\)/);
});

test("o Excel das faturáveis traz a coluna 'Matrícula original (provisória)'", () => {
  assert.match(dashboard, /"Matrícula original \(provisória\)":/);
  assert.match(dashboard, /originalsOfReal\.get\(record\.connection\)/);
});

test("a mudança visível sobe o APP_BUILD e está explicada nos documentos", () => {
  // O APP_BUILD sobe a cada mudança visível; quem fixa o valor atual é o teste da mudança mais recente.
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  for (const [nome, texto] of [["CLAUDE.md", claude], ["README.md", readme]]) {
    assert.match(texto, /Trocar a matrícula provisória pela real/, nome);
    assert.match(texto, /\/api\/matriculas-editadas/, nome);
  }
  assert.match(arquitetura, /matrícula provisória/i);
});
