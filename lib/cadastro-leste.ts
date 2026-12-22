// Aba "Cadastro Comercial e VCG" da Interior Leste (22/12/2026): produtividade das equipes de cadastro, em duas
// turmas separadas. Só a tela: nenhum PDF, texto ou Excel lê isto. Os números saem das atividades (planilha de
// diárias da Leste); o resultado do cadastro (titular trocado, cadastro feito…) virá do Forms, que ainda vai nascer.

export type CadastroLesteGroupId = "comercial" | "vcg";

export type CadastroLesteRow = {
  team: string;
  code: string;
  status: string;
  date: Date | null;
  connection: string;
};

export type CadastroLesteService = { code: string; label: string };

export const CADASTRO_LESTE_GROUPS: {
  id: CadastroLesteGroupId;
  label: string;
  // Prefixos do Recurso (comparados sem acento e em maiúsculas). RIORECLT é o nome da lista de logins;
  // RIORECTLT é o que aparece nas atividades; as duas grafias valem.
  prefixes: string[];
  services: CadastroLesteService[];
}[] = [
  {
    id: "comercial",
    label: "Cadastro Comercial",
    prefixes: ["RIORECTLT", "RIORECLT"],
    services: [{ code: "202012", label: "Vistoria de recadastro" }],
  },
  {
    id: "vcg",
    label: "Cadastro VCG",
    prefixes: ["RIOVCGVENLT"],
    services: [
      { code: "302002", label: "Verificação cadastral (vistoria de campo)" },
      { code: "202002", label: "Verificação cadastral (vistoria de campo)" },
      { code: "113001", label: "Vendas factível água" },
      { code: "313001", label: "Vendas factível água" },
      { code: "317007", label: "Implantação de ligação de água 3/4 terra" },
    ],
  },
];

export type CadastroLesteStatusCounts = {
  finalized: number; // Finalizada
  withOccurrence: number; // Encerrada com Ocorrência
  paused: number; // Paralisada
  cancelled: number; // Cancelada
  open: number; // Iniciada, Pendente e o resto
};

export type CadastroLesteTeamRow = CadastroLesteStatusCounts & {
  team: string;
  total: number;
  executed: number; // Finalizada + Encerrada com Ocorrência
  connections: number; // matrículas distintas das executadas
  days: number; // dias com alguma O.S. executada
  perDay: number; // executadas ÷ dias com produção
  effectiveness: number | null; // finalizadas ÷ percorridas (total sem canceladas)
};

export type CadastroLesteGroup = {
  id: CadastroLesteGroupId;
  label: string;
  teams: CadastroLesteTeamRow[];
  total: CadastroLesteTeamRow;
  services: (CadastroLesteStatusCounts & {
    code: string;
    label: string;
    total: number;
  })[];
  daily: { date: string; finalized: number; executed: number }[];
};

const normText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim();

function dayKey(date: Date) {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

function emptyCounts(): CadastroLesteStatusCounts {
  return { finalized: 0, withOccurrence: 0, paused: 0, cancelled: 0, open: 0 };
}

function addStatus(counts: CadastroLesteStatusCounts, status: string) {
  const s = normText(status);
  if (s === "FINALIZADA") counts.finalized += 1;
  else if (s === "ENCERRADA COM OCORRENCIA") counts.withOccurrence += 1;
  else if (s.startsWith("PARALIS") || s.startsWith("PARALIZ")) counts.paused += 1;
  else if (s.startsWith("CANCELAD")) counts.cancelled += 1;
  else counts.open += 1;
}

export function cadastroLesteGroupOf(team: string): CadastroLesteGroupId | null {
  const t = normText(team);
  for (const group of CADASTRO_LESTE_GROUPS)
    if (group.prefixes.some((prefix) => t.startsWith(prefix))) return group.id;
  return null;
}

function teamRow(team: string, rows: CadastroLesteRow[]): CadastroLesteTeamRow {
  const counts = emptyCounts();
  const connections = new Set<string>();
  const days = new Set<string>();
  rows.forEach((row) => {
    addStatus(counts, row.status);
    const executed = isExecutedStatus(row.status);
    if (executed && row.connection) connections.add(row.connection);
    if (executed && row.date) days.add(dayKey(row.date));
  });
  const executed = counts.finalized + counts.withOccurrence;
  const percorridas = rows.length - counts.cancelled;
  return {
    team,
    ...counts,
    total: rows.length,
    executed,
    connections: connections.size,
    days: days.size,
    perDay: days.size ? executed / days.size : 0,
    effectiveness: percorridas > 0 ? counts.finalized / percorridas : null,
  };
}

function isExecutedStatus(status: string) {
  const s = normText(status);
  return s === "FINALIZADA" || s === "ENCERRADA COM OCORRENCIA";
}

// As linhas já vêm filtradas pelo mês e pela cidade escolhidos no painel. Só entram as O.S. dos serviços de cada
// turma (as outras linhas das mesmas equipes, como DDS, refeição e checklist, não são produção).
export function buildCadastroLeste(rows: CadastroLesteRow[]): CadastroLesteGroup[] {
  return CADASTRO_LESTE_GROUPS.map((group) => {
    const codes = new Set(group.services.map((service) => service.code));
    const own = rows.filter(
      (row) => cadastroLesteGroupOf(row.team) === group.id && codes.has(row.code),
    );
    const byTeam = new Map<string, CadastroLesteRow[]>();
    own.forEach((row) => {
      const key = normText(row.team);
      byTeam.set(key, [...(byTeam.get(key) ?? []), row]);
    });
    const teams = [...byTeam.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([team, teamRows]) => teamRow(team, teamRows));
    const total = teamRow("Total", own);
    const services = group.services
      .filter(
        (service, index, list) =>
          list.findIndex((other) => other.label === service.label) === index,
      )
      .map((service) => {
        const sameLabel = group.services
          .filter((other) => other.label === service.label)
          .map((other) => other.code);
        const counts = emptyCounts();
        let count = 0;
        own.forEach((row) => {
          if (!sameLabel.includes(row.code)) return;
          count += 1;
          addStatus(counts, row.status);
        });
        return { code: sameLabel.join(" / "), label: service.label, total: count, ...counts };
      })
      .filter((service) => service.total > 0);
    const dailyMap = new Map<string, { finalized: number; executed: number }>();
    own.forEach((row) => {
      if (!row.date || !isExecutedStatus(row.status)) return;
      const key = dayKey(row.date);
      const entry = dailyMap.get(key) ?? { finalized: 0, executed: 0 };
      entry.executed += 1;
      if (normText(row.status) === "FINALIZADA") entry.finalized += 1;
      dailyMap.set(key, entry);
    });
    const daily = [...dailyMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, value]) => ({ date, ...value }));
    return { id: group.id, label: group.label, teams, total, services, daily };
  });
}
