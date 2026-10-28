import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

// wrangler.jsonc had its Durable Object config (main, durable_objects,
// exports) removed once already (commit 0a6b985) while worker.js kept
// exporting the DashboardUpdate class and dashboard-client.tsx kept calling
// /api/dashboard-update. Cloudflare had already provisioned the
// "DashboardUpdate" Durable Object namespace from an earlier deploy, so
// removing its declaration didn't un-provision it — it just stopped every
// following deploy from reconciling ("orphaned_provisioned_namespace"),
// silently freezing production on whatever was last deployed successfully
// while every CI build kept reporting green.
test("keeps wrangler.jsonc's Durable Object declaration matching worker.js", async () => {
  const [wranglerRaw, worker, dashboard] = await Promise.all([
    readFile(`${root}/wrangler.jsonc`, "utf8"),
    readFile(`${root}/worker.js`, "utf8"),
    readFile(`${root}/app/dashboard-client.tsx`, "utf8"),
  ]);
  // wrangler.jsonc is JSONC (allows comments) — strip // line comments
  // before parsing.
  const wrangler = JSON.parse(
    wranglerRaw.replace(/^\s*\/\/.*$/gm, ""),
  );

  assert.match(worker, /export class DashboardUpdate/);
  assert.match(dashboard, /fetch\("\/api\/dashboard-update"/);

  assert.equal(wrangler.main, "./worker.js");
  assert.equal(wrangler.assets?.binding, "ASSETS");
  assert.equal(wrangler.assets?.run_worker_first, true);

  const binding = wrangler.durable_objects?.bindings?.find(
    (entry) => entry.name === "DASHBOARD_UPDATES",
  );
  assert.ok(binding, "expected a DASHBOARD_UPDATES durable object binding");
  assert.equal(binding.class_name, "DashboardUpdate");

  assert.equal(wrangler.exports?.DashboardUpdate?.type, "durable-object");
  assert.equal(wrangler.exports?.DashboardUpdate?.storage, "sqlite");
});

// Prévias dos branches de PR (27/10/2026, autorizado pelo usuário: "Pode acrescentar"): a Cloudflare passou a rodar
// `npx wrangler preview` nos branches de PR e ele exige o bloco `previews`. O bloco é só das prévias; o Durable Object
// da produção tem de continuar declarado igual (o teste de cima confere), e o bloco não pode trazer bindings próprios
// que apontem para o namespace da produção.
test("has an empty previews block for the PR previews, without touching the production Durable Object", async () => {
  const wranglerRaw = await readFile(`${root}/wrangler.jsonc`, "utf8");
  const wrangler = JSON.parse(wranglerRaw.replace(/^\s*\/\/.*$/gm, ""));
  assert.deepEqual(wrangler.previews, {});
  assert.equal(wrangler.durable_objects?.bindings?.length, 1);
  assert.equal(wrangler.exports?.DashboardUpdate?.type, "durable-object");
});
