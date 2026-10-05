// A árvore das vendas, no mesmo desenho da árvore das implantações: Vendas (o
// Total de vendas dos cards) à esquerda → Comercial, "Faturáveis - Venda" e
// "Faturáveis - Cadastro Completo" no meio (a Faturável VCG aberta nas suas duas
// partes: a venda e a tratativa cadastral) → a caixinha de cada matrícula
// (Faturadas, Social ou Backlog) à direita. Em cada
// caixinha, "onde está": a folha da árvore das implantações, logo abaixo, onde a
// matrícula foi implantada no mês ("Implantação · Serviços · Backlog"...) ou o
// motivo de ainda estar fora dela. É o mesmo modelo que a aba mostra, montado só
// com as vendas que o painel já conta (nenhum número tem fonte própria), e confere
// sozinho se as caixinhas somam a frente, se as frentes somam o total e se os
// destinos somam a caixinha.
//
// Cada venda termina num destino:
//   - "Implantação · Serviços · Backlog" (ou Faturado, Social, Clientes sem
//     cadastro; o mesmo na VCG): a matrícula foi implantada no mês e está nessa
//     folha da árvore de implantação;
//   - o motivo de ainda estar fora dela: implantada em outro mês, O.S. paralisada,
//     encerrada com ocorrência ou cancelada, ligação instalada sem O.S. finalizada,
//     instalada antes do período ou sem implantação.
// Assim, "se não faturou e não é Social, onde está?" tem resposta em cada caixinha.
//
// Cada número do Comercial e do total pode ser aberto por cidade: `cities` traz a
// contagem daquele nó em cada cidade, e a soma das cidades tem de dar o número do
// nó. Os Faturáveis da VCG não abrem por cidade (é só Rio Bonito).

import type { TreeCityCount, TreeTone } from "@/lib/implantation-tree";

export type SalesTreeBox = "billed" | "social" | "backlog";

export type SalesTreeSale = {
  front: "comercial" | "vcg";
  // O time comercial só tem venda; a VCG tem venda e tratativa cadastral.
  kind: "sale" | "cadastral";
  box: SalesTreeBox;
  city: string;
  destination: {
    id: string;
    label: string;
    // A folha está na árvore de implantação (id "in:Frente:folha[:later]").
    inImplantation: boolean;
  };
};

// Onde estão as vendas de uma caixinha: um destino por linha, com quantas.
export type SalesTreeDestination = {
  id: string;
  label: string;
  value: number;
  inImplantation: boolean;
};

export type SalesTreeLeaf = {
  key: SalesTreeBox;
  label: string;
  value: number;
  tone: TreeTone;
  cities: TreeCityCount[];
  destinations: SalesTreeDestination[];
};

export type SalesTreeBranch = {
  // O Comercial e a Faturável VCG aberta em venda e cadastro completo (tratativa
  // cadastral). Os dois da VCG somam a Faturável VCG dos cards.
  key: "comercial" | "vcgSale" | "vcgCadastral";
  label: string;
  value: number;
  leaves: SalesTreeLeaf[];
  cities: TreeCityCount[];
  // A frente abre por cidade (o "+"). A VCG não: ela atua só em Rio Bonito, então a
  // cidade não diz nada. O número da frente e das caixinhas dela segue somando.
  byCity: boolean;
  // A soma das caixinhas e se ela fecha com a frente.
  sum: number;
  consistent: boolean;
};

export type SalesTree = {
  label: "Vendas";
  total: number;
  branches: SalesTreeBranch[];
  cities: TreeCityCount[];
  // Quantas vendas já estão na árvore de implantação e quantas ainda estão fora.
  inImplantation: number;
  outsideImplantation: number;
  // As caixinhas somam a frente, as frentes somam o total, os destinos somam a
  // caixinha e as cidades somam o número de cada nó.
  consistent: boolean;
};

const BOXES: { key: SalesTreeBox; label: string; tone: TreeTone }[] = [
  { key: "billed", label: "Faturadas", tone: "green" },
  { key: "social", label: "Social", tone: "amber" },
  { key: "backlog", label: "Backlog", tone: "blue" },
];

const sumOf = (items: { value: number }[]) =>
  items.reduce((total, item) => total + item.value, 0);

