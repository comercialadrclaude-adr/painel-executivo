import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// "Quando mudo o mês no filtro demora a mudar a tela. Coloque uma mensagem grande dizendo 'Carregando Dados' e veja se
// diminui esse tempo de carregamento." (pedido do usuário, 03/12/2026)

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");

test("the filter changes at once and the numbers follow in the background, with a big 'Carregando dados'", () => {
  // As contas (model) usam a versão atrasada dos filtros e dos dados; o filtro escolhido muda na hora.
  assert.match(dashboard, /const modelInputs = useMemo\(\(\) => \(\{ prepared, filters \}\), \[prepared, filters\]\);/);
  assert.match(dashboard, /const shownInputs = useDeferredValue\(modelInputs\);/);
  assert.match(dashboard, /const recalculating = shownInputs !== modelInputs;/);
  assert.match(dashboard, /const \{ month, city, front, day, vcgDay \} = shownInputs\.filters;/);
  assert.doesNotMatch(dashboard, /const \{ month, city, front, day, vcgDay \} = filters;/);
  const model = dashboard.slice(dashboard.indexOf("  const model = useMemo(() => {"));
  assert.match(model.slice(0, 2500), /\} = shownInputs\.prepared;/);
  assert.match(model, /\}, \[\s*shownInputs\.prepared,\s*month,\s*city,\s*front,\s*day,\s*vcgDay,/);
  // Os seletores mostram o que foi escolhido, sem esperar as contas.
  for (const key of ["month", "city", "front", "day", "vcgDay"])
    assert.match(dashboard, new RegExp(`value=\\{filters\\.${key}\\}`), key);
  // O aviso grande, fora da impressão, enquanto as contas rodam.
  const aviso = dashboard.slice(dashboard.indexOf("{recalculating ? ("), dashboard.indexOf("<input\n        ref={inputRef}"));
  assert.match(aviso, /data-recalculating/);
  assert.match(aviso, /data-no-print/);
  assert.match(aviso, /role="status"/);
  assert.match(aviso, /Carregando dados/);
  assert.match(aviso, /text-3xl font-extrabold/);
  assert.match(aviso, /animate-spin/);
});

test("the city filter says how many cities the region has", () => {
  assert.doesNotMatch(dashboard, /Todas as 12 cidades/);
  assert.match(dashboard, /Todas as \{INTERIOR_CITY_LABELS\.length\} cidades/);
});
