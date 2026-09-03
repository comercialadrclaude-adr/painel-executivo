import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

test("mounts and reveals every dashboard section for complete PDF export", async () => {
  const [dashboard, css] = await Promise.all([
    readFile(`${root}/app/dashboard-client.tsx`, "utf8"),
    readFile(`${root}/app/globals.css`, "utf8"),
  ]);

  const mountedSections = dashboard.match(
    /forceMount=\{exportingPdf \? true : undefined\}/g,
  );
  assert.equal(mountedSections?.length, 4);

  const printMedia = css.slice(css.indexOf("@media print"));
  const inactivePrintRule = printMedia.match(
    /\.pdf-export-preparing \[data-print-section\]\[data-state="inactive"\] \{([^}]+)\}/,
  );

  assert.ok(inactivePrintRule, "missing inactive print-section override");
  assert.match(inactivePrintRule[1], /position:\s*static\s*!important/);
  assert.match(inactivePrintRule[1], /left:\s*auto\s*!important/);
  assert.match(inactivePrintRule[1], /visibility:\s*visible\s*!important/);
});
