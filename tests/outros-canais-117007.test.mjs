import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (15/10/2026): "Reveja as vendas de outros canais pois, tem mais do que o painel está
// mostrando", com quatro linhas de Atendimento (O.S. de loja executadas em out/26) coladas:
//   109900073 · S.FCO.DO ITABAPOANA · 117007 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - TERRA
//   109900072 · CANTAGALO           · 117002 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - ASFALTO
//   109900071 · RIO BONITO          · 117007 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - TERRA
//   109900070 · RIO BONITO          · 117002 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - ASFALTO
// O painel mostrava 2: o 117007 (o par "TERRA" do 117002 "ASFALTO") não estava entre os serviços de Outros
// canais, e as duas O.S. dele eram descartadas já na leitura do arquivo.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [dashboard, readme, claude] = await Promise.all([
  read("app/dashboard-client.tsx"),
  read("README.md"),
  read("CLAUDE.md"),
]);
const h = loadDashboardHelpers(["isOtherChannelAttendanceRow", "uniqueRows", "attendanceKey", "norm"]);

const linha = (extra = {}) =>
  appRow(h, {
    "Nº LIGAÇÃO": "109900070",
    LOCALIDADE: "RIO BONITO",
    "DESCRIÇÃO DO SERVIÇO": '117002 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - ASFALTO',
    "USUÁRIO EMITIU O.S.": "BALCONISTA UM",
    OCORRENCIA_ENCERRAMENTO: "0-Executado",
    "DATA DE ENCERRAMENTO": "07/10/2026",
    ...extra,
  });
const TERRA = '117007 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - TERRA';

test("the four O.S. the user pasted all count as Outros canais, the two 117007 included", () => {
  const coladas = [
    linha({ "Nº LIGAÇÃO": "109900073", LOCALIDADE: "S.FCO.DO ITABAPOANA", "DESCRIÇÃO DO SERVIÇO": TERRA, "USUÁRIO EMITIU O.S.": "BALCONISTA DOIS", "DATA DE ENCERRAMENTO": "09/10/2026" }),
    linha({ "Nº LIGAÇÃO": "109900072", LOCALIDADE: "CANTAGALO", "USUÁRIO EMITIU O.S.": "BALCONISTA TRES" }),
    linha({ "Nº LIGAÇÃO": "109900071", "DESCRIÇÃO DO SERVIÇO": TERRA, "USUÁRIO EMITIU O.S.": "BALCONISTA CINCO" }),
    linha({ "Nº LIGAÇÃO": "109900070" }),
  ];
  assert.deepEqual(coladas.map((row) => h.isOtherChannelAttendanceRow(row)), [true, true, true, true]);
  // As quatro são matrículas diferentes: nenhuma é tirada como repetida.
  assert.equal(h.uniqueRows(coladas, h.attendanceKey).length, 4);
});

test("117007 is accepted by its code even when the description is written differently", () => {
  assert.equal(h.isOtherChannelAttendanceRow(linha({ "DESCRIÇÃO DO SERVIÇO": "117007 - LIGACAO DE AGUA 3/4 TERRA" })), true);
  assert.equal(h.isOtherChannelAttendanceRow(linha({ "DESCRIÇÃO DO SERVIÇO": TERRA.toLowerCase() })), true);
});

