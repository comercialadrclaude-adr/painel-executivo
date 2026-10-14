import { BRANCH_STYLES, Link, TONES, count } from "@/components/implantation-tree";
import type { BillingKinds } from "@/lib/billing-kind";
import type { BillingFront, BillingTree } from "@/lib/billing-tree";

// A árvore do faturamento, uma por frente, no mesmo desenho das outras árvores:
// "Total faturada" à esquerda → "Neste mês" e "Meses anteriores" no meio → o valor de
// cada um à direita, ligados por traços. Só nomes e números, como no desenho do
// usuário. Só mostra o que o modelo (lib/billing-tree.ts) entrega.

export const currency = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// O desenho de uma árvore de faturamento: o total à esquerda (quantidade e valor), as
// partes no meio e, à direita, o valor de cada parte (só quando a parte tem valor).
// Serve às árvores das implantações (uma por frente) e às dos termos.
export type BillingCardBranch = {
  key: string;
  label: string;
  count: number;
  value: number | null;
  // Implantação (R$ 600 para cima) e Parcela (abaixo de R$ 600) da parte, embaixo do valor.
  kinds?: BillingKinds;
};

export function BillingTreeCard({
  tone,
  rootLabel,
  count: rootCount,
  value: rootValue,
  branches,
  ariaLabel,
  treeAttrs,
  rootAttrs,
}: {
  tone: keyof typeof BRANCH_STYLES;
  rootLabel: string;
  count: number;
  value: number;
  branches: BillingCardBranch[];
  ariaLabel: string;
  // Os atributos data-* que identificam a árvore e o nó do total (para os testes).
  treeAttrs: Record<string, string>;
  rootAttrs: Record<string, string>;
}) {
  const style = BRANCH_STYLES[tone];
  return (
    <div
      className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-0"
      role="group"
      aria-label={ariaLabel}
      {...treeAttrs}
    >
      <div
        className={`rounded-2xl border px-6 py-5 lg:w-56 lg:shrink-0 ${style.box}`}
        {...rootAttrs}
      >
        <p className={`text-xs font-bold tracking-[0.12em] uppercase ${style.title}`}>
          {rootLabel}
        </p>
        <p className={`mt-1 text-4xl leading-tight font-bold tabular-nums ${style.title}`}>
          {count(rootCount)}
        </p>
        <p className="mt-0.5 text-sm font-semibold text-slate-700 tabular-nums">
          {currency(rootValue)}
        </p>
      </div>
      <Link />
      <div className="flex min-w-0 flex-1 flex-col gap-4 border-l-2 border-slate-300 pl-4 lg:gap-5 lg:pl-0">
        {branches.map((branch) => (
          <div
            key={branch.key}
            className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:gap-0"
            data-branch={branch.key}
          >
            <Link />
            <div className="rounded-2xl border border-slate-200 bg-white px-5 py-3 lg:w-56 lg:shrink-0">
              <p className="text-sm font-bold text-slate-700">{branch.label}</p>
              <p className="text-3xl leading-tight font-bold text-[#0B3B66] tabular-nums">
                {count(branch.count)}
              </p>
            </div>
            {branch.value === null ? null : (
              <>
                <Link />
                <div
                  className={`flex min-w-0 flex-1 items-start lg:items-center ${
                    branch.count === 0 ? "opacity-55" : ""
                  }`}
                  data-leaf={`${branch.key}:value`}
                >
                  <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2">
                    <div className="flex items-baseline gap-2">
                      <span
                        aria-hidden="true"
                        className={`size-2 shrink-0 translate-y-[-1px] rounded-full ${TONES.green.dot}`}
                      />
                      <span className="min-w-0 text-sm font-medium text-slate-700">
                        Valor
                      </span>
                      <span
                        aria-hidden="true"
                        className="min-w-3 flex-1 translate-y-[-3px] border-b border-dotted border-slate-300"
                      />
                      <strong
                        className={`shrink-0 text-lg leading-none tabular-nums ${TONES.green.value}`}
                      >
                        {currency(branch.value)}
                      </strong>
                    </div>
                    {branch.kinds ? (
                      <ul
                        className="mt-1.5 space-y-1 border-l-2 border-slate-200 pl-2.5"
                        data-billing-kinds={branch.key}
                      >
                        {(
                          [
                            ["implantation", "Implantação", branch.kinds.implantation],
                            ["installment", "Parcela", branch.kinds.installment],
                          ] as const
                        ).map(([kind, label, part]) => (
                          <li
                            key={kind}
                            className="flex items-baseline justify-between gap-3 text-[11px]"
                            data-billing-kind={kind}
                          >
                            <span className="text-slate-500">{label}</span>
                            <span className="shrink-0 font-semibold text-slate-700 tabular-nums">
                              {count(part.connections)} · {currency(part.value)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </div>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function FrontTree({ front }: { front: BillingFront }) {
  return (
    <BillingTreeCard
      tone={front.key}
      rootLabel={`Total faturada ${front.label}`}
      count={front.total.connections}
      value={front.total.value}
      branches={front.branches.map((branch) => ({
        key: branch.key,
        label: branch.label,
        count: branch.connections,
        value: branch.value,
        kinds: branch.kinds,
      }))}
      ariaLabel={`Árvore do faturamento ${front.label}`}
      treeAttrs={{ "data-billing-tree": front.key }}
      rootAttrs={{ "data-billed-total": front.key }}
    />
  );
}

export function BillingTreeView({ tree }: { tree: BillingTree }) {
  return (
    <div className="space-y-5" data-billing-trees>
      {tree.fronts.map((front) => (
        <FrontTree key={front.key} front={front} />
      ))}
    </div>
  );
}
