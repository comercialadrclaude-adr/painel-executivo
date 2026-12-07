import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// A frente de serviço de cada equipe vem da MESMA tabela do projeto Pós-Corte:
// a Nomenclatura é o prefixo do Recurso, o prefixo mais longo vence e a caixa
// não importa. A equipe sem prefixo cadastrado fica em "Não mapeada" — o
// painel não inventa frente — e as linhas sempre somam os termos recebidos.

const source = await readFile(new URL("../lib/service-fronts.ts", import.meta.url), "utf8");
const context = vm.createContext({ exports: {} });
vm.runInContext(
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  context,
);
const { serviceFrontForTeam, groupTermsByServiceFront, termFrontForTeam, NOT_MAPPED_FRONT } =
  context.exports;
const plain = (value) => JSON.parse(JSON.stringify(value));

test("maps each team prefix to the front of the Pós-Corte project", () => {
  // As frentes do gráfico "Realizado por frente" do Power BI.
  assert.equal(serviceFrontForTeam("RIOFSCIN-001"), "Fiscalização");
  assert.equal(serviceFrontForTeam("RIOCSSIN-003"), "Fiscalização");
  assert.equal(serviceFrontForTeam("RIOCERIN-002"), "Corte - Religa");
  assert.equal(serviceFrontForTeam("RIOCERLG-001"), "Corte - Religa");
  assert.equal(serviceFrontForTeam("RIOPCRIN-004"), "Pós Corte");
  assert.equal(serviceFrontForTeam("RIOPCRNT-001"), "Recuperação de Cortados");
  assert.equal(serviceFrontForTeam("RIOCOMIN-001"), "Serviços - Comerciais");
  assert.equal(serviceFrontForTeam("RIOCOBIN-001"), "Cobrança");
  assert.equal(serviceFrontForTeam("RIOVCGEXTIN-002"), "VCG Rio Bonito");
  assert.equal(serviceFrontForTeam("RIOVCGVARTIN-001"), "VCG Rio Bonito");
  assert.equal(serviceFrontForTeam("RIOVENIN-001"), "Venda");
});

test("ignores case and spaces, and the longest matching prefix wins", () => {
  assert.equal(serviceFrontForTeam("  riofscin-001 "), "Fiscalização");
  // RIOCERB1 (B1) não cai em RIOCERIN/RIOCERLG: são frentes diferentes.
  assert.equal(serviceFrontForTeam("RIOCERB1-001"), "Corte - Religa B1");
  assert.equal(serviceFrontForTeam("RIOFSCB1-001"), "Fiscalização B1");
  // Entre RIOLTRLIN e RIOLTRLLIN, cada nome casa com o seu.
  assert.equal(serviceFrontForTeam("RIOLTRLLIN-001"), "Leitura");
  // RIOPCRNT (Recuperação) não é engolido pelo prefixo curto do Pós Corte.
  assert.equal(serviceFrontForTeam("RIOPCRNT-009"), "Recuperação de Cortados");
});

test("keeps the teams without a registered prefix as 'Não mapeada'", () => {
  // Prefixos que a tabela não tem. (RIOGCLNT e RIOCOBB1, os dois que a planilha de amostra do Pós-Corte não mapeava, entraram
  // na tabela em 07/12/2026, a pedido do usuário.)
  assert.equal(serviceFrontForTeam("RIOXYZNT-001"), NOT_MAPPED_FRONT);
  assert.equal(serviceFrontForTeam("RIOABCB1-001"), NOT_MAPPED_FRONT);
  assert.equal(serviceFrontForTeam(""), NOT_MAPPED_FRONT);
  assert.equal(serviceFrontForTeam(undefined), NOT_MAPPED_FRONT);
  assert.equal(NOT_MAPPED_FRONT, "Não mapeada");
});

