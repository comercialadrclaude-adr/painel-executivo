import { BRANCH_STYLES, Link, TONES, count } from "@/components/implantation-tree";
import type { SalesTree, SalesTreeLeaf } from "@/lib/sales-tree";

// A árvore das vendas, no mesmo desenho das outras árvores do painel: TOTAL DE VENDAS à
// esquerda → Comercial e Base Faturável no meio → Faturadas, Social e Backlog (com as três
// etapas do Backlog embaixo) à direita, ligados por traços. A Venda Outros Canais fica à parte,
// fora do total. Só nomes e números; só mostra o que o modelo (lib/sales-tree.ts) entrega.

function Leaf({ leaf }: { leaf: SalesTreeLeaf }) {
  const tone = TONES[leaf.tone];
  return (
    <li
      className={`flex items-start ${leaf.value === 0 ? "opacity-55" : ""}`}
      data-leaf={leaf.key}
    >
      <Link className="mt-[1.05rem]" />
      <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-baseline gap-2">
          <span
            aria-hidden="true"
            className={`size-2 shrink-0 translate-y-[-1px] rounded-full ${tone.dot}`}
          />
          <span className="min-w-0 text-sm font-medium text-slate-700">{leaf.label}</span>
          <span
            aria-hidden="true"
            className="min-w-3 flex-1 translate-y-[-3px] border-b border-dotted border-slate-300"
          />
          <strong className={`shrink-0 text-lg leading-none tabular-nums ${tone.value}`}>
            {count(leaf.value)}
          </strong>
        </div>
        {leaf.stages.length ? (
          <ul className="mt-1.5 space-y-1 border-l-2 border-slate-200 pl-2.5" data-backlog-stages>
            {leaf.stages.map((stage) => (
              <li
                key={stage.key}
                className="flex items-baseline justify-between gap-3 text-[11px]"
                data-backlog-stage={stage.key}
              >
                <span className="text-slate-500">{stage.label}</span>
                <span className="shrink-0 font-semibold text-slate-700 tabular-nums">
                  {count(stage.value)}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  );
}

function Branch({
  branchKey,
  style,
  label,
  value,
  leaves = [],
}: {
  branchKey: string;
  style: keyof typeof BRANCH_STYLES;
  label: string;
  value: number;
  leaves?: SalesTreeLeaf[];
}) {
  const colors = BRANCH_STYLES[style];
  return (
    <div
      className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:gap-0"
      data-branch={branchKey}
    >
      <Link />
      <div className={`rounded-2xl border px-5 py-4 lg:w-44 lg:shrink-0 ${colors.box}`}>
        <p className={`text-sm font-bold ${colors.title}`}>{label}</p>
        <p className={`text-3xl leading-tight font-bold tabular-nums ${colors.title}`}>
          {count(value)}
        </p>
      </div>
      {leaves.length ? (
        <>
          <Link />
          <ul className="min-w-0 flex-1 space-y-1.5 border-l-2 border-slate-300 py-1 pl-3 lg:pl-0">
            {leaves.map((leaf) => (
              <Leaf key={leaf.key} leaf={leaf} />
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

export function SalesTreeView({ tree }: { tree: SalesTree }) {
  return (
    <div className="space-y-4" data-sales-tree>
      <div
        className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-0"
        role="group"
        aria-label="Árvore das vendas"
      >
        <div
          className="rounded-2xl border border-[#0B3B66]/25 bg-[#EAF2F8] px-6 py-5 text-center lg:w-44 lg:shrink-0"
          data-sales-total
        >
          <p className="text-xs font-bold tracking-[0.18em] text-[#0B3B66]">{tree.label}</p>
          <p className="mt-1 text-4xl leading-tight font-bold text-[#0B3B66] tabular-nums">
            {count(tree.total)}
          </p>
        </div>
        <Link />
        <div className="flex min-w-0 flex-1 flex-col gap-5 border-l-2 border-slate-300 pl-4 lg:gap-6 lg:pl-0">
          <Branch
            branchKey="commercial"
            style="services"
            label={tree.commercial.label}
            value={tree.commercial.value}
          />
          <Branch
            branchKey="faturable"
            style="vcg"
            label={tree.faturable.label}
            value={tree.faturable.value}
            leaves={tree.faturable.leaves}
          />
        </div>
      </div>
      <div
        className="w-fit rounded-2xl border border-slate-200 bg-white px-5 py-3"
        data-other-channels
      >
        <p className="text-sm font-bold text-slate-700">{tree.otherChannels.label}</p>
        <p className="text-3xl leading-tight font-bold text-[#0B3B66] tabular-nums">
          {count(tree.otherChannels.value)}
        </p>
        <p className="text-[11px] text-slate-500">fora do total</p>
      </div>
    </div>
  );
}
