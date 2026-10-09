// A árvore do faturamento (aba Vendas e Implantação), uma por frente, no mesmo
// desenho das outras árvores: o total faturado da frente à esquerda → "Neste mês" e
// "Meses anteriores" no meio → o valor de cada um à direita. Só traz o faturamento:
// Social, Backlog e Sem cadastro ficam na mini árvore das implantações, no topo da
// aba (pedido do usuário, 09/10/2026: "nessa só ter as informações de faturamento").
//
// É o mesmo modelo que a aba mostra, montado só com os números que o painel já
// calcula (nenhum número tem fonte própria): o total faturado do período, o faturado
// de implantações do mês e o faturado de implantações de outros meses. Num mês, o
// total é a soma das duas partes, em quantidade e em valor; a árvore confere isso
// sozinha. Em "todos os meses" não existe um mês de referência único e uma matrícula
// pode ter cobrança no próprio mês e em outro, então a soma não é exigida.

export type BillingPart = {
  // Matrículas com cobrança lançada e o valor cobrado.
  connections: number;
  value: number;
};

export type BillingFrontInput = {
  total: BillingPart;
  // Implantações do mês selecionado cobradas no período.
  thisMonth: BillingPart;
  // Implantações de outros meses cobradas no período.
  otherMonths: BillingPart;
};

export type BillingBranchKey = "thisMonth" | "otherMonths";

export type BillingBranch = {
  key: BillingBranchKey;
  label: string;
  connections: number;
  value: number;
};

export type BillingFront = {
  key: "services" | "vcg";
  label: string;
  // "Total Faturada Serviços" e o valor total.
  total: BillingPart;
  branches: BillingBranch[];
  // Neste mês + Meses anteriores = Total, em quantidade e em valor (ao centavo).
  // Sempre verdadeiro em "todos os meses", onde a soma não vale.
  consistent: boolean;
};

export type BillingTree = {
  fronts: BillingFront[];
  consistent: boolean;
};

const FRONTS = [
  { key: "services", label: "Serviços" },
  { key: "vcg", label: "VCG" },
] as const;

export function buildBillingTree(input: {
  services: BillingFrontInput;
  vcg: BillingFrontInput;
  // "Todos os meses": sem mês de referência único.
  allMonths: boolean;
}): BillingTree {
  const fronts: BillingFront[] = FRONTS.map(({ key, label }) => {
    const front = input[key];
    const parts = [front.thisMonth, front.otherMonths];
    const sumOfConnections = parts.reduce((sum, part) => sum + part.connections, 0);
    const sumOfValues = parts.reduce((sum, part) => sum + part.value, 0);
    return {
      key,
      label,
      total: front.total,
      branches: [
        {
          key: "thisMonth",
          label: input.allMonths ? "No mês da própria cobrança" : "Neste mês",
          connections: front.thisMonth.connections,
          value: front.thisMonth.value,
        },
        {
          key: "otherMonths",
          label: input.allMonths
            ? "Em mês anterior ao da cobrança"
            : "Meses anteriores",
          connections: front.otherMonths.connections,
          value: front.otherMonths.value,
        },
      ],
      consistent:
        input.allMonths ||
        (sumOfConnections === front.total.connections &&
          Math.round(sumOfValues * 100) === Math.round(front.total.value * 100)),
    };
  });
  return { fronts, consistent: fronts.every((front) => front.consistent) };
}
