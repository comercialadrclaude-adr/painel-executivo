import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// 05/10/2026: o card "Venda Faturável" mostrava Social 37 e as Implantações da VCG
// só 26, e a conta "não fechava". Os dois medem universos diferentes (o card conta
// as faturáveis estejam elas implantadas no período ou não; as Implantações só as
// implantações do período), então nenhum número muda: o card passa a abrir o Social
// em partes que somam o número dele. Opção 1 do usuário (não pôr o resto no Backlog:
// Social não é Backlog, é cliente isento).

const libSource = await readFile(
  new URL("../lib/faturable-social-split.ts", import.meta.url),
  "utf8",
);
const dashboard = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

function run(code) {
  const context = vm.createContext({ exports: {} });
  vm.runInContext(
    ts.transpileModule(code, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    context,
  );
  return context.exports;
}
const { socialPlace, splitSocialFaturables, SOCIAL_PLACE_LABEL } = run(libSource);
const plain = (value) => JSON.parse(JSON.stringify(value));

// Mapa "matrícula implantada no período" → "a Implantação a conta como Social".
const implantadas = new Map([
  ["103000001", true], // implantada e Social lá
  ["103000002", true],
  ["103000003", false], // implantada, mas não é Social lá (backlog, faturada…)
]);

test("a Social faturável is placed by where its matrícula is in the period's implantations", () => {
  assert.equal(socialPlace("103000001", implantadas), "implantedAndSocial");
  assert.equal(socialPlace("103000003", implantadas), "implantedNotSocial");
  // Não implantada no período (ou implantada em outro mês): fica fora.
  assert.equal(socialPlace("103999999", implantadas), "outside");
  assert.equal(socialPlace("", implantadas), "outside");
});

test("the three parts always add up to the Social of the card", () => {
  const split = splitSocialFaturables(
    ["103000001", "103000002", "103000003", "103999998", "103999999"],
    implantadas,
  );
  assert.deepEqual(plain(split), {
    implantedAndSocial: 2,
    implantedNotSocial: 1,
    outside: 2,
    total: 5,
  });
  assert.equal(
    split.implantedAndSocial + split.implantedNotSocial + split.outside,
    split.total,
  );
});

test("the 37 Social of the card split without moving any of them to the Backlog", () => {
  // O caso do usuário: 37 Social no card, 26 Social nas Implantações da VCG (de
  // qualquer origem). Aqui, 20 das 37 estão entre as Social das Implantações, 2 estão
  // implantadas mas não são Social lá e 15 estão fora das implantações do período.
  const mapa = new Map();
  const conexoes = [];
  for (let i = 0; i < 20; i += 1) {
    mapa.set(`1050${i}`, true);
    conexoes.push(`1050${i}`);
  }
  for (let i = 0; i < 2; i += 1) {
    mapa.set(`1060${i}`, false);
    conexoes.push(`1060${i}`);
  }
  for (let i = 0; i < 15; i += 1) conexoes.push(`1070${i}`);
  // Mais 6 Social das Implantações que não são faturáveis: não entram na divisão.
  for (let i = 0; i < 6; i += 1) mapa.set(`1080${i}`, true);

  const split = splitSocialFaturables(conexoes, mapa);
  assert.equal(split.total, 37);
  assert.equal(split.implantedAndSocial, 20);
  assert.equal(split.implantedNotSocial, 2);
  assert.equal(split.outside, 15);
});

test("the labels name each part for the Excel", () => {
  assert.deepEqual(Object.keys(SOCIAL_PLACE_LABEL).sort(), [
    "implantedAndSocial",
    "implantedNotSocial",
    "outside",
  ]);
  assert.match(SOCIAL_PLACE_LABEL.implantedNotSocial, /não Social nas Implantações/);
});

test("both Venda Faturável cards show the split, from the same records as their Social", () => {
  // Os dois cards (Vendas e Cadastro VCG) mostram a nota.
  assert.equal((dashboard.match(/<SocialSplitNote/g) ?? []).length, 2);
  assert.match(
    dashboard,
    /<SocialSplitNote\s+split=\{model\.vcgSalesSocialSplit\}\s+periodLabel=\{periodLabel\}/,
  );
  assert.match(
    dashboard,
    /<SocialSplitNote\s+split=\{model\.vcgFaturableSocialSplit\}\s+periodLabel=\{periodLabel\}/,
  );
  assert.match(dashboard, /data-social-split/);
  // A divisão sai das MESMAS faturáveis Social do card, não de outra conta.
  assert.match(
    dashboard,
    /vcgSalesItems\s*\.filter\(\(item\) => faturableBox\(item\.status\) === "social"\)/,
  );
  assert.match(
    dashboard,
    /vcgFaturableRecords\s*\.filter\(\(record\) => record\.box === "social"\)/,
  );
});

test("no number of the cards changed: Social stays the Social of the faturável rule", () => {
  assert.match(
    dashboard,
    /const vcgFaturableSocial = vcgFaturableRecords\.filter\(\s*\(record\) => record\.status === "Social",\s*\)\.length;/,
  );
  assert.match(dashboard, /const vcgSalesSocial = vcgSalesStatus\.Social;/);
  // O resto da Social NÃO vai para o Backlog.
  assert.match(
    dashboard,
    /const vcgFaturableBacklog =\s*vcgFaturableConfirmed \+ vcgFaturableProvisional \+ vcgFaturableNoLookup;/,
  );
  assert.match(
    dashboard,
    /const vcgSalesBacklog =\s*vcgSalesStatus\["Faturável"\] \+\s*vcgSalesStatus\["Provisória"\] \+\s*vcgSalesStatus\["Sem base de consulta"\];/,
  );
});

test("the Implantações Social predicate is one function, used by the situation count and the split", () => {
  assert.match(dashboard, /function isSocialImplantation\(/);
  assert.match(dashboard, /social: count\(isSocialImplantation\)/);
  assert.match(dashboard, /\|\| isSocialImplantation\(record\)|isSocialImplantation\(record\),/);
});

test("the Conferências tab checks that the split adds up to the Social of each card", () => {
  assert.match(
    dashboard,
    /indicator: "Venda Faturável: divisão do Social",\s*displayed: vcgSalesSocial,/,
  );
  assert.match(
    dashboard,
    /indicator: "Venda Faturável \(Cadastro VCG\): divisão do Social",\s*displayed: vcgFaturableSocial,/,
  );
});

test("the faturáveis Excel carries the split in the summary and a column per matrícula", () => {
  assert.match(
    dashboard,
    /Indicador: `Social — \$\{SOCIAL_PLACE_LABEL\.implantedAndSocial\}`,\s*Valor: model\.vcgFaturableSocialSplit\.implantedAndSocial/,
  );
  assert.match(
    dashboard,
    /Indicador: `Social — \$\{SOCIAL_PLACE_LABEL\.outside\}`,\s*Valor: model\.vcgFaturableSocialSplit\.outside/,
  );
  assert.match(dashboard, /"Social: onde está": record\.socialPlace/);
  assert.match(
    dashboard,
    /socialPlace:\s*record\.box === "social"\s*\? socialPlace\(record\.connection, socialInImplantationByConnection\)\s*: null/,
  );
});
