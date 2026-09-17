import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// "Rio Bonito: 17" e "RIO BONITO: 17" apareciam como duas barras no Ranking
// de vendas por cidade. Não era empate: era o mesmo município contado duas
// vezes. As vendas comerciais liam a cidade por activityCity(), que passa
// pelo rótulo canônico; as faturáveis liam a coluna crua do Forms, que vem em
// caixa alta. O agrupamento é por string, então as duas grafias viravam duas
// linhas, cada uma com parte das vendas — e o ranking mentia nas duas.
//
// O teste roda a função real sobre valores sintéticos em vez de comparar
// texto, porque o que precisa ficar travado é o resultado: uma cidade, uma
// linha, qualquer que seja a grafia da base de origem.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);
const lines = source.split("\n");

function declaration(name) {
  const start = lines.findIndex(
    (line) =>
      line.startsWith(`function ${name}(`) ||
      line.startsWith(`function ${name}<`) ||
      line.startsWith(`const ${name} = `),
  );
  assert.ok(start >= 0, `declaração de ${name} não encontrada`);
  let depth = 0;
  for (let index = start; index < lines.length; index += 1) {
    for (const character of lines[index]) {
      if ("{([".includes(character)) depth += 1;
      if ("})]".includes(character)) depth -= 1;
    }
    // Uma declaração de uma linha só já fecha na própria linha. Exigir
    // `index > start` faria o recorte engolir a declaração seguinte.
    if (depth <= 0) return lines.slice(start, index + 1).join("\n");
  }
  throw new Error(`fim da declaração de ${name} não encontrado`);
}

const extracted = [
  "INTERIOR_CITY_ZONES",
  "INTERIOR_CITY_LABELS",
  "INTERIOR_CITY_KEYS",
  "INTERIOR_CITY_BY_ZONE",
  "norm",
  "zoneKey",
  "isInteriorCity",
  "interiorCityLabel",
  "cityFromRowOrBases",
  "resolveCityFromSingleOperatingCity",
]
  .map(declaration)
  .join("\n");

