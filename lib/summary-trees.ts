// As árvores do "Baixar PDF 2" (pedido do usuário, 14/10/2026): os mesmos nós e números das
// árvores das abas — Total de vendas, Implantações e Termos —, trazidos do modelo do painel sem
// conta própria (nenhum número tem fonte própria) e sem o "+" por cidade, que não existe no papel.
import type { SummaryTree, SummaryTreeTone } from "./summary-report";

// A forma que as árvores das implantações e dos termos têm em comum (as folhas guardam as cidades,
// que o PDF não usa).
type TreeLike = {
  label: string;
  total: number;
  branches: {
    key: "services" | "vcg" | "recovery";
    label: string;
    value: number;
    leaves: { label: string; value: number; tone: SummaryTreeTone }[];
  }[];
};

// As implantações (IMPLANTAÇÕES TOTAL) e os termos (TERMOS APLICADOS, o nome do card da aba).
export function treeForReport(tree: TreeLike, label: string = tree.label): SummaryTree {
  return {
    label,
    total: tree.total,
    branches: tree.branches.map((branch) => ({
      label: branch.label,
      value: branch.value,
      // O PDF só tem as cores de Serviços e de VCG (a árvore dos termos do PDF 2 não separa a Recuperação de Cortados).
      front: branch.key === "vcg" ? "vcg" : "services",
      leaves: branch.leaves.map((leaf) => ({
        label: leaf.label,
        value: leaf.value,
        tone: leaf.tone,
      })),
    })),
  };
}

// A forma da árvore das vendas (lib/sales-tree.ts), sem as cidades.
type SalesTreeLike = {
  label: string;
  total: number;
  commercial: { label: string; value: number };
  faturable: {
    label: string;
    value: number;
    leaves: {
      label: string;
      value: number;
      tone: "green" | "amber" | "blue" | "slate";
      stages: { label: string; value: number }[];
    }[];
  };
  otherChannels: { label: string; value: number };
};

// TOTAL DE VENDAS → Venda comercial e Base Faturável → Faturadas, Social e Backlog (com as etapas
// do Backlog embaixo), e a Venda Outros Canais à parte, fora do total.
export function salesTreeForReport(tree: SalesTreeLike): SummaryTree {
  return {
    label: tree.label,
    total: tree.total,
    branches: [
      { label: tree.commercial.label, value: tree.commercial.value, front: "services", leaves: [] },
      {
        label: tree.faturable.label,
        value: tree.faturable.value,
        front: "vcg",
        leaves: tree.faturable.leaves.map((leaf) => ({
          label: leaf.label,
          value: leaf.value,
          tone: leaf.tone,
          children: leaf.stages.length
            ? leaf.stages.map((stage) => ({ label: stage.label, value: stage.value }))
            : undefined,
        })),
      },
    ],
    apart: { label: tree.otherChannels.label, value: tree.otherChannels.value, note: "fora do total" },
  };
}