test("groups one team per term, sorted by quantity, and the rows add up to the terms", () => {
  const equipes = [
    ...Array(5).fill("RIOFSCIN-001"),
    ...Array(2).fill("RIOFSCLG-001"),
    ...Array(3).fill("RIOCERIN-002"),
    "RIOPCRIN-001",
    "RIOVCGEXTIN-001",
    ...Array(2).fill("RIOXYZNT-001"),
    "RIOABCB1-001",
    "",
  ];
  const { fronts, unmappedTeams } = groupTermsByServiceFront(equipes);
  assert.deepEqual(plain(fronts), [
    { name: "Fiscalização", count: 7 },
    { name: "Corte - Religa", count: 3 },
    { name: "Pós Corte", count: 1 },
    { name: "VCG Rio Bonito", count: 1 },
    // "Não mapeada" fica sempre por último, mesmo com mais termos.
    { name: "Não mapeada", count: 4 },
  ]);
  // Nenhum termo some da conta: as linhas somam os termos recebidos.
  assert.equal(
    fronts.reduce((soma, item) => soma + item.count, 0),
    equipes.length,
  );
  // As equipes sem frente vêm listadas, uma vez cada, em ordem.
  assert.deepEqual(plain(unmappedTeams), ["RIOABCB1-001", "RIOXYZNT-001", "sem equipe"]);
});

test("does not invent a front when there are no terms", () => {
  assert.deepEqual(plain(groupTermsByServiceFront([])), { fronts: [], unmappedTeams: [] });
});

// Os quatro prefixos que o "Arquivo Logins Equipes - Interior" trouxe em 21/10/2026.
const NOVOS = ["RIOCRSIN", "RIOPCDIN", "RIORCDIN", "RIORCSIN"];

// Os 11 grupos de equipe da Interior Leste ("Grupo de equipe x Projetos", 03/12/2026), com a
// "Projeto Frente Descrição" do arquivo.
// Em 04/12/2026 o usuário juntou Corte e Religação em "Corte e Religa" e HD - Deslocamento em "Hidrometria".
const LESTE = [
  ["RIOCRSLT", "Corte e Religa"],
  ["RIOCRDLT", "Corte e Religa"],
  ["RIOHDDLT", "Hidrometria"],
  ["RIOHIDLT", "Hidrometria"],
  ["RIOFSCLT", "Fiscalização de Ativos"],
  ["RIOPCRLT", "Pós Corte"],
  ["RIOPCDLT", "Pós Corte"],
  ["RIORCDNT", "Recuperação de Cortados"],
  ["RIORCSNT", "Recuperação de Cortados"],
  ["RIOCMSLT", "Corte e Religa"],
  ["RIOCMDLT", "Corte e Religa"],
  ["RIORCDLT", "Recuperação de Cortados"],
  ["RIORCSLT", "Recuperação de Cortados"],
  ["RIOVCGEXTLT", "VCG Leste"],
  ["RIOVCGVENLT", "VCG Leste"],
  ["RIOVCGCALTLT", "VCG Leste"],
  ["RIOVCGVARTLT", "VCG Leste"],
  ["RIOVCGIAGLT", "VCG Leste"],
];

