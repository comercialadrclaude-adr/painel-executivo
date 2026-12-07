// A produção por dia em matriz — os dias nas colunas, uma linha para cada
// frente — usada pelo painel e pelo PDF a partir deste mesmo modelo, para os
// dois mostrarem exatamente as mesmas células.
//
// Regras:
// - só entram datas em que alguma frente produziu;
// - sábado e domingo são dias não úteis: ficam em vermelho e NÃO têm meta;
// - a meta do dia (meta do mês ÷ dias úteis do mês) é uma linha só e só existe
//   nos dias úteis do mês a que a meta se refere; a meta de cada frente fica na
//   faixa do topo (`goalPerBusinessDay`);
// - a cor da célula é a intensidade da produção do dia, numa escala própria
//   de cada linha, em tons suaves de UMA cor por linha, nas três matrizes
//   (Vendas, Implantações e Termos): azul claro na primeira linha (Comercial,
//   Serviços) e verde claro na segunda (Faturável, VCG);
// - só nos Termos, uma linha da Recuperação de Cortados entre as duas, em âmbar claro (pedido do usuário, 07/12/2026:
//   "Está faltando o Recuperação de cortados no resumo por frente. Veja onde mais está faltando e insira"). Quando ela
//   vem (`recoveryLabel`), `services` é Serviços SEM a Recuperação e as três linhas somam o total do dia.

export type DailyMatrixDay = {
  day: string; // AAAA-MM-DD
  services: number;
  vcg: number;
  total: number;
  recovery?: number;
};

// Meta diária de cada frente; `total` só vem quando o Metas.xlsx não abre a
// meta por frente.
export type DailyMatrixGoals = {
  services: number | null;
  vcg: number | null;
  total: number | null;
  recovery?: number | null;
};

export type DailyMatrixInput = {
  servicesLabel: string;
  vcgLabel: string;
  days: DailyMatrixDay[];
  goals: DailyMatrixGoals;
  // Mês (AAAA-MM) a que a meta se refere, o nome dele para exibir e os dias
  // úteis dele. `monthGoal` é a meta total do mês (Metas.xlsx); null sem meta.
  goalMonth: string;
  goalMonthLabel: string;
  businessDays: number;
  monthGoal: number | null;
  // A meta do mês de cada frente (Metas.xlsx), só para a tela dizer "Serviços 215 · VCG 270 ·
  // Total 485" (pedido do usuário, 14/10/2026). O PDF não a lê.
  frontMonthGoals?: { services: number | null; vcg: number | null; recovery?: number | null };
  // A linha da Recuperação de Cortados (só nos Termos). Sem ela, a matriz tem as duas linhas de sempre.
  recoveryLabel?: string;
};

export type MatrixColumn = {
  day: string;
  dd: string;
  weekday: string;
  businessDay: boolean;
  services: number;
  vcg: number;
  recovery: number;
  total: number;
  // A meta do dia (meta do mês ÷ dias úteis). Só nos dias úteis do mês da meta;
  // nos demais, null — sábado e domingo não têm meta.
  goal: number | null;
};

export type MatrixBand = {
  month: string;
  label: string;
  columns: MatrixColumn[];
  totals: { services: number; vcg: number; recovery: number; total: number };
  max: { services: number; vcg: number; recovery: number };
};

const MONTH_NAMES = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];
// Inicial do dia da semana, a partir do domingo.
const WEEKDAY_LETTERS = ["D", "S", "T", "Q", "Q", "S", "S"];

function dayOfWeek(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date).getDay();
}

// Dia útil = segunda a sexta, a mesma regra da meta diária.
export function isBusinessDay(day: string) {
  const weekday = dayOfWeek(day);
  return weekday !== 0 && weekday !== 6;
}

export function monthShortLabel(month: string) {
  const [year, number] = month.split("-").map(Number);
  return year && number ? `${MONTH_NAMES[number - 1]}/${String(year).slice(-2)}` : month;
}

