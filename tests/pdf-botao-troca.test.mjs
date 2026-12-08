import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// Pedido do usuário (08/12/2026): "dê uma olhada que o botão do resumo do PDF não está funcionando". O botão que troca de folha
// no PDF das duas regiões ("Ver LESTE ›" / "‹ Ver INTERIOR") é um link "#regiao-…". A prévia abria o relatório num iframe
// srcdoc, e num documento srcdoc o "#" vale contra o endereço do painel: o clique carregava o painel dentro da prévia e o PDF
// salvo levava um link para o site. Agora a prévia abre por um endereço blob:, em que o "#" é a própria folha.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [printing, claude, page] = await Promise.all([read("lib/print-dashboard.ts"), read("CLAUDE.md"), read("app/page.tsx")]);

test("the PDF preview opens from a blob: URL, not srcdoc, so the in-report jump links stay inside the report", () => {
  assert.doesNotMatch(printing, /\.srcdoc\s*=/);
  assert.match(printing, /const url = URL\.createObjectURL\(new Blob\(\[html\], \{ type: "text\/html;charset=utf-8" \}\)\);/);
  assert.match(printing, /frame\.src = url;/);
  // A prévia ainda lê o documento (botões Imprimir e Voltar) e libera o endereço ao fechar ou ao falhar.
  assert.match(printing, /frame\.contentDocument/);
  assert.equal((printing.match(/URL\.revokeObjectURL\(url\)/g) ?? []).length, 2);
});

test("the build went up and the docs record the fix", () => {
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /o\s+botão\s+do\s+resumo\s+do\s+PDF\s+não\s+está\s+funcionando/);
});