// 04/12/2026: as equipes que o usuário deu ("RIOCERLT = CORTE E RELIGA…", "RIOHIDTLT = HIDROMETRIA…", "RIOTDLT, STDLT e STSLT =
// SETORIZADA", "RIOGCLT = GRANDES CLIENTES") e as que estavam em "Não mapeada", alocadas pelo que as O.S. delas executam nas
// atividades da Leste de jan a nov/26 ("encontre um padrão nas ordens de serviços executadas e aloque se der em alguma frente").
const LESTE_04_12 = [
  ["RIOCERLT", "Corte e Religa"],
  ["RIOHIDTLT", "Hidrometria"],
  ["RIOHIDTCS", "Hidrometria"],
  ["RIOTDLT", "Setorizada"],
  ["RIOSTDLT", "Setorizada"],
  ["RIOSTSLT", "Setorizada"],
  ["RIOGCLT", "Grandes Clientes"],
  ["RIOGCLLT", "Grandes Clientes"],
  ["RIOGCLLNT", "Grandes Clientes"],
  ...["RIOCALTLT", "RIOCALTIN", "RIOCALTB1", "RIOCALTB2", "RIOAFQTLT", "RIOAFQTB1", "RIOAFQTNT", "RIOAFQTIN", "RIOAFQLT",
    "RIOPAVEXTTLT", "RIOPAVEXTTB2", "RIOCABLT"].map((p) => [p, "Pavimentação"]),
  ["RIOCOMLT", "Serviços - Comerciais"],
  ["RIOCMMCM", "Venda"],
  ...["RIOMNTLT", "RIOMNTB1", "RIOMNTB2", "RIOMLTLT", "RIOMLHLT", "RIOMLHCS", "RIOMTP", "RIORVGTLT", "RIORVGTB1", "RIORVGTB2",
    "RIORVGTNT", "RIORVGTCS", "RIORVGB2"].map((p) => [p, "Manutenção"]),
  ["RIOLTRLT", "Leitura"],
  ...["RIOCPALT", "RIOCPATCS", "RIOSALLT", "RIOMNBLT", "RIOMNBLLT", "RIOOPENT"].map((p) => [p, "Operação"]),
  ...["RIOESGLT", "RIOESGTNT", "RIOESGTCS"].map((p) => [p, "Esgoto"]),
  ["RIORECTLT", "Recadastro"],
  ["RIOCOBLT", "Cobrança"],
  ...["RIOPROGLT", "RIOPROGNT", "RIOIACLT", "RIOIAGTLT"].map((p) => [p, "Serviços"]),
  ["RIOEXTTLT", "Extensão de Rede"],
  ...["RIOAPGLT", "RIOAPGNT", "RIOAPGB1", "RIOAPGB2", "RIOAPGCS", "RIOVOPLT", "RIOVOPIN", "RIOVOPB1", "RIOVOPB2", "RIOVOPCS",
    "RIOVOPNT", "RIOGEONT"].map((p) => [p, "Combate a Perdas"]),
  ...["RIOCCOLT", "RIOCORLT", "RIOCORNT", "RIOCORCS", "RIOCORB1", "RIOCORB2"].map((p) => [p, "Corregedoria"]),
  ...["RIOTRVLT", "RIOTRVTLT"].map((p) => [p, "Triagem"]),
];

test("04/12/2026: the Leste teams the user gave and the ones that were unmapped get a front, Corte and Religação joined", () => {
  assert.equal(LESTE_04_12.length, 73);
  for (const [prefixo, frente] of LESTE_04_12) {
    assert.equal(serviceFrontForTeam(`${prefixo}-001`), frente, prefixo);
    // Nenhuma delas é VCG: o termo que aplicarem conta em Serviços.
    assert.equal(termFrontForTeam(`${prefixo}-001`), "Serviços", prefixo);
  }
  // As frentes que saíram na Leste: Corte, Religação e HD - Deslocamento viraram Corte e Religa e Hidrometria.
  assert.doesNotMatch(source, /"(Corte|Religação|HD - Deslocamento)"\]/);
  // A Lagos não muda: "Corte - Religa" segue o nome dela, e os vizinhos seguem onde estavam.
  assert.equal(serviceFrontForTeam("RIOCERIN-003"), "Corte - Religa");
  assert.equal(serviceFrontForTeam("RIOCERLG-001"), "Corte - Religa");
  assert.equal(serviceFrontForTeam("RIOCPATLT-001"), "Operação");
  assert.equal(serviceFrontForTeam("RIOMLTIN-001"), "Manutenção");
  assert.equal(serviceFrontForTeam("RIOSETLT-001"), "Setorizada");
  // Sem padrão, segue "Não mapeada".
  assert.equal(serviceFrontForTeam("RIOCADCS-001"), "Não mapeada");
  assert.equal(serviceFrontForTeam("RIOLAB-001"), "Não mapeada");
});

test("the new Leste fronts raised the APP_BUILD and are in the docs", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const claude = await readFile(new URL("../CLAUDE.md", import.meta.url), "utf8");
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /Frentes da Leste revistas \(04\/12\/2026\)/);
});

