import { createContext, useContext, useState } from "react";
import type { TreeCityCount, TreeTone } from "@/lib/implantation-tree";

// A árvore das implantações, desenhada como a que o time monta no papel:
// LNA à esquerda, Serviços e VCG no meio e a situação de cada matrícula à
// direita, ligados por traços — só nomes e números, como no desenho. Em tela
// estreita as três colunas viram uma pilha. Só mostra o que o modelo
// (lib/implantation-tree.ts) entrega.
//
// Cada número tem um "+" que abre, no lugar, a contagem daquele nó por cidade
// (e vira "−" para fechar). Os nós abertos ficam no estado do componente.
//
// O mesmo desenho serve à árvore dos termos (components/term-tree.tsx): o que o
// desenho precisa de uma árvore é só a forma abaixo, então as duas trocam apenas
// os números, os rótulos e o texto de "sem cidades".

export type TreeViewLeaf = {
  key: string;
  label: string;
  value: number;
  tone: TreeTone;
  cities: TreeCityCount[];
};
export type TreeViewBranch = {
  key: "services" | "vcg" | "recovery";
  label: string;
  value: number;
  leaves: TreeViewLeaf[];
  cities: TreeCityCount[];
};
export type TreeViewModel = {
  label: string;
  total: number;
  branches: TreeViewBranch[];
  cities: TreeCityCount[];
};

// O que muda de uma árvore para outra na tela. `idPrefix` evita ids repetidos
// quando duas árvores estão na mesma página (o "+" aponta para a lista pelo id).
export const TreeScope = createContext({
  idPrefix: "",
  noCitiesText: "Nenhuma implantação por cidade.",
});

export const count = (value: number) => Math.round(value).toLocaleString("pt-BR");
export const TONES: Record<TreeTone, { dot: string; value: string }> = {
  green: { dot: "bg-emerald-500", value: "text-emerald-700" },
  amber: { dot: "bg-amber-500", value: "text-amber-700" },
  blue: { dot: "bg-[#2F75B5]", value: "text-[#0B3B66]" },
  slate: { dot: "bg-slate-400", value: "text-slate-600" },
  rose: { dot: "bg-rose-500", value: "text-rose-700" },
};

export const BRANCH_STYLES = {
  services: {
    box: "border-sky-200 bg-gradient-to-br from-sky-50 to-white",
    title: "text-[#0B3B66]",
  },
  vcg: {
    box: "border-emerald-200 bg-gradient-to-br from-emerald-50 to-white",
    title: "text-emerald-800",
  },
  // A Recuperação de Cortados na árvore dos termos (04/12/2026): âmbar, para não se confundir com Serviços (azul) nem
  // com VCG (verde).
  recovery: {
    box: "border-amber-200 bg-gradient-to-br from-amber-50 to-white",
    title: "text-amber-800",
  },
} as const;

// Abre o nó que está fechado e fecha o que está aberto, sem mexer nos outros.
export function toggleTreeNode(open: string[], id: string): string[] {
  return open.includes(id) ? open.filter((item) => item !== id) : [...open, id];
}

type NodeControl = {
  open: string[];
  onToggle: (id: string) => void;
};

// O traço que liga uma coluna à outra; some em tela estreita.
export function Link({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`hidden h-0.5 w-7 shrink-0 bg-slate-300 lg:block ${className}`}
    />
  );
}

// O "+" ao lado de um número: abre (e fecha) a contagem daquele nó por cidade.
export function CityToggle({
  id,
  name,
  isOpen,
  onToggle,
}: {
  id: string;
  name: string;
  isOpen: boolean;
  onToggle: (id: string) => void;
}) {
  const { idPrefix } = useContext(TreeScope);
  return (
    <button
      type="button"
      data-city-toggle={id}
      aria-expanded={isOpen}
      aria-controls={`tree-cities-${idPrefix}${id}`}
      aria-label={`${isOpen ? "Fechar" : "Abrir"} ${name} por cidade`}
      title={`${isOpen ? "Fechar" : "Abrir"} por cidade`}
      onClick={() => onToggle(id)}
      className={`grid size-5 shrink-0 place-items-center rounded-full border text-sm leading-none font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#2F75B5] focus-visible:outline-none ${
        isOpen
          ? "border-[#2F75B5] bg-[#2F75B5] text-white"
          : "border-slate-300 bg-white text-slate-500 hover:border-[#2F75B5] hover:text-[#2F75B5]"
      }`}
    >
      <span aria-hidden="true">{isOpen ? "−" : "+"}</span>
    </button>
  );
}

