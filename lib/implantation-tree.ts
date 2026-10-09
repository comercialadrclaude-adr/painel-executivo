// A árvore das implantações: LNA (as ligações de água implantadas) → Serviços e
// VCG → a situação de cada matrícula. É o mesmo modelo que a aba mostra, montado
// só com os números que o painel já calcula para a aba Vendas e Implantação
// (nenhum número tem fonte própria), e confere sozinho se as folhas somam a
// frente e se as frentes somam o total.
//
// As folhas são exclusivas e somam a frente:
//   Faturado · Social · Backlog (VCG: base faturável, clientes com cadastro) ·
//   Clientes sem cadastro (só na VCG, ou quando existe).
// A matrícula Social conta só como Social, tenha faturado ou não: não há
// "Social faturado" na árvore nem no Faturado.
// "Com serviço adicional" não é uma folha. A implantação com serviço adicional
// já vem contada na folha que o desenho do time tem para ela: Backlog em Serviços
// e Clientes sem cadastro na VCG (a contagem do painel inteiro é essa, ver
// countImplantationSituations), e por isso a árvore bate com os cards.
//
// Cada número da árvore (o LNA, cada frente e cada folha) pode ser aberto por
// cidade: `cities` traz a contagem daquele nó em cada cidade, calculada com a
// mesma regra das folhas, e a soma das cidades tem de dar o número do nó.

export type TreeFrontInput = {
  // As implantações da frente (matrícula distinta), o mesmo número dos cards.
  implanted: number;
  billed: number;
  social: number;
  backlog: number;
  withoutRegistration: number;
};

// Os números de uma cidade, por frente, com a mesma forma dos da árvore toda.
export type TreeCityInput = {
  city: string;
  services: TreeFrontInput;
  vcg: TreeFrontInput;
};

export type ImplantationTreeInput = {
  services: TreeFrontInput;
  vcg: TreeFrontInput;
  // Uma entrada por cidade com implantações. Sem ela, os nós não abrem por cidade.
  byCity?: TreeCityInput[];
};

export type TreeTone = "green" | "amber" | "blue" | "slate" | "rose";

// A contagem de um nó numa cidade. Só entram as cidades com número maior que zero.
export type TreeCityCount = { name: string; value: number };

export type TreeLeaf = {
  key: "billed" | "social" | "backlog" | "withoutRegistration";
  label: string;
  value: number;
  tone: TreeTone;
  cities: TreeCityCount[];
};

export type TreeBranch = {
  key: "services" | "vcg";
  label: string;
  value: number;
  leaves: TreeLeaf[];
  cities: TreeCityCount[];
  // A soma das folhas e se ela fecha com a frente.
  sum: number;
  consistent: boolean;
};

export type ImplantationTree = {
  label: "LNA";
  total: number;
  branches: TreeBranch[];
  cities: TreeCityCount[];
  // As folhas somam as frentes, as frentes somam o total e, quando há cidades,
  // as cidades somam o número de cada nó.
  consistent: boolean;
};

// As folhas do desenho do time: Serviços tem Faturado, Social e Backlog; a VCG
// tem Faturado, Social, Base faturável (clientes com cadastro) e Clientes sem
// cadastro. Clientes sem cadastro em Serviços só aparece quando tem número: sem
// isso a soma das folhas não fecharia com a frente.
function buildLeaves(
  key: "services" | "vcg",
  backlogLabel: string,
  front: TreeFrontInput,
): Omit<TreeLeaf, "cities">[] {
  const leaf = (
    leafKey: TreeLeaf["key"],
    leafLabel: string,
    value: number,
    tone: TreeTone,
  ) => ({ key: leafKey, label: leafLabel, value, tone });
  return [
    leaf("billed", "Faturado", front.billed, "green"),
    leaf("social", "Social", front.social, "amber"),
    leaf("backlog", backlogLabel, front.backlog, "blue"),
    // Só a VCG mostra Clientes sem cadastro sempre; em Serviços, quando tem número.
    ...(key === "vcg" || front.withoutRegistration > 0
      ? [leaf("withoutRegistration", "Clientes sem cadastro", front.withoutRegistration, "rose")]
      : []),
  ];
}

