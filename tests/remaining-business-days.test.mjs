import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const dashboard = await readFile(`${root}/app/dashboard-client.tsx`, "utf8");

// Pulls just the remainingBusinessDays() source out of the giant client
// component file and evaluates it standalone — the function is plain JS
// (no JSX, no TS-only syntax), so this needs no transpiling.
function loadRemainingBusinessDays() {
  const start = dashboard.indexOf("function remainingBusinessDays(");
  assert.ok(start > 0, "remainingBusinessDays() not found in dashboard-client.tsx");
  const end = dashboard.indexOf("\n}\n", start) + 3;
  const source = dashboard.slice(start, end);
  const factory = new Function(`${source}\nreturn remainingBusinessDays;`);
  return factory();
}

test("does not count a weekend as a business day remaining", () => {
  const remainingBusinessDays = loadRemainingBusinessDays();

  // Sunday, September 13, 2026: today itself is not a business day, so it
  // must not be added on top of the weekdays still ahead in the month
  // (14-18, 21-25, 28-30 = 13 weekdays). The old code unconditionally
  // added 1 "for today", counting the Sunday itself and inflating this to
  // 14 — matching exactly the wrong value reported live.
  assert.equal(remainingBusinessDays(new Date(2026, 8, 13)), 13);

  // Saturday, September 26, 2026: only 28, 29, 30 remain.
  assert.equal(remainingBusinessDays(new Date(2026, 8, 26)), 3);
});

test("still counts today when today is itself a business day", () => {
  const remainingBusinessDays = loadRemainingBusinessDays();

  // Friday, September 11, 2026: today (a business day) plus every weekday
  // through month end (14-18, 21-25, 28-30 = 13) = 14.
  assert.equal(remainingBusinessDays(new Date(2026, 8, 11)), 14);

  // Wednesday, September 30, 2026: the last day of the month, and it is
  // itself the only business day left.
  assert.equal(remainingBusinessDays(new Date(2026, 8, 30)), 1);
});
