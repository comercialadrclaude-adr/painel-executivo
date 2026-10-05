import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// A árvore diz que a matrícula duplicada com o mesmo serviço é desconsiderada:
// a mesma matrícula executada mais de uma vez conta uma vez por frente. Em
// set/26 a 103491697 foi executada em 21/09 e em 23/09 (mesmo protocolo): são 211
// execuções em Serviços e 210 matrículas, e a árvore mostra 210.

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const h = loadDashboardHelpers(["duplicateImplantationsNote"]);

test("says that duplicate matrículas with the same service are disregarded, and how many were in the period", () => {
  const base = "Matrículas duplicadas com o mesmo serviço são desconsideradas: cada matrícula conta uma vez em cada frente.";
  // Sem repetida no período, só a regra.
  assert.equal(
    h.duplicateImplantationsNote({
      services: { executions: 210, matriculas: 210 },
      vcg: { executions: 134, matriculas: 134 },
    }),
    base,
  );
  // Set/26: 211 execuções de Serviços viram 210 matrículas.
  assert.equal(
    h.duplicateImplantationsNote({
      services: { executions: 211, matriculas: 210 },
      vcg: { executions: 134, matriculas: 134 },
    }),
    `${base} Neste período: Serviços 211 execuções → 210 matrículas (1 repetida desconsiderada).`,
  );
  // As duas frentes, no plural.
  assert.equal(
    h.duplicateImplantationsNote({
      services: { executions: 212, matriculas: 210 },
      vcg: { executions: 136, matriculas: 134 },
    }),
    `${base} Neste período: Serviços 212 execuções → 210 matrículas (2 repetidas desconsideradas) · VCG 136 execuções → 134 matrículas (2 repetidas desconsideradas).`,
  );
});

test("the tree tab shows the note, fed by the executions of the period", () => {
  assert.match(dashboard, /data-tree-duplicates/);
  assert.match(dashboard, /duplicateImplantationsNote\(model\.implantationDuplicates\)/);
  // As execuções vêm do dado atual do período, e as matrículas, da mesma contagem dos cards.
  assert.match(
    dashboard,
    /const implantationDuplicates: ImplantationDuplicates = \{\s*services: \(\(\) => \{\s*const rows = currentImplRows\.filter\(\s*\(row\) => activityFront\(row\) === "Serviços",\s*\);\s*return \{ executions: rows\.length, matriculas: implantationMeasure\(rows\) \};/,
  );
  // A contagem das implantações continua por matrícula distinta.
  assert.match(dashboard, /function implantationMeasure\(rows: Row\[\]\) \{\s*return distinctCount\(rows, implantationMatricula\);/);
});
