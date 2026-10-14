import { TreeView } from "@/components/implantation-tree";
import type { TermTree } from "@/lib/term-tree";

// A árvore dos termos: o mesmo desenho da árvore das implantações (TERMOS à
// esquerda, Serviços e VCG no meio e a situação de cada termo à direita, cada número
// com o "+" por cidade). Só mostra o que o modelo (lib/term-tree.ts) entrega.
export function TermTreeView({
  tree,
  defaultOpen = [],
  label,
}: {
  tree: TermTree;
  // Os nós que já começam abertos (usado nos testes e na prévia).
  defaultOpen?: string[];
  // O nome do nó da esquerda, quando a tela quer um diferente de "TERMOS" (a aba Termos
  // usa "TERMOS APLICADOS", o nome do card que a árvore substitui).
  label?: string;
}) {
  return (
    <TreeView
      tree={label ? { ...tree, label } : tree}
      defaultOpen={defaultOpen}
      ariaLabel="Árvore dos termos"
      noCitiesText="Nenhum termo por cidade."
      idPrefix="termos-"
    />
  );
}
