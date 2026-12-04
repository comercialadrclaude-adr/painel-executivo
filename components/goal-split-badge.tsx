import { count } from "@/components/implantation-tree";
import { MATRIX_PALETTE } from "@/lib/daily-matrix";

// A meta do mês separada por frente e o total, no canto de cada aba (pedido do usuário,
// 14/10/2026: "Separe as metas. Exemplo: Implantação: Serviços = 215 VCG = 270 Total Meta: 485").
// Os números são os do Metas.xlsx, os mesmos das matrizes por dia e dos cards de meta do Resumo:
// a frente sem meta diz "sem meta" e, quando a planilha só traz a meta total do indicador,
// aparece só o total. As cores das frentes são as das matrizes (azul claro e verde claro).

function Front({
  label,
  value,
  palette,
}: {
  label: string;
  value: number | null;
  palette: { accent: string; ink: string };
}) {
  return (
    <span
      className="inline-flex items-baseline gap-1 text-xs font-semibold"
      style={{ color: palette.ink }}
      data-goal-front={label}
    >
      <span
        aria-hidden="true"
        className="size-2 shrink-0 translate-y-[-1px] self-center rounded-full"
        style={{ background: palette.accent }}
      />
      {label}
      <b className="tabular-nums">{value === null ? "sem meta" : count(value)}</b>
    </span>
  );
}

export function GoalSplitBadge({
  name,
  monthText,
  goals,
  labels,
  tone,
  other,
  recovery,
}: {
  name: string;
  monthText: string;
  goals: { services: number | null; vcg: number | null; total: number | null };
  labels: [string, string];
  tone: "sky" | "emerald";
  // A meta das vendas de outros canais (só na aba Vendas; pedido do usuário, 15/10/2026): uma frente a mais, já
  // dentro do total (21/10/2026: "Pode juntar vendas de outros canais nos totais igual ao pdf").
  other?: number | null;
  // A meta da Recuperação de Cortados (só na aba Termos; pedido do usuário, 04/12/2026), entre Serviços e VCG e dentro do
  // total.
  recovery?: number | null;
}) {
  if (goals.total === null) return null;
  const hasFronts = goals.services !== null || goals.vcg !== null;
  return (
    <div
      className={`flex max-w-full shrink-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-white px-3 py-1.5 ring-1 ${
        tone === "emerald" ? "text-emerald-800 ring-emerald-200" : "text-[#0B3B66] ring-sky-200"
      }`}
      data-goal-split={name}
    >
      <span className="text-xs font-semibold">
        Meta de {name} ({monthText})
      </span>
      {hasFronts ? (
        <>
          <Front label={labels[0]} value={goals.services} palette={MATRIX_PALETTE.services} />
          {recovery !== undefined ? (
            <Front
              label="Recuperação de Cortados"
              value={recovery}
              palette={{ accent: "#D97706", ink: "#78350F" }}
            />
          ) : null}
          <Front label={labels[1]} value={goals.vcg} palette={MATRIX_PALETTE.vcg} />
        </>
      ) : null}
      {other !== null && other !== undefined ? (
        <span
          className="inline-flex items-baseline gap-1 text-xs font-semibold text-slate-700"
          data-goal-other
        >
          <span
            aria-hidden="true"
            className="size-2 shrink-0 translate-y-[-1px] self-center rounded-full bg-slate-400"
          />
          Outros canais <b className="tabular-nums">{count(other)}</b>
        </span>
      ) : null}
      <span className="text-xs font-bold" data-goal-total>
        Total <span className="tabular-nums">{count(goals.total)}</span>
      </span>
    </div>
  );
}