const BRANCHES = [
  { key: "services", label: "Serviços", backlogLabel: "Backlog" },
  { key: "vcg", label: "VCG", backlogLabel: "Base faturável (clientes com cadastro)" },
] as const;

// As cidades de um nó: maior primeiro, empate pelo nome; zero fica de fora.
function cityCounts(
  byCity: TreeCityInput[],
  valueOf: (city: TreeCityInput) => number,
): TreeCityCount[] {
  return byCity
    .map((city) => ({ name: city.city, value: valueOf(city) }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "pt-BR"));
}

const sumOf = (items: TreeCityCount[]) =>
  items.reduce((total, item) => total + item.value, 0);

export function buildImplantationTree(input: ImplantationTreeInput): ImplantationTree {
  const byCity = input.byCity ?? [];
  const branches: TreeBranch[] = BRANCHES.map(({ key, label, backlogLabel }) => {
    const front = input[key];
    // Cada cidade passa pela mesma regra das folhas; a folha que uma cidade não
    // tem (Clientes sem cadastro em Serviços) vale zero ali.
    const leavesOf = new Map(
      byCity.map((city) => [city, buildLeaves(key, backlogLabel, city[key])] as const),
    );
    const leaves = buildLeaves(key, backlogLabel, front).map((leaf) => ({
      ...leaf,
      cities: cityCounts(
        byCity,
        (city) => leavesOf.get(city)?.find((item) => item.key === leaf.key)?.value ?? 0,
      ),
    }));
    // A folha escondida vale zero.
    const sum = leaves.reduce((total, item) => total + item.value, 0);
    return {
      key,
      label,
      value: front.implanted,
      leaves,
      cities: cityCounts(byCity, (city) => city[key].implanted),
      sum,
      consistent: sum === front.implanted,
    };
  });
  const total = input.services.implanted + input.vcg.implanted;
  const cities = cityCounts(
    byCity,
    (city) => city.services.implanted + city.vcg.implanted,
  );
  // Com cidades, a soma delas tem de dar o número de cada nó.
  const citiesAddUp =
    byCity.length === 0 ||
    (sumOf(cities) === total &&
      branches.every(
        (branch) =>
          sumOf(branch.cities) === branch.value &&
          branch.leaves.every((leaf) => sumOf(leaf.cities) === leaf.value),
      ));
  return {
    label: "LNA",
    total,
    branches,
    cities,
    consistent: citiesAddUp && branches.every((branch) => branch.consistent),
  };
}

// A mini árvore da aba Vendas e Implantação (pedido do usuário, 09/10/2026): o mesmo
// modelo da árvore acima, com os rótulos dos cards que ela substitui e as quatro folhas
// (Faturadas, Social, Backlog de faturamento e Sem cadastro) em Serviços e na VCG,
// mesmo quando valem zero. Não calcula nada: só reordena e renomeia o que a árvore já
// traz, então os números são os mesmos dos cards e da aba Árvore.
export type ImplantationSummaryTree = Omit<ImplantationTree, "label"> & {
  label: string;
};

const SUMMARY_LEAVES: { key: TreeLeaf["key"]; label: string; tone: TreeTone }[] = [
  { key: "billed", label: "Faturadas", tone: "green" },
  { key: "social", label: "Social", tone: "amber" },
  { key: "backlog", label: "Backlog de faturamento", tone: "blue" },
  { key: "withoutRegistration", label: "Sem cadastro", tone: "rose" },
];

export function buildImplantationSummaryTree(
  tree: ImplantationTree,
): ImplantationSummaryTree {
  return {
    ...tree,
    label: "IMPLANTAÇÕES TOTAL",
    branches: tree.branches.map((branch) => ({
      ...branch,
      leaves: SUMMARY_LEAVES.map(({ key, label, tone }) => {
        const leaf = branch.leaves.find((item) => item.key === key);
        return {
          key,
          label,
          tone,
          value: leaf?.value ?? 0,
          cities: leaf?.cities ?? [],
        };
      }),
    })),
  };
}

