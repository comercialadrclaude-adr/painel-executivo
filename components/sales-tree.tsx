import { useState } from "react";
import {
  BRANCH_STYLES,
  CityList,
  CityToggle,
  Link,
  TONES,
  count,
  toggleTreeNode,
} from "@/components/implantation-tree";
import type {
  SalesTree,
  SalesTreeBranch,
  SalesTreeLeaf,
} from "@/lib/sales-tree";

// A árvore das vendas, no mesmo desenho da árvore das implantações: Vendas à
// esquerda, Comercial, "Faturáveis - Venda" e "Faturáveis - Cadastro Completo" no
// meio e Faturadas, Social e Backlog à direita, ligados por traços. Em cada caixinha, "Onde está": a folha da árvore
// das implantações (em azul) onde a matrícula foi implantada no mês, ou o motivo
// de ainda estar fora dela (em cinza). Só nomes e números, como no desenho do
// usuário. Cada número do total e do Comercial tem um "+" que abre, no lugar, a
// contagem por cidade (e vira "−" para fechar); os Faturáveis da VCG não têm,
// porque é só Rio Bonito. Só mostra o que o modelo (lib/sales-tree.ts) entrega.

const BRANCH_STYLE = {
  comercial: BRANCH_STYLES.services,
  vcgSale: BRANCH_STYLES.vcg,
  vcgCadastral: BRANCH_STYLES.vcg,
} as const;

type NodeControl = {
  open: string[];
  onToggle: (id: string) => void;
};

// Onde as vendas da caixinha estão: um selo por destino, com quantas.
function Destinations({ leaf }: { leaf: SalesTreeLeaf }) {
  if (!leaf.destinations.length) return null;
  return (
    <div
      className="mt-1.5 flex flex-wrap items-center gap-1.5"
      data-destinations={leaf.key}
    >
      <span className="text-[11px] text-slate-500">Onde está:</span>
      {leaf.destinations.map((destination) => (
        <span
          key={destination.id}
          data-destination={destination.inImplantation ? "in" : "out"}
          className={`inline-flex items-baseline gap-1.5 rounded-full border px-2 py-0.5 text-[11px] ${
            destination.inImplantation
              ? "border-sky-200 bg-sky-50 text-sky-900"
              : "border-slate-200 bg-slate-50 text-slate-600"
          }`}
        >
          <span>{destination.label}</span>
          <strong className="tabular-nums">{count(destination.value)}</strong>
        </span>
      ))}
    </div>
  );
}

function Leaf({
  leaf,
  nodeId,
  byCity,
  open,
  onToggle,
}: {
  leaf: SalesTreeLeaf;
  nodeId: string;
  byCity: boolean;
} & NodeControl) {
  const tone = TONES[leaf.tone];
  const isOpen = open.includes(nodeId);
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
          {byCity ? (
            <span className="self-center">
              <CityToggle
                id={nodeId}
                name={leaf.label}
                isOpen={isOpen}
                onToggle={onToggle}
              />
            </span>
          ) : null}
        </div>
        <Destinations leaf={leaf} />
        {byCity && isOpen ? (
          <CityList id={nodeId} cities={leaf.cities} columns />
        ) : null}
      </div>
    </li>
  );
}

function Branch({
  branch,
  open,
  onToggle,
}: { branch: SalesTreeBranch } & NodeControl) {
  const style = BRANCH_STYLE[branch.key];
  const isOpen = branch.byCity && open.includes(branch.key);
  return (
    <div
      className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:gap-0"
      data-branch={branch.key}
    >
      <Link />
      <div
        className={`rounded-2xl border px-5 py-4 lg:shrink-0 ${style.box} ${
          isOpen ? "lg:w-64" : "lg:w-44"
        }`}
      >
        <p className={`text-sm font-bold ${style.title}`}>{branch.label}</p>
        <div className="flex items-center gap-2">
          <p
            className={`text-3xl leading-tight font-bold tabular-nums ${style.title}`}
          >
            {count(branch.value)}
          </p>
          {branch.byCity ? (
            <CityToggle
              id={branch.key}
              name={branch.label}
              isOpen={isOpen}
              onToggle={onToggle}
            />
          ) : null}
        </div>
        {isOpen ? <CityList id={branch.key} cities={branch.cities} /> : null}
      </div>
      <Link />
      <ul className="min-w-0 flex-1 space-y-1.5 border-l-2 border-slate-300 py-1 pl-3 lg:pl-0">
        {branch.leaves.map((leaf) => (
          <Leaf
            key={leaf.key}
            leaf={leaf}
            nodeId={`${branch.key}:${leaf.key}`}
            byCity={branch.byCity}
            open={open}
            onToggle={onToggle}
          />
        ))}
      </ul>
    </div>
  );
}

export function SalesTreeView({
  tree,
  defaultOpen = [],
}: {
  tree: SalesTree;
  // Os nós que já começam com a lista por cidade aberta (usado nos testes e na prévia).
  defaultOpen?: string[];
}) {
  const [open, setOpen] = useState<string[]>(defaultOpen);
  const onToggle = (id: string) =>
    setOpen((current) => toggleTreeNode(current, id));
  const rootOpen = open.includes("sales");
  return (
    <div
      className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-0"
      role="group"
      aria-label="Árvore das vendas"
      data-sales-tree
    >
      <div
        className={`rounded-2xl border border-[#0B3B66]/25 bg-[#EAF2F8] px-6 py-5 lg:shrink-0 ${
          rootOpen ? "lg:w-64" : "lg:w-44 text-center"
        }`}
      >
        <p className="text-xs font-bold tracking-[0.18em] text-[#0B3B66]">
          {tree.label.toUpperCase()}
        </p>
        <div
          className={`mt-1 flex items-center gap-2 ${rootOpen ? "" : "justify-center"}`}
        >
          <p className="text-4xl leading-tight font-bold text-[#0B3B66] tabular-nums">
            {count(tree.total)}
          </p>
          <CityToggle
            id="sales"
            name={tree.label}
            isOpen={rootOpen}
            onToggle={onToggle}
          />
        </div>
        {rootOpen ? <CityList id="sales" cities={tree.cities} /> : null}
      </div>
      <Link />
      <div className="flex min-w-0 flex-1 flex-col gap-5 border-l-2 border-slate-300 pl-4 lg:gap-6 lg:pl-0">
        {tree.branches.map((branch) => (
          <Branch
            key={branch.key}
            branch={branch}
            open={open}
            onToggle={onToggle}
          />
        ))}
      </div>
    </div>
  );
}
