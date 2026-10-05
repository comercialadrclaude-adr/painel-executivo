// A árvore das implantações: LNA (as ligações de água implantadas) → Serviços e
// VCG → a situação de cada matrícula. É o mesmo modelo que a aba mostra, montado
// só com os números que o painel já calcula para a aba Vendas e Implantação
// (nenhum número tem fonte própria), e confere sozinho se as folhas somam a
// frente e se as frentes somam o total.
//
// As folhas são exclusivas e somam a frente:
//   Faturado · Social (não faturado) · Backlog (VCG: base faturável, clientes
//   com cadastro) · Clientes sem cadastro (e, só quando existe, Com serviço
//   adicional).
// O "Social faturado" é uma parte do Faturado — a matrícula é Social (pela
// O.S., pelo Cadastro ou pelo Consulta Cliente: Social, Projetos, Cad Único,
// Baixa Renda) e mesmo assim tem cobrança lançada.

export type TreeFrontInput = {
  // As implantações da frente (matrícula distinta), o mesmo número dos cards.
  implanted: number;
  billed: number;
  socialBilled: number;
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
  key: "billed" | "social" | "backlog" | "additionalService" | "withoutRegistration";
  label: string;
  value: number;
  tone: TreeTone;
  // Uma parte desta folha que merece contagem própria (o Social faturado).
  part: { label: string; value: number } | null;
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
// cadastro. Uma situação que o desenho não traz só aparece quando tem número
// (Com serviço adicional em qualquer frente, Clientes sem cadastro em
// Serviços): sem isso a soma das folhas não fecharia com a frente.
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
    part: TreeLeaf["part"] = null,
  ): TreeLeaf => ({ key: leafKey, label: leafLabel, value, tone, part });
  const showWithoutRegistration = key === "vcg" || front.withoutRegistration > 0;
  const leaves = [
    leaf("billed", "Faturado", front.billed, "green", {
      label: "Social faturado",
      value: front.socialBilled,
    }),
    leaf("social", "Social", front.social, "amber"),
    leaf("backlog", backlogLabel, front.backlog, "blue"),
    ...(front.additionalService > 0
      ? [leaf("additionalService", "Com serviço adicional", front.additionalService, "slate")]
      : []),
    ...(showWithoutRegistration
      ? [leaf("withoutRegistration", "Clientes sem cadastro", front.withoutRegistration, "rose")]
      : []),
  ];
  // As folhas escondidas valem zero, então a soma é a de todas as situações.
  const sum =
    front.billed +
    front.social +
    front.backlog +
    front.additionalService +
    front.withoutRegistration;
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
