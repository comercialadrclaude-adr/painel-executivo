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
      {/* Cada parte é um bloco só: o rótulo em cima e, logo embaixo, a quantidade e o valor dela, com
          uma barra à esquerda. Antes o valor ia para a ponta direita da linha e ficava colado no
          rótulo da parte vizinha ("9 · R$ 18.241,32" ao lado de "Aplicados em meses anteriores"), o
          que fazia parecer que os 9 eram de meses anteriores (pedido do usuário, 15/10/2026). */}
      <ul className="mt-3 flex flex-wrap gap-x-10 gap-y-3 border-t border-sky-200 pt-3">
        {tree.branches.map((branch) => (
          <li
            key={branch.key}
            className="min-w-[14rem] border-l-2 border-sky-300 pl-3"
            data-term-billed-part={branch.key}
          >
            <p className="text-xs font-semibold text-slate-600">{branch.label}</p>
            <p className="mt-0.5 text-lg leading-tight font-bold text-[#0B3B66] tabular-nums">
              {count(branch.count)}
              {branch.value === null ? "" : ` · ${currency(branch.value)}`}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
