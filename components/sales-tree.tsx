import { useState } from "react";
import {
  CityList,
  CityToggle,
  TONES,
  count,
  toggleTreeNode,
} from "@/components/implantation-tree";
import type { SalesTree, SalesTreeNode } from "@/lib/sales-tree";

// A árvore das vendas, toda aberta: Vendas → Comercial e Faturável VCG → (Venda
// e Tratativa cadastral, no VCG) → Faturadas, Social ou Backlog → onde a matrícula
// está na árvore das implantações, logo abaixo. Só nomes e números, como no
// desenho do usuário. Cada número tem um "+" que abre, no lugar, a contagem por
// cidade (e vira "−" para fechar). Só mostra o que o modelo
// (lib/sales-tree.ts) entrega.

const LEVEL_BOX = [
  "border-[#0B3B66]/25 bg-[#EAF2F8]",
  "border-sky-200 bg-gradient-to-br from-sky-50 to-white",
  "border-slate-200 bg-slate-50",
  "border-slate-200 bg-white",
  "border-slate-200 bg-white",
] as const;

function Row({
  node,
  level,
  open,
  onToggle,
}: {
  node: SalesTreeNode;
  level: number;
  open: string[];
  onToggle: (id: string) => void;
}) {
  const tone = TONES[node.tone];
  const isOpen = open.includes(node.id);
  const isLeaf = node.children.length === 0 && level >= 3;
  const greenFront = node.id === "sales:vcg";
  return (
    <li
      data-sales-node={node.id}
      data-level={level}
      className={node.value === 0 && level >= 3 ? "opacity-55" : ""}
    >
      <div
        className={`min-w-0 rounded-xl border px-2 py-2 sm:px-3 ${
          greenFront
            ? "border-emerald-200 bg-gradient-to-br from-emerald-50 to-white"
            : LEVEL_BOX[Math.min(level, LEVEL_BOX.length - 1)]
        }`}
      >
        <div className="flex items-baseline gap-2">
          <span
            aria-hidden="true"
            className={`size-2 shrink-0 translate-y-[-1px] rounded-full ${tone.dot}`}
          />
          <span
            className={`min-w-0 ${
              level <= 1 ? "text-sm font-bold" : "text-sm font-medium"
            } text-slate-700`}
          >
            {node.label}
            {node.inImplantation !== undefined ? (
              <span
                className={`ml-2 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${
                  node.inImplantation
                    ? "bg-sky-100 text-sky-800"
                    : "bg-slate-100 text-slate-600"
                }`}
                data-destination={node.inImplantation ? "in" : "out"}
              >
                {node.inImplantation ? "na árvore de implantação" : "fora da implantação do mês"}
              </span>
            ) : null}
          </span>
          <span
            aria-hidden="true"
            className="min-w-3 flex-1 translate-y-[-3px] border-b border-dotted border-slate-300"
          />
          <strong
            className={`shrink-0 tabular-nums ${tone.value} ${
              level === 0 ? "text-3xl leading-tight" : isLeaf ? "text-base" : "text-xl"
            }`}
          >
            {count(node.value)}
          </strong>
          <span className="self-center">
            <CityToggle
              id={node.id}
              name={node.label}
              isOpen={isOpen}
              onToggle={onToggle}
            />
          </span>
        </div>
        {isOpen ? <CityList id={node.id} cities={node.cities} columns /> : null}
      </div>
      {node.children.length ? (
        <ul className="mt-1.5 ml-1 space-y-1.5 border-l-2 border-slate-300 pl-2 sm:ml-2 sm:pl-3">
          {node.children.map((child) => (
            <Row
              key={child.id}
              node={child}
              level={level + 1}
              open={open}
              onToggle={onToggle}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function SalesTreeView({
  tree,
  defaultOpen = [],
}: {
  tree: SalesTree;
  // Os nós que já começam com a lista por cidade aberta (usado nos testes).
  defaultOpen?: string[];
}) {
  const [open, setOpen] = useState<string[]>(defaultOpen);
  const onToggle = (id: string) =>
    setOpen((current) => toggleTreeNode(current, id));
  return (
    <ul
      className="space-y-1.5"
      role="group"
      aria-label="Árvore das vendas"
      data-sales-tree
    >
      <Row node={tree.root} level={0} open={open} onToggle={onToggle} />
    </ul>
  );
}
