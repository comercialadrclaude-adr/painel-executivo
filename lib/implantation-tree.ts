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
// vai para a folha que o desenho do time tem para ela: Backlog em Serviços e
// Clientes sem cadastro na VCG. Só a aba Implantações a separa.

export type TreeFrontInput = {
  // As implantações da frente (matrícula distinta), o mesmo número dos cards.
  implanted: number;
  billed: number;
  social: number;
  backlog: number;
  additionalService: number;
  withoutRegistration: number;
};

export type ImplantationTreeInput = {
  services: TreeFrontInput;
  vcg: TreeFrontInput;
};

export type TreeTone = "green" | "amber" | "blue" | "slate" | "rose";

export type TreeLeaf = {
  key: "billed" | "social" | "backlog" | "withoutRegistration";
  label: string;
  value: number;
  tone: TreeTone;
};

export type TreeBranch = {
  key: "services" | "vcg";
  label: string;
  value: number;
  leaves: TreeLeaf[];
  // A soma das folhas e se ela fecha com a frente.
  sum: number;
  consistent: boolean;
};

export type ImplantationTree = {
  label: "LNA";
  total: number;
  branches: TreeBranch[];
  // As folhas somam as frentes e as frentes somam o total.
  consistent: boolean;
};

// As folhas do desenho do time: Serviços tem Faturado, Social e Backlog; a VCG
// tem Faturado, Social, Base faturável (clientes com cadastro) e Clientes sem
// cadastro. Clientes sem cadastro em Serviços só aparece quando tem número: sem
// isso a soma das folhas não fecharia com a frente. O desenho não tem uma folha
// para "Com serviço adicional", e a soma tem de fechar: em Serviços ele entra no
// Backlog e na VCG entra em Clientes sem cadastro.
function buildBranch(
  key: "services" | "vcg",
  label: string,
  backlogLabel: string,
  front: TreeFrontInput,
): TreeBranch {
  const leaf = (
    leafKey: TreeLeaf["key"],
    leafLabel: string,
    value: number,
    tone: TreeTone,
  ): TreeLeaf => ({ key: leafKey, label: leafLabel, value, tone });
  const isVcg = key === "vcg";
  const backlog = front.backlog + (isVcg ? 0 : front.additionalService);
  const withoutRegistration =
    front.withoutRegistration + (isVcg ? front.additionalService : 0);
  const leaves = [
    leaf("billed", "Faturado", front.billed, "green"),
    leaf("social", "Social", front.social, "amber"),
    leaf("backlog", backlogLabel, backlog, "blue"),
    ...(isVcg || withoutRegistration > 0
      ? [leaf("withoutRegistration", "Clientes sem cadastro", withoutRegistration, "rose")]
      : []),
  ];
  // A folha escondida vale zero.
  const sum = leaves.reduce((total, item) => total + item.value, 0);
  return { key, label, value: front.implanted, leaves, sum, consistent: sum === front.implanted };
}

export function buildImplantationTree(input: ImplantationTreeInput): ImplantationTree {
  const branches = [
    buildBranch("services", "Serviços", "Backlog", input.services),
    buildBranch("vcg", "VCG", "Base faturável (clientes com cadastro)", input.vcg),
  ];
  return {
    label: "LNA",
    total: input.services.implanted + input.vcg.implanted,
    branches,
    consistent: branches.every((branch) => branch.consistent),
  };
}
