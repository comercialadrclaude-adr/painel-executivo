import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

// Documentação que mente é pior do que documentação nenhuma, porque quem lê
// confia. Os números e nomes que o ARQUITETURA.md e o README.md afirmam
// podem ser conferidos contra o código — então são conferidos aqui, e
// envelhecer passa a quebrar o CI em vez de passar despercebido.

const root = fileURLToPath(new URL("..", import.meta.url));
const [arquitetura, readme, dashboard] = await Promise.all([
  readFile(`${root}/ARQUITETURA.md`, "utf8"),
  readFile(`${root}/README.md`, "utf8"),
  readFile(`${root}/app/dashboard-client.tsx`, "utf8"),
]);

test("says the real number of tests", async () => {
  const arquivos = (await readdir(`${root}/tests`)).filter((nome) =>
    nome.endsWith(".test.mjs"),
  );
  const fontes = await Promise.all(
    arquivos.map((nome) => readFile(`${root}/tests/${nome}`, "utf8")),
  );
  // Conta as chamadas de test() no início de linha — é como o runner conta.
  const real = fontes.reduce(
    (soma, fonte) => soma + (fonte.match(/^test\(/gm) ?? []).length,
    0,
  );

  const declarados = [...arquitetura.matchAll(/(\d+) testes/g)].map((m) =>
    Number(m[1]),
  );
  assert.ok(declarados.length > 0, "ARQUITETURA.md não declara contagem");
  for (const declarado of declarados)
    assert.equal(
      declarado,
      real,
      `ARQUITETURA.md diz ${declarado} testes e existem ${real}. ` +
        "Atualize o texto no mesmo commit que mudou a contagem.",
    );
});

test("names every recognised base, and only those", () => {
  // A união SourceKind é a verdade; o texto tem de acompanhar.
  const uniao = dashboard.slice(
    dashboard.indexOf("type SourceKind ="),
    dashboard.indexOf('| "Não reconhecido";'),
  );
  const tipos = [...uniao.matchAll(/\| "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(tipos.length > 0, "SourceKind não encontrado");

  for (const tipo of tipos)
    assert.ok(
      arquitetura.includes(tipo),
      `ARQUITETURA.md não cita a base "${tipo}"`,
    );

  const quantidade = { 10: "dez", 11: "onze", 12: "doze", 13: "treze" }[
    tipos.length
  ];
  assert.ok(quantidade, `escreva por extenso a quantidade ${tipos.length}`);
  assert.ok(
    arquitetura.includes(`São ${quantidade} tipos reconhecidos`),
    `ARQUITETURA.md deveria dizer "São ${quantidade} tipos reconhecidos"`,
  );
});

test("points at the folder the dashboard itself names", () => {
  // O nome da pasta principal não é usado em lógica nenhuma — o painel
  // reconhece tudo por colunas —, mas aparece na tela e em três documentos.
  // Os quatro têm de dizer a mesma coisa, ou alguém conecta a pasta errada.
  const naTela = dashboard.match(
    /Este painel acha nela a pasta\{" "\}\s*<strong>([^<]+)<\/strong>/,
  );
  assert.ok(naTela, "texto com o nome da pasta não encontrado");
  const pasta = naTela[1];
  assert.ok(arquitetura.includes(pasta), `ARQUITETURA.md não cita "${pasta}"`);
  assert.ok(readme.includes(pasta), `README.md não cita "${pasta}"`);
});

test("records what VCG means, for every session and for non-technical readers", async () => {
  // Pedido do usuário (09/10/2026): "Para que fique gravado aí, VCG significa 'Vem Com A Gente'.
  // Trata-se de um projeto de varredura da Águas do Rio que visa levar saneamento básico a
  // população do estado do Rio de Janeiro."
  const instrucoes = await readFile(`${root}/CLAUDE.md`, "utf8");
  for (const [nome, texto] of [
    ["CLAUDE.md", instrucoes],
    ["ARQUITETURA.md", arquitetura],
  ]) {
    assert.match(texto, /Vem Com A Gente/, nome);
    assert.match(texto, /projeto de varredura da Águas do Rio/, nome);
    assert.match(texto, /saneamento\s+básico/, nome);
    assert.match(texto, /estado do Rio de Janeiro/, nome);
  }
  // O README não chama mais a VCG de "o programa parcelado": ela é o projeto, e a cobrança é parcelada.
  assert.doesNotMatch(readme, /é o programa parcelado/);
  assert.match(readme, /projeto de varredura da Águas do Rio/);
});

