// A ponte entre a Base Faturável e as Implantações (pedido do usuário, 08/10/2026:
// "os números devem conversar entre si"). Os dois lados medem universos diferentes,
// então nenhum número muda: cada lado só ganha uma abertura que mostra onde está
// o que o outro conta, e as partes somam o número do card.
//
// 1. Faturadas da Base, por onde está a implantação da matrícula (BilledPlace):
//
//      inPeriodBilled  implantada no período e Faturada nas Implantações
//      inPeriodOther   implantada no período, mas NÃO Faturada nas Implantações (a
//                      cobrança é de um mês posterior ao selecionado, que as
//                      Implantações não olham, ou a evidência de Social difere)
//      before          implantação finalizada antes do período
//      after           implantação finalizada depois do período
//      none            sem implantação finalizada nos meses lidos
//
// 2. Clientes sem cadastro da VCG, pela origem da O.S. (WithoutRegistrationOrigin):
//
//      monthlyBills    já tem nota fiscal mensal emitida (a matrícula já foi
//                      faturada antes, mesmo sem titular válido)
//      projectVcg      O.S. do Projeto VCG, aguardando a tratativa cadastral
//      other           o resto
//
// 3. Cada situação das Implantações da VCG, dentro e fora da Base Faturável
//    (a conta é feita no painel com countImplantationSituations, a mesma dos cards).
export type BilledPlace =
  | "inPeriodBilled"
  | "inPeriodOther"
  | "before"
  | "after"
  | "none";

export type BilledSplit = Record<BilledPlace, number> & { total: number };

export const BILLED_PLACE_LABEL: Record<BilledPlace, string> = {
  inPeriodBilled: "Implantada no período e Faturada nas Implantações",
  inPeriodOther: "Implantada no período, mas não Faturada nas Implantações",
  before: "Implantada antes do período",
  after: "Implantada depois do período",
  none: "Sem implantação finalizada",
};

// `implantedInPeriod` tem uma entrada por matrícula implantada no período: verdadeira
// quando as Implantações a contam como Faturada (e não Social). `finalizedMonth` é o
// mês (AAAA-MM) da última Ligação de Água finalizada da matrícula, ou vazio quando
// não houve. `month` é o mês selecionado ("all" = todos os meses lidos).
export function billedPlace(
  connection: string,
  implantedInPeriod: ReadonlyMap<string, boolean>,
  finalizedMonth: string,
  month: string,
): BilledPlace {
  if (connection && implantedInPeriod.has(connection))
    return implantedInPeriod.get(connection) ? "inPeriodBilled" : "inPeriodOther";
  if (!finalizedMonth) return "none";
  if (month === "all") return "inPeriodOther";
  if (finalizedMonth < month) return "before";
  if (finalizedMonth > month) return "after";
  // Implantada no mês, mas fora das Implantações do painel (outra frente/equipe).
  return "inPeriodOther";
}

export function splitBilledFaturables(
  records: Iterable<{ connection: string; finalizedMonth: string }>,
  implantedInPeriod: ReadonlyMap<string, boolean>,
  month: string,
): BilledSplit {
  const split: BilledSplit = {
    inPeriodBilled: 0,
    inPeriodOther: 0,
    before: 0,
    after: 0,
    none: 0,
    total: 0,
  };
  for (const record of records) {
    split[
      billedPlace(
        record.connection,
        implantedInPeriod,
        record.finalizedMonth,
        month,
      )
    ] += 1;
    split.total += 1;
  }
  return split;
}

export type WithoutRegistrationOrigin = "monthlyBills" | "projectVcg" | "other";

export type WithoutRegistrationSplit = Record<WithoutRegistrationOrigin, number> & {
  total: number;
  // As notas mensais em aberto das matrículas de `monthlyBills`.
  monthlyBillsValue: number;
  monthlyBillsOldest: string;
};

export const WITHOUT_REGISTRATION_LABEL: Record<WithoutRegistrationOrigin, string> = {
  monthlyBills: "Com conta mensal já emitida",
  projectVcg: "Projeto VCG, aguardando tratativa",
  other: "Outras origens",
};

export type ImplantationMarks = {
  projectVcg: boolean;
  bills: { count: number; value: number; oldest: string } | null;
};

// Cada matrícula cai numa origem só: a conta mensal já emitida vem primeiro (é a
// prova de que a matrícula já foi faturada), depois o Projeto VCG.
export function withoutRegistrationOrigin(
  marks: ImplantationMarks | undefined,
): WithoutRegistrationOrigin {
  if (marks?.bills) return "monthlyBills";
  if (marks?.projectVcg) return "projectVcg";
  return "other";
}

export function splitWithoutRegistration(
  connections: Iterable<string>,
  marksByConnection: ReadonlyMap<string, ImplantationMarks>,
): WithoutRegistrationSplit {
  const split: WithoutRegistrationSplit = {
    monthlyBills: 0,
    projectVcg: 0,
    other: 0,
    total: 0,
    monthlyBillsValue: 0,
    monthlyBillsOldest: "",
  };
  for (const connection of connections) {
    const marks = marksByConnection.get(connection);
    const origin = withoutRegistrationOrigin(marks);
    split[origin] += 1;
    split.total += 1;
    if (origin === "monthlyBills" && marks?.bills) {
      split.monthlyBillsValue = Number(
        (split.monthlyBillsValue + marks.bills.value).toFixed(2),
      );
      if (
        marks.bills.oldest &&
        (!split.monthlyBillsOldest || marks.bills.oldest < split.monthlyBillsOldest)
      )
        split.monthlyBillsOldest = marks.bills.oldest;
    }
  }
  return split;
}