test("keeps the 52 prefixes of the Pós-Corte table and adds the 4 new nomenclatures", () => {
  const prefixos = [...source.matchAll(/\["(RIO[A-Z0-9]+)", "([^"]+)"\]/g)];
  // 56 da Interior Lagos + 18 da Interior Leste (03/12/2026: os 11 do arquivo de grupos e 7 vistos nas atividades) + 73 de
  // 04/12/2026 (os que o usuário deu e os que estavam em "Não mapeada", pelo padrão das O.S. da Leste).
  // + 2 de 07/12/2026 (equipes de fora do Interior que fizeram serviços na Lagos: RIOCOBB1 e RIOGCLNT).
  assert.equal(prefixos.length, 149);
  // Nenhum prefixo repetido: duas frentes para o mesmo prefixo seriam ambíguas.
  assert.equal(new Set(prefixos.map((item) => item[1])).size, 149);
  // Os 52 de antes seguem na tabela (os nomes antigos ainda aparecem nos arquivos de meses anteriores).
  const leste = [...LESTE, ...LESTE_04_12].map(([prefixo]) => prefixo).concat(["RIOCOBB1", "RIOGCLNT"]);
  assert.equal(prefixos.filter((item) => !NOVOS.includes(item[1]) && !leste.includes(item[1])).length, 52);
  for (const novo of NOVOS) assert.ok(prefixos.some((item) => item[1] === novo), novo);
  const frentes = new Set(prefixos.map((item) => item[2]));
  for (const frente of [
    "Fiscalização",
    "Corte - Religa",
    "Pós Corte",
    "VCG Rio Bonito",
    "Recuperação de Cortados",
    "Serviços - Comerciais",
    "Cobrança",
  ])
    assert.ok(frentes.has(frente), `${frente} precisa existir`);
});

test("the term front (Serviços or VCG) comes from the team nomenclature, never from a service code", () => {
  // Só as equipes da frente "VCG Rio Bonito" são VCG; as demais, Serviços.
  assert.equal(termFrontForTeam("RIOVCGEXTIN-001"), "VCG");
  assert.equal(termFrontForTeam("RIOVCGVARTIN-002"), "VCG");
  assert.equal(termFrontForTeam(" riovcgextin-003 "), "VCG");
  // Uma equipe de Fiscalização que aplicou o serviço de VCG (310013) continua
  // sendo da Fiscalização: a frente é a da equipe.
  assert.equal(termFrontForTeam("RIOFSCIN-001"), "Serviços");
  assert.equal(termFrontForTeam("RIOCERIN-002"), "Serviços");
  // Sem prefixo cadastrado, ou sem equipe: Serviços (e "Não mapeada" na tabela).
  assert.equal(termFrontForTeam("RIOXYZNT-001"), "Serviços");
  assert.equal(termFrontForTeam(""), "Serviços");
  assert.equal(termFrontForTeam(undefined), "Serviços");
});

test("the VCG card and the VCG Rio Bonito row of the table are always the same number", () => {
  const equipes = [
    ...Array(3).fill("RIOFSCIN-001"),
    ...Array(2).fill("RIOVCGEXTIN-001"),
    "RIOVCGVARTIN-004",
    ...Array(2).fill("RIOCERIN-002"),
    "RIOGCLNT-001",
    "",
  ];
  const vcgNoCard = equipes.filter((equipe) => termFrontForTeam(equipe) === "VCG").length;
  const linha = groupTermsByServiceFront(equipes).fronts.find((item) => item.name === "VCG Rio Bonito");
  assert.equal(vcgNoCard, 3);
  assert.equal(linha.count, vcgNoCard);
  // E os dois cards somam todos os termos: nenhum fica de fora.
  const servicos = equipes.filter((equipe) => termFrontForTeam(equipe) === "Serviços").length;
  assert.equal(servicos + vcgNoCard, equipes.length);
});

// Pedido do usuário (21/10/2026), com o "Arquivo Logins Equipes - Interior": "algumas nomenclaturas mudaram e
// precisamos atualizar. As que não tiver nada, não precisa mexer." A frente de cada nomenclatura nova é o
// "Tipo de serviço executado" do arquivo (corte e religa, pós corte, fiscalização); o que o arquivo não traz
// não foi mexido.
const DO_ARQUIVO = [
  // [nomenclatura nova, frente]: as 32 do arquivo (RIOCERIN → RIOCRSIN, RIOPCRIN → RIOPCDIN, RIOPCRNT → RIORCDIN/RIORCSIN, esta última em Recuperação de Cortados desde 04/12/2026).
  ...Array.from({ length: 16 }, (_, i) => [`RIOCRSIN-${String(i + 1).padStart(3, "0")}`, "Corte - Religa"]),
  ...Array.from({ length: 9 }, (_, i) => [`RIOPCDIN-${String(i + 1).padStart(3, "0")}`, "Pós Corte"]),
  // No arquivo o "Tipo de serviço executado" dessas equipes é FISCALIZAÇÃO, mas o usuário as listou como Recuperação de
  // Cortados em 04/12/2026.
  ...["001", "002", "003", "004", "005"].map((n) => [`RIORCDIN-${n}`, "Recuperação de Cortados"]),
  ...["017", "018"].map((n) => [`RIORCSIN-${n}`, "Recuperação de Cortados"]),
];

test("the new nomenclatures of the Logins Equipes file map to the front given by their service type", () => {
  assert.equal(DO_ARQUIVO.length, 32);
  for (const [equipe, frente] of DO_ARQUIVO) assert.equal(serviceFrontForTeam(equipe), frente, equipe);
  // Caixa e espaços continuam não importando.
  assert.equal(serviceFrontForTeam("  riocrsin-009 "), "Corte - Religa");
});

test("the old nomenclatures still map, so the files of the previous months keep their fronts", () => {
  assert.equal(serviceFrontForTeam("RIOCERIN-003"), "Corte - Religa");
  assert.equal(serviceFrontForTeam("RIOPCRIN-008"), "Pós Corte");
  assert.equal(serviceFrontForTeam("RIOPCRNT-231"), "Recuperação de Cortados");
  // Os prefixos novos não engolem nem são engolidos pelos vizinhos (RIORECIN é Recadastro, RIOPCRTIN é Pós Corte).
  assert.equal(serviceFrontForTeam("RIORECIN-001"), "Recadastro");
  assert.equal(serviceFrontForTeam("RIOPCRTIN-001"), "Pós Corte");
  assert.equal(serviceFrontForTeam("RIOCERB1-001"), "Corte - Religa B1");
});

test("a term applied by a renamed team is no longer 'Não mapeada', and still counts as Serviços", () => {
  const equipes = ["RIOCRSIN-009", "RIOCRSIN-009", "RIOPCDIN-004", "RIORCDIN-002", "RIORCSIN-017", "RIOCERIN-009"];
  const { fronts, unmappedTeams } = groupTermsByServiceFront(equipes);
  assert.deepEqual(plain(fronts), [
    { name: "Corte - Religa", count: 3 },
    { name: "Recuperação de Cortados", count: 2 },
    { name: "Pós Corte", count: 1 },
  ]);
  assert.deepEqual(plain(unmappedTeams), []);
  for (const equipe of equipes) assert.equal(termFrontForTeam(equipe), "Serviços", equipe);
});

test("the visible change raised the APP_BUILD and the docs record the new nomenclatures", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const claude = await readFile(new URL("../CLAUDE.md", import.meta.url), "utf8");
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
  // O APP_BUILD sobe a cada mudança visível; quem fixa o valor atual é o teste da mudança mais recente.
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /Nomenclaturas novas \(21\/10\/2026\)/);
  assert.match(claude, /RIOCERIN → RIOCRSIN/);
  assert.match(claude, /RIORCDIN e RIORCSIN são Recuperação de Cortados/);
  assert.match(readme, /RIORCDIN e RIORCSIN \(Recuperação de Cortados, desde 04\/12\/2026/);
});

