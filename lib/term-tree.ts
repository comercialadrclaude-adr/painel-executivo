import type { TreeCityCount, TreeTone } from "@/lib/implantation-tree";

// A árvore dos termos, no mesmo desenho da árvore das implantações: TERMOS (os
// termos aplicados no período) → Serviços e VCG (a frente pela equipe) → a situação
// de cada termo. O modelo só reúne os números que os cards da aba Termos já
// mostram (as mesmas listas), então a árvore tem de bater com eles.
//
// Cada termo cai numa situação só, nesta ordem de precedência (a mesma da aba
// Termos): Faturado, depois Cancelado, depois Isento, depois o status (Negociado sem
// faturamento, Aguardando no prazo, Aguardando vencido ou Sem Status).

export type TermLeafKey =
  | "billed"
  | "negotiatedNotBilled"
  | "waitingOnTime"
  | "waitingExpired"
  | "noStatus"
  | "cancelled"
  | "nonBillable";

// Os termos de uma frente: o total e quantos há em cada situação.
export type TermFrontInput = { total: number } & Record<TermLeafKey, number>;

// Os números de uma cidade, por frente, com a mesma forma dos da árvore toda.
export type TermCityInput = {
  city: string;
  services: TermFrontInput;
  vcg: TermFrontInput;
  recovery?: TermFrontInput;
};

export type TermTreeInput = {
  services: TermFrontInput;
  vcg: TermFrontInput;
  // A Recuperação de Cortados, separada de Serviços (pedido do usuário, 04/12/2026: "Separe do time de serviços o que for
  // de Recuperação de cortados e abra essa nova frente na árvore"). Sem ela, a árvore tem só Serviços e VCG (a do PDF 2).
  recovery?: TermFrontInput;
  // Uma entrada por cidade com termos. Sem ela, os nós não abrem por cidade.
  byCity?: TermCityInput[];
};

export type TermTreeLeaf = {
  key: TermLeafKey;
  label: string;
  value: number;
  tone: TreeTone;
  cities: TreeCityCount[];
};

export type TermTreeBranch = {
  key: "services" | "recovery" | "vcg";
  label: string;
  value: number;
  leaves: TermTreeLeaf[];
  cities: TreeCityCount[];
  // A soma das folhas e se ela fecha com a frente.
  sum: number;
  consistent: boolean;
};

export type TermTree = {
  label: "TERMOS";
  total: number;
  branches: TermTreeBranch[];
  cities: TreeCityCount[];
  // As folhas somam as frentes, as frentes somam o total e, quando há cidades,
  // as cidades somam o número de cada nó.
  consistent: boolean;
};

// As folhas, na ordem da aba Termos (Faturado primeiro, como nas Implantações). Os
// rótulos são os dos cards, no singular como na árvore das implantações.
const LEAVES: { key: TermLeafKey; label: string; tone: TreeTone }[] = [
  { key: "billed", label: "Faturado", tone: "green" },
  { key: "negotiatedNotBilled", label: "Negociado sem faturamento", tone: "amber" },
  { key: "waitingOnTime", label: "Aguardando no prazo", tone: "amber" },
  { key: "waitingExpired", label: "Aguardando vencido", tone: "rose" },
  { key: "noStatus", label: "Sem Status", tone: "amber" },
  { key: "cancelled", label: "Cancelado", tone: "rose" },
  { key: "nonBillable", label: "Isento", tone: "slate" },
];

const BRANCHES = [
  { key: "services", label: "Serviços" },
  { key: "recovery", label: "Recuperação de Cortados" },
  { key: "vcg", label: "VCG" },
] as const;

const EMPTY_FRONT: TermFrontInput = {
  total: 0,
  billed: 0,
  negotiatedNotBilled: 0,
  waitingOnTime: 0,
  waitingExpired: 0,
  noStatus: 0,
  cancelled: 0,
  nonBillable: 0,
};

// As cidades de um nó: maior primeiro, empate pelo nome; zero fica de fora.
function cityCounts(
  byCity: TermCityInput[],
  valueOf: (city: TermCityInput) => number,
): TreeCityCount[] {
  return byCity
    .map((city) => ({ name: city.city, value: valueOf(city) }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "pt-BR"));
}

const sumOf = (items: TreeCityCount[]) =>
  items.reduce((total, item) => total + item.value, 0);

export function buildTermTree(input: TermTreeInput): TermTree {
  const byCity = input.byCity ?? [];
  const withRecovery = Boolean(input.recovery);
  const frontOf = (source: { services: TermFrontInput; vcg: TermFrontInput; recovery?: TermFrontInput }, key: TermTreeBranch["key"]) =>
    (key === "recovery" ? source.recovery : source[key]) ?? EMPTY_FRONT;
  const branches: TermTreeBranch[] = BRANCHES.filter(({ key }) => key !== "recovery" || withRecovery).map(({ key, label }) => {
    const front = frontOf(input, key);
    const leaves = LEAVES.map((leaf) => ({
      ...leaf,
      value: front[leaf.key] ?? 0,
      cities: cityCounts(byCity, (city) => frontOf(city, key)[leaf.key] ?? 0),
    }));
    const sum = leaves.reduce((total, item) => total + item.value, 0);
    return {
      key,
      label,
      value: front.total,
      leaves,
      cities: cityCounts(byCity, (city) => frontOf(city, key).total),
      sum,
      consistent: sum === front.total,
    };
  });
  const total = branches.reduce((sum, branch) => sum + branch.value, 0);
  const cities = cityCounts(byCity, (city) =>
    branches.reduce((sum, branch) => sum + frontOf(city, branch.key).total, 0),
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
    label: "TERMOS",
    total,
    branches,
    cities,
    consistent: citiesAddUp && branches.every((branch) => branch.consistent),
  };
}

// O que a árvore da aba Termos mostra (pedido do usuário, 07/12/2026, com o print da árvore cheia de zeros: "Quero que
// aplique a regra de que só aparece se tiver dados nas árvores de termos também. Veja que tem muito espaço zerado"): só as
// frentes com algum termo e, em cada uma, só as situações com algum termo. É só o desenho: o total, as frentes que ficam e
// os números delas são os mesmos (o que sai é zero), e a conta da árvore (`buildTermTree`, a conferência e a árvore do
// PDF 2) não muda.
export function visibleTermTree(tree: TermTree): TermTree {
  return {
    ...tree,
    branches: tree.branches
      .filter((branch) => branch.value > 0)
      .map((branch) => ({ ...branch, leaves: branch.leaves.filter((leaf) => leaf.value > 0) })),
  };
}
