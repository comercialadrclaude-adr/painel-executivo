// A árvore das implantações: LNA (as ligações de água implantadas) → Serviços e
// VCG → a situação de cada matrícula. É o mesmo modelo que a aba mostra, montado
// só com os números que o painel já calcula para a aba Vendas e Implantação
// (nenhum número tem fonte própria), e confere sozinho se as folhas somam a
// frente e se as frentes somam o total.
//
// As folhas são exclusivas e somam a frente:
//   Faturado · Social (não faturado) · Backlog (VCG: base faturável, clientes
//   com cadastro) · Com serviço adicional · Clientes sem cadastro.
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
  // Fatia da frente (0 a 1); 0 quando a frente não tem implantação.
  share: number;
  tone: TreeTone;
  // Uma parte desta folha que merece contagem própria (o Social faturado).
  part: { label: string; value: number } | null;
  hint: string;
};

export type TreeBranch = {
  key: "services" | "vcg";
  label: string;
  value: number;
  share: number;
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

const ratio = (value: number, total: number) => (total > 0 ? value / total : 0);

function buildBranch(
  key: "services" | "vcg",
  label: string,
  backlogLabel: string,
  front: TreeFrontInput,
  total: number,
): TreeBranch {
  const leaf = (
    leafKey: TreeLeaf["key"],
    leafLabel: string,
    value: number,
    tone: TreeTone,
    hint: string,
    part: TreeLeaf["part"] = null,
  ): TreeLeaf => ({
    key: leafKey,
    label: leafLabel,
    value,
    share: ratio(value, front.implanted),
    tone,
    part,
    hint,
  });
  const leaves = [
    leaf(
      "billed",
      "Faturado",
      front.billed,
      "green",
      "Com cobrança lançada (Serviço Avulso ou Faturamento Implantação).",
      { label: "Social faturado", value: front.socialBilled },
    ),
    leaf(
      "social",
      "Social",
      front.social,
      "amber",
      "Social pela O.S., pelo Cadastro ou pelo Consulta Cliente (Social, Projetos, Cad Único, Baixa Renda) e sem cobrança.",
    ),
    leaf(
      "backlog",
      backlogLabel,
      front.backlog,
      "blue",
      "Cliente com cadastro, não Social, sem serviço adicional e ainda sem cobrança.",
    ),
    leaf(
      "additionalService",
      "Com serviço adicional",
      front.additionalService,
      "slate",
      "Cliente com cadastro e serviço adicional preenchido (vistoria, troca de HD…): fica fora do Backlog.",
    ),
    leaf(
      "withoutRegistration",
      "Clientes sem cadastro",
      front.withoutRegistration,
      "rose",
      "Sem nome de cliente válido na base (lote ainda não cadastrado).",
    ),
  ];
  const sum = leaves.reduce((acc, item) => acc + item.value, 0);
  return {
    key,
    label,
    value: front.implanted,
    share: ratio(front.implanted, total),
    leaves,
    sum,
    consistent: sum === front.implanted,
  };
}

export function buildImplantationTree(input: ImplantationTreeInput): ImplantationTree {
  const total = input.services.implanted + input.vcg.implanted;
  const branches = [
    buildBranch("services", "Serviços", "Backlog", input.services, total),
    buildBranch(
      "vcg",
      "VCG",
      "Base faturável (clientes com cadastro)",
      input.vcg,
      total,
    ),
  ];
  return {
    label: "LNA",
    total,
    branches,
    consistent: branches.every((branch) => branch.consistent),
  };
}
