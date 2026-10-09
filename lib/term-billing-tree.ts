// As árvores do faturamento dos termos (aba Termos, painel "Faturamento dos termos"),
// no mesmo desenho da árvore do faturamento das implantações (lib/billing-tree.ts):
// o total à esquerda → as partes no meio → o valor de cada parte à direita. São duas,
// uma para cada card que elas substituem (pedido do usuário, 09/10/2026: "vamos colocar
// o faturamento de termos em formato de árvore também"):
//
//   - "Aplicados no período e já faturados" (a coorte aplicada no período): quantos
//     foram faturados no mesmo mês da aplicação, em outro mês ou sem data de negociação
//     registrada. Fixa o mês de APLICAÇÃO e varia o do faturamento.
//   - "Faturamento ocorrido no período" (o faturado no mês de calendário): quantos
//     foram aplicados no próprio mês, em meses anteriores ou sem data de aplicação
//     localizada, cada parte com o valor. Fixa o mês de FATURAMENTO e varia o da
//     aplicação. As duas só compartilham a célula "aplicado e faturado no mesmo mês".
//
// Só reúne os números que o painel já calcula (nenhum número tem fonte própria) e
// confere sozinho se as partes somam o total. A parte "sem data" só aparece quando
// existe, como no card antigo.

export type TermBillingPart = { count: number; value: number };

export type TermBillingBranch = {
  key: "sameMonth" | "earlierMonths" | "otherMonth" | "withoutDate";
  label: string;
  count: number;
  // O valor da parte, quando o painel calcula; a coorte aplicada só tem o valor total.
  value: number | null;
};

export type TermBillingTree = {
  key: "appliedAndBilled" | "billedInPeriod";
  label: string;
  total: TermBillingPart;
  branches: TermBillingBranch[];
  // As partes somam o total, em quantidade e (quando há valor nas partes) em valor.
  consistent: boolean;
};

export type TermBillingTrees = {
  appliedAndBilled: TermBillingTree;
  billedInPeriod: TermBillingTree;
  consistent: boolean;
};

const cents = (value: number) => Math.round(value * 100);

export function buildTermBillingTrees(input: {
  appliedAndBilled: {
    count: number;
    value: number;
    sameMonth: number;
    otherMonth: number;
    withoutDate: number;
  };
  billedInPeriod: {
    count: number;
    value: number;
    sameMonth: TermBillingPart;
    earlierMonths: TermBillingPart;
    withoutApplication: TermBillingPart;
  };
}): TermBillingTrees {
  const applied = input.appliedAndBilled;
  const appliedBranches: TermBillingBranch[] = [
    { key: "sameMonth", label: "Mesmo mês", count: applied.sameMonth, value: null },
    { key: "otherMonth", label: "Outro mês", count: applied.otherMonth, value: null },
    ...(applied.withoutDate
      ? [
          {
            key: "withoutDate" as const,
            label: "Sem data de negociação registrada",
            count: applied.withoutDate,
            value: null,
          },
        ]
      : []),
  ];
  const appliedAndBilled: TermBillingTree = {
    key: "appliedAndBilled",
    label: "Aplicados no período e já faturados",
    total: { count: applied.count, value: applied.value },
    branches: appliedBranches,
    consistent:
      appliedBranches.reduce((sum, branch) => sum + branch.count, 0) === applied.count,
  };

  const billed = input.billedInPeriod;
  const billedBranches: TermBillingBranch[] = [
    {
      key: "sameMonth",
      label: "Aplicados no próprio mês",
      count: billed.sameMonth.count,
      value: billed.sameMonth.value,
    },
    {
      key: "earlierMonths",
      label: "Aplicados em meses anteriores",
      count: billed.earlierMonths.count,
      value: billed.earlierMonths.value,
    },
    ...(billed.withoutApplication.count
      ? [
          {
            key: "withoutDate" as const,
            label: "Sem data de aplicação localizada",
            count: billed.withoutApplication.count,
            value: billed.withoutApplication.value,
          },
        ]
      : []),
  ];
  const billedInPeriod: TermBillingTree = {
    key: "billedInPeriod",
    label: "Faturamento ocorrido no período",
    total: { count: billed.count, value: billed.value },
    branches: billedBranches,
    consistent:
      billedBranches.reduce((sum, branch) => sum + branch.count, 0) === billed.count &&
      cents(billedBranches.reduce((sum, branch) => sum + (branch.value ?? 0), 0)) ===
        cents(billed.value),
  };
  return {
    appliedAndBilled,
    billedInPeriod,
    consistent: appliedAndBilled.consistent && billedInPeriod.consistent,
  };
}
