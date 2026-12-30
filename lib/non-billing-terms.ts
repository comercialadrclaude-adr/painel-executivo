import { codedKey } from "@/lib/coded-key";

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
  { os: "9000001", matricula: "109000052", comparison: "LOTE - ATIVA", commission: "PROCEDENTE" },
  { os: "9000002", matricula: "109000006", comparison: "SEM NILA", commission: "" },
  { os: "9000003", matricula: "109000008", comparison: "SEM NILA", commission: "" },
  { os: "9000004", matricula: "109000009", comparison: "SEM NILA", commission: "" },
  { os: "9000005", matricula: "109000002", comparison: "SEM NILA", commission: "" },
  { os: "9000006", matricula: "109000001", comparison: "SEM NILA", commission: "" },
  { os: "9000007", matricula: "109000004", comparison: "SEM NILA", commission: "" },
  { os: "9000008", matricula: "109000018", comparison: "SEM NILA", commission: "" },
];

// As O.S. da lista, para o painel marcar o termo (buildTermCases).
// O número real de cada O.S. não fica no código: a lista acima traz códigos (9000001 a 9000008) e estas são as chaves
// embaralhadas dos números reais, na mesma ordem (lib/coded-key.ts). O.S. nova entra com um código novo na lista e a
// chave dela aqui.
const NON_BILLING_TERM_KEYS: ReadonlySet<string> = new Set([
  "8132f771500c7",
  "150ad7ebe08a54",
  "1ca50812ace097",
  "8c244289c3ecc",
  "3d65c0cd8f340",
  "f40462fbe4f46",
  "fec636f8f0cc4",
  "784920a6fc098",
]);

class CodedTermSet extends Set<string> {
  has(os: string) {
    return super.has(os) || NON_BILLING_TERM_KEYS.has(codedKey(os));
  }
}

export const NON_BILLING_TERM_OS: ReadonlySet<string> = new CodedTermSet(
  NON_BILLING_TERMS.map((term) => term.os),
);
