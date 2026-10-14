import { currency } from "@/components/billing-tree";
import { count } from "@/components/implantation-tree";
import type { TermBillingTree } from "@/lib/term-billing-tree";

// O card "Total faturado de termos", no topo do painel "Faturamento dos termos" (pedido do
// usuário, 14/10/2026: "Coloque um card total faturado juntando tudo. Os do mês e os de outros
// meses."): o valor total faturado no período em destaque, a quantidade de termos faturados e, embaixo
// e menores, as partes que o somam — os aplicados no próprio mês e os aplicados em meses anteriores
// (e os sem data de aplicação, só quando existem), cada uma com a quantidade antes do valor.
//
// Não calcula nada: lê a árvore "Faturamento ocorrido no período" (lib/term-billing-tree.ts), a mesma
// do painel, cujo total é o do card "Termos faturados no mês" do Resumo e o do PDF, e cujas partes
// somam o total (a árvore confere sozinha).
export function TermBilledTotalCard({
  tree,
  periodText,
}: {
  // A árvore do faturamento ocorrido no período.
  tree: TermBillingTree;
  // O período, para a legenda ("out/26" ou "todos os meses").
  periodText: string;
}) {
  const termos = tree.total.count === 1 ? "termo faturado" : "termos faturados";
  return (
    <div
      className="min-w-0 rounded-2xl border border-sky-200 bg-gradient-to-br from-[#EAF2F8] to-white p-4 shadow-sm"
      data-term-billed-highlight
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs font-bold uppercase text-[#2F75B5]">Total faturado de termos</p>
        <p className="text-[11px] text-slate-500">
          Faturado em {periodText} · aplicados no próprio mês + aplicados em meses anteriores
        </p>
      </div>
      <p className="mt-2 break-words text-3xl leading-tight font-bold text-[#0B3B66] tabular-nums sm:text-4xl">
        {currency(tree.total.value)}
      </p>
      <p className="mt-0.5 text-sm font-semibold text-slate-600 tabular-nums">
        {count(tree.total.count)} {termos}
      </p>
      <ul className="mt-3 grid gap-x-6 gap-y-1.5 border-t border-sky-200 pt-3 sm:grid-cols-2">
        {tree.branches.map((branch) => (
          <li
            key={branch.key}
            className="flex items-baseline justify-between gap-3 text-sm"
            data-term-billed-part={branch.key}
          >
            <span className="text-slate-600">{branch.label}</span>
            <span className="shrink-0 font-bold text-[#0B3B66] tabular-nums">
              {count(branch.count)}
              {branch.value === null ? "" : ` · ${currency(branch.value)}`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
