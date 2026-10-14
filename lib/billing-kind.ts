// A classificação do faturamento de implantações em PARCELA e IMPLANTAÇÃO (pedido do usuário,
// 14/10/2026: "Se o valor da implantação for menor que R$ 600, entra como Parcela, acima desse valor
// entra como implantação mesmo."). A Vem Com A Gente (VCG) cobra a implantação parcelada (em 48x) e a
// parcela custa perto de R$ 30, enquanto a implantação cheia passa de R$ 1.200: o limite de R$ 600 é
// do usuário e é a única definição de parcela do painel (antes era "menos da metade da mediana das
// cobranças carregadas").
//
// Cada MATRÍCULA cai numa classe só, para as duas classes somarem as matrículas da parte onde estão
// (e os valores somarem o valor dela): é Implantação se alguma cobrança dela passa do limite e
// Parcela se todas ficam abaixo. Uma matrícula quase nunca tem as duas (ou paga cheia, ou parcelada),
// então na prática é a classe da cobrança dela.

export const INSTALLMENT_CEILING = 600;

export type BillingKind = "Implantação" | "Parcela";

// Menor que R$ 600 é Parcela; de R$ 600 para cima é Implantação.
export const billingKindOf = (value: number): BillingKind =>
  value < INSTALLMENT_CEILING ? "Parcela" : "Implantação";

export const isInstallmentValue = (value: number) => value > 0 && value < INSTALLMENT_CEILING;

export type BillingKindPart = { connections: number; value: number };
export type BillingKinds = { implantation: BillingKindPart; installment: BillingKindPart };

export const EMPTY_KINDS: BillingKinds = {
  implantation: { connections: 0, value: 0 },
  installment: { connections: 0, value: 0 },
};

// Classifica as cobranças de uma parte (matrícula e valor de cada uma). Cobrança sem matrícula não
// entra na contagem de matrículas (como o número grande ao lado), mas o valor dela entra na classe
// que o próprio valor dá.
export function classifyBilling(entries: { connection: string; value: number }[]): BillingKinds {
  const byConnection = new Map<string, { value: number; full: boolean }>();
  const kinds: BillingKinds = {
    implantation: { connections: 0, value: 0 },
    installment: { connections: 0, value: 0 },
  };
  for (const entry of entries) {
    if (!entry.connection) {
      const part = billingKindOf(entry.value) === "Parcela" ? kinds.installment : kinds.implantation;
      part.value += entry.value;
      continue;
    }
    const current = byConnection.get(entry.connection) ?? { value: 0, full: false };
    current.value += entry.value;
    current.full = current.full || billingKindOf(entry.value) === "Implantação";
    byConnection.set(entry.connection, current);
  }
  for (const item of byConnection.values()) {
    const part = item.full ? kinds.implantation : kinds.installment;
    part.connections += 1;
    part.value += item.value;
  }
  return kinds;
}

// A soma de duas partes (o total é "neste mês" + "meses anteriores").
export const addKinds = (a: BillingKinds, b: BillingKinds): BillingKinds => ({
  implantation: {
    connections: a.implantation.connections + b.implantation.connections,
    value: a.implantation.value + b.implantation.value,
  },
  installment: {
    connections: a.installment.connections + b.installment.connections,
    value: a.installment.value + b.installment.value,
  },
});
