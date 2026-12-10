import { useState } from "react";
import {
  BRANCH_STYLES,
  CityList,
  CityToggle,
  Link,
  TONES,
  TreeScope,
  count,
  toggleTreeNode,
} from "@/components/implantation-tree";
import type {
  OtherChannelPending,
  SalesTree,
  SalesTreeCity,
  SalesTreeLeaf,
} from "@/lib/sales-tree";
import { EMPTY_OTHER_CHANNEL_PENDING, salesTreeFrontsShown } from "@/lib/sales-tree";

// A árvore das vendas, no mesmo desenho das outras árvores do painel: TOTAL DE VENDAS à
// esquerda → Comercial e Base Faturável no meio → Faturadas, Social e Backlog (com as três
// etapas do Backlog embaixo) à direita, ligados por traços. A Venda Outros Canais soma no total e fica
// no alto da coluna dele, "soma no total" (antes ficava à parte, "fora do total"; 21/10/2026: "Pode juntar
// vendas de outros canais nos totais igual ao pdf"). Só nomes e números; só mostra o que o modelo
// (lib/sales-tree.ts) entrega.
//
// Cada número, menos o da Base Faturável (e o das caixinhas dela), tem um "+" que abre, no lugar,
// a contagem daquele nó por cidade (e vira "−" para fechar), como nas árvores das implantações e
// dos termos. A Base Faturável fica sem "+": o usuário disse que sabemos que são todas de Rio
// Bonito (14/10/2026).
//
// Os pendentes da Venda Outros Canais (pedido do usuário, 10/12/2026: "pode colocar esses dois status no balão desta aba e
// o motivo da exoc pode colocar dentro do +"): embaixo da meta, o cartão traz os pedidos de Outros canais que ainda não
// viraram venda, em Não programadas, Programadas aguardando execução (só quando existe) e Exoc; o "+" abre, além das
// cidades, a lista das Exoc com o status e o motivo. Os pendentes não somam no número do cartão nem no total.

// As classes dos pendentes, na ordem do cartão. A "Programadas, aguardando execução" só aparece quando existe.
const PENDING_KINDS = [
  { key: "notScheduled", label: "Não programadas", always: true },
  { key: "scheduled", label: "Programadas, aguardando execução", always: false },
  { key: "exoc", label: "Exoc (não executadas)", always: true },
] as const;

