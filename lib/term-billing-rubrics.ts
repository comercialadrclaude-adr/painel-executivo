// Faturamento de termos pelo Serviço Avulso (pedido do usuário, 30/12/2026: "ao invés de puxar o faturamento de termos
// pelo arquivo histórico, puxe do arquivo serviços avulsos"; "você só vai somar o que aparecer ali. Apareceu a rúbrica,
// tá faturado, você soma"). Toda linha do Serviço Avulso com uma destas rubricas é faturamento de termo, tenha ou não um
// termo aplicado localizado no painel.

export const TERM_BILLING_RUBRICS = [
  "ACRESCIMOS POR REINCIDENCIA",
  "ACRÉSCIMOS MANDADO JUDICIAL",
  'BY-PASS NO RAMAL 1" CIP',
  'BY-PASS NO RAMAL 1/2" CIP',
  'BY-PASS NO RAMAL 1/2" RES',
  'BY-PASS NO RAMAL 3/4" CIP',
  'BY-PASS NO RAMAL 3/4" RES',
  "COBRANCA RETROATIVA AGUA E/OU ESGOTO",
  "COBRANÇA RETROATIVA DE AGUA E ESGOTO - IRREG.",
  "DERIVACAO DE INSTALACAO PREDIAL CIP",
  "DERIVACAO DE INSTALACAO PREDIAL RES",
  "DIFERENCA CONSUMO AGUA",
  "DIFERENCA CONSUMO ESGOTO",
  "INFRACAO NAO PREVISTA CIP",
  "INFRACAO NAO PREVISTA RES",
  "INTERCALACAO DE DISPOSITIVO CIP",
  "INTERCONEXAO DE SISTEMAS CIP",
  "INTERCONEXAO DE SISTEMAS RES",
  "INTERV. NAS INST. DE AGUA EM AREAS PUBLICAS RES",
  "IRREGULARIDADE NA LIGACAO DE ESGOTO",
  'LIG. AS REDES PUB. DE AGUA E INTERV. 3/4" RES',
  "NAO CUMPRIMENTO DE INTIMACAO CIP",
  "NAO CUMPRIMENTO DE INTIMACAO RES",
  'VIOLACAO DO CORTE - 1/2" CIP',
  'VIOLACAO DO CORTE - 1/2" RES',
  'VIOLACAO DO CORTE - 3/4" CIP',
  'VIOLACAO DO CORTE - 3/4" RES',
  "VIOLACAO DO LACRE CIP",
  "VIOLACAO DO LACRE RES",
  'VIOLACAO OU RETIRADA DE HD 1/2" CIP',
  'VIOLACAO OU RETIRADA DE HD 1/2" RES',
  'VIOLACAO OU RETIRADA DE HD 3/4" RES',
];

// Comparação sem acento, sem pontuação e sem diferença de maiúscula: o nome tem de ser o mesmo, inteiro.
function rubricKey(value: unknown) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .toUpperCase();
}

const RUBRIC_KEYS = new Set(TERM_BILLING_RUBRICS.map(rubricKey));

export function isTermBillingRubric(value: unknown) {
  return RUBRIC_KEYS.has(rubricKey(value));
}

// Uma linha do Serviço Avulso já lida pelo painel. month é a Referência de Leitura ("aaaa-mm").
export type TermChargeLine = {
  connection: string;
  month: string;
  value: number;
  city: string;
  rubric: string;
  file: string;
};

export type TermCharge = {
  connection: string;
  month: string;
  value: number;
  city: string;
  rubrics: string[];
  files: string[];
};

// Uma cobrança por matrícula e referência: as linhas da mesma matrícula no mês somam.
export function groupTermCharges(lines: TermChargeLine[]): TermCharge[] {
  const charges = new Map<string, TermCharge>();
  lines.forEach((line, index) => {
    if (!line.month) return;
    const key = `${line.connection || `sem-matricula-${index}`}|${line.month}`;
    const charge = charges.get(key) ?? {
      connection: line.connection,
      month: line.month,
      value: 0,
      city: line.city,
      rubrics: [],
      files: [],
    };
    charge.value += line.value;
    if (line.rubric && !charge.rubrics.includes(line.rubric)) charge.rubrics.push(line.rubric);
    if (line.file && !charge.files.includes(line.file)) charge.files.push(line.file);
    charges.set(key, charge);
  });
  return [...charges.values()].sort((a, b) => a.month.localeCompare(b.month));
}

type ChargeableTerm = {
  os: string;
  matricula: string;
  application: Date | null;
  status: string;
  billed: boolean;
};

const monthOf = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

// Liga cada cobrança a um termo pela matrícula (o Serviço Avulso não tem número de O.S.): um termo aplicado até o mês da
// cobrança, primeiro o que ainda não foi faturado, depois o que não está cancelado e, entre esses, o mais recente. A
// cobrança sem termo continua somando no faturamento, só não marca nenhum termo.
export function assignTermCharges<T extends ChargeableTerm>(charges: TermCharge[], terms: T[]) {
  const digits = (value: string) => value.replace(/\D/g, "");
  const byConnection = new Map<string, T[]>();
  terms.forEach((term) => {
    const connection = digits(term.matricula);
    if (!connection || !term.application) return;
    const list = byConnection.get(connection);
    if (list) list.push(term);
    else byConnection.set(connection, [term]);
  });
  // O primeiro mês cobrado de cada termo é o que fica nele.
  const billedTerms = new Map<T, TermCharge>();
  const rows = charges.map((charge) => {
    const candidates = (byConnection.get(digits(charge.connection)) ?? []).filter(
      (term) => monthOf(term.application!) <= charge.month,
    );
    const rank = (term: T) =>
      (term.billed || billedTerms.has(term) ? 2 : 0) + (term.status === "Cancelado" ? 1 : 0);
    const term = [...candidates].sort(
      (a, b) => rank(a) - rank(b) || b.application!.getTime() - a.application!.getTime(),
    )[0];
    if (term && !term.billed && !billedTerms.has(term)) billedTerms.set(term, charge);
    return { charge, term };
  });
  return { rows, billedTerms };
}
