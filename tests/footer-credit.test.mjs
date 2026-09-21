import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

test("credits AnalistaFJP in the dashboard footer", async () => {
  const dashboard = await readFile(`${root}/app/dashboard-client.tsx`, "utf8");
  const footer = dashboard.slice(
    dashboard.indexOf("<footer "),
    dashboard.indexOf("</footer>") + "</footer>".length,
  );

  assert.match(footer, /Painel Executivo Interior Lagos/);
  assert.match(footer, /Desenvolvido por AnalistaFJP/);
});
