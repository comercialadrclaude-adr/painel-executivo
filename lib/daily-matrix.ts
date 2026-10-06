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
//   de cada linha; a matriz inteira tem UMA cor só, a do indicador (azul para
//   Vendas, verde para Implantações e azul-turquesa para Termos, as cores de
//   destaque dos cards de meta), em tons suaves para não cansar o olhar.

// De qual indicador é a matriz; é ele que dá a cor.
export type MatrixIndicator = "sales" | "implantation" | "terms";

export type DailyMatrixDay = {
  day: string; // AAAA-MM-DD
  services: number;
  vcg: number;
  total: number;
};

// Meta diária de cada frente; `total` só vem quando o Metas.xlsx não abre a
// meta por frente.
export type DailyMatrixGoals = {
  services: number | null;
  vcg: number | null;
  total: number | null;
};

export type DailyMatrixInput = {
  indicator: MatrixIndicator;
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
};

export type MatrixColumn = {
  day: string;
  dd: string;
  weekday: string;
  businessDay: boolean;
  services: number;
  vcg: number;
  total: number;
  // A meta do dia (meta do mês ÷ dias úteis). Só nos dias úteis do mês da meta;
  // nos demais, null — sábado e domingo não têm meta.
  goal: number | null;
};

export type MatrixBand = {
  month: string;
  label: string;
  columns: MatrixColumn[];
  totals: { services: number; vcg: number; total: number };
  max: { services: number; vcg: number };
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
    .filter((item) => item.day && item.services + item.vcg > 0)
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
        total: item.services + item.vcg,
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
      total: columns.reduce((sum, item) => sum + item.total, 0),
    },
    max: {
      services: Math.max(0, ...columns.map((item) => item.services)),
      vcg: Math.max(0, ...columns.map((item) => item.vcg)),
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
  };
}

// A cor de cada indicador: a de destaque dos cards de meta (`accent`), uma escala
// de sete tons do bem claro a um tom médio (a cor de destaque misturada com branco;
// nunca chega ao escuro), a tinta escura da mesma cor para os números e o tom claro
// das faixas e dos contornos. Os sete tons têm contraste de pelo menos 4,5 com a tinta.
export const MATRIX_PALETTE: Record<
  MatrixIndicator,
  { accent: string; ink: string; tint: string; ring: string; ramp: string[] }
> = {
  sales: {
    accent: "#2F75B5",
    ink: "#122c45",
    tint: "#f0f7fd",
    ring: "#bcd3e7",
    ramp: ["#e6eef6", "#d1e1ef", "#bcd3e7", "#a8c5e0", "#93b7d9", "#7ea9d1", "#699cca"],
  },
  implantation: {
    accent: "#2E8B57",
    ink: "#113521",
    tint: "#f0f8f3",
    ring: "#bcdac9",
    ramp: ["#e6f1eb", "#d1e5da", "#bcdac9", "#a7ceb8", "#92c3a8", "#7db797", "#69ab86"],
  },
  terms: {
    accent: "#17C7B5",
    ink: "#094c45",
    tint: "#eefbf9",
    ring: "#b5ede7",
    ramp: ["#e3f8f6", "#ccf3ef", "#b5ede7", "#9ee7e0", "#86e2d9", "#6fdcd1", "#58d7ca"],
  },
};

// A cor da célula: quanto mais perto do maior valor da linha, mais forte o tom
// (sempre na cor do indicador). Sem produção não tem cor.
export function heatColor(
  indicator: MatrixIndicator,
  value: number,
  max: number,
): { background: string; color: string } | null {
  if (value <= 0 || max <= 0) return null;
  const palette = MATRIX_PALETTE[indicator] ?? MATRIX_PALETTE.sales;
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