// As cidades de um nó: maior primeiro, empate pelo nome; zero fica de fora.
function cityCounts(sales: SalesTreeSale[]): TreeCityCount[] {
  const counts = new Map<string, number>();
  sales.forEach((sale) => {
    const name = sale.city || "Cidade não informada";
    counts.set(name, (counts.get(name) ?? 0) + 1);
  });
  return [...counts.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "pt-BR"));
}

// Os destinos de uma caixinha: primeiro os que estão na árvore de implantação (na
// ordem das folhas de lá), depois os de fora, do maior para o menor.
function destinationsOf(sales: SalesTreeSale[]): SalesTreeDestination[] {
  const groups = new Map<string, SalesTreeSale[]>();
  sales.forEach((sale) => {
    const list = groups.get(sale.destination.id) ?? [];
    list.push(sale);
    groups.set(sale.destination.id, list);
  });
  return [...groups.entries()]
    .map(([id, list]) => ({
      id,
      label: list[0].destination.label,
      value: list.length,
      inImplantation: list[0].destination.inImplantation,
    }))
    .sort((a, b) => {
      if (a.inImplantation !== b.inImplantation) return a.inImplantation ? -1 : 1;
      if (a.inImplantation) return a.id.localeCompare(b.id, "pt-BR");
      return b.value - a.value || a.label.localeCompare(b.label, "pt-BR");
    });
}

function buildBranch(
  key: SalesTreeBranch["key"],
  label: string,
  sales: SalesTreeSale[],
): SalesTreeBranch {
  const leaves: SalesTreeLeaf[] = BOXES.map(({ key: box, label: boxLabel, tone }) => {
    const inBox = sales.filter((sale) => sale.box === box);
    return {
      key: box,
      label: boxLabel,
      value: inBox.length,
      tone,
      cities: cityCounts(inBox),
      destinations: destinationsOf(inBox),
    };
  });
  const sum = sumOf(leaves);
  return {
    key,
    label,
    value: sales.length,
    leaves,
    cities: cityCounts(sales),
    byCity: key === "comercial",
    sum,
    consistent: sum === sales.length,
  };
}

export function buildSalesTree(input: { sales: SalesTreeSale[] }): SalesTree {
  const { sales } = input;
  const vcg = sales.filter((sale) => sale.front === "vcg");
  const branches = [
    buildBranch(
      "comercial",
      "Comercial",
      sales.filter((sale) => sale.front === "comercial"),
    ),
    buildBranch(
      "vcgSale",
      "Faturáveis - Venda",
      vcg.filter((sale) => sale.kind === "sale"),
    ),
    buildBranch(
      "vcgCadastral",
      "Faturáveis - Cadastro Completo",
      vcg.filter((sale) => sale.kind === "cadastral"),
    ),
  ];
  const cities = cityCounts(sales);
  const inImplantation = sales.filter(
    (sale) => sale.destination.inImplantation,
  ).length;
  const consistent =
    sumOf(branches) === sales.length &&
    sumOf(cities) === sales.length &&
    branches.every(
      (branch) =>
        branch.consistent &&
        sumOf(branch.cities) === branch.value &&
        branch.leaves.every(
          (leaf) =>
            sumOf(leaf.cities) === leaf.value &&
            sumOf(leaf.destinations) === leaf.value,
        ),
    );
  return {
    label: "Vendas",
    total: sales.length,
    branches,
    cities,
    inImplantation,
    outsideImplantation: sales.length - inImplantation,
    consistent,
  };
}

// Quantas vendas terminam em cada folha da árvore de implantação, por frente:
// é o "dos quais de vendas" que a árvore de implantação mostra em cada folha.
export type SalesInImplantation = Record<
  "services" | "vcg",
  Record<"billed" | "social" | "backlog" | "withoutRegistration", number>
>;

export function salesInImplantation(sales: SalesTreeSale[]): SalesInImplantation {
  const result: SalesInImplantation = {
    services: { billed: 0, social: 0, backlog: 0, withoutRegistration: 0 },
    vcg: { billed: 0, social: 0, backlog: 0, withoutRegistration: 0 },
  };
  sales.forEach((sale) => {
    // id "in:Serviços:backlog" ou "in:VCG:billed:later".
    if (!sale.destination.inImplantation) return;
    const [, front, leaf] = sale.destination.id.split(":");
    const target = front === "VCG" ? result.vcg : result.services;
    if (leaf in target) target[leaf as keyof typeof target] += 1;
  });
  return result;
}