// Agrupa as datas com produção por mês: cada mês é uma faixa da matriz (com o
// próprio total), assim "Todos os meses" não vira uma tabela de 90 colunas.
export function buildDailyMatrix(input: DailyMatrixInput): MatrixBand[] {
  const dayGoal = goalPerBusinessDay(input)?.total ?? null;
  const byMonth = new Map<string, MatrixColumn[]>();
  [...input.days]
    .filter((item) => item.day && item.services + item.vcg + (item.recovery ?? 0) > 0)
    .sort((a, b) => a.day.localeCompare(b.day))
    .forEach((item) => {
      const month = item.day.slice(0, 7);
      const businessDay = isBusinessDay(item.day);
      const columns = byMonth.get(month) ?? [];
      columns.push({
        day: item.day,
        dd: item.day.slice(8, 10),
        weekday: WEEKDAY_LETTERS[dayOfWeek(item.day)],
        businessDay,
        services: item.services,
        vcg: item.vcg,
        recovery: item.recovery ?? 0,
        total: item.services + item.vcg + (item.recovery ?? 0),
        goal: businessDay && month === input.goalMonth ? dayGoal : null,
      });
      byMonth.set(month, columns);
    });
  return [...byMonth].map(([month, columns]) => ({
    month,
    label: monthShortLabel(month),
    columns,
    totals: {
      services: columns.reduce((sum, item) => sum + item.services, 0),
      vcg: columns.reduce((sum, item) => sum + item.vcg, 0),
      recovery: columns.reduce((sum, item) => sum + item.recovery, 0),
      total: columns.reduce((sum, item) => sum + item.total, 0),
    },
    max: {
      services: Math.max(0, ...columns.map((item) => item.services)),
      vcg: Math.max(0, ...columns.map((item) => item.vcg)),
      recovery: Math.max(0, ...columns.map((item) => item.recovery)),
    },
  }));
}

// Quanto cada equipe precisa entregar por dia útil para fechar a meta do mês:
// a meta do mês ÷ os dias úteis do mês. Null quando não há meta.
export type GoalPerBusinessDay = {
  monthGoal: number;
  businessDays: number;
  total: number;
  services: number | null;
  vcg: number | null;
  recovery?: number | null;
};

export function goalPerBusinessDay(
  input: Pick<DailyMatrixInput, "monthGoal" | "businessDays" | "goals">,
): GoalPerBusinessDay | null {
  if (input.monthGoal === null || input.monthGoal <= 0 || input.businessDays <= 0)
    return null;
  return {
    monthGoal: input.monthGoal,
    businessDays: input.businessDays,
    total: input.monthGoal / input.businessDays,
    services: input.goals.services,
    vcg: input.goals.vcg,
    ...(input.goals.recovery === undefined ? {} : { recovery: input.goals.recovery }),
  };
}

// A cor de cada linha: azul claro para a primeira (Comercial, Serviços) e verde
// claro para a segunda (Faturável, VCG), as cores das pílulas dos eixos do gráfico
// de meta. Cada uma tem `accent` (o pontinho da linha), `ink` (a tinta escura da
// mesma cor, para os números e para o texto) e uma escala de sete tons do bem claro
// a um tom claro-médio (a cor misturada com branco; nunca chega ao escuro). Os sete
// tons têm contraste de pelo menos 4,5 com a tinta. A Recuperação de Cortados (só nos Termos) é âmbar claro.
export type MatrixFront = "services" | "vcg" | "recovery";

export const MATRIX_PALETTE: Record<
  MatrixFront,
  { accent: string; ink: string; ramp: string[] }
> = {
  services: {
    accent: "#2F75B5",
    ink: "#122c45",
    ramp: ["#eaf1f8", "#dae6f2", "#c9dbec", "#b8d0e6", "#a8c5e0", "#97bada", "#86afd4"],
  },
  vcg: {
    accent: "#2E8B57",
    ink: "#113521",
    ramp: ["#eaf3ee", "#d9eae1", "#c9e1d3", "#b8d8c6", "#a7ceb8", "#97c5ab", "#86bc9e"],
  },
  recovery: {
    accent: "#D97706",
    ink: "#4a2804",
    ramp: ["#fbf1e6", "#f9e8d5", "#f6ddc1", "#f2d2ad", "#f0c99b", "#edbe87", "#eab374"],
  },
};

// A cor da célula: quanto mais perto do maior valor da linha, mais forte o tom
// (sempre na cor da linha). Sem produção não tem cor.
export function heatColor(
  front: MatrixFront,
  value: number,
  max: number,
): { background: string; color: string } | null {
  if (value <= 0 || max <= 0) return null;
  const palette = MATRIX_PALETTE[front];
  const ramp = palette.ramp;
  const step = Math.min(
    ramp.length - 1,
    Math.max(0, Math.ceil((value / max) * ramp.length) - 1),
  );
  return { background: ramp[step], color: palette.ink };
}

// O vermelho dos dias não úteis: só os números e as letras da data (o dia e a
// inicial do dia da semana), sem fundo.
export const NON_BUSINESS_COLORS = {
  ink: "#dc2626",
  weekdayInk: "#ef4444",
};
