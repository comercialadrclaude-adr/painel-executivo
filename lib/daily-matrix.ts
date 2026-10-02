// A produção por dia em matriz — os dias nas colunas, uma linha para cada
// frente — usada pelo painel e pelo PDF a partir deste mesmo modelo, para os
// dois mostrarem exatamente as mesmas células.
//
// Regras:
// - só entram datas em que alguma frente produziu;
// - sábado e domingo são dias não úteis: ficam em vermelho e NÃO têm meta;
// - a meta diária (meta do mês ÷ dias úteis do mês) só existe nos dias úteis
//   do mês a que a meta se refere;
// - a cor da célula é a intensidade da produção do dia, numa escala própria
//   de cada linha (azul para Comercial/Serviços, verde para VCG/Faturável).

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
  // Só nos dias úteis do mês da meta; nos demais, tudo null.
  goal: DailyMatrixGoals;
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

const NO_GOAL: DailyMatrixGoals = { services: null, vcg: null, total: null };

// Agrupa as datas com produção por mês: cada mês é uma faixa da matriz (com o
// próprio total), assim "Todos os meses" não vira uma tabela de 90 colunas.
export function buildDailyMatrix(input: DailyMatrixInput): MatrixBand[] {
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
        goal: businessDay && month === input.goalMonth ? input.goals : NO_GOAL,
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

// As linhas de meta da matriz: uma por frente com meta; sem meta por frente,
// a linha única do total (quando o Metas.xlsx só traz o total do indicador).
export function goalRows(input: Pick<DailyMatrixInput, "goals" | "servicesLabel" | "vcgLabel">) {
  const rows: { key: "services" | "vcg" | "total"; label: string }[] = [];
  if (input.goals.services !== null)
    rows.push({ key: "services", label: input.servicesLabel });
  if (input.goals.vcg !== null) rows.push({ key: "vcg", label: input.vcgLabel });
  if (input.goals.total !== null) rows.push({ key: "total", label: "Total" });
  return rows;
}

// Escalas de calor, do claro ao escuro. Azul para Comercial/Serviços e verde
// para Faturável/VCG — as cores que o painel usa para as duas frentes.
const HEAT_RAMPS = {
  services: ["#cde2fb", "#9ec5f4", "#6da7ec", "#3987e5", "#256abf", "#184f95", "#0d366b"],
  vcg: ["#d1fae5", "#a7f3d0", "#6ee7b7", "#34d399", "#047857", "#065f46", "#064e3b"],
};
const HEAT_INK = { dark: "#0b1f3a", light: "#ffffff" };

// A cor da célula: quanto mais perto do maior valor da linha, mais escura.
// Sem produção não tem cor.
export function heatColor(
  front: "services" | "vcg",
  value: number,
  max: number,
): { background: string; color: string } | null {
  if (value <= 0 || max <= 0) return null;
  const ramp = HEAT_RAMPS[front];
  const step = Math.min(
    ramp.length - 1,
    Math.max(0, Math.ceil((value / max) * ramp.length) - 1),
  );
  return {
    background: ramp[step],
    color: step >= 4 ? HEAT_INK.light : HEAT_INK.dark,
  };
}

// O vermelho dos dias não úteis.
export const NON_BUSINESS_COLORS = {
  headBackground: "#dc2626",
  headColor: "#ffffff",
  cellBackground: "#fee2e2",
  ring: "#dc2626",
};
