// A árvore das vendas: Vendas → Comercial e Faturável VCG → (a Venda e a
// Tratativa cadastral, no VCG) → a caixinha de cada matrícula (Faturadas, Social
// ou Backlog) → onde ela está na árvore das implantações, logo abaixo. É o mesmo
// modelo que a aba mostra, montado só com as vendas que o painel já conta (nenhum
// número tem fonte própria), e confere sozinho se cada nível soma o de cima.
//
// Cada venda termina numa folha de destino:
//   - "Implantação · Serviços · Backlog" (ou Faturado, Social, Clientes sem
//     cadastro; o mesmo na VCG): a matrícula foi implantada no mês e está nessa
//     folha da árvore de implantação;
//   - o motivo de ainda estar fora dela (selo "fora da implantação do mês"):
//     implantada em outro mês, O.S. paralisada, encerrada com ocorrência ou
//     cancelada, ligação instalada sem O.S. finalizada, instalada antes do período
//     ou sem implantação.
// Assim, "se não faturou e não é Social, onde está?" tem resposta em cada folha.
//
// Cada número pode ser aberto por cidade: `cities` traz a contagem daquele nó em
// cada cidade, e a soma das cidades tem de dar o número do nó.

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

export type SalesTreeNode = {
  id: string;
  label: string;
  value: number;
  tone: TreeTone;
  // Só nas folhas de destino: a venda está na árvore de implantação.
  inImplantation?: boolean;
  cities: TreeCityCount[];
  children: SalesTreeNode[];
};

export type SalesTree = {
  total: number;
  root: SalesTreeNode;
  // Quantas vendas já estão na árvore de implantação e quantas ainda estão fora.
  inImplantation: number;
  outsideImplantation: number;
  // Os filhos somam cada nó, e as cidades somam cada número.
  consistent: boolean;
};

const BOXES: { key: SalesTreeBox; label: string; tone: TreeTone }[] = [
  { key: "billed", label: "Faturadas", tone: "green" },
  { key: "social", label: "Social", tone: "amber" },
  { key: "backlog", label: "Backlog", tone: "blue" },
];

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

function makeNode(
  id: string,
  label: string,
  tone: TreeTone,
  sales: SalesTreeSale[],
  children: SalesTreeNode[] = [],
  extra: { inImplantation?: boolean } = {},
): SalesTreeNode {
  return {
    id,
    label,
    value: sales.length,
    tone,
    cities: cityCounts(sales),
    children,
    ...extra,
  };
}

// Os destinos de uma caixinha: primeiro os que estão na árvore de implantação (na
// ordem das folhas de lá), depois os de fora, do maior para o menor.
function destinationNodes(
  prefix: string,
  tone: TreeTone,
  sales: SalesTreeSale[],
): SalesTreeNode[] {
  const groups = new Map<string, SalesTreeSale[]>();
  sales.forEach((sale) => {
    const list = groups.get(sale.destination.id) ?? [];
    list.push(sale);
    groups.set(sale.destination.id, list);
  });
  return [...groups.entries()]
    .map(([id, list]) => ({ id, list, first: list[0].destination }))
    .sort((a, b) => {
      if (a.first.inImplantation !== b.first.inImplantation)
        return a.first.inImplantation ? -1 : 1;
      if (a.first.inImplantation) return a.id.localeCompare(b.id, "pt-BR");
      return (
        b.list.length - a.list.length ||
        a.first.label.localeCompare(b.first.label, "pt-BR")
      );
    })
    .map(({ id, list, first }) =>
      makeNode(`${prefix}:${id}`, first.label, tone, list, [], {
        inImplantation: first.inImplantation,
      }),
    );
}

function boxNodes(prefix: string, sales: SalesTreeSale[]): SalesTreeNode[] {
  return BOXES.map(({ key, label, tone }) => {
    const inBox = sales.filter((sale) => sale.box === key);
    return makeNode(
      `${prefix}:${key}`,
      label,
      tone,
      inBox,
      destinationNodes(`${prefix}:${key}`, tone, inBox),
    );
  });
}

// Confere o nó e, de baixo para cima, todos os filhos.
function nodeConsistent(node: SalesTreeNode): boolean {
  const sum = (items: { value: number }[]) =>
    items.reduce((total, item) => total + item.value, 0);
  if (sum(node.cities) !== node.value) return false;
  if (node.children.length && sum(node.children) !== node.value) return false;
  return node.children.every(nodeConsistent);
}

export function buildSalesTree(input: { sales: SalesTreeSale[] }): SalesTree {
  const { sales } = input;
  const comercial = sales.filter((sale) => sale.front === "comercial");
  const vcg = sales.filter((sale) => sale.front === "vcg");
  const vcgSale = vcg.filter((sale) => sale.kind === "sale");
  const vcgCadastral = vcg.filter((sale) => sale.kind === "cadastral");
  const root = makeNode("sales", "Vendas", "blue", sales, [
    makeNode(
      "sales:comercial",
      "Comercial",
      "blue",
      comercial,
      boxNodes("sales:comercial", comercial),
    ),
    makeNode("sales:vcg", "Faturável VCG", "green", vcg, [
      makeNode(
        "sales:vcg:sale",
        "Venda",
        "slate",
        vcgSale,
        boxNodes("sales:vcg:sale", vcgSale),
      ),
      makeNode(
        "sales:vcg:cadastral",
        "Tratativa cadastral",
        "slate",
        vcgCadastral,
        boxNodes("sales:vcg:cadastral", vcgCadastral),
      ),
    ]),
  ]);
  const inImplantation = sales.filter(
    (sale) => sale.destination.inImplantation,
  ).length;
  return {
    total: sales.length,
    root,
    inImplantation,
    outsideImplantation: sales.length - inImplantation,
    consistent: nodeConsistent(root),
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
