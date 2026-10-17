import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (17/10/2026): "Porque Vendas de outros canais não está trazendo o número real?
// Investigue a fundo." Ele colou a medida DAX "Vendas Outros Canais" do Power BI e seis linhas de
// Atendimento de out/26. Comparando regra a regra, ocorrência, Nº ligação, as 12 cidades e os três
// usuários excluídos já eram iguais; a diferença estava nos serviços: a medida conta nove, e o painel não
// contava o 117071, o 117099, o 117090 e o 117053 (as O.S. deles eram descartadas já na leitura do arquivo).

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const dashboard = await read("app/dashboard-client.tsx");
const h = loadDashboardHelpers(["isOtherChannelAttendanceRow", "uniqueRows", "attendanceKey", "norm"]);

const linha = (extra = {}) =>
  appRow(h, {
    "Nº LIGAÇÃO": "103492132",
    LOCALIDADE: "RIO BONITO",
    "DESCRIÇÃO DO SERVIÇO": '117002 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - ASFALTO',
    "USUÁRIO EMITIU O.S.": "TIAGO RODRIGUES DA SILVA",
    OCORRENCIA_ENCERRAMENTO: "0-Executado",
    "DATA DE ENCERRAMENTO": "09/10/2026",
    ...extra,
  });

// Os nove serviços da medida, exatamente como o usuário os escreveu (os quatro últimos sem espaço no hífen).
const SERVICOS_DA_MEDIDA = [
  '117002 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - ASFALTO',
  "117081 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA SOCIAL - BLOCO/PARALELO",
  "117076 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA SOCIAL - TERRA",
  '117045 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - BLOCO/PARALELO',
  "117006 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA - MEDIÇÃO INDIVIDUALIZADA",
  "117071-IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA SOCIAL - ASFALTO",
  "117099-IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA SOCIAL - CONCRETO",
  "117090-IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA SOCIAL - PASSEIO",
  "117053-IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4 COM EXTENSÃO - BLOCO/PARALELO",
];

test("every service of the user's DAX measure counts as Outros canais, written the way he wrote it", () => {
  for (const servico of SERVICOS_DA_MEDIDA)
    assert.equal(h.isOtherChannelAttendanceRow(linha({ "DESCRIÇÃO DO SERVIÇO": servico })), true, servico);
});

test("the four services the panel did not count are accepted with and without spaces around the hyphen", () => {
  for (const codigo of ["117071", "117099", "117090", "117053"]) {
    assert.equal(h.isOtherChannelAttendanceRow(linha({ "DESCRIÇÃO DO SERVIÇO": `${codigo}-IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA` })), true, `${codigo} sem espaços`);
    assert.equal(h.isOtherChannelAttendanceRow(linha({ "DESCRIÇÃO DO SERVIÇO": `${codigo} - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA` })), true, `${codigo} com espaços`);
    assert.equal(h.isOtherChannelAttendanceRow(linha({ "DESCRIÇÃO DO SERVIÇO": `${codigo} - IMPLANTACAO DE LIGACAO DE AGUA` })), true, `${codigo} sem acento`);
  }
});

test("the six rows the user pasted: two 117002 and two 117007 count, the two 117030 rework rows do not", () => {
  const retrabalho = '117030 - RETRABALHO LIGAÇÃO NOVA ÁGUA';
  const terra = '117007 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - TERRA';
  const coladas = [
    linha({ "Nº LIGAÇÃO": "103491754", LOCALIDADE: "CANTAGALO", "DESCRIÇÃO DO SERVIÇO": retrabalho, "USUÁRIO EMITIU O.S.": "AERTON KILMER OLIVEIRA SANTOS" }),
    linha({ "Nº LIGAÇÃO": "103492196", LOCALIDADE: "S.FCO.DO ITABAPOANA", "DESCRIÇÃO DO SERVIÇO": terra, "USUÁRIO EMITIU O.S.": "ALESSANDRA SIMAO VIANA" }),
    linha({ "Nº LIGAÇÃO": "103492143", LOCALIDADE: "CANTAGALO", "USUÁRIO EMITIU O.S.": "MAYTE C. SILVA DE SANTANA" }),
    linha({ "Nº LIGAÇÃO": "103492140", "DESCRIÇÃO DO SERVIÇO": terra, "USUÁRIO EMITIU O.S.": "AMANDA GUIMARAES CORREA" }),
    linha({ "Nº LIGAÇÃO": "103492132" }),
    linha({ "Nº LIGAÇÃO": "102747106", LOCALIDADE: "S.FCO.DO ITABAPOANA", "DESCRIÇÃO DO SERVIÇO": retrabalho, "USUÁRIO EMITIU O.S.": "RIO01WEB", "DATA DE ENCERRAMENTO": "07/10/2026" }),
  ];
  assert.deepEqual(coladas.map((row) => h.isOtherChannelAttendanceRow(row)), [false, true, true, true, true, false]);
  assert.equal(h.uniqueRows(coladas.filter((row) => h.isOtherChannelAttendanceRow(row)), h.attendanceKey).length, 4);
});

test("the rest of the measure is already the same as the panel's rule: executed, with matrícula, 12 cities, three users out", () => {
  const social = "117071-IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA SOCIAL - ASFALTO";
  assert.equal(h.isOtherChannelAttendanceRow(linha({ "DESCRIÇÃO DO SERVIÇO": social, OCORRENCIA_ENCERRAMENTO: "1-Cancelado" })), false);
  assert.equal(h.isOtherChannelAttendanceRow(linha({ "DESCRIÇÃO DO SERVIÇO": social, "Nº LIGAÇÃO": "" })), false);
  assert.equal(h.isOtherChannelAttendanceRow(linha({ "DESCRIÇÃO DO SERVIÇO": social, LOCALIDADE: "NITEROI" })), false);
  for (const usuario of ["ELBA SILVA GREGORIO", "BEATRIZ TAVARES MAGALHAES", "YANDRA DA SILVA FLOR"])
    assert.equal(h.isOtherChannelAttendanceRow(linha({ "DESCRIÇÃO DO SERVIÇO": social, "USUÁRIO EMITIU O.S.": usuario })), false, usuario);
  for (const cidade of ["APERIBE", "CACHOEIRAS DE MACACU", "CAMBUCI", "CANTAGALO", "CASIMIRO DE ABREU", "CORDEIRO", "DUAS BARRAS", "ITAOCARA", "MIRACEMA", "RIO BONITO", "S.FCO.DO ITABAPOANA", "S.SEBASTIAO DO ALTO"])
    assert.equal(h.isOtherChannelAttendanceRow(linha({ "DESCRIÇÃO DO SERVIÇO": social, LOCALIDADE: cidade })), true, cidade);
});

test("the folder is read again, because the discarded Atendimento rows never reached the cache", () => {
  assert.ok(Number(dashboard.match(/const PARSER_VERSION = (\d+);/)[1]) >= 25, "PARSER_VERSION tem de ser 25 ou mais");
  assert.match(dashboard, /A versão 25 acrescenta os serviços 117071, 117099, 117090 e 117053/);
  assert.match(dashboard, /OTHER_CHANNEL_SERVICE_CODES = new Set\(\[[^\]]*"117071",\s*"117099",\s*"117090",\s*"117053",\s*\]\)/);
});
