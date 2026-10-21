// Termos que nunca vão faturar (pedido do usuário, 21/10/2026, com o Excel "Termos que não faturam": "Temos
// que tirar eles da lista de termos faturáveis para que não fiquemos enviando eles para a comissão e eles
// sempre dando a mesma resposta.").
//
// São termos que estavam na fila faturável (Liberados para faturar), foram mandados à comissão e voltaram
// com a mesma resposta: não faturam. Cada um entra no painel como termo ISENTO, com o motivo "Não fatura
// (análise da comissão)" (buildTermCases): sai da fila faturável, dos Liberados, dos Futuros, dos
// Reincidentes, da previsão e dos Excel dessas listas, e aparece em Isentos e no gráfico Motivos de Isenção.
// Os totais de termos aplicados não mudam: o termo foi aplicado, só não é cobrável.
//
// A chave é o número da O.S. (a coluna "Nº O.S." do Excel dos faturáveis), na mesma forma de termOsKey (só
// dígitos). `comparison` e `commission` guardam o que o usuário anotou na planilha, para quem conferir a
// lista; não mudam nenhum número. Termo novo que a comissão responder que não fatura entra aqui, com o
// arquivo que o usuário mandar.

export type NonBillingTerm = {
  os: string;
  matricula: string;
  // "Comparativo" da planilha (o que a comissão encontrou).
  comparison: string;
  // "Status - Comissão" da planilha, quando a comissão já respondeu.
  commission: string;
};

export const NON_BILLING_TERMS: NonBillingTerm[] = [
  { os: "776573", matricula: "103475816", comparison: "LOTE - ATIVA", commission: "PROCEDENTE" },
  { os: "2620777", matricula: "101859714", comparison: "SEM NILA", commission: "" },
  { os: "359754", matricula: "102736425", comparison: "SEM NILA", commission: "" },
  { os: "359755", matricula: "102736432", comparison: "SEM NILA", commission: "" },
  { os: "2414189", matricula: "100898036", comparison: "SEM NILA", commission: "" },
  { os: "2633173", matricula: "100831949", comparison: "SEM NILA", commission: "" },
  { os: "2742535", matricula: "101429659", comparison: "SEM NILA", commission: "" },
  { os: "2660361", matricula: "103006940", comparison: "SEM NILA", commission: "" },
];

// As O.S. da lista, para o painel marcar o termo (buildTermCases).
export const NON_BILLING_TERM_OS: ReadonlySet<string> = new Set(
  NON_BILLING_TERMS.map((term) => term.os),
);
