// Troca das matrículas provisórias de venda (926...) pela matrícula real, feita na própria tela do painel
// (pedido do usuário, 21/10/2026: "se, no painel, colocarmos uma caixa para edição destas matrículas de
// venda do VCG... a caixa traz todas as matrículas que começam com 926, tanto do Forms como do Field, e é
// editada por ali mesmo", e, ao ver que a troca ficaria só no navegador dele: "Deve trocar em todos os
// painéis que forem acessados. Não só no meu").
//
// A venda de ligação nova nasce com um número provisório de 11 dígitos (926...) e só vira matrícula real
// (9 dígitos, começando em 1) depois da tratativa; o número provisório não fica guardado em campo nenhum.
// Antes, quem fazia a troca tinha de corrigir a planilha do Forms E a do Field. Agora a troca é um par
// "926... → matrícula real" guardado no servidor (Durable Object, rota /api/matriculas-editadas; só os dois
// números, nenhuma linha de planilha) e aplicado em memória, nas linhas do Forms e do Field, ANTES de qualquer
// conta: Forms e Field passam a ser a mesma venda, o Consulta Cliente a acha, e cards, PDFs, texto e Excel de
// todas as abas já saem com a matrícula nova. Os arquivos do OneDrive não são alterados.
//
// Uma cópia fica no navegador (localStorage) para o painel abrir já com as trocas e para funcionar se o
// servidor estiver fora do ar; a troca feita sem servidor fica "pendente" e é reenviada sozinha.

export type MatriculaEdit = {
  real: string;
  updatedAt: string;
  updatedBy: string;
  // Só no navegador: a troca ainda não chegou ao servidor.
  pending?: boolean;
};
export type MatriculaEdits = Record<string, MatriculaEdit>;

export const MATRICULA_EDITS_ENDPOINT = "/api/matriculas-editadas";
export const MATRICULA_EDITS_STORAGE_KEY =
  "painel-executivo-interior:matriculas-provisorias-trocadas";
export const MATRICULA_EDITS_VERSION = 1;
export const MATRICULA_EDITS_POLL_MS = 30_000;

// Matrícula real: 9 dígitos começando em 1. Qualquer outro número (os 926... de 11 dígitos) é provisório.
export function matriculaDigits(value: unknown) {
  return String(value ?? "").replace(/\D/g, "");
}
export function isRealMatricula(value: string) {
  return /^1\d{8}$/.test(value);
}
export function isProvisionalMatricula(value: string) {
  return Boolean(value) && !isRealMatricula(value);
}

// Aceita só o que o servidor aceitaria: uma provisória (6 a 20 dígitos) trocada por uma real. Qualquer outra coisa
// que venha do armazenamento do navegador ou da resposta do servidor é descartada.
export function sanitizeMatriculaEdits(raw: unknown): MatriculaEdits {
  const edits: MatriculaEdits = {};
  if (!raw || typeof raw !== "object") return edits;
  for (const [original, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{6,20}$/.test(original) || !isProvisionalMatricula(original)) continue;
    if (!value || typeof value !== "object") continue;
    const item = value as Partial<MatriculaEdit>;
    const real = matriculaDigits(item.real);
    if (!isRealMatricula(real)) continue;
    edits[original] = {
      real,
      updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : "",
      updatedBy:
        typeof item.updatedBy === "string" && item.updatedBy
          ? item.updatedBy
          : "Usuário não identificado",
      ...(item.pending ? { pending: true } : {}),
    };
  }
  return edits;
}

// O mapa que as contas usam: "926..." → "1xxxxxxxx".
export function matriculaEditTargets(edits: MatriculaEdits) {
  const targets: Record<string, string> = {};
  for (const [original, edit] of Object.entries(edits)) targets[original] = edit.real;
  return targets;
}

// "1xxxxxxxx" → as 926... que viraram esta matrícula (uma ou, raramente, mais de uma).
export function originalsByReal(edits: MatriculaEdits) {
  const map = new Map<string, string[]>();
  for (const [original, edit] of Object.entries(edits)) {
    map.set(edit.real, [...(map.get(edit.real) ?? []), original]);
  }
  return map;
}

// Devolve as linhas com a matrícula trocada. As linhas sem troca são as mesmas (sem cópia); só a linha trocada é
// copiada, e em TODAS as colunas de matrícula em que a provisória aparece (`columnKeys` são os nomes já
// normalizados das colunas que o painel lê como matrícula).
export function applyMatriculaEdits<T extends Record<string, unknown>>(
  rows: T[],
  edits: Record<string, string>,
  columnKeys: string[],
): T[] {
  if (!Object.keys(edits).length) return rows;
  return rows.map((row) => {
    let copy: T | null = null;
    for (const key of columnKeys) {
      const raw = row[key];
      if (raw === undefined || raw === null || raw === "") continue;
      const current = matriculaDigits(raw);
      const target = current ? edits[current] : undefined;
      if (!target) continue;
      copy ??= { ...row };
      (copy as Record<string, unknown>)[key] = target;
    }
    return copy ?? row;
  });
}

// ---- cópia no navegador ----

export function loadCachedMatriculaEdits(): MatriculaEdits {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(MATRICULA_EDITS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { version?: number; edits?: unknown };
    if (parsed.version !== MATRICULA_EDITS_VERSION) return {};
    return sanitizeMatriculaEdits(parsed.edits);
  } catch {
    return {};
  }
}
export function saveCachedMatriculaEdits(edits: MatriculaEdits) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      MATRICULA_EDITS_STORAGE_KEY,
      JSON.stringify({ version: MATRICULA_EDITS_VERSION, edits }),
    );
  } catch {
    // Sem armazenamento local o painel segue só com o que o servidor devolve.
  }
}

// ---- servidor ----

async function readEdits(response: Response) {
  if (!response.ok) return null;
  const payload = (await response.json()) as { edits?: unknown };
  return sanitizeMatriculaEdits(payload.edits);
}
export async function fetchSharedMatriculaEdits(): Promise<MatriculaEdits | null> {
  try {
    return await readEdits(
      await fetch(MATRICULA_EDITS_ENDPOINT, { cache: "no-store" }),
    );
  } catch {
    return null;
  }
}
export async function saveSharedMatriculaEdit(
  original: string,
  real: string,
): Promise<MatriculaEdits | null> {
  try {
    return await readEdits(
      await fetch(MATRICULA_EDITS_ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ original, real }),
      }),
    );
  } catch {
    return null;
  }
}
export async function removeSharedMatriculaEdit(
  original: string,
): Promise<MatriculaEdits | null> {
  try {
    return await readEdits(
      await fetch(MATRICULA_EDITS_ENDPOINT, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ original }),
      }),
    );
  } catch {
    return null;
  }
}

// O que o painel passa a mostrar depois de falar com o servidor: o que ele devolveu, mais as trocas feitas aqui
// que ainda não chegaram lá (essas ficam "pendentes" e são reenviadas). Uma troca que o servidor já tem não é
// pendente; uma que foi desfeita no servidor por outra pessoa some daqui também.
export function mergeSharedMatriculaEdits(
  server: MatriculaEdits,
  local: MatriculaEdits,
): MatriculaEdits {
  const merged: MatriculaEdits = { ...server };
  for (const [original, edit] of Object.entries(local)) {
    if (edit.pending && !server[original]) merged[original] = edit;
  }
  return merged;
}
