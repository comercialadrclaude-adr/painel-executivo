import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");

test("arquivo da Comissão é lido só até as primeiras linhas (evita Out of Memory)", () => {
  assert.match(src, /COMMISSION_SHEET_MAX_ROWS = 20000/);
  assert.match(src, /isCommissionWorkbookPath\(input\.path, file\.name\)/);
  assert.match(src, /\.\.\.\(isCommissionFile \? \{ sheetRows: COMMISSION_SHEET_MAX_ROWS \} : \{\}\)/);
});
