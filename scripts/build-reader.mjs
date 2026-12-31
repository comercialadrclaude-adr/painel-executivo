// Gera public/leitor.worker.js: a leitura das planilhas em segundo plano (worker/leitor.ts). Ele usa a parseSelectedFile do
// próprio app/dashboard-client.tsx, sem cópia das regras; as telas (React, gráficos, componentes) ficam de fora, porque a
// leitura não as usa e elas não rodam fora da página. Roda sozinho antes de todo build (npm run build e build:pages).
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../", import.meta.url));

export async function buildReader(outfile = `${root}public/leitor.worker.js`) {
  await build({
    absWorkingDir: root,
    entryPoints: ["worker/leitor.ts"],
    outfile,
    bundle: true,
    minify: true,
    format: "iife",
    target: "chrome109",
    jsx: "automatic",
    legalComments: "none",
    logLevel: "error",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "sem-telas",
        setup({ onResolve, onLoad }) {
          onResolve({ filter: /^[^./]/ }, ({ path, kind }) => {
            if (kind === "entry-point") return undefined;
            return path.startsWith("@/lib/") ? { path: `${root}${path.slice(2)}.ts` } : { path, namespace: "tela" };
          });
          // O import de uma tela vira um objeto vazio que aceita qualquer uso (memo(), createContext()…) e não faz nada.
          onLoad({ filter: /.*/, namespace: "tela" }, () => ({
            contents: "const tela = new Proxy(function () {}, { get: () => tela, apply: () => tela, getPrototypeOf: () => tela }); module.exports = tela;",
          }));
        },
      },
    ],
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await buildReader();
