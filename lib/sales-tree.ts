// A árvore das vendas da aba Vendas e Implantação (pedido do usuário, 14/10/2026: "Transforme
// esses cartões em árvore"): TOTAL DE VENDAS → Comercial e Base Faturável → Faturadas, Social e
// Backlog → as três etapas do Backlog. A Venda Outros Canais soma no total (desde 21/10/2026, pedido do
// usuário: "Pode juntar vendas de outros canais nos totais igual ao pdf"; antes ficava à parte, fora do total).
//
// É o mesmo número dos cards (Total de vendas, Venda comercial, Base Faturável, Venda Outros
// Canais) e das caixinhas da Base: o modelo não calcula nada, só reúne e confere sozinho se as
// partes somam o que está acima delas:
//   Comercial + Base Faturável + Venda Outros Canais = Total de vendas
//   Faturadas + Social + Troca de titularidade + Backlog = Base Faturável
//   as etapas somam o Backlog
// (a aba Conferências confere os mesmos números do lado do painel).
//
// A "Troca de titularidade" (pedido do usuário, 27/10/2026) é a quarta caixinha da Base Faturável: a venda de uma
// matrícula que já tinha hidrômetro instalado antes da O.S. e cujo nome foi incluído ou modificado, que não fatura.
// Ela só aparece na árvore quando existe (valor maior que zero); sem ela a árvore é a de sempre.
//
// Cada número, menos o da Base Faturável, tem um "+" que abre a contagem por cidade (pedido do
// usuário, 14/10/2026: "Faturável não precisa pois sabemos que são todas de Rio Bonito"). As
// cidades do Total são as do Comercial, as das faturáveis e as da Venda Outros Canais, e a soma das
// cidades de cada nó tem de dar o número dele.

export type SalesTreeStage = { key: string; label: string; value: number };

// Os pendentes da Venda Outros Canais (pedido do usuário, 10/12/2026): os pedidos de Outros canais que ainda não viraram
// venda, contados no painel (buildOtherChannelPending, em app/dashboard-client.tsx). Não somam em nenhum total: aparecem
// no cartão da Venda Outros Canais (Não programadas, Programadas aguardando execução e Exoc) e, dentro do "+", a lista
// das Exoc com o status (a ocorrência do encerramento) e o motivo (as observações técnicas).
export type OtherChannelExocItem = {
  // Nº do pedido, matrícula, cidade, data do pedido e data do encerramento (dd/mm/aaaa ou "—").
  request: string;
  connection: string;
  city: string;
  requestedAt: string;
  closedAt: string;
  status: string;
  reason: string;
};
export type OtherChannelPending = {
  total: number;
  notScheduled: number;
  scheduled: number;
  exoc: number;
  // Quantas Exoc em cada status, do maior para o menor.
  exocStatuses: { status: string; value: number }[];
  // As Exoc, da mais nova para a mais antiga (pela data do pedido).
  exocItems: OtherChannelExocItem[];
};
export const EMPTY_OTHER_CHANNEL_PENDING: OtherChannelPending = {
  total: 0,
  notScheduled: 0,
  scheduled: 0,
  exoc: 0,
  exocStatuses: [],
  exocItems: [],
};

// A contagem de um nó numa cidade; só entram as cidades com número maior que zero.
export type SalesTreeCity = { name: string; value: number };

export type SalesTreeInput = {
  // Total de vendas: Comercial + Base Faturável + Venda Outros Canais.
  total: number;
  commercial: number;
  faturable: {
    total: number;
    billed: number;
    social: number;
    // Troca de titularidade (27/10/2026): fora do Backlog porque não vai faturar. Omitida = zero.
    ownerChange?: number;
    backlog: number;
    // Pendente de Implantação, Pendente de Tratativa e Aguardando faturamento.
    stages: SalesTreeStage[];
  };
  // Venda Outros Canais: soma no total (zero quando o filtro de frente a deixa de fora).
  otherChannels: number;
  // As cidades de cada número que abre por cidade (a Base Faturável não abre). Sem ela, os nós
  // só não abrem por cidade.
  cities?: {
    total: SalesTreeCity[];
    commercial: SalesTreeCity[];
    otherChannels: SalesTreeCity[];
  };
};

export type SalesTreeLeaf = {
  key: "billed" | "social" | "ownerChange" | "backlog";
  label: string;
  value: number;
  tone: "green" | "amber" | "blue" | "slate";
  // Só o Backlog tem etapas embaixo.
  stages: SalesTreeStage[];
};

