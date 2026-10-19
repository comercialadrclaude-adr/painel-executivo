// Reincidência dos termos (pedido do usuário, 19/10/2026: "Preciso criar mais uma métrica. Quero que traga a
// quantidade de termos reincidentes ativos e cortados. Quando tem reincidência, o termo só fatura com aval da
// gerencia. Deixe-os como faturável mas, traga essa separação com um botão próprio para baixar em excel.
// 'Reincidentes Faturáveis'. Tem que ser duas no mesmo contrato. E, é possível conferir a reincidência pela
// matricula.").
//
// A regra, em uma frase: a matrícula é REINCIDENTE quando tem duas ou mais O.S. de termo (distintas) no
// histórico carregado, e o termo da fila faturável que tem OUTRO MAIS ANTIGO na mesma matrícula é um
// "reincidente faturável". Ele CONTINUA na fila faturável (a pedido: "deixe-os como faturável"); a separação
// só mostra quais dependem do aval da gerência.
//
// Decisões do usuário (19/10/2026, ao ver o PR com as três dúvidas):
//   - Só o termo MAIS NOVO depende do aval ("Mais novo!"): o primeiro termo da matrícula não é reincidência.
//     Com três ou mais termos, valem todos os que vêm depois do primeiro (cada um repete o anterior).
//   - O termo CANCELADO conta como ocorrência anterior ("Conta!"), como o faturado e o isento.
//   - "Corte pedido" entra em CORTADOS ("Cortados").
//
// Detalhes da conta:
//   - O histórico é o de todos os termos lidos, em qualquer mês, cidade ou frente: a reincidência é da
//     matrícula, não do filtro da tela.
//   - Duas linhas da mesma O.S. (aplicações em datas diferentes) contam uma vez: é a mesma O.S., não outra
//     ocorrência.
//   - Cada termo reincidente sai com "2º de 2", "3º de 3"…, para quem confere ver a ordem; as outras O.S. da
//     matrícula vão na própria linha e numa aba à parte.
//   - Ativo ou cortado é a situação da LIGAÇÃO (a matrícula), não do termo: vale a da O.S. mais recente da
//     matrícula que informa a situação (o termo "Sem Status" não traz a dele, mas o irmão traz). A ligação
//     sem situação conhecida em nenhuma O.S. fica em "outras", para as três partes somarem o total.

export type RecurrenceTerm = {
  os: string;
  matricula: string;
  application: Date | null;
  status: string;
  connectionStatus: string;
};

export type RecurrenceSituation = "active" | "cut" | "other";

export type RecurrenceEntry<T extends RecurrenceTerm> = {
  // Só os dígitos da matrícula (a chave de comparação).
  matricula: string;
  // Uma linha por O.S., da mais antiga para a mais nova (sem data de aplicação, por último).
  terms: T[];
  situation: RecurrenceSituation;
  // O texto da situação que decidiu (ex.: "Cortada"); vazio quando nenhuma O.S. da matrícula a informa.
  situationText: string;
};

export type RecurrenceItem<T extends RecurrenceTerm> = {
  term: T;
  entry: RecurrenceEntry<T>;
  // A posição da O.S. entre as da matrícula (1 = a mais antiga; um reincidente é sempre 2 ou mais).
  order: number;
};

export type RecurrenceSummary = {
  terms: number;
  matriculas: number;
  active: number;
  cut: number;
  other: number;
};

// "Duas no mesmo contrato".
export const RECURRENCE_MIN_OS = 2;

export function recurrenceMatricula(value: unknown) {
  return String(value ?? "").replace(/\D/g, "");
}

function plain(value: unknown) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .toUpperCase();
}

export function recurrenceSituationOf(situationText: string): RecurrenceSituation {
  const text = plain(situationText);
  if (!text) return "other";
  // "Cortada" e "Corte Pedido" (o usuário mandou contar o corte pedido como cortado).
  if (text.includes("CORTAD") || text.includes("CORTE")) return "cut";
  // "Ativa" — e não "Inativa" nem "Desativada", que têm "ATIV" no meio da palavra.
  if (/\bATIV/.test(text)) return "active";
  return "other";
}