// "2024-03" → "03/2024".
export function monthReferenceLabel(reference: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(reference);
  return match ? `${match[2]}/${match[1]}` : reference;
}

// O quadro único da ponte (pedido do usuário, 08/10/2026: "não estou vendo a conexão
// entre os faturáveis e as implantações"). Cada matrícula da Base Faturável é lida
// pelos dois lados: a caixinha em que ela está na Base (linhas) e a situação dela nas
// Implantações da VCG do período (colunas). A matrícula que não é implantação da VCG no
// período fica na coluna `outside`. As linhas somam as caixinhas da Base, e o que as
// Implantações da VCG têm fora da Base completa as colunas.
export type ImplantationSituation =
  | "billed"
  | "social"
  | "backlog"
  | "withoutRegistration";

export type BaseBox = "billed" | "social" | "ownerChange" | "backlog";

export const IMPLANTATION_SITUATIONS: {
  key: ImplantationSituation;
  label: string;
}[] = [
  { key: "billed", label: "Faturadas" },
  { key: "social", label: "Social" },
  { key: "backlog", label: "Backlog" },
  { key: "withoutRegistration", label: "Sem cadastro" },
];

export const BASE_BOXES: { key: BaseBox; label: string }[] = [
  { key: "billed", label: "Faturadas" },
  { key: "social", label: "Social" },
  { key: "ownerChange", label: "Troca de titularidade" },
  { key: "backlog", label: "Backlog" },
];

export type BridgeRow = Record<ImplantationSituation | "outside", number> & {
  total: number;
};

export type BaseImplantationBridge = {
  rows: Record<BaseBox, BridgeRow>;
  baseTotal: BridgeRow;
};

const emptyBridgeRow = (): BridgeRow => ({
  billed: 0,
  social: 0,
  backlog: 0,
  withoutRegistration: 0,
  outside: 0,
  total: 0,
});

// `situationByConnection` tem uma entrada por matrícula implantada pela VCG no período,
// com a situação dela nas Implantações (a mesma conta dos cards).
export function buildBaseImplantationBridge(
  items: Iterable<{ connection: string; box: BaseBox }>,
  situationByConnection: ReadonlyMap<string, ImplantationSituation>,
): BaseImplantationBridge {
  const bridge: BaseImplantationBridge = {
    rows: {
      billed: emptyBridgeRow(),
      social: emptyBridgeRow(),
      ownerChange: emptyBridgeRow(),
      backlog: emptyBridgeRow(),
    },
    baseTotal: emptyBridgeRow(),
  };
  for (const item of items) {
    const column: ImplantationSituation | "outside" = item.connection
      ? (situationByConnection.get(item.connection) ?? "outside")
      : "outside";
    bridge.rows[item.box][column] += 1;
    bridge.rows[item.box].total += 1;
    bridge.baseTotal[column] += 1;
    bridge.baseTotal.total += 1;
  }
  return bridge;
}

// As Faturadas de uma frente (o card das Implantações) contra as cobranças lançadas no mês
// (a linha "faturado neste mês"): são duas bases e coincidem quando toda implantação
// Faturada tem cobrança na referência do mês. Quando uma foi cobrada só ANTES do mês
// (ou só no arquivo antigo de Faturamento Implantação), ela é Faturada no card e não tem
// cobrança no mês. Em out/26 (VCG): 6 Faturadas = 5 com cobrança em out/26 + 1 cobrada
// antes. Pedido do usuário, 09/10/2026: "Pode deixar os dois iguais" e, ao ver que o
// número seguia estranho, "Não mexa na regra mas ... tem que está explicando sempre".
//
//      inMonth   tem cobrança na referência do mês (é a linha "faturado neste mês")
//      earlier   sem cobrança no mês, mas cobrada em referência ANTERIOR (Serviço Avulso)
//      other     sem cobrança no Serviço Avulso até o mês (só o Faturamento Implantação)
//
// `outside` = earlier + other, e inMonth + outside = total (o número do card).
// `chargedThroughMonth` são as matrículas com cobrança no Serviço Avulso até o mês
// (inclusive); sem ele, tudo o que não é do mês cai em `other`.
export function splitBilledByMonthCharge(
  billedConnections: Iterable<string>,
  chargedInMonth: ReadonlySet<string>,
  chargedThroughMonth: ReadonlySet<string> = new Set(),
) {
  let inMonth = 0;
  let earlier = 0;
  let other = 0;
  for (const connection of billedConnections) {
    if (connection && chargedInMonth.has(connection)) inMonth += 1;
    else if (connection && chargedThroughMonth.has(connection)) earlier += 1;
    else other += 1;
  }
  return {
    inMonth,
    earlier,
    other,
    outside: earlier + other,
    total: inMonth + earlier + other,
  };
}