export type SalesTree = {
  label: string;
  total: number;
  // As cidades do total, da maior para a menor (vazio quando o modelo não as recebeu).
  cities: SalesTreeCity[];
  commercial: { label: string; value: number; cities: SalesTreeCity[] };
  faturable: {
    label: string;
    value: number;
    leaves: SalesTreeLeaf[];
  };
  otherChannels: { label: string; value: number; cities: SalesTreeCity[] };
  // Cada soma fechou com o número de cima.
  checks: {
    frontsAddUpToTotal: boolean;
    boxesAddUpToFaturable: boolean;
    stagesAddUpToBacklog: boolean;
    // As cidades de cada nó somam o número dele (verdadeiro quando não há cidades).
    citiesAddUp: boolean;
  };
  consistent: boolean;
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

// Maior primeiro, empate pelo nome; zero fica de fora.
const orderedCities = (cities: SalesTreeCity[] = []) =>
  cities
    .filter((city) => city.value > 0)
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "pt-BR"));

export function buildSalesTree(input: SalesTreeInput): SalesTree {
  const { faturable } = input;
  const leaves: SalesTreeLeaf[] = [
    { key: "billed", label: "Faturadas", value: faturable.billed, tone: "green", stages: [] },
    { key: "social", label: "Social", value: faturable.social, tone: "amber", stages: [] },
    // Só aparece quando existe: a árvore sem troca de titularidade continua igual à de antes.
    ...((faturable.ownerChange ?? 0) > 0
      ? [
          {
            key: "ownerChange" as const,
            label: "Troca de titularidade",
            value: faturable.ownerChange ?? 0,
            tone: "slate" as const,
            stages: [],
          },
        ]
      : []),
    {
      key: "backlog",
      label: "Backlog",
      value: faturable.backlog,
      tone: "blue",
      stages: faturable.stages,
    },
  ];
  const cities = {
    total: orderedCities(input.cities?.total),
    commercial: orderedCities(input.cities?.commercial),
    otherChannels: orderedCities(input.cities?.otherChannels),
  };
  const checks = {
    frontsAddUpToTotal:
      input.commercial + faturable.total + input.otherChannels === input.total,
    boxesAddUpToFaturable: sum(leaves.map((leaf) => leaf.value)) === faturable.total,
    stagesAddUpToBacklog: sum(faturable.stages.map((stage) => stage.value)) === faturable.backlog,
    citiesAddUp:
      !input.cities ||
      (sum(cities.total.map((city) => city.value)) === input.total &&
        sum(cities.commercial.map((city) => city.value)) === input.commercial &&
        sum(cities.otherChannels.map((city) => city.value)) === input.otherChannels),
  };
  return {
    label: "TOTAL DE VENDAS",
    total: input.total,
    cities: cities.total,
    commercial: { label: "Venda comercial", value: input.commercial, cities: cities.commercial },
    faturable: { label: "Base Faturável", value: faturable.total, leaves },
    otherChannels: {
      label: "Venda Outros Canais",
      value: input.otherChannels,
      cities: cities.otherChannels,
    },
    checks,
    consistent: Object.values(checks).every(Boolean),
  };
}

// Interior Leste (pedido do usuário, 07/12/2026, com o print da árvore da Leste: "Coloque como Venda VCG e tire
// outros canais e comercial. Só devem aparecer se houver dado"): lá a Base Faturável se chama "Venda VCG". Só o
// nome do nó muda; os números e as conferências são os mesmos. A Lagos segue com "Base Faturável".
export const LESTE_FATURABLE_LABEL = "Venda VCG";

export function lesteSalesTree(tree: SalesTree): SalesTree {
  return { ...tree, faturable: { ...tree.faturable, label: LESTE_FATURABLE_LABEL } };
}

// Na Leste, a Venda comercial e a Venda Outros Canais só aparecem com dado: a comercial com venda; a de Outros
// canais com venda ou com meta (o cartão dela mostra a meta). Na Lagos as duas aparecem sempre.
// `otherPending`: quantos pedidos de Outros canais estão pendentes (10/12/2026); com algum, o cartão aparece também na Leste.
export function salesTreeFrontsShown(
  tree: SalesTree,
  hideEmptyFronts: boolean,
  otherGoal: number | null = null,
  otherPending = 0,
) {
  return {
    commercial: !hideEmptyFronts || tree.commercial.value > 0,
    otherChannels:
      !hideEmptyFronts || tree.otherChannels.value > 0 || (otherGoal ?? 0) > 0 || otherPending > 0,
  };
}
