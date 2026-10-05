import type {
  ImplantationTree,
  TreeBranch,
  TreeLeaf,
  TreeTone,
} from "@/lib/implantation-tree";

// A árvore das implantações, desenhada como a que o time monta no papel:
// LNA à esquerda, Serviços e VCG no meio e a situação de cada matrícula à
// direita, ligados por traços. Em tela estreita as três colunas viram uma
// pilha. Só mostra o que o modelo (lib/implantation-tree.ts) entrega.

const count = (value: number) => Math.round(value).toLocaleString("pt-BR");
const share = (value: number) =>
  `${(value * 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;

const TONES: Record<TreeTone, { dot: string; value: string }> = {
  green: { dot: "bg-emerald-500", value: "text-emerald-700" },
  amber: { dot: "bg-amber-500", value: "text-amber-700" },
  blue: { dot: "bg-[#2F75B5]", value: "text-[#0B3B66]" },
  slate: { dot: "bg-slate-400", value: "text-slate-600" },
  rose: { dot: "bg-rose-500", value: "text-rose-700" },
};

const BRANCH_STYLES = {
  services: {
    box: "border-sky-200 bg-gradient-to-br from-sky-50 to-white",
    title: "text-[#0B3B66]",
  },
  vcg: {
    box: "border-emerald-200 bg-gradient-to-br from-emerald-50 to-white",
    title: "text-emerald-800",
  },
} as const;

// O traço que liga uma coluna à outra; some em tela estreita.
function Link({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`hidden h-0.5 w-7 shrink-0 bg-slate-300 lg:block ${className}`}
    />
  );
}

function Leaf({ leaf }: { leaf: TreeLeaf }) {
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
          <span className="min-w-0 text-sm font-medium text-slate-700">
            {leaf.label}
          </span>
          <span
            aria-hidden="true"
            className="min-w-3 flex-1 translate-y-[-3px] border-b border-dotted border-slate-300"
          />
          <strong
            className={`shrink-0 text-lg leading-none tabular-nums ${tone.value}`}
          >
            {count(leaf.value)}
          </strong>
          <span className="w-14 shrink-0 text-right text-[11px] text-slate-500 tabular-nums">
            {share(leaf.share)}
          </span>
        </div>
        {leaf.part ? (
          <p className="mt-1 pl-4 text-xs text-slate-500">
            dos quais {leaf.part.label}:{" "}
            <strong className="text-amber-700 tabular-nums">
              {count(leaf.part.value)}
            </strong>
          </p>
        ) : null}
      </div>
    </li>
  );
}

function Branch({ branch }: { branch: TreeBranch }) {
  const style = BRANCH_STYLES[branch.key];
  return (
    <div
      className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:gap-0"
      data-branch={branch.key}
    >
      <Link />
      <div
        className={`rounded-2xl border px-5 py-4 lg:w-44 lg:shrink-0 ${style.box}`}
      >
        <p className={`text-sm font-bold ${style.title}`}>{branch.label}</p>
        <p className={`text-3xl leading-tight font-bold tabular-nums ${style.title}`}>
          {count(branch.value)}
        </p>
        <p className="text-[11px] text-slate-500">
          {share(branch.share)} do total
        </p>
      </div>
      <Link />
      <ul className="min-w-0 flex-1 space-y-1.5 border-l-2 border-slate-300 py-1 pl-3 lg:pl-0">
        {branch.leaves.map((leaf) => (
          <Leaf key={leaf.key} leaf={leaf} />
        ))}
      </ul>
    </div>
  );
}

export function ImplantationTreeView({ tree }: { tree: ImplantationTree }) {
  return (
    <div
      className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-0"
      role="group"
      aria-label="Árvore das implantações"
    >
      <div className="rounded-2xl border border-[#0B3B66]/25 bg-[#EAF2F8] px-6 py-5 text-center lg:w-44 lg:shrink-0">
        <p className="text-xs font-bold tracking-[0.18em] text-[#0B3B66]">
          {tree.label}
        </p>
        <p className="mt-1 text-4xl leading-tight font-bold text-[#0B3B66] tabular-nums">
          {count(tree.total)}
        </p>
        <p className="mt-1 text-[11px] text-slate-500">
          ligações de água implantadas
        </p>
      </div>
      <Link />
      <div className="flex min-w-0 flex-1 flex-col gap-5 border-l-2 border-slate-300 pl-4 lg:gap-6 lg:pl-0">
        {tree.branches.map((branch) => (
          <Branch key={branch.key} branch={branch} />
        ))}
      </div>
    </div>
  );
}