const applicationTime = (term: RecurrenceTerm) =>
  term.application ? term.application.getTime() : Number.POSITIVE_INFINITY;

export function buildRecurrenceIndex<T extends RecurrenceTerm>(
  allTerms: T[],
): Map<string, RecurrenceEntry<T>> {
  const casesByMatricula = new Map<string, T[]>();
  for (const term of allTerms) {
    const matricula = recurrenceMatricula(term.matricula);
    if (!matricula || !String(term.os ?? "").trim()) continue;
    const cases = casesByMatricula.get(matricula);
    if (cases) cases.push(term);
    else casesByMatricula.set(matricula, [term]);
  }

  const index = new Map<string, RecurrenceEntry<T>>();
  for (const [matricula, cases] of casesByMatricula) {
    const firstByOs = new Map<string, T>();
    for (const term of cases) {
      const current = firstByOs.get(term.os);
      if (!current || applicationTime(term) < applicationTime(current))
        firstByOs.set(term.os, term);
    }
    if (firstByOs.size < RECURRENCE_MIN_OS) continue;
    const terms = [...firstByOs.values()].sort(
      (a, b) =>
        applicationTime(a) - applicationTime(b) || a.os.localeCompare(b.os),
    );
    const informed = [...cases]
      .filter((term) => plain(term.connectionStatus))
      .sort(
        (a, b) =>
          applicationTime(b) - applicationTime(a) || b.os.localeCompare(a.os),
      )[0];
    const situationText = informed ? informed.connectionStatus.trim() : "";
    index.set(matricula, {
      matricula,
      terms,
      situation: recurrenceSituationOf(situationText),
      situationText,
    });
  }
  return index;
}

// Este termo tem outra O.S. mais antiga na mesma matrícula? É o teste de "reincidente" de um termo qualquer
// (da fila, do acumulado do ano…): a mesma regra de recurrentQueueItems, sem montar a lista.
export function isRecurrentTerm<T extends RecurrenceTerm>(
  term: T,
  index: Map<string, RecurrenceEntry<T>>,
) {
  const entry = index.get(recurrenceMatricula(term.matricula));
  return !!entry && entry.terms.findIndex((item) => item.os === term.os) >= 1;
}

// Os termos da fila faturável que repetem uma ocorrência anterior da matrícula (ou seja, têm outra O.S. mais
// antiga na mesma matrícula), com as matrículas juntas.
export function recurrentQueueItems<T extends RecurrenceTerm>(
  queue: T[],
  index: Map<string, RecurrenceEntry<T>>,
): RecurrenceItem<T>[] {
  const items: RecurrenceItem<T>[] = [];
  for (const term of queue) {
    const entry = index.get(recurrenceMatricula(term.matricula));
    if (!entry) continue;
    const position = entry.terms.findIndex((item) => item.os === term.os);
    // O primeiro termo da matrícula (posição 0) não é reincidência: só os que vêm depois dele.
    if (position < 1) continue;
    items.push({ term, entry, order: position + 1 });
  }
  return items.sort(
    (a, b) =>
      a.entry.matricula.localeCompare(b.entry.matricula) ||
      a.order - b.order ||
      a.term.os.localeCompare(b.term.os),
  );
}

export function summarizeRecurrence<T extends RecurrenceTerm>(
  items: RecurrenceItem<T>[],
): RecurrenceSummary {
  const summary: RecurrenceSummary = {
    terms: items.length,
    matriculas: new Set(items.map((item) => item.entry.matricula)).size,
    active: 0,
    cut: 0,
    other: 0,
  };
  for (const item of items) summary[item.entry.situation] += 1;
  return summary;
}

export function recurrenceSituationLabel<T extends RecurrenceTerm>(
  entry: RecurrenceEntry<T>,
) {
  if (entry.situation === "active") return "Ativa";
  if (entry.situation === "cut") return "Cortada";
  return entry.situationText
    ? `Outra (${entry.situationText})`
    : "Sem situação informada";
}
