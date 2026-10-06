import type { TreeCityCount, TreeTone } from "@/lib/implantation-tree";

// A árvore dos termos, no mesmo desenho da árvore das implantações: TERMOS (os
// termos aplicados no período) → Serviços e VCG (a frente pela equipe) → a situação
// de cada termo. O modelo só reúne os números que os cards da aba Termos já
// mostram (as mesmas listas), então a árvore tem de bater com eles.
//
// Cada termo cai numa situação só, nesta ordem de precedência (a mesma da aba
// Termos): Faturado, depois Cancelado, depois Isento, depois o prazo (Aguardando no
// prazo, Aguardando vencido ou Sem Status).

export type TermLeafKey =
  | "billed"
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
};

export type TermTreeInput = {
  services: TermFrontInput;
  vcg: TermFrontInput;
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
  key: "services" | "vcg";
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
  { key: "waitingOnTime", label: "Aguardando no prazo", tone: "amber" },
  { key: "waitingExpired", label: "Aguardando vencido", tone: "rose" },
  { key: "noStatus", label: "Sem Status", tone: "amber" },
  { key: "cancelled", label: "Cancelado", tone: "rose" },
  { key: "nonBillable", label: "Isento", tone: "slate" },
];

const BRANCHES = [
  { key: "services", label: "Serviços" },
  { key: "vcg", label: "VCG" },
] as const;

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
  const branches: TermTreeBranch[] = BRANCHES.map(({ key, label }) => {
    const front = input[key];
    const leaves = LEAVES.map((leaf) => ({
      ...leaf,
      value: front[leaf.key],
      cities: cityCounts(byCity, (city) => city[key][leaf.key]),
    }));
    const sum = leaves.reduce((total, item) => total + item.value, 0);
    return {
      key,
      label,
      value: front.total,
      leaves,
      cities: cityCounts(byCity, (city) => city[key].total),
      sum,
      consistent: sum === front.total,
    };
  });
  const total = input.services.total + input.vcg.total;
  const cities = cityCounts(
    byCity,
    (city) => city.services.total + city.vcg.total,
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