// A contagem de um nó em cada cidade, da maior para a menor.
export function CityList({
  id,
  cities,
  columns = false,
}: {
  id: string;
  cities: TreeCityCount[];
  columns?: boolean;
}) {
  const { idPrefix, noCitiesText } = useContext(TreeScope);
  return (
    <div id={`tree-cities-${idPrefix}${id}`} data-cities={id} className="mt-2">
      {cities.length ? (
        <ul
          className={`gap-x-5 gap-y-0.5 text-xs text-slate-600 ${
            columns ? "grid sm:grid-cols-2 xl:grid-cols-3" : "space-y-0.5"
          }`}
        >
          {cities.map((city) => (
            <li key={city.name} className="flex min-w-0 items-baseline gap-2">
              <span className="min-w-0 truncate" title={city.name}>
                {city.name}
              </span>
              <span
                aria-hidden="true"
                className="min-w-2 flex-1 translate-y-[-3px] border-b border-dotted border-slate-300"
              />
              <strong className="shrink-0 text-slate-800 tabular-nums">
                {count(city.value)}
              </strong>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-slate-400">{noCitiesText}</p>
      )}
    </div>
  );
}

function Leaf({
  leaf,
  nodeId,
  open,
  onToggle,
}: {
  leaf: TreeViewLeaf;
  nodeId: string;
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
          <span className="self-center">
            <CityToggle
              id={nodeId}
              name={leaf.label}
              isOpen={isOpen}
              onToggle={onToggle}
            />
          </span>
        </div>
        {isOpen ? <CityList id={nodeId} cities={leaf.cities} columns /> : null}
      </div>
    </li>
  );
}

function Branch({
  branch,
  open,
  onToggle,
}: { branch: TreeViewBranch } & NodeControl) {
  const style = BRANCH_STYLES[branch.key];
  const isOpen = open.includes(branch.key);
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
          <CityToggle
            id={branch.key}
            name={branch.label}
            isOpen={isOpen}
            onToggle={onToggle}
          />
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
            open={open}
            onToggle={onToggle}
          />
        ))}
      </ul>
    </div>
  );
}

export function ImplantationTreeView({
  tree,
  defaultOpen = [],
}: {
  tree: TreeViewModel;
  // Os nós que já começam abertos (usado nos testes e na prévia).
  defaultOpen?: string[];
}) {
  return (
    <TreeView
      tree={tree}
      defaultOpen={defaultOpen}
      ariaLabel="Árvore das implantações"
      noCitiesText="Nenhuma implantação por cidade."
      idPrefix=""
    />
  );
}

// O desenho, para qualquer árvore com a forma acima.
export function TreeView({
  tree,
  defaultOpen = [],
  ariaLabel,
  noCitiesText,
  idPrefix,
}: {
  tree: TreeViewModel;
  defaultOpen?: string[];
  ariaLabel: string;
  noCitiesText: string;
  idPrefix: string;
}) {
  const [open, setOpen] = useState<string[]>(defaultOpen);
  const onToggle = (id: string) => setOpen((current) => toggleTreeNode(current, id));
  const lnaOpen = open.includes("lna");
  return (
    <TreeScope.Provider value={{ idPrefix, noCitiesText }}>
      <div
        className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-0"
        role="group"
        aria-label={ariaLabel}
      >
        <div
          className={`rounded-2xl border border-[#0B3B66]/25 bg-[#EAF2F8] px-6 py-5 lg:shrink-0 ${
            lnaOpen ? "lg:w-64" : "lg:w-44 text-center"
          }`}
        >
          <p className="text-xs font-bold tracking-[0.18em] text-[#0B3B66]">
            {tree.label}
          </p>
          <div
            className={`mt-1 flex items-center gap-2 ${lnaOpen ? "" : "justify-center"}`}
          >
            <p className="text-4xl leading-tight font-bold text-[#0B3B66] tabular-nums">
              {count(tree.total)}
            </p>
            <CityToggle
              id="lna"
              name={tree.label}
              isOpen={lnaOpen}
              onToggle={onToggle}
            />
          </div>
          {lnaOpen ? <CityList id="lna" cities={tree.cities} /> : null}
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
    </TreeScope.Provider>
  );
}