test("the rest of the Outros canais rule is the same as before", () => {
  // Os outros serviços de antes continuam.
  for (const codigo of ["117002", "117081", "117076", "117045", "117006"])
    assert.equal(h.isOtherChannelAttendanceRow(linha({ "DESCRIÇÃO DO SERVIÇO": `${codigo} - IMPLANTAÇÃO` })), true, codigo);
  // Um serviço que não é de Outros canais continua fora (o 117007 e os quatro da medida do usuário entraram).
  for (const codigo of ["117001", "117003", "117008", "118007", "110013", "117030"])
    assert.equal(h.isOtherChannelAttendanceRow(linha({ "DESCRIÇÃO DO SERVIÇO": `${codigo} - OUTRO SERVIÇO` })), false, codigo);
  // Só executada, com matrícula, em cidade do interior e sem os três usuários excluídos.
  assert.equal(h.isOtherChannelAttendanceRow(linha({ OCORRENCIA_ENCERRAMENTO: "1-Cancelado" })), false);
  assert.equal(h.isOtherChannelAttendanceRow(linha({ "Nº LIGAÇÃO": "" })), false);
  assert.equal(h.isOtherChannelAttendanceRow(linha({ LOCALIDADE: "NITEROI" })), false);
  for (const usuario of ["ATENDENTE DE TESTE", "Atendente de Teste", "ATENDENTE DE TESTE"])
    assert.equal(h.isOtherChannelAttendanceRow(linha({ "USUÁRIO EMITIU O.S.": usuario, "DESCRIÇÃO DO SERVIÇO": TERRA })), false, usuario);
});

test("the folder is read again, because the discarded Atendimento rows never reached the cache", () => {
  // O Atendimento é filtrado já na leitura (isOtherChannelAttendanceRow): sem reler a pasta, as O.S. 117007
  // descartadas antes não voltariam. Por isso a versão da leitura subiu.
  assert.ok(Number(dashboard.match(/const PARSER_VERSION = (\d+);/)[1]) >= 24, "PARSER_VERSION tem de ser 24 ou mais");
  assert.match(dashboard, /A versão 24 acrescenta o serviço 117007/);
  assert.match(dashboard, /OTHER_CHANNEL_SERVICE_CODES = new Set\(\[\s*"117002",\s*"117007",/);
  assert.match(dashboard, /117007 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3\/4" - TERRA/);
});

test("the docs record the services of Outros canais, the 117007 included", () => {
  assert.match(readme, /117002, 117007, 117081, 117076, 117045, 117006, 117071, 117099, 117090 e 117053/);
  assert.match(readme, /dez serviços/);
  assert.match(claude, /Serviços de Outros canais/);
  assert.match(claude, /117007/);
  // Decisão do usuário (17/10/2026): o 117007 fica no painel mesmo que a medida do Power BI não o tenha.
  assert.match(claude, /Mantém o 117007 no painel/);
  assert.match(claude, /Não tire o 117007/);
  // O "time externo" é quem não é Atendentes A, B ou C; a regra vale pelo usuário que emitiu a O.S.
  assert.match(claude, /Quem conta é o time externo, não o nosso/);
  assert.match(claude, /Não se exclui pelo USUÁRIO CONCLUIU O\.S\./);
});

test("the O.S. opened by store staff but concluded by the team still count, the ones opened by her do not", () => {
  const concluidaPelaEquipe = linha({
    "Nº LIGAÇÃO": "109900071",
    "DESCRIÇÃO DO SERVIÇO": TERRA,
    "USUÁRIO EMITIU O.S.": "BALCONISTA CINCO",
    "USUÁRIO ABRIU O.S.": "BALCONISTA CINCO",
    "USUÁRIO CONCLUIU O.S.": "ATENDENTE DE TESTE (ATENDENTE.TESTE)",
    "EXECUTADO POR": "ORACLE FIELD SERVICE",
  });
  assert.equal(h.isOtherChannelAttendanceRow(concluidaPelaEquipe), true);
  const abertaPelaEquipe = linha({
    "DESCRIÇÃO DO SERVIÇO": TERRA,
    "USUÁRIO EMITIU O.S.": "ATENDENTE DE TESTE",
    "USUÁRIO ABRIU O.S.": "ATENDENTE DE TESTE",
    "USUÁRIO CONCLUIU O.S.": "ATENDENTE DE TESTE (ATENDENTE.TESTE)",
  });
  assert.equal(h.isOtherChannelAttendanceRow(abertaPelaEquipe), false);
});
