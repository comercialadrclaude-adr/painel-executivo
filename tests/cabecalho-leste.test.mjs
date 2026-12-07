import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// Pedido do usuário (04/12/2026), com os prints do cabeçalho e das abas da Leste: "Pode tirar esse botão de baixar
// resumo tanto na lagos quanto na leste e, a informação de atualização está duplicada lá em cima. Corrija também. E,
// quando o cursor do mouse está em cima do botão as palavras não ficam visíveis no painel da leste."

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const dashboard = await read("app/dashboard-client.tsx");
const css = await read("app/globals.css");

test("the header has no Baixar Resumo button and shows the update time once", async () => {
  // O cabeçalho é um só para as duas regiões (RegionDashboard), então tirar dele tira das duas.
  assert.doesNotMatch(dashboard, /Baixar Resumo/);
  assert.match(dashboard, /Copiar Resumo/);
  // Uma linha de atualização só: "Atualizado em …"; a "Última atualização compartilhada em …" saiu.
  assert.equal(dashboard.match(/Atualizado em \{dateTimeLabel\(/g)?.length, 1);
  assert.doesNotMatch(dashboard, /data-last-shared-update/);
  assert.doesNotMatch(dashboard, /atualização compartilhada em/i);
  // O aviso dos colegas continua sendo conferido (recarrega o painel sozinho).
  assert.match(dashboard, /setLastSharedUpdate\(/);
  const page = await read("app/page.tsx");
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
});

test("in Leste the brand hover color does not paint the text of the active tab", () => {
  // A aba ativa tem fundo na cor da marca e texto branco; a regra da Leste que pinta o texto de ciano ao passar o mouse
  // vale só para a aba que não está ativa (desde o padrão de cores da empresa, 07/12/2026, a cor é o ciano #0E7482).
  assert.match(
    css,
    /\[data-region-theme="leste"\] \.hover\\:text-\\\[\\#102840\\\]:hover:not\(\[data-state="active"\]\) \{\s*color: #0e7482;/,
  );
  assert.doesNotMatch(css, /\.hover\\:text-\\\[\\#102840\\\]:hover \{/);
  assert.doesNotMatch(css, /\.hover\\:text-\\\[\\#102840\\\]:hover,/);
  // A aba continua com o texto branco quando ativa.
  assert.match(dashboard, /data-\[state=active\]:text-white/);
});
