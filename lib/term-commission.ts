// Arquivo semanal da Comissão ("DIM PREVISTO", aba COBRAR). Pedido do usuário, 16/12/2026: a Comissão manda toda
// quinta-feira a lista dos termos com a decisão dela (FATURAR ou NÃO FATURAR) e o motivo; o painel lê a pasta com
// esse arquivo para não reanalisar o termo que já tem decisão.
//
// Decisões do usuário, ao ver o cruzamento com o faturamento da Leste:
//   - O termo que a Comissão manda FATURAR aparece como faturável (Liberados), com a observação "Reincidente" quando
//     ele é reincidente (pela Comissão ou pelo histórico da matrícula): a Comissão já deu o aval.
//   - O VALOR é sempre o do faturamento real. O valor do arquivo da Comissão é uma previsão e pode mudar, então não
//     é lido nem mostrado em nenhum número.
//   - A decisão NÃO FATURAR é só informada (coluna do Excel): não tira o termo da fila, porque grande parte dela é
//     pendência (ex.: "LOTE - CORTADA", falta cadastro) que ainda pode virar faturável.
// A chave é o número da O.S. (a mesma de termOsKey: só dígitos, sem zeros à esquerda).

export type CommissionDecision = "FATURAR" | "NAO_FATURAR" | "";

export type CommissionEntry = {
  os: string;
  decision: CommissionDecision;
  status: string;
  motive: string;
  classification: string;
  reincident: boolean;
};

type CommissionRow = Record<string, unknown>;

const plain = (value: unknown) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .toUpperCase();

function pick(row: CommissionRow, ...keys: string[]) {
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && value !== null && String(value).trim() !== "")
      return String(value).trim();
  }
  return "";
}

export function commissionOsKey(value: unknown) {
  return String(value ?? "")
    .split("/")[0]
    .replace(/\D/g, "")
    .replace(/^0+(?=\d)/, "");
}

export function commissionDecisionOf(value: unknown): CommissionDecision {
  const text = plain(value);
  if (text === "FATURAR") return "FATURAR";
  if (text === "NAO FATURAR") return "NAO_FATURAR";
  return "";
}

// Os nomes das colunas chegam normalizados (maiúsculas, sem acento nem pontuação), como em toda linha lida.
export function buildCommissionIndex(
  rows: CommissionRow[],
): Map<string, CommissionEntry> {
  const index = new Map<string, CommissionEntry & { modified: number }>();
  for (const row of rows) {
    const os = commissionOsKey(pick(row, "NUMERO OS", "N O S"));
    if (!os) continue;
    const modified = Number(row.__FILE_MODIFIED ?? 0) || 0;
    const current = index.get(os);
    // O arquivo modificado por último vale (a Comissão manda um novo toda semana).
    if (current && current.modified > modified) continue;
    const classification = pick(row, "VALID PREVISTO");
    const majority = pick(row, "STTS MAJ");
    index.set(os, {
      os,
      decision: commissionDecisionOf(pick(row, "FAT N FAT")),
      status: pick(row, "RECALIB STATUS", "STATUS"),
      motive: pick(row, "RECALIB MOTIVO", "MOTIVO STATUS"),
      classification,
      reincident:
        plain(classification).startsWith("REINCIDENTE") ||
        plain(majority).startsWith("REINCIDENTE"),
      modified,
    });
  }
  return index;
}

// O termo foi liberado pela Comissão para faturar.
export function isCommissionReleased(
  os: string,
  index: Map<string, CommissionEntry>,
) {
  return index.get(commissionOsKey(os))?.decision === "FATURAR";
}

// Observação do termo na lista: "Reincidente" quando a Comissão ou o histórico da matrícula dizem que é.
export function commissionObservation(
  os: string,
  index: Map<string, CommissionEntry>,
  recurrentByHistory: boolean,
) {
  const entry = index.get(commissionOsKey(os));
  return recurrentByHistory || entry?.reincident ? "Reincidente" : "";
}

export function commissionDecisionLabel(entry: CommissionEntry | undefined) {
  if (!entry) return "Sem decisão da Comissão";
  if (entry.decision === "FATURAR") return "Faturar";
  if (entry.decision === "NAO_FATURAR") return "Não faturar";
  return "Sem decisão da Comissão";
}
