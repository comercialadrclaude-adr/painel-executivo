import type {
  CadastroLesteGroup,
  CadastroLesteTeamRow,
} from "@/lib/cadastro-leste";

// Aba "Cadastro Comercial e VCG" da Interior Leste (22/12/2026): uma seção por turma, cada uma com o total em
// cards, a tabela por equipe, os serviços que a turma executa e a produção por dia. Só lê o que `buildCadastroLeste`
// devolve; sem nenhuma conta própria além de formatar.

const number = (value: number) => value.toLocaleString("pt-BR");
const decimal = (value: number) =>
  value.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const percent = (value: number | null) =>
  value === null
    ? "—"
    : `${(value * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

const TONES = {
  comercial: { bar: "bg-sky-500", head: "from-[#102840] to-[#176B9C]" },
  vcg: { bar: "bg-emerald-500", head: "from-[#0B5D4B] to-[#1B8A6B]" },
} as const;

function dayLabel(key: string) {
  const [, month, day] = key.split("-");
  return `${day}/${month}`;
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-[#102840]">{value}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p> : null}
    </div>
  );
}

function TeamTable({ group }: { group: CadastroLesteGroup }) {
  const rows: CadastroLesteTeamRow[] = [...group.teams, group.total];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm" data-cadastro-leste-table={group.id}>
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
            <th className="px-3 py-2 font-semibold">Equipe</th>
            <th className="px-3 py-2 text-right font-semibold">O.S.</th>
            <th className="px-3 py-2 text-right font-semibold">Exec</th>
            <th className="px-3 py-2 text-right font-semibold">Exoc</th>
            <th className="px-3 py-2 text-right font-semibold">Matrículas</th>
            <th className="px-3 py-2 text-right font-semibold">Dias</th>
            <th className="px-3 py-2 text-right font-semibold">Por dia</th>
            <th className="px-3 py-2 text-right font-semibold">Assertividade</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isTotal = row.team === "Total";
            return (
              <tr
                key={row.team}
                data-total-row={isTotal ? "" : undefined}
                className={`border-b border-slate-100 ${isTotal ? "bg-slate-50 font-bold" : ""}`}
              >
                <td className="px-3 py-2">{row.team}</td>
                <td className="px-3 py-2 text-right">{number(row.total)}</td>
                <td className="px-3 py-2 text-right">{number(row.exec)}</td>
                <td className="px-3 py-2 text-right">{number(row.exoc)}</td>
                <td className="px-3 py-2 text-right">{number(row.connections)}</td>
                <td className="px-3 py-2 text-right">{number(row.days)}</td>
                <td className="px-3 py-2 text-right">{decimal(row.perDay)}</td>
                <td className="px-3 py-2 text-right">{percent(row.assertiveness)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DailyBars({ group }: { group: CadastroLesteGroup }) {
  const max = Math.max(1, ...group.daily.map((day) => day.exec + day.exoc));
  const tone = TONES[group.id];
  return (
    <div className="flex items-end gap-1.5 overflow-x-auto pb-1" data-cadastro-leste-daily={group.id}>
      {group.daily.map((day) => (
        <div key={day.date} className="flex min-w-9 flex-col items-center gap-1">
          <span className="text-[11px] font-semibold text-slate-700">{number(day.exec + day.exoc)}</span>
          <div
            className={`w-6 rounded-t ${tone.bar}`}
            style={{ height: `${Math.max(4, Math.round(((day.exec + day.exoc) / max) * 96))}px` }}
            title={`${dayLabel(day.date)}: ${day.exec} Exec, ${day.exoc} Exoc`}
          />
          <span className="text-[10px] text-slate-500">{dayLabel(day.date)}</span>
        </div>
      ))}
    </div>
  );
}

function GroupSection({ group }: { group: CadastroLesteGroup }) {
  const tone = TONES[group.id];
  const total = group.total;
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white pb-5 shadow-none" data-cadastro-leste-group={group.id}>
      <div className={`rounded-t-2xl bg-gradient-to-r ${tone.head} px-5 py-3 text-white`}>
        <h3 className="text-base font-bold">{group.label}</h3>
        <p className="text-xs text-white/80">
          {group.teams.length} {group.teams.length === 1 ? "equipe" : "equipes"} com serviço no período
        </p>
      </div>
      {total.total === 0 ? (
        <p className="px-5 text-sm text-slate-500">Nenhuma O.S. dessa turma no período escolhido.</p>
      ) : (
        <div className="space-y-5 px-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Stat label="O.S. percorridas" value={number(total.total)} hint="Exec + Exoc" />
            <Stat label="Exec" value={number(total.exec)} />
            <Stat label="Exoc" value={number(total.exoc)} />
            <Stat label="Assertividade" value={percent(total.assertiveness)} hint="Exec ÷ (Exec + Exoc), como no Pós-Corte" />
            <Stat label="Média por dia" value={decimal(total.perDay)} hint={`${number(total.days)} dias com produção`} />
          </div>
          <TeamTable group={group} />
          {group.services.length ? (
            <div>
              <h4 className="mb-2 text-sm font-bold text-[#102840]">Serviços executados</h4>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
                      <th className="px-3 py-2 font-semibold">Serviço</th>
                      <th className="px-3 py-2 text-right font-semibold">O.S.</th>
                      <th className="px-3 py-2 text-right font-semibold">Exec</th>
                      <th className="px-3 py-2 text-right font-semibold">Exoc</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.services.map((service) => (
                      <tr key={service.label} className="border-b border-slate-100">
                        <td className="px-3 py-2">
                          {service.label} <span className="text-xs text-slate-400">({service.code})</span>
                        </td>
                        <td className="px-3 py-2 text-right">{number(service.total)}</td>
                        <td className="px-3 py-2 text-right">{number(service.exec)}</td>
                        <td className="px-3 py-2 text-right">{number(service.exoc)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
          {group.daily.length ? (
            <div>
              <h4 className="mb-2 text-sm font-bold text-[#102840]">O.S. percorridas por dia</h4>
              <DailyBars group={group} />
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

export function CadastroLestePanel({ groups, periodText }: { groups: CadastroLesteGroup[]; periodText: string }) {
  return (
    <div className="space-y-5" data-cadastro-leste>
      <div className="rounded-2xl bg-[linear-gradient(135deg,#0E7482_0%,#16A5B8_100%)] px-4 py-4 text-white sm:px-6">
        <h2 className="text-base font-bold sm:text-lg">Cadastro Comercial e VCG — Interior Leste</h2>
        <p className="mt-1 text-xs text-white/85">
          Produtividade das equipes de cadastro, em duas turmas (paralisadas e canceladas não entram) · {periodText} · só na tela, em validação. O
          resultado do cadastro (titular trocado, cadastro feito) entra quando o Forms existir.
        </p>
      </div>
      {groups.map((group) => (
        <GroupSection key={group.id} group={group} />
      ))}
    </div>
  );
}
