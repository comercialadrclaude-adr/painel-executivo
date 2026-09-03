import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

// `npm run build` produces a fully static export in `out/` (no server, no
// Cloudflare Worker) — this reads the prerendered page straight off disk,
// the same file any static host (GitHub Pages, Vercel, Netlify, ...) serves.
test("static export renders the dashboard shell", async () => {
  const html = await readFile(`${root}/out/index.html`, "utf8");

  assert.match(html, /<title>Painel Executivo Interior Lagos<\/title>/);
  // next/script (strategy="afterInteractive") only attaches the vendored XLSX
  // reader client-side, but Next still preloads it — confirms the basePath
  // wiring in app/page.tsx produced the right URL.
  assert.match(
    html,
    /<link rel="preload" href="[^"]*\/vendor\/xlsx\.full\.min\.js" as="script"/,
  );
  assert.doesNotMatch(html, /codex-preview/);
});