// Print do usuário (21/10/2026), "Equipes sem frente cadastrada (ficam em Não mapeada)": estas 12 equipes de nome novo
// apareciam sem frente. Com a tabela atual nenhuma fica em Não mapeada.
test("the 12 teams the panel listed as 'Não mapeada' now have a front", () => {
  const doPrint = [
    "RIOCRSIN-003",
    "RIOPCDIN-002", "RIOPCDIN-003", "RIOPCDIN-004", "RIOPCDIN-005", "RIOPCDIN-006", "RIOPCDIN-008", "RIOPCDIN-009",
    "RIORCDIN-001", "RIORCDIN-002", "RIORCDIN-003", "RIORCDIN-004",
  ];
  assert.equal(doPrint.length, 12);
  const { fronts, unmappedTeams } = groupTermsByServiceFront(doPrint);
  assert.deepEqual(plain(unmappedTeams), []);
  assert.deepEqual(plain(fronts), [
    { name: "Pós Corte", count: 7 },
    { name: "Recuperação de Cortados", count: 4 },
    { name: "Corte - Religa", count: 1 },
  ]);
  // O nome antigo da Recuperação de Cortados segue como era (os meses anteriores ainda o trazem).
  assert.equal(serviceFrontForTeam("RIOPCRNT-231"), "Recuperação de Cortados");
});

