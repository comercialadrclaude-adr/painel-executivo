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

// Como no painel do Pós-Corte: Exec = Finalizada, Exoc = Encerrada com Ocorrência. Paralisadas, canceladas e o
// resto não entram na conta (pedido do usuário, 22/12/2026).
export type CadastroLesteStatusCounts = {
  exec: number;
  exoc: number;
};

export type CadastroLesteTeamRow = CadastroLesteStatusCounts & {
  team: string;
  total: number; // Exec + Exoc (O.S. percorridas)
  connections: number; // matrículas distintas das executadas
  days: number; // dias com alguma O.S. executada
  perDay: number; // percorridas ÷ dias com produção
  assertiveness: number | null; // Exec ÷ (Exec + Exoc), a Assertividade do Pós-Corte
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
  daily: { date: string; exec: number; exoc: number }[];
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
  return { exec: 0, exoc: 0 };
}

function addStatus(counts: CadastroLesteStatusCounts, status: string) {
  const s = normText(status);
  if (s === "FINALIZADA") counts.exec += 1;
  else if (s === "ENCERRADA COM OCORRENCIA") counts.exoc += 1;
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
    if (!isExecutedStatus(row.status)) return;
    addStatus(counts, row.status);
    if (row.connection) connections.add(row.connection);
    if (row.date) days.add(dayKey(row.date));
  });
  const total = counts.exec + counts.exoc;
  return {
    team,
    ...counts,
    total,
    connections: connections.size,
    days: days.size,
    perDay: days.size ? total / days.size : 0,
    assertiveness: total > 0 ? counts.exec / total : null,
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
        own.forEach((row) => {
          if (sameLabel.includes(row.code)) addStatus(counts, row.status);
        });
        return {
          code: sameLabel.join(" / "),
          label: service.label,
          total: counts.exec + counts.exoc,
          ...counts,
        };
      })
      .filter((service) => service.total > 0);
    const dailyMap = new Map<string, { exec: number; exoc: number }>();
    own.forEach((row) => {
      if (!row.date || !isExecutedStatus(row.status)) return;
      const key = dayKey(row.date);
      const entry = dailyMap.get(key) ?? { exec: 0, exoc: 0 };
      if (normText(row.status) === "FINALIZADA") entry.exec += 1;
      else entry.exoc += 1;
      dailyMap.set(key, entry);
    });
    const daily = [...dailyMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, value]) => ({ date, ...value }));
    return { id: group.id, label: group.label, teams, total, services, daily };
  });
}