function OtherPendingBox({ pending }: { pending: OtherChannelPending }) {
  return (
    <div
      className="mt-2 max-w-64 rounded-lg border-l-2 border-amber-400 bg-slate-50 px-2.5 py-1.5"
      data-other-pending
    >
      <p className="flex items-baseline justify-between gap-3 text-[11px] font-semibold text-slate-700">
        <span>Pendentes</span>
        <span className="tabular-nums" data-other-pending-total>
          {count(pending.total)}
        </span>
      </p>
      <ul className="mt-0.5 space-y-0.5">
        {PENDING_KINDS.filter((kind) => kind.always || pending[kind.key] > 0).map((kind) => (
          <li
            key={kind.key}
            className="flex items-baseline justify-between gap-3 text-[11px] text-slate-500"
            data-other-pending-kind={kind.key}
          >
            <span>
              <span aria-hidden="true">↳ </span>
              {kind.label}
            </span>
            <span className="shrink-0 text-slate-700 tabular-nums">{count(pending[kind.key])}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Dentro do "+": cada Exoc com o status (a ocorrência do encerramento) e o motivo (as observações técnicas).
function OtherExocList({ pending }: { pending: OtherChannelPending }) {
  if (!pending.exocItems.length) return null;
  return (
    <div className="mt-3 border-t border-slate-200 pt-2" data-other-exoc>
      <p className="text-[11px] font-bold text-slate-700">Exoc · motivo da não execução</p>
      <ul className="mt-1 max-h-80 space-y-1.5 overflow-y-auto pr-1">
        {pending.exocItems.map((item) => (
          <li
            key={item.request || `${item.connection}-${item.requestedAt}`}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px]"
            data-other-exoc-item
          >
            <p className="font-semibold text-slate-700">{item.status}</p>
            <p className="text-slate-500">
              Matrícula {item.connection} · {item.city}
              {item.request ? ` · pedido ${item.request}` : ""} de {item.requestedAt}
              {item.closedAt !== "—" ? ` · encerrado em ${item.closedAt}` : ""}
            </p>
            <p className="mt-0.5 break-words whitespace-pre-line text-slate-600" data-other-exoc-reason>
              {item.reason || "Sem motivo informado"}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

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
  cities,
  open,
  onToggle,
}: {
  branchKey: string;
  style: keyof typeof BRANCH_STYLES;
  label: string;
  value: number;
  leaves?: SalesTreeLeaf[];
  // Quando vem, o número tem o "+" que abre as cidades (a Base Faturável não traz).
  cities?: SalesTreeCity[];
  open: string[];
  onToggle: (id: string) => void;
}) {
  const colors = BRANCH_STYLES[style];
  const isOpen = open.includes(branchKey);
  return (
    <div
      className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:gap-0"
      data-branch={branchKey}
    >
      <Link />
      <div
        className={`rounded-2xl border px-5 py-4 lg:shrink-0 ${colors.box} ${
          isOpen ? "lg:w-64" : "lg:w-44"
        }`}
      >
        <p className={`text-sm font-bold ${colors.title}`}>{label}</p>
        <div className="flex items-center gap-2">
          <p className={`text-3xl leading-tight font-bold tabular-nums ${colors.title}`}>
            {count(value)}
          </p>
          {cities ? (
            <CityToggle id={branchKey} name={label} isOpen={isOpen} onToggle={onToggle} />
          ) : null}
        </div>
        {cities && isOpen ? <CityList id={branchKey} cities={cities} /> : null}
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

export function SalesTreeView({
  tree,
  defaultOpen = [],
  otherGoal = null,
  otherPending = EMPTY_OTHER_CHANNEL_PENDING,
  hideEmptyFronts = false,
}: {
  tree: SalesTree;
  // Os pedidos de Outros canais que ainda não viraram venda (10/12/2026): no cartão e, as Exoc, dentro do "+".
  otherPending?: OtherChannelPending;
  // Interior Leste (07/12/2026): a Venda comercial e a Venda Outros Canais só aparecem com dado.
  hideEmptyFronts?: boolean;
  // A meta das vendas de outros canais, do Metas.xlsx (pedido do usuário, 15/10/2026): aparece no cartão
  // da Venda Outros Canais. Sem meta cadastrada, o cartão traz só o número.
  otherGoal?: number | null;
  // Os nós que já começam abertos (usado nos testes e na prévia).
  defaultOpen?: string[];
}) {
  const [open, setOpen] = useState<string[]>(defaultOpen);
  const onToggle = (id: string) => setOpen((current) => toggleTreeNode(current, id));
  const totalOpen = open.includes("total");
  const otherOpen = open.includes("otherChannels");
  const shown = salesTreeFrontsShown(tree, hideEmptyFronts, otherGoal, otherPending.total);
  return (
    <TreeScope.Provider value={{ idPrefix: "vendas-", noCitiesText: "Nenhuma venda por cidade." }}>
      <div data-sales-tree>
        <div
          className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-0"
          role="group"
          aria-label="Árvore das vendas"
        >
          {/* O cartão da Venda Outros Canais fica no alto da coluna do TOTAL, no espaço vazio ao lado das
              frentes (pedido do usuário, 19/10/2026: "Mova esse card para cima para ganharmos espaço");
              antes ocupava uma linha inteira embaixo da árvore. Em tela estreita (`contents`) não há
              espaço a ganhar e ele segue no fim da pilha. O traço do TOTAL vai junto com ele, para
              continuar saindo do meio do cartão. */}
          <div className="contents lg:flex lg:shrink-0 lg:flex-col lg:gap-3 lg:self-stretch">
            {shown.otherChannels ? (
            <div
              className={`order-last rounded-2xl border border-slate-200 bg-white px-5 py-3 lg:order-none lg:mr-7 ${
                otherOpen ? (otherPending.exocItems.length ? "lg:w-80" : "lg:w-64") : "w-fit"
              }`}
              data-other-channels
            >
              <p className="text-sm font-bold text-slate-700">{tree.otherChannels.label}</p>
              <div className="flex items-center gap-2">
                <p className="text-3xl leading-tight font-bold text-[#102840] tabular-nums">
                  {count(tree.otherChannels.value)}
                </p>
                <CityToggle
                  id="otherChannels"
                  name={tree.otherChannels.label}
                  isOpen={otherOpen}
                  onToggle={onToggle}
                />
              </div>
              <p className="text-[11px] text-slate-500">soma no total</p>
              {otherGoal === null ? null : (
                <p className="mt-1 text-[11px] font-semibold text-slate-600" data-other-goal>
                  Meta {count(otherGoal)} ·{" "}
                  {tree.otherChannels.value >= otherGoal
                    ? "Meta atingida"
                    : `A realizar ${count(otherGoal - tree.otherChannels.value)} (${(
                        ((otherGoal - tree.otherChannels.value) / otherGoal) *
                        100
                      ).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%)`}
                </p>
              )}
              {otherPending.total > 0 ? <OtherPendingBox pending={otherPending} /> : null}
              {otherOpen ? <CityList id="otherChannels" cities={tree.otherChannels.cities} /> : null}
              {otherOpen ? <OtherExocList pending={otherPending} /> : null}
            </div>
            ) : null}
            <div className="contents lg:my-auto lg:flex lg:items-center">
              <div
                className={`rounded-2xl border border-[#102840]/25 bg-[#E7F0F6] px-6 py-5 lg:shrink-0 ${
                  totalOpen ? "lg:w-64" : "text-center lg:w-44"
                }`}
                data-sales-total
              >
                <p className="text-xs font-bold tracking-[0.18em] text-[#102840]">{tree.label}</p>
                <div className={`mt-1 flex items-center gap-2 ${totalOpen ? "" : "justify-center"}`}>
                  <p className="text-4xl leading-tight font-bold text-[#102840] tabular-nums">
                    {count(tree.total)}
                  </p>
                  <CityToggle id="total" name={tree.label} isOpen={totalOpen} onToggle={onToggle} />
                </div>
                {totalOpen ? <CityList id="total" cities={tree.cities} /> : null}
              </div>
              <Link className="lg:grow" />
            </div>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-5 border-l-2 border-slate-300 pl-4 lg:gap-6 lg:self-stretch lg:justify-center lg:pl-0">
            {shown.commercial ? (
              <Branch
                branchKey="commercial"
                style="services"
                label={tree.commercial.label}
                value={tree.commercial.value}
                cities={tree.commercial.cities}
                open={open}
                onToggle={onToggle}
              />
            ) : null}
            <Branch
              branchKey="faturable"
              style="vcg"
              label={tree.faturable.label}
              value={tree.faturable.value}
              leaves={tree.faturable.leaves}
              open={open}
              onToggle={onToggle}
            />
          </div>
        </div>
      </div>
    </TreeScope.Provider>
  );
}
