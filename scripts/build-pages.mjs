// Publicação pelo GitHub Pages (pedido do usuário, 30/12/2026: "Quero que abre pelo link do repositorio no main root").
// O Pages serve a raiz da `main` do jeito que ela está, sem compilar. Este script compila o painel com o endereço
// /painel-executivo e copia o resultado para a raiz do repositório. Rode `npm run build:pages` e envie os arquivos
// junto com toda mudança do painel: sem isso o link continua mostrando a versão anterior.
import { execSync } from "node:child_process";
import { buildReader } from "./build-reader.mjs";
import { cp, readdir, readFile, rm, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const LIST = new URL("pages-files.json", root);
const basePath = process.env.NEXT_BASE_PATH ?? "/painel-executivo";

await buildReader();
execSync("npx next build", { cwd: root, stdio: "inherit", env: { ...process.env, NEXT_BASE_PATH: basePath } });

// Só apaga o que este script copiou na vez anterior; `vendor` tem também um arquivo do código e fica.
const previous = JSON.parse(await readFile(LIST, "utf8").catch(() => "[]"));
for (const name of previous) if (name !== "vendor") await rm(new URL(name, root), { recursive: true, force: true });

const files = (await readdir(new URL("out/", root))).sort();
for (const name of files) await cp(new URL(`out/${name}`, root), new URL(name, root), { recursive: true });
await writeFile(new URL(".nojekyll", root), "");
await writeFile(LIST, `${JSON.stringify(files, null, 2)}\n`);
console.log(`Raiz do Pages atualizada: ${files.join(", ")}`);
