import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// As etapas do Backlog no card Base Faturável (aba Cadastro - VCG) ficam numa caixinha à parte
// (pedido do usuário, 28/10/2026, com o print de "Backlog 37" e as três etapas: "Dá uma diferenciada
// para o olhar não se perder e pensar que é o mesmo"). Só o desenho mudou: as etapas e os números são
// os de antes.

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
const stagesComponent = dashboard.slice(
  dashboard.indexOf("function BacklogStages("),
  dashboard.indexOf("function FaturableBacklogReasons("),
);

test("as etapas do Backlog ficam numa caixinha recuada, estreita e sem negrito, separada de Faturadas, Social e Backlog", async () => {
  const container = stagesComponent.match(/className="([^"]+)"\s*data-backlog-stages/)?.[1] ?? "";
  // Recuada, com fundo e a barra na cor do Backlog (#0B3B66), e mais estreita que o card: os números
  // das etapas não caem na coluna de Faturadas, Social e Backlog.
  for (const classe of ["ml-3", "max-w-64", "bg-slate-50", "rounded-md", "border-l-2", "border-[#0B3B66]/40"])
    assert.ok(container.split(/\s+/).includes(classe), `falta a classe ${classe} na caixinha das etapas`);
  // Cada etapa abre com a seta de "dentro de" e o número não é em negrito (o do Backlog é).
  assert.match(stagesComponent, /aria-hidden="true"[^>]*>\s*↳\s*<\/span>/);
  const stageNumber = stagesComponent.match(/<span className="([^"]+)">\s*\{brNumber\(stages\[stage\.key\]\)\}/)?.[1] ?? "";
  assert.doesNotMatch(stageNumber, /font-(semibold|bold)/);
  // As etapas e a ordem são as de sempre.
  assert.match(stagesComponent, /BACKLOG_STAGES\.map\(\(stage\) =>/);
  assert.match(dashboard, /<BacklogStages stages=\{model\.vcgFaturableBacklogStages\} \/>/);
});

test("a mudança visível sobe o APP_BUILD e está registrada no CLAUDE.md", async () => {
  // O APP_BUILD sobe a cada mudança visível; quem fixa o valor atual é o teste da mudança mais recente.
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  const claude = await readFile(new URL("../CLAUDE.md", import.meta.url), "utf8");
  assert.match(claude, /Etapas do Backlog em caixinha à parte \(28\/10\/2026\)/);
});
