// Os formatos e a conta da meta que o PDF e o texto do "Copiar/Baixar Resumo"
// usam em comum: os dois leem os mesmos dados e escrevem cada número do mesmo
// jeito, então um nunca destoa do outro.

export const number = (value: number) => Math.round(value).toLocaleString("pt-BR");

export const currency = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const decimal = (value: number) =>
  value.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

export const percent = (value: number, digits = 1) =>
  `${(value * 100).toLocaleString("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;

// Quanto falta para o total chegar à meta: em quantidade e em % da meta.
export const missingToGoal = (total: number, goal: number | null) =>
  goal === null || goal <= 0
    ? { goal: "Sem meta", missing: "—", share: "—" }
    : total >= goal
      ? { goal: number(goal), missing: "0", share: "Meta atingida" }
      : {
          goal: number(goal),
          missing: number(goal - total),
          share: percent((goal - total) / goal),
        };

// O nome da frente dos Termos que tem linha própria no quadro Resultado dos PDFs e no texto do WhatsApp (07/12/2026).
export const RECOVERY_LABEL = "Recuperação de Cortados";