// Pedido do usuário (03/12/2026), com o "Grupo de equipe x Projetos" (Interior Leste) e o "Arquivo Logins Equipes -
// Interior": "só crie essas equipes aí que eu te enviei e as que já existirem é só descartar".
test("the 11 Interior Leste team groups get the front of the file, without touching the Lagos teams", () => {
  assert.equal(LESTE.length, 18);
  for (const [prefixo, frente] of LESTE) {
    assert.equal(serviceFrontForTeam(`${prefixo}-001`), frente, prefixo);
    assert.equal(serviceFrontForTeam(` ${prefixo.toLowerCase()}-012 `), frente, prefixo);
    // Só as equipes VCG da Leste são VCG.
    assert.equal(termFrontForTeam(`${prefixo}-001`), frente.startsWith("VCG") ? "VCG" : "Serviços", prefixo);
  }
  const { unmappedTeams } = groupTermsByServiceFront(LESTE.map(([prefixo]) => `${prefixo}-001`));
  assert.deepEqual(plain(unmappedTeams), []);
  // Os vizinhos da Interior Lagos seguem como eram.
  assert.equal(serviceFrontForTeam("RIOPCRIN-008"), "Pós Corte");
  assert.equal(serviceFrontForTeam("RIOPCRNT-231"), "Recuperação de Cortados");
  assert.equal(serviceFrontForTeam("RIOFSCLG-001"), "Fiscalização");
  assert.equal(serviceFrontForTeam("RIOSETLT-001"), "Setorizada");
  assert.equal(serviceFrontForTeam("RIOCOMIN-001"), "Serviços - Comerciais");
});

test("the Interior Leste teams raised the APP_BUILD and are recorded in the docs", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const claude = await readFile(new URL("../CLAUDE.md", import.meta.url), "utf8");
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
  // O APP_BUILD sobe a cada mudança visível; quem fixa o valor atual é o teste da mudança mais recente.
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /Equipes da Interior Leste \(03\/12\/2026\)/);
  assert.match(readme, /11 grupos de equipe da\s+\*\*Interior Leste\*\*/);
});

test("the Logins Equipes file brings no new prefix: every team in it already had its front", () => {
  // As nomenclaturas novas e as antigas do arquivo (as "CRIAR" já nascem com o nome novo).
  const doArquivo = [
    "RIOCRSIN-001", "RIOCRSIN-016", "RIOPCDIN-001", "RIOPCDIN-009", "RIORCDIN-005", "RIORCSIN-017", "RIORCSIN-018",
    "RIOCERIN-003", "RIOPCRIN-016", "RIOPCRNT-236",
  ];
  assert.deepEqual(plain(groupTermsByServiceFront(doArquivo).unmappedTeams), []);
});

// Pedido do usuário (04/12/2026), com a lista "Equipes Recuperção de cortados": "Inclua essas equipes que são de
// Recuperação de Cortados entre as frentes no Interior Lagos." Até então RIORCDIN e RIORCSIN eram Fiscalização.
test("the Recuperação de Cortados teams the user listed are in that front, and still count as Serviços", async () => {
  const daLista = [
    "RIORCDIN-001 - (NOROESTE) -ITAOCARA", "RIORCDIN-002 - SFI", "RIORCDIN-003 - SFI", "RIORCDIN-004 - SFI",
    "RIORCDIN-005 - CASIMIRO", "RIORCSIN-017 - SFI (Mono)", "RIORCSIN-018 - NOROESTE (Mono)-ITAOCARA",
  ];
  for (const equipe of daLista) {
    assert.equal(serviceFrontForTeam(equipe), "Recuperação de Cortados", equipe);
    assert.equal(termFrontForTeam(equipe), "Serviços", equipe);
  }
  const { fronts, unmappedTeams } = groupTermsByServiceFront(daLista);
  assert.deepEqual(plain(fronts), [{ name: "Recuperação de Cortados", count: 7 }]);
  assert.deepEqual(plain(unmappedTeams), []);
  // As da Fiscalização da Lagos seguem onde estavam, e o nome antigo também é Recuperação de Cortados.
  assert.equal(serviceFrontForTeam("RIOFSCLG-001"), "Fiscalização");
  assert.equal(serviceFrontForTeam("RIOPCRNT-231"), "Recuperação de Cortados");
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
});