const context = vm.createContext({ Map, Set, String, Number });
vm.runInContext(
  ts.transpileModule(extracted, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText,
  context,
);
const cidadePorEquipe = (
  explicit,
  connection = "",
  cadastro = [],
  consulta = [],
  team = "",
  porEquipe = new Map(),
) =>
  vm.runInContext("cityFromRowOrBases", context)(
    explicit,
    connection,
    new Map(cadastro),
    new Map(consulta),
    team,
    porEquipe,
  );
const cidade = (explicit, connection = "", cadastro = [], consulta = []) =>
  cidadePorEquipe(explicit, connection, cadastro, consulta);

test("resolves every spelling of a city to one label", () => {
  assert.equal(cidade("Rio Bonito"), "Rio Bonito");
  assert.equal(cidade("RIO BONITO"), "Rio Bonito");
  assert.equal(cidade("rio bonito"), "Rio Bonito");
  // Acento presente numa base e ausente na outra é o mesmo caso.
  assert.equal(cidade("APERIBE"), "Aperibé");
  assert.equal(cidade("Aperibé"), "Aperibé");
  assert.equal(cidade("S. SEBASTIÃO DO ALTO"), "S. Sebastião do Alto");
  // A zona também identifica a cidade, e resolve para o mesmo rótulo.
  assert.equal(cidade("14"), "Rio Bonito");
});

test("asks the other bases before giving up on the city", () => {
  // Sem cidade na linha, o Cadastro sabe onde a matrícula fica.
  assert.equal(
    cidade("", "100000001", [["100000001", "Casimiro de Abreu"]]),
    "Casimiro de Abreu",
  );
  // E, nas cidades que ela cobre, o Consulta Cliente também — inclusive
  // quando escreve a localidade em caixa alta.
  assert.equal(
    cidade("", "100000002", [], [["100000002", { city: "CASIMIRO DE ABREU" }]]),
    "Casimiro de Abreu",
  );
  // O Cadastro tem precedência: é a base de endereço, o Consulta é reforço.
  assert.equal(
    cidade(
      "",
      "100000003",
      [["100000003", "Cordeiro"]],
      [["100000003", { city: "MIRACEMA" }]],
    ),
    "Cordeiro",
  );
  // "Cidade não informada" é o último recurso, e continua existindo: quando
  // nenhuma base sabe, inventar um município seria pior que admitir.
  assert.equal(cidade("", "100000004"), "Cidade não informada");
  assert.equal(cidade(""), "Cidade não informada");
});

test("keeps an unknown city as one line instead of two", () => {
  // Um município fora da lista do interior volta com a grafia da base, então
  // o ranking agrupa pela forma normalizada para não reabrir o mesmo furo.
  const ranking = source.slice(
    source.indexOf("const rankedSales = ("),
    source.indexOf("const salesByTeam ="),
  );
  assert.ok(ranking.length > 0);
  assert.match(ranking, /field === "city" \? norm\(label\) : label/);
});

test("never reads a raw column straight into a city field", () => {
  // O furo original era exatamente isto: `city: text(item.row, "CIDADE", ...)`
  // nas vendas faturáveis, sem passar pelo rótulo canônico. Qualquer coluna
  // lida direto para `city` traz a barra duplicada de volta, então o teste
  // olha a expressão inteira de cada atribuição, não só a primeira linha.
  const atribuicoes = [];
  for (
    let i = source.indexOf("\n        city:");
    i > 0;
    i = source.indexOf("city:", i + 1)
  ) {
    i = source.indexOf("city:", i);
    if (i < 0) break;
    atribuicoes.push(source.slice(i, i + 260));
  }
  const lidas = atribuicoes.filter(
    (trecho) => /^city:\s*(\n|[^\n]*[(|])/.test(trecho),
  );
  assert.ok(lidas.length >= 5, `poucas atribuições de city: ${lidas.length}`);

  for (const trecho of lidas) {
    const expressao = trecho.split(/\n *[a-zA-Z_]+:/)[0];
    const leColunaCrua = /\b(text|val)\(/.test(expressao);
    if (!leColunaCrua) continue;
    assert.ok(
      // A única leitura crua permitida é a do Consulta Cliente, que é
      // fallback e passa por interiorCityLabel() dentro de
      // cityFromRowOrBases antes de virar rótulo na tela.
      /text\(row, "Localidade"\)/.test(expressao),
      `coluna lida direto para city sem rótulo canônico:\n${expressao}`,
    );
  }
});

test("the faturável sales no longer read the Forms column raw", () => {
  // Trava específica do caso que o usuário viu: "Rio Bonito" e "RIO BONITO"
  // como duas barras de 17.
  const faturaveis = source.slice(
    source.indexOf("const faturableSalesRecords"),
    source.indexOf("const otherSalesRecords"),
  );
  assert.ok(faturaveis.length > 0);
  assert.match(faturaveis, /cityFromRowOrBases\(/);
  assert.match(faturaveis, /interiorCityFromRow\(/);
  assert.doesNotMatch(faturaveis, /city:\s*\n?\s*text\(/);
});

const resolve = (records) =>
  vm.runInContext("resolveCityFromSingleOperatingCity", context)(records);

test("asks the collaborator's team where the sale happened", () => {
  // Os arquivos do interior trazem venda, colaborador e cidade na mesma
  // linha. A equipe que só aparece numa cidade identifica a cidade da linha
  // que não a traz — é ler a mesma base de outro ângulo, não adivinhar.
  const porEquipe = new Map([["RIOVCGVENIN 001", "Rio Bonito"]]);
  assert.equal(
    cidadePorEquipe("", "999", [], [], "RIOVCGVENIN 001", porEquipe),
    "Rio Bonito",
  );
  // A cidade da própria linha continua mandando: a equipe é o último degrau.
  assert.equal(
    cidadePorEquipe("Cordeiro", "999", [], [], "RIOVCGVENIN 001", porEquipe),
    "Cordeiro",
  );
  // Equipe desconhecida não vira chute.
  assert.equal(
    cidadePorEquipe("", "999", [], [], "EQUIPE NOVA", porEquipe),
    "Cidade não informada",
  );
});

test("only trusts a team that works in a single city", () => {
  // O mapa é montado no model a partir das Atividades e descarta a equipe
  // que roda em duas cidades. Escolher uma delas seria pior que admitir.
  const model = source.slice(
    source.indexOf("const cityByTeam = (() => {"),
    source.indexOf("const commercialSalesRecords"),
  );
  assert.ok(model.length > 0, "o mapa equipe → cidade sumiu");
  assert.match(model, /if \(cities\.size === 1\) resolved\.set\(team, \[\.\.\.cities\]\[0\]\)/);
});

test("attributes a faturável without city to the single city VCG works in", () => {
  // Hoje o VCG atua só em Rio Bonito, então a faturável que não traz cidade
  // é de lá.
  const entrada = [
    { city: "Rio Bonito" },
    { city: "Rio Bonito" },
    { city: "Cidade não informada" },
    { city: "Cidade não informada" },
  ];
  const saida = resolve(entrada);
  assert.equal(saida.city, "Rio Bonito");
  assert.equal(saida.deduced, 2);
  assert.deepEqual(
    saida.records.map((record) => record.city),
    ["Rio Bonito", "Rio Bonito", "Rio Bonito", "Rio Bonito"],
  );
});

test("stops deducing on its own when a second city appears", () => {
  // Esta é a parte que importa: quando o VCG abrir a segunda cidade, a
  // dedução precisa parar sozinha. Se dependesse de alguém lembrar de
  // apagar "Rio Bonito" do código, um dia ela atribuiria vendas de Cordeiro
  // a Rio Bonito e o ranking mentiria sem avisar.
  const saida = resolve([
    { city: "Rio Bonito" },
    { city: "Cordeiro" },
    { city: "Cidade não informada" },
  ]);
  assert.equal(saida.city, "");
  assert.equal(saida.deduced, 0);
  assert.deepEqual(
    saida.records.map((record) => record.city),
    ["Rio Bonito", "Cordeiro", "Cidade não informada"],
  );

  // Nenhuma cidade conhecida também não deduz nada.
  const vazio = resolve([{ city: "Cidade não informada" }]);
  assert.equal(vazio.city, "");
  assert.equal(vazio.deduced, 0);
});

test("says on screen how many cities it deduced", () => {
  // Uma cidade deduzida que não se anuncia é uma cidade inventada.
  // "Vendas por origem" vem antes dos rankings desde a revisão das abas, por
  // isso o fim do recorte é procurado a partir do início do painel.
  const inicio = source.indexOf('title="Ranking de vendas por cidade"');
  assert.ok(inicio > 0, "o painel do ranking por cidade sumiu");
  const rodape = source.slice(inicio, source.indexOf("</Panel>", inicio));
  assert.ok(rodape.length > 0);
  assert.match(rodape, /model\.salesCityFromSingleVcgCity/);
  assert.match(rodape, /foram atribuídas a \$\{model\.soleFaturableCity\}/);
  assert.match(rodape, /a única cidade em que o VCG aparece no período/);
});
