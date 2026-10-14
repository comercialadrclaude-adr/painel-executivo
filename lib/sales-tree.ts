// A árvore das vendas da aba Vendas e Implantação (pedido do usuário, 14/10/2026: "Transforme
// esses cartões em árvore"): TOTAL DE VENDAS → Comercial e Base Faturável → Faturadas, Social e
// Backlog → as três etapas do Backlog. A Venda Outros Canais fica à parte, fora do total, como
// no card que ela substitui.
//
// É o mesmo número dos cards (Total de vendas, Venda comercial, Base Faturável, Venda Outros
// Canais) e das caixinhas da Base: o modelo não calcula nada, só reúne e confere sozinho se as
// partes somam o que está acima delas:
//   Comercial + Base Faturável = Total de vendas
//   Faturadas + Social + Backlog = Base Faturável
//   as etapas somam o Backlog
// (a aba Conferências confere os mesmos números do lado do painel).

export type SalesTreeStage = { key: string; label: string; value: number };

export type SalesTreeInput = {
  // Total de vendas: Comercial + Base Faturável (Outros Canais fica de fora).
  total: number;
  commercial: number;
  faturable: {
    total: number;
    billed: number;
    social: number;
    backlog: number;
    // Pendente de Implantação, Pendente de Tratativa e Aguardando faturamento.
    stages: SalesTreeStage[];
  };
  // Venda Outros Canais: à parte, não entra no total.
  otherChannels: number;
};

export type SalesTreeLeaf = {
  key: "billed" | "social" | "backlog";
  label: string;
  value: number;
  tone: "green" | "amber" | "blue";
  // Só o Backlog tem etapas embaixo.
  stages: SalesTreeStage[];
};

export type SalesTree = {
  label: string;
  total: number;
  commercial: { label: string; value: number };
  faturable: {
    label: string;
    value: number;
    leaves: SalesTreeLeaf[];
  };
  otherChannels: { label: string; value: number };
  // Cada soma fechou com o número de cima.
  checks: {
    frontsAddUpToTotal: boolean;
    boxesAddUpToFaturable: boolean;
    stagesAddUpToBacklog: boolean;
  };
  consistent: boolean;
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export function buildSalesTree(input: SalesTreeInput): SalesTree {
  const { faturable } = input;
  const leaves: SalesTreeLeaf[] = [
    { key: "billed", label: "Faturadas", value: faturable.billed, tone: "green", stages: [] },
    { key: "social", label: "Social", value: faturable.social, tone: "amber", stages: [] },
    {
      key: "backlog",
      label: "Backlog",
      value: faturable.backlog,
      tone: "blue",
      stages: faturable.stages,
    },
  ];
  const checks = {
    frontsAddUpToTotal: input.commercial + faturable.total === input.total,
    boxesAddUpToFaturable: sum(leaves.map((leaf) => leaf.value)) === faturable.total,
    stagesAddUpToBacklog: sum(faturable.stages.map((stage) => stage.value)) === faturable.backlog,
  };
  return {
    label: "TOTAL DE VENDAS",
    total: input.total,
    commercial: { label: "Venda comercial", value: input.commercial },
    faturable: { label: "Base Faturável", value: faturable.total, leaves },
    otherChannels: { label: "Venda Outros Canais", value: input.otherChannels },
    checks,
    consistent: Object.values(checks).every(Boolean),
  };
}
