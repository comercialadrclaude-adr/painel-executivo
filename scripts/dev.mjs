import { spawn } from "node:child_process";

// Accept both the standard Next CLI and the supervised preview's Vite flags.
const args = process.argv.slice(2).flatMap((arg) => {
  if (arg === "--strictPort") return [];
  return [arg === "--host" ? "--hostname" : arg];
});
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", ...args], {
  stdio: "inherit",
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code) => process.exit(code ?? 1));
