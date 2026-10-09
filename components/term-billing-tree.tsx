import { BillingTreeCard } from "@/components/billing-tree";
import type { TermBillingTree } from "@/lib/term-billing-tree";

// A árvore do faturamento dos termos, no mesmo desenho da árvore do faturamento das
// implantações (components/billing-tree.tsx): o total à esquerda → as partes no meio
// → o valor de cada parte à direita. Só mostra o que o modelo
// (lib/term-billing-tree.ts) entrega. A coorte aplicada no período é verde e o
// faturamento ocorrido no período é azul, como eram os dois cards.
export function TermBillingTreeView({ tree }: { tree: TermBillingTree }) {
  return (
    <BillingTreeCard
      tone={tree.key === "appliedAndBilled" ? "vcg" : "services"}
      rootLabel={tree.label}
      count={tree.total.count}
      value={tree.total.value}
      branches={tree.branches}
      ariaLabel={`Árvore: ${tree.label}`}
      treeAttrs={{ "data-term-billing-tree": tree.key }}
      rootAttrs={{ "data-term-billed-total": tree.key }}
    />
  );
}
