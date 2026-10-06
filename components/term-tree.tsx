import { TreeView } from "@/components/implantation-tree";
import type { TermTree } from "@/lib/term-tree";

// A árvore dos termos: o mesmo desenho da árvore das implantações (TERMOS à
// esquerda, Serviços e VCG no meio e a situação de cada termo à direita, cada número
// com o "+" por cidade). Só mostra o que o modelo (lib/term-tree.ts) entrega.
export function TermTreeView({
  tree,
  defaultOpen = [],
}: {
  tree: TermTree;
  // Os nós que já começam abertos (usado nos testes e na prévia).
  defaultOpen?: string[];
}) {
  return (
    <TreeView
      tree={tree}
      defaultOpen={defaultOpen}
      ariaLabel="Árvore dos termos"
      noCitiesText="Nenhum termo por cidade."
      idPrefix="termos-"
    />
  );
}
