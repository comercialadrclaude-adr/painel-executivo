"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { isRealMatricula, matriculaDigits } from "@/lib/provisional-matricula";

// A caixa de troca das matrículas provisórias de venda (pedido do usuário, 21/10/2026): lista todas as
// matrículas 926... das vendas VCG do Forms e do Field, e cada uma é trocada pela matrícula real ali mesmo. A
// troca é compartilhada (vale para todo navegador que abrir o painel) e é aplicada antes de qualquer conta;
// quem decide e guarda é o painel (dashboard-client.tsx), aqui só fica o desenho e a conferência do que foi digitado.

export type ProvisionalEditorEntry = {
  matricula: string;
  sources: Array<"Forms" | "Field">;
  date: Date | null;
  team: string;
  city: string;
};
export type ProvisionalEditorEdit = {
  real: string;
  updatedAt: string;
  updatedBy: string;
  pending?: boolean;
};

const PAGE_SIZE = 15;

const sourceLabel = (sources: ProvisionalEditorEntry["sources"]) =>
  sources.length === 2 ? "Forms e Field" : (sources[0] ?? "—");

function dayLabel(date: Date | null) {
  return date ? date.toLocaleDateString("pt-BR") : "—";
}
function stamp(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export function ProvisionalMatriculaEditor({
  pending,
  edited,
  unused,
  realSources,
  realOriginals,
  message,
  onSave,
  onUndo,
}: {
  pending: ProvisionalEditorEntry[];
  edited: Array<ProvisionalEditorEntry & { edit: ProvisionalEditorEdit }>;
  unused: Array<{ original: string; edit: ProvisionalEditorEdit }>;
  // Em que fonte já existe uma venda com cada matrícula real.
  realSources: Record<string, Array<"Forms" | "Field">>;
  // Quais 926... já foram trocadas por cada matrícula real.
  realOriginals: Record<string, string[]>;
  message: string | null;
  onSave: (original: string, real: string) => Promise<boolean>;
  onUndo: (original: string) => Promise<boolean>;
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);

  const term = matriculaDigits(search);
  const filtered = term
    ? pending.filter((entry) => entry.matricula.includes(term))
    : pending;
  const visible = showAll ? filtered : filtered.slice(0, PAGE_SIZE);

  const warningFor = (original: string, real: string) => {
    if (!isRealMatricula(real)) return null;
    const others = (realOriginals[real] ?? []).filter((item) => item !== original);
    if (others.length)
      return `Esta matrícula já é a troca da ${others.join(", ")}: as duas vendas vão contar como uma só.`;
    const sources = realSources[real];
    if (sources?.length)
      return `Já existe uma venda com esta matrícula no ${sources.join(" e no ")}: elas vão contar como uma só.`;
    return null;
  };

  async function save(original: string) {
    const real = matriculaDigits(drafts[original]);
    if (!isRealMatricula(real)) {
      setErrors((current) => ({
        ...current,
        [original]: "A matrícula real tem 9 dígitos e começa com 1.",
      }));
      return;
    }
    setErrors((current) => ({ ...current, [original]: "" }));
    setBusy(original);
    const done = await onSave(original, real);
    setBusy(null);
    if (done) setDrafts((current) => ({ ...current, [original]: "" }));
  }
  async function undo(original: string) {
    setBusy(original);
    await onUndo(original);
    setBusy(null);
  }

  return (
    <div data-provisional-editor className="space-y-4">
      <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 text-xs leading-relaxed text-sky-950">
        <p>
          Digite a matrícula real ao lado da <strong>926</strong> e salve. A troca
          vale <strong>para todo mundo que abrir o painel</strong>, em todas as
          abas, nos PDFs e nos Excel, e junta o Forms e o Field numa venda só. Os
          arquivos do OneDrive <strong>não</strong> são alterados: se você
          corrigir a planilha, a troca aqui deixa de ser necessária.
        </p>
      </div>

      {message ? (
        <p
          role="status"
          data-provisional-message
          className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          {message}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold text-[#0B3B66]" data-provisional-count>
          {pending.length} {pending.length === 1 ? "matrícula pendente" : "matrículas pendentes"}
          {edited.length ? (
            <span className="ml-2 font-medium text-slate-500">
              · {edited.length} já {edited.length === 1 ? "trocada" : "trocadas"}
            </span>
          ) : null}
        </p>
        {pending.length > 5 ? (
          <input
            type="search"
            inputMode="numeric"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar matrícula"
            aria-label="Buscar matrícula provisória"
            className="h-8 w-44 rounded-lg border border-slate-300 bg-white px-2 text-xs"
          />
        ) : null}
      </div>

      {visible.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-[0.04em] text-slate-500">
                <th className="py-2 pr-3 font-bold">Matrícula provisória</th>
                <th className="py-2 pr-3 font-bold">Onde está</th>
                <th className="py-2 pr-3 font-bold">Data</th>
                <th className="py-2 pr-3 font-bold">Equipe</th>
                <th className="py-2 font-bold">Matrícula real</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((entry) => {
                const draft = drafts[entry.matricula] ?? "";
                const warning = warningFor(entry.matricula, matriculaDigits(draft));
                return (
                  <tr
                    key={entry.matricula}
                    data-provisional-row={entry.matricula}
                    className="border-b border-slate-100 align-top last:border-0"
                  >
                    <td className="py-2 pr-3 font-mono text-xs font-bold tabular-nums text-slate-800">
                      {entry.matricula}
                    </td>
                    <td className="py-2 pr-3 text-slate-700">
                      {sourceLabel(entry.sources)}
                    </td>
                    <td className="py-2 pr-3 tabular-nums text-slate-600">
                      {dayLabel(entry.date)}
                    </td>
                    <td className="py-2 pr-3 text-xs text-slate-600">
                      {entry.team || "—"}
                      {entry.city ? ` · ${entry.city}` : ""}
                    </td>
                    <td className="py-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={9}
                          value={draft}
                          placeholder="1xxxxxxxx"
                          aria-label={`Matrícula real da ${entry.matricula}`}
                          onChange={(event) => {
                            const typed = matriculaDigits(event.target.value);
                            setDrafts((current) => ({ ...current, [entry.matricula]: typed }));
                            // O erro da tentativa anterior sai assim que o número é mexido.
                            setErrors((current) => ({ ...current, [entry.matricula]: "" }));
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") void save(entry.matricula);
                          }}
                          className="h-8 w-32 rounded-lg border border-slate-300 bg-white px-2 font-mono text-xs tabular-nums"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy !== null || !draft}
                          onClick={() => void save(entry.matricula)}
                          aria-label={`Salvar a troca da ${entry.matricula}`}
                        >
                          {busy === entry.matricula ? "Salvando..." : "Salvar"}
                        </Button>
                      </div>
                      {errors[entry.matricula] ? (
                        <p role="alert" className="mt-1 text-xs text-red-700">
                          {errors[entry.matricula]}
                        </p>
                      ) : warning ? (
                        <p className="mt-1 max-w-xs text-xs text-amber-800">{warning}</p>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-slate-500" data-provisional-empty>
          {pending.length
            ? "Nenhuma matrícula com esse número."
            : "Nenhuma matrícula provisória pendente."}
        </p>
      )}

      {filtered.length > PAGE_SIZE ? (
        <Button size="sm" variant="ghost" onClick={() => setShowAll((current) => !current)}>
          {showAll ? "Mostrar menos" : `Mostrar todas as ${filtered.length}`}
        </Button>
      ) : null}

      {edited.length || unused.length ? (
        <details className="rounded-2xl border border-slate-200 bg-white p-3" data-provisional-edited>
          <summary className="cursor-pointer text-xs font-bold uppercase tracking-[0.04em] text-slate-600">
            Já trocadas ({edited.length + unused.length})
          </summary>
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {edited.map((entry) => (
              <li
                key={entry.matricula}
                data-provisional-edited-row={entry.matricula}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <span>
                  <span className="font-mono text-xs tabular-nums text-slate-500 line-through">
                    {entry.matricula}
                  </span>{" "}
                  → <strong className="font-mono text-xs tabular-nums">{entry.edit.real}</strong>
                  <span className="ml-2 text-xs text-slate-500">
                    {sourceLabel(entry.sources)}
                    {entry.edit.pending
                      ? " · só neste navegador (envio pendente)"
                      : ` · ${entry.edit.updatedBy}${stamp(entry.edit.updatedAt) ? `, ${stamp(entry.edit.updatedAt)}` : ""}`}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy !== null}
                  onClick={() => void undo(entry.matricula)}
                  aria-label={`Desfazer a troca da ${entry.matricula}`}
                >
                  Desfazer
                </Button>
              </li>
            ))}
            {unused.map(({ original, edit }) => (
              <li
                key={original}
                data-provisional-unused-row={original}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-slate-500"
              >
                <span>
                  <span className="font-mono text-xs tabular-nums line-through">{original}</span> →{" "}
                  <span className="font-mono text-xs tabular-nums">{edit.real}</span>
                  <span className="ml-2 text-xs">
                    não aparece mais nos arquivos lidos por este computador
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy !== null}
                  onClick={() => void undo(original)}
                  aria-label={`Remover a troca da ${original}`}
                >
                  Remover
                </Button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
