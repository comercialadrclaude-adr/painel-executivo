import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (30/12/2026): nenhum dado pessoal (LGPD) no repositório; "substituir por códigos ou remover".

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [dashboard, termos] = await Promise.all([
  read("app/dashboard-client.tsx"),
  read("lib/non-billing-terms.ts"),
]);
const h = loadDashboardHelpers(["isOtherChannelAttendanceRow", "norm"]);

test("the excluded attendance users are kept as codes, never as names", () => {
  const inicio = dashboard.indexOf("const EXCLUDED_ATTENDANCE_USERS = [");
  const lista = dashboard.slice(inicio, dashboard.indexOf("];", inicio));
  const itens = lista.match(/^ {2}"[^"]+"/gm).map((item) => item.trim());
  assert.equal(itens.length, 4);
  for (const item of itens) assert.match(item, /^"[a-z0-9]{9,12}"$/);
  const linha = (user) =>
    appRow(h, {
      "Nº LIGAÇÃO": "100000001",
      LOCALIDADE: "RIO BONITO",
      "DESCRIÇÃO DO SERVIÇO": '117002 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - ASFALTO',
      "USUÁRIO EMITIU O.S.": user,
      OCORRENCIA_ENCERRAMENTO: "0-Executado",
      "DATA DE ENCERRAMENTO": "07/10/2026",
    });
  assert.equal(h.isOtherChannelAttendanceRow(linha("Atendente de Teste")), false);
  assert.equal(h.isOtherChannelAttendanceRow(linha("BALCONISTA UM")), true);
});

test("the non-billing list has only the O.S. number", () => {
  assert.doesNotMatch(termos, /matricula:|commission:|comparison:/);
  assert.doesNotMatch(termos, /\b10[0-4]\d{6}\b/);
});
