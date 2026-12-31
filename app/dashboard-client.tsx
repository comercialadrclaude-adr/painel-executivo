"use client";

import {
  Fragment,
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useDeferredValue,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUp,
  Building2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  Copy,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FileQuestion,
  Filter,
  FolderOpen,
  Gauge,
  Hourglass,
  Lightbulb,
  MapPin,
  RefreshCw,
  SearchCheck,
  ShieldAlert,
  Target,
  TrendingUp,
  UploadCloud,
  Users,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { openPrintPreview } from "@/lib/print-dashboard";
import {
  buildRecurrenceIndex,
  isRecurrentTerm,
  recurrentQueueItems,
  recurrenceSituationLabel,
  summarizeRecurrence,
} from "@/lib/term-recurrence";
import {
  buildDailyMatrix,
  goalPerBusinessDay,
  heatColor,
  MATRIX_PALETTE,
  NON_BUSINESS_COLORS,
  type DailyMatrixInput,
} from "@/lib/daily-matrix";
import { BillingTreeView } from "@/components/billing-tree";
import { GoalSplitBadge } from "@/components/goal-split-badge";
import { ProvisionalMatriculaEditor } from "@/components/provisional-matricula-editor";
import { TreeView } from "@/components/implantation-tree";
import { SalesTreeView } from "@/components/sales-tree";
import { TermBilledTotalCard } from "@/components/term-billed-total-card";
import { TermBillingTreeView } from "@/components/term-billing-tree";
import { TermTreeView } from "@/components/term-tree";
import { buildBillingTree } from "@/lib/billing-tree";
import {
  INSTALLMENT_CEILING,
  addKinds,
  billingKindOf,
  classifyBilling,
  isInstallmentValue,
} from "@/lib/billing-kind";
import {
  detectStableFolderChange,
  folderSignature,
  isDataFileName,
} from "@/lib/folder-watch";
import { buildSalesTree, lesteSalesTree } from "@/lib/sales-tree";
import { buildCadastroLeste } from "@/lib/cadastro-leste";
import { CadastroLestePanel } from "@/components/cadastro-leste-panel";
import type { OtherChannelPending } from "@/lib/sales-tree";
import {
  MATRICULA_EDITS_POLL_MS,
  applyMatriculaEdits,
  fetchSharedMatriculaEdits,
  loadCachedMatriculaEdits,
  matriculaEditTargets,
  mergeSharedMatriculaEdits,
  originalsByReal,
  removeSharedMatriculaEdit,
  saveCachedMatriculaEdits,
  saveSharedMatriculaEdit,
  type MatriculaEdits,
} from "@/lib/provisional-matricula";
import { salesTreeForReport, treeForReport } from "@/lib/summary-trees";
import { buildTermBillingTrees } from "@/lib/term-billing-tree";
import {
  buildImplantationSummaryTree,
  buildImplantationTree,
} from "@/lib/implantation-tree";
import { buildTermTree, type TermFrontInput, visibleTermTree } from "@/lib/term-tree";
import {
  SOCIAL_PLACE_LABEL,
  socialPlace,
  splitSocialFaturables,
  type SocialSplit,
} from "@/lib/faturable-social-split";
import {
  BILLED_PLACE_LABEL,
  WITHOUT_REGISTRATION_LABEL,
  BASE_BOXES,
  billedPlace,
  buildBaseImplantationBridge,
  monthReferenceLabel,
  splitBilledByMonthCharge,
  splitBilledFaturables,
  splitWithoutRegistration,
  withoutRegistrationOrigin,
  type BaseImplantationBridge,
  type BilledSplit,
  type ImplantationMarks,
  type ImplantationSituation,
  type WithoutRegistrationSplit,
} from "@/lib/base-implantation-bridge";
import { groupTermsByServiceFront, isRecoveryTeam, termFrontForTeam } from "@/lib/service-fronts";
import { NON_BILLING_TERM_OS } from "@/lib/non-billing-terms";
import {
  assignTermCharges,
  groupTermCharges,
  isTermBillingRubric,
} from "@/lib/term-billing-rubrics";
import {
  buildCommissionIndex,
  commissionDecisionLabel,
  commissionObservation,
  commissionOsKey,
  isCommissionCancelled,
  isCommissionReleased,
  summarizeCommission,
  type CommissionEntry,
} from "@/lib/term-commission";
import {
  LESTE_CITY_ZONES,
  REGION_IDS,
  REGION_BUTTON_LABELS,
  REGION_LABELS,
  REGION_STORAGE_KEY,
  REGION_THEMES,
  filesForRegion,
  lesteTermRows,
  regionFaviconHref,
  parseRegion,
  type RegionId,
} from "@/lib/regions";
import {
  buildSummaryReportBothHtml,
  type SummaryReportData,
} from "@/lib/summary-report";
import { buildSummaryText } from "@/lib/summary-text";
import { PastaDoPainel, type DataArquivo } from "@/lib/pasta-central";
import { readInParallel } from "@/lib/leitores";
import { skippedColumns, slimCsv, slimXlsx } from "@/lib/planilha-enxuta";

declare global {
  interface Window {
    XLSX?: {
      read: (
        data: ArrayBuffer,
        options: Record<string, unknown>,
      ) => { SheetNames: string[]; Sheets: Record<string, unknown> };
      utils: {
        sheet_to_json: (
          sheet: unknown,
          options: Record<string, unknown>,
        ) => Record<string, unknown>[];
        decode_range: (ref: string) => {
          s: { r: number; c: number };
          e: { r: number; c: number };
        };
        json_to_sheet: (
          rows: Record<string, unknown>[],
          options?: Record<string, unknown>,
        ) => unknown;
        book_new: () => unknown;
        book_append_sheet: (
          workbook: unknown,
          worksheet: unknown,
          name: string,
        ) => void;
      };
      writeFile: (
        workbook: unknown,
        filename: string,
        options?: Record<string, unknown>,
      ) => void;
    };
  }
}

type LocalFileHandle = {
  kind: "file";
  name: string;
  getFile: () => Promise<File>;
};
type LocalDirectoryHandle = {
  kind: "directory";
  name: string;
  values: () => AsyncIterableIterator<LocalFileHandle | LocalDirectoryHandle>;
  queryPermission?: (options: { mode: "read" }) => Promise<PermissionState>;
  requestPermission?: (options: { mode: "read" }) => Promise<PermissionState>;
  isSameEntry?: (other: LocalDirectoryHandle) => Promise<boolean>;
};

type Row = Record<string, unknown> & {
  __FILE?: string;
  __SHEET?: string;
  __PATH?: string;
  __FILE_MODIFIED?: number;
};
type SourceKind =
  | "Atividades"
  | "Forms VCG"
  | "Faturamento Implantação"
  | "Faturamento Termos"
  | "Status Termos"
  | "Comissão Termos"
  | "Acompanhamento Termos"
  | "Atendimento"
  | "Cadastro"
  | "Termos Referência"
  | "Consulta Cliente"
  | "Metas"
  | "Não reconhecido";
type FileAudit = {
  name: string;
  kind: SourceKind;
  rows: number;
  status: "ok" | "warning" | "error";
  note: string;
};
type DataStore = {
  activities: Row[];
  forms: Row[];
  billing: Row[];
  termBilling: Row[];
  termStatus: Row[];
  termCommission: Row[];
  attendance: Row[];
  cadastro: Row[];
  consultaCliente: Row[];
  termReference: Row[];
  goals: Row[];
  files: FileAudit[];
  loadedAt: Date | null;
  rootName: string;
  // O arquivo reconhecido que foi modificado por último (a data embaixo do nome do painel).
  newestFile?: DataArquivo | null;
};
type SelectedFile = {
  file: File;
  path: string;
};
type CachedFileData = {
  parserVersion: number;
  path: string;
  name: string;
  size: number;
  lastModified: number;
  activities: Row[];
  forms: Row[];
  billing: Row[];
  termBilling: Row[];
  termStatus: Row[];
  termCommission: Row[];
  attendance: Row[];
  cadastro: Row[];
  consultaCliente: Row[];
  termReference: Row[];
  goals: Row[];
  files: FileAudit[];
};
type CacheMeta = {
  loadedAt: Date;
  rootName: string;
};
type SharedUpdate = {
  revision: string;
  updatedAt: string;
  updatedBy: string;
};
type GoalIndicator = "venda" | "implantacao" | "termos";
// "Outros canais" é a meta das vendas de outros canais (pedido do usuário, 15/10/2026). Desde 21/10/2026 ela
// entra na meta total de Vendas, como a própria Venda Outros Canais entra no Total de vendas (pedido do
// usuário: "Pode juntar vendas de outros canais nos totais igual ao pdf").
type GoalFront = "Comercial" | "Serviços" | "VCG" | "Total" | "Outros canais" | "Recuperação de Cortados";
type GoalEntry = {
  month: string;
  indicator: GoalIndicator;
  front: GoalFront;
  value: number;
};
type EvolutionActualKey =
  | "salesCommercial"
  | "salesVcg"
  | "salesOther"
  | "salesTotal"
  | "implantationServices"
  | "implantationVcg"
  | "implantationTotal"
  | "termsServices"
  | "termsRecovery"
  | "termsVcg"
  | "termsTotal";
type EvolutionDefinition = {
  label: string;
  indicator: GoalIndicator;
  front: GoalFront;
  actual: EvolutionActualKey;
};
type TermRecord = {
  os: string;
  matricula: string;
  notification: Date | null;
  city: string;
  status: "Negociação" | "Cancelada" | "Aguardando comparecimento" | "Outro";
  days: number | null;
  range: string;
  value: number;
};
type TermCaseStatus =
  "Negociado" | "Cancelado" | "Aguardando comparecimento" | "Sem Status";
type TermCase = {
  key: string;
  os: string;
  matricula: string;
  application: Date | null;
  notification: Date | null;
  negotiation: Date | null;
  city: string;
  front: "Serviços" | "VCG";
  requester: string;
  category: string;
  team: string;
  activityType: string;
  activityStatus: string;
  serviceResponse: string;
  connectionStatus: string;
  status: TermCaseStatus;
  billed: boolean;
  days: number | null;
  range: string;
  value: number;
  nonBillable: boolean;
  nonBillableReason: string;
  sourceFiles: string;
  statusSourceFiles: string;
  billingSourceFiles: string;
  // true quando nenhum export diário de Atividades continha esta O.S. e o
  // caso só existe porque a planilha "Total de Termos" carregada preencheu
  // a lacuna — ver buildTermCases.
  fromReference: boolean;
  // Quando a Comissão mudou a caixinha do termo (só "Sem Status" e "Aguardando comparecimento" não faturados).
  commissionPlacement?: string;
};

function termIrregularityCode(
  record: Pick<TermCase, "serviceResponse" | "front">,
) {
  const code = ["110013", "210013", "310013"].find((item) =>
    record.serviceResponse.includes(item),
  );
  return code ?? `FRENTE:${record.front}`;
}

type TermCycleBucket =
  | "billed"
  | "cancelled"
  | "exempt"
  | "noStatus"
  | "waiting";

// A matriz de ciclo usa a MESMA ordem de precedência dos cards de "Situação e
// prazos": Faturado > Cancelado > Isento > Aguardando / Sem Status. O isento
// vem antes do prazo porque, no dado atual, ele não fatura: entre os termos
// que efetivamente faturaram em setembro, 1 em 230 carregava marca de isenção
// (em janeiro era 1 em 3, antes da mudança de processo de março/abril). Manter
// esse termo em "Aguardando" é reportar como cobrança atrasada um valor que
// não entra, e fazia a matriz divergir dos cards ao lado.
//
// A troca não mexe em nenhum total: o corpo da matriz sai de billedRows, e o
// total de cada linha é a contagem bruta de aplicações. Só muda o rateio entre
// "waiting" e a isenção, cuja soma é constante.
//
// Cancelado e isento são colunas separadas: são dois destinos diferentes da
// O.S. — um é a ordem encerrada, o outro é o termo que existe mas não fatura
// — e somá-los escondia quanto do total aplicado era cada coisa. A ordem de
// precedência acima não muda, então nenhum total se mexe: a coluna única
// apenas se abre em duas.
function termCycleBucket(record: TermCase): TermCycleBucket {
  if (record.billed) return "billed";
  if (record.status === "Cancelado") return "cancelled";
  if (record.nonBillable) return "exempt";
  if (record.status === "Aguardando comparecimento") return "waiting";
  return "noStatus";
}

type SalesRecord = {
  key: string;
  channel: "Venda comercial" | "Faturável" | "Outros canais";
  team: string;
  city: string;
  category: string;
};
type SalesCategory =
  | "Categoria não definida"
  | "Comercial"
  | "Pequeno Comércio"
  | "Social"
  | "Residencial"
  | "Pública"
  | "Industrial"
  | "Outras categorias";
type ImplantationBillingStatus =
  | "Faturada"
  | "Não faturada — Social"
  | "Backlog"
  | "Com serviço adicional"
  | "Clientes sem cadastro";
type CustomerNameCandidate = { name: string; source: string };
type RealizedImplantationRecord = {
  key: string;
  period: string;
  row: Row;
  front: "Serviços" | "VCG";
  sourceFront: string;
  connection: string;
  city: string;
  team: string;
  activityDate: string;
  category: SalesCategory;
  customerName: string;
  customerNameSource: string;
  hasValidCustomerName: boolean;
  status: ImplantationBillingStatus;
  // A matrícula é Social pela categoria da O.S./Cadastro ou pela sub-categoria
  // do Consulta Cliente (SOCIAL, CAD UNICO, PROJETOS, BAIXA RENDA), mesmo
  // quando já faturou: a matrícula Social é contada só como Social.
  social: boolean;
  value: number;
};
// As coortes guardadas antes de existir o campo `social` não o trazem: ele é
// preenchido a partir do dado atual (mergeClosedImplantationSnapshot).
type ClosedImplantationRecord = Omit<RealizedImplantationRecord, "row" | "social"> & {
  social?: boolean;
};
type ClosedImplantationSnapshot = {
  version: 1;
  month: string;
  capturedAt: string;
  updatedAt: string;
  records: ClosedImplantationRecord[];
};
type ClosedImplantationSnapshots = Record<
  string,
  ClosedImplantationSnapshot
>;
type ImplantationBillingRecord = {
  connection: string;
  front: "Serviços" | "VCG";
  value: number;
  period: string;
};
type ImplantationBillingMatch = {
  status: "Faturada" | "Não faturada";
  value: number;
};

const EMPTY: DataStore = {
  activities: [],
  forms: [],
  billing: [],
  termBilling: [],
  termStatus: [],
  termCommission: [],
  attendance: [],
  cadastro: [],
  consultaCliente: [],
  termReference: [],
  goals: [],
  files: [],
  loadedAt: null,
  rootName: "",
};
const COLORS = {
  blue: "#102840",
  blue2: "#2F75B5",
  cyan: "#17C7B5",
  green: "#2E8B57",
  yellow: "#F2B134",
  red: "#C0392B",
  gray: "#94A3B8",
};
// Cada indicador de meta usa sua própria cor de destaque, para que os
// cards de Venda, Implantação e Termos não fiquem todos iguais visualmente
// mesmo tendo o mesmo formato de gráfico.
function goalCardAccent(indicator: GoalIndicator) {
  if (indicator === "venda") return COLORS.blue2;
  if (indicator === "implantacao") return COLORS.green;
  return COLORS.cyan;
}
const DASHBOARD_TAB_BASE_CLASS =
  "dashboard-navigation-item min-h-12 w-full whitespace-normal rounded-xl px-2 py-2.5 text-xs leading-tight font-semibold text-slate-600 sm:px-4 sm:text-sm hover:-translate-y-0.5 hover:bg-slate-50 hover:text-[#102840] data-[state=active]:-translate-y-px data-[state=active]:bg-gradient-to-r data-[state=active]:text-white data-[state=active]:shadow-[0_8px_20px_-10px_rgba(16,40,64,0.9)] [&_svg]:box-content [&_svg]:size-4 [&_svg]:rounded-lg [&_svg]:bg-slate-100 [&_svg]:p-1.5 data-[state=active]:[&_svg]:bg-white/15";
// A aba ativa tem a cor do painel da região (lib/regions.ts, REGION_THEMES).
const MONTH_NAMES = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];
function remainingBusinessDays(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const todayWeekday = now.getDay();
  // Só inclui hoje quando hoje já é dia útil (seg-sex). Antes o +1 era
  // somado incondicionalmente, então um sábado ou domingo entrava como
  // "dia útil restante" e inflava a contagem em 1.
  let total = todayWeekday !== 0 && todayWeekday !== 6 ? 1 : 0;
  const date = new Date(year, month, now.getDate() + 1);
  while (date.getMonth() === month && date.getFullYear() === year) {
    const weekday = date.getDay();
    if (weekday !== 0 && weekday !== 6) total += 1;
    date.setDate(date.getDate() + 1);
  }
  return total;
}
// Dias úteis (segunda a sexta) do mês "AAAA-MM". É o divisor da meta diária:
// a meta do mês distribuída só pelos dias em que a equipe trabalha.
function businessDaysInMonth(key: string) {
  const [year, month] = key.split("-").map(Number);
  if (!year || !month) return 0;
  let total = 0;
  const date = new Date(year, month - 1, 1);
  while (date.getMonth() === month - 1) {
    const weekday = date.getDay();
    if (weekday !== 0 && weekday !== 6) total += 1;
    date.setDate(date.getDate() + 1);
  }
  return total;
}
function dailyGoalValue(goal: number | null, monthKeyValue: string) {
  const days = businessDaysInMonth(monthKeyValue);
  return goal !== null && goal > 0 && days ? goal / days : null;
}
type FrontDailyGoals = {
  services: number | null;
  vcg: number | null;
  total: number | null;
  // Só nos Termos: a meta diária da Recuperação de Cortados (a linha própria da matriz, 07/12/2026).
  recovery?: number | null;
};
// Uma linha de meta diária por frente (Comercial/Serviços e VCG). A frente sem
// meta no Metas.xlsx fica sem linha. Só quando a planilha traz apenas a meta
// total do indicador, sem abrir por frente, é que entra a linha única do total.
function frontDailyGoals(
  goals: { services: number | null; vcg: number | null; total: number | null; recovery?: number | null },
  monthKeyValue: string,
): FrontDailyGoals {
  const services = dailyGoalValue(goals.services, monthKeyValue);
  const vcg = dailyGoalValue(goals.vcg, monthKeyValue);
  const recovery =
    goals.recovery === undefined ? undefined : dailyGoalValue(goals.recovery, monthKeyValue);
  return {
    services,
    vcg,
    total:
      services === null && vcg === null && (recovery ?? null) === null
        ? dailyGoalValue(goals.total, monthKeyValue)
        : null,
    ...(recovery === undefined ? {} : { recovery }),
  };
}
// Agrupa por dia (AAAA-MM-DD) quantos itens de cada frente caíram nele. A
// soma das colunas é, por construção, o número do card que conta os mesmos
// itens.
function dailyProductionSeries(
  items: { day: string; front: "services" | "vcg" }[],
) {
  const byDay = new Map<string, { day: string; services: number; vcg: number }>();
  items.forEach(({ day, front }) => {
    if (!day) return;
    const current = byDay.get(day) ?? { day, services: 0, vcg: 0 };
    current[front] += 1;
    byDay.set(day, current);
  });
  return [...byDay.values()]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((row) => ({ ...row, total: row.services + row.vcg }));
}

// Os serviços de implantação que contam como venda de outros canais. O 117007 (3/4" - TERRA, o par do
// 117002 - ASFALTO) entrou em 15/10/2026: o usuário mostrou quatro O.S. de loja executadas em out/26, duas
// delas 117007, e o painel só contava as outras duas ("tem mais do que o painel está mostrando"). Os quatro
// últimos (117071, 117099, 117090 e 117053) entraram em 17/10/2026: a medida "Vendas Outros Canais" do
// usuário (Power BI) conta os nove serviços dela, e o painel só tinha cinco deles ("Porque Vendas de outros
// canais não está trazendo o número real?"). O código decide, então a grafia do hífen não importa.
const OTHER_CHANNEL_SERVICES = new Set(
  [
    '117002 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - ASFALTO',
    '117007 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - TERRA',
    "117081 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA SOCIAL - BLOCO/PARALELO",
    "117076 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA SOCIAL - TERRA",
    '117045 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - BLOCO/PARALELO',
    "117006 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA - MEDIÇÃO INDIVIDUALIZADA",
    "117071 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA SOCIAL - ASFALTO",
    "117099 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA SOCIAL - CONCRETO",
    "117090 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA SOCIAL - PASSEIO",
    "117053 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4 COM EXTENSÃO - BLOCO/PARALELO",
  ].map(norm),
);
const OTHER_CHANNEL_SERVICE_CODES = new Set([
  "117002",
  "117007",
  "117081",
  "117076",
  "117045",
  "117006",
  "117071",
  "117099",
  "117090",
  "117053",
]);
const INTERIOR_CITY_ZONES = [
  { city: "Aperibé", zone: "2" },
  { city: "Cachoeiras de Macacu", zone: "3" },
  { city: "Cambuci", zone: "4" },
  { city: "Cantagalo", zone: "5" },
  { city: "Casimiro de Abreu", zone: "6" },
  { city: "Cordeiro", zone: "7" },
  { city: "Duas Barras", zone: "8" },
  { city: "Itaocara", zone: "10" },
  { city: "Miracema", zone: "13" },
  { city: "Rio Bonito", zone: "14" },
  { city: "S. Fco. do Itabapoana", zone: "15" },
  { city: "S. Sebastião do Alto", zone: "17" },
];
const INTERIOR_CITY_LABELS = INTERIOR_CITY_ZONES.map(({ city }) => city);
const EXCLUDED_ATTENDANCE_USERS = [
  "18n4wygaa2q",
  "9k4df7p3od",
  "1a6ca97qxhl",
  "1cn0f5pg1kb", // "ATENDENTE DE TESTE", usado só pelos testes
];
// O código que fica no lugar do nome do atendente (LGPD, 30/12/2026): o repositório e o site são públicos, então
// EXCLUDED_ATTENDANCE_USERS guarda o código, nunca o nome. Para incluir alguém: attendanceUserCode(norm("NOME COMPLETO")).
function attendanceUserCode(user: string) {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (let index = 0; index < user.length; index += 1) {
    const code = user.charCodeAt(index);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
const VCG_TEAMS = [
  "RIOVCGVENIN-001",
  "RIOVCGVENIN-002",
  "RIOVCGVENIN-003",
  "RIOVCGVENIN-004",
].map(norm);
const VCG_START_DATE = new Date(2026, 6, 1);
const DEFAULT_EXECUTIVE_FILTERS = {
  month: "all",
  city: "all",
  front: "all",
  day: "all",
  vcgDay: "all",
};

// norm() é chamada milhões de vezes ao abrir o painel (cada val() normaliza os nomes de coluna, cada cidade e cada situação
// passam por ela), e o perfil da abertura mostrou ~20 s só nela (08/12/2026, "Está travando até na troca de aba"). O
// resultado de um mesmo texto é sempre o mesmo, então fica guardado: o texto curto já visto sai da memória, sem refazer a
// troca de acentos e de símbolos. Texto longo (observações, JSON) não é guardado, e a memória é esvaziada se passar de 200 mil
// textos. A memória fica no globalThis (e não numa constante do módulo) porque o módulo chama norm() já ao carregar e porque
// os testes copiam só esta função.
function norm(value: unknown) {
  const raw = typeof value === "string" ? value : String(value ?? "");
  const memory = ((globalThis as { __painelNorm?: Map<string, string> }).__painelNorm ??= new Map<string, string>());
  const cached = memory.get(raw);
  if (cached !== undefined) return cached;
  const result = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .toUpperCase();
  if (raw.length <= 120) {
    if (memory.size >= 200_000) memory.clear();
    memory.set(raw, result);
  }
  return result;
}
function standardSalesCategory(value: unknown): SalesCategory {
  const category = norm(value);
  if (!category) return "Categoria não definida";
  if (isSocialCategory(category)) return "Social";
  if (
    (category.includes("PEQ") && category.includes("COMERC")) ||
    category === "P COMERCIO" ||
    category === "CP"
  )
    return "Pequeno Comércio";
  if (category.includes("COMERC")) return "Comercial";
  if (category.includes("RESID")) return "Residencial";
  if (category.includes("PUBLIC") || category === "P") return "Pública";
  if (category.includes("INDUSTR") || category === "I") return "Industrial";
  return "Outras categorias";
}
const INTERIOR_CITY_KEYS = new Set(INTERIOR_CITY_LABELS.map(norm));
const INTERIOR_CITY_BY_ZONE = new Map<string, string>(
  INTERIOR_CITY_ZONES.map(({ city, zone }) => [zone, city]),
);
const INTERIOR_ZONE_BY_CITY = new Map<string, string>(
  INTERIOR_CITY_ZONES.map(({ city, zone }) => [norm(city), zone]),
);
// Outro nome com que a cidade da região vem nas planilhas → o nome do painel (hoje nenhuma cidade tem; Paquetá, que era o
// "RIO DE JANEIRO - A", é reconhecida pelo bairro desde 08/12/2026, PAQUETA_BAIRRO_KEYS). O apelido também entra em
// INTERIOR_CITY_KEYS, para a linha contar como da região.
const INTERIOR_CITY_ALIASES = new Map<string, string>();
// Interior Lagos × Interior Leste (03/12/2026, lib/regions.ts). As listas acima são as cidades da região que está
// na tela: o botão do cabeçalho troca o conteúdo delas (activateRegion) antes de o painel da região ser montado, e
// cada painel só existe numa região (key={region}). Assim toda conta que já filtrava "as cidades do Interior" passa a
// filtrar as da região, sem mudar nada na Lagos (as 12 cidades de sempre, LAGOS_CITY_ZONES).
const LAGOS_CITY_ZONES = INTERIOR_CITY_ZONES.map((item) => ({ ...item }));
let ACTIVE_REGION: RegionId = "lagos";
function activateRegion(region: RegionId) {
  if (region === ACTIVE_REGION) return;
  ACTIVE_REGION = region;
  const zones = region === "leste" ? LESTE_CITY_ZONES : LAGOS_CITY_ZONES;
  INTERIOR_CITY_ZONES.splice(0, INTERIOR_CITY_ZONES.length, ...zones.map((item) => ({ ...item })));
  INTERIOR_CITY_LABELS.splice(0, INTERIOR_CITY_LABELS.length, ...zones.map(({ city }) => city));
  INTERIOR_CITY_KEYS.clear();
  INTERIOR_CITY_BY_ZONE.clear();
  INTERIOR_ZONE_BY_CITY.clear();
  INTERIOR_CITY_ALIASES.clear();
  for (const { city, zone, aliases = [] } of zones as {
    city: string;
    zone: string;
    aliases?: string[];
  }[]) {
    INTERIOR_CITY_KEYS.add(norm(city));
    // Cidade sem zona própria (Paquetá) não entra no mapa das zonas.
    if (zone) {
      INTERIOR_CITY_BY_ZONE.set(zone, city);
      INTERIOR_ZONE_BY_CITY.set(norm(city), zone);
    }
    for (const alias of aliases) {
      INTERIOR_CITY_KEYS.add(norm(alias));
      INTERIOR_CITY_ALIASES.set(norm(alias), city);
    }
  }
}
function zoneKey(value: unknown) {
  const raw = String(value ?? "").trim();
  if (!/^\d+(?:[.,]0+)?$/.test(raw)) return "";
  return String(Number(raw.replace(",", ".")));
}
function isInteriorCity(value: unknown) {
  return (
    INTERIOR_CITY_KEYS.has(norm(value)) ||
    INTERIOR_CITY_BY_ZONE.has(zoneKey(value))
  );
}
function interiorCityLabel(value: unknown) {
  return (
    INTERIOR_CITY_LABELS.find((item) => norm(item) === norm(value)) ??
    INTERIOR_CITY_ALIASES.get(norm(value)) ??
    INTERIOR_CITY_BY_ZONE.get(zoneKey(value)) ??
    String(value ?? "")
  );
}
function interiorCityZone(value: unknown) {
  return INTERIOR_ZONE_BY_CITY.get(norm(interiorCityLabel(value))) ?? "";
}
function compactCityChartLabel(value: unknown) {
  const label = interiorCityLabel(value);
  return label
    .replace("Cachoeiras de Macacu", "Cach. de Macacu")
    .replace("Casimiro de Abreu", "Casimiro Abreu")
    .replace("S. Fco. do Itabapoana", "S. Fco. Itab.")
    .replace("S. Sebastião do Alto", "S. Seb. Alto");
}
function interiorCityFromRow(row: Row, ...aliases: string[]) {
  const explicit = val(row, ...aliases);
  if (isInteriorCity(explicit)) return interiorCityLabel(explicit);
  const zone = val(
    row,
    "Zona",
    "Código da Zona",
    "Codigo da Zona",
    "Cod. Zona",
    "Localidade",
  );
  return isInteriorCity(zone) ? interiorCityLabel(zone) : String(explicit ?? "");
}
// Uma cidade só pode virar uma barra no ranking. Cada base escreve o mesmo
// município do seu jeito — "Rio Bonito" nas Atividades, "RIO BONITO" no Forms
// — e quem agrupasse pela string crua acabava com as duas grafias lado a
// lado, cada uma carregando parte das vendas. interiorCityLabel() resolve as
// duas para o mesmo rótulo, então tudo que vira `city` passa por aqui.
//
// Quando a linha não traz cidade nenhuma, ainda há duas bases que sabem onde
// a matrícula fica: o Cadastro e, para as cidades que ela cobre, o Consulta
// Cliente. "Cidade não informada" é o último recurso, não o primeiro.
function cityFromRowOrBases(
  explicit: unknown,
  connection: string,
  cadastroCityByConnection: Map<string, string>,
  consultaClienteByConnection: Map<string, ConsultaClienteRecord>,
  team = "",
  cityByTeam?: Map<string, string>,
) {
  const label = interiorCityLabel(explicit);
  if (label) return label;
  const fromCadastro = cadastroCityByConnection.get(connection);
  if (fromCadastro) return fromCadastro;
  const fromConsulta = consultaClienteByConnection.get(connection)?.city;
  if (fromConsulta) return interiorCityLabel(fromConsulta) || "Cidade não informada";
  // Último degrau antes de desistir: a equipe. As Atividades trazem venda,
  // colaborador e cidade na mesma linha, então a equipe que só aparece numa
  // cidade identifica a cidade da linha que não a traz.
  const fromTeam = team ? cityByTeam?.get(team) : "";
  if (fromTeam) return fromTeam;
  return "Cidade não informada";
}
// Enquanto todas as vendas de uma frente que têm cidade conhecida apontam
// para o mesmo município, a que não traz cidade é de lá também — é a cidade
// onde essa frente está atuando. A regra se lê dos próprios dados em vez de
// ficar escrita no código: no dia em que a frente abrir a segunda cidade, o
// conjunto cresce, a dedução para de valer sozinha e a linha volta a ser
// "Cidade não informada". Ninguém precisa lembrar de desligá-la.
function resolveCityFromSingleOperatingCity<T extends { city: string }>(
  records: T[],
) {
  const known = new Set(
    records
      .map((record) => record.city)
      .filter((city) => city && city !== "Cidade não informada"),
  );
  if (known.size !== 1) return { records, city: "", deduced: 0 };
  const city = [...known][0];
  const deduced = records.filter(
    (record) => record.city === "Cidade não informada",
  ).length;
  if (!deduced) return { records, city, deduced: 0 };
  return {
    records: records.map((record) =>
      record.city === "Cidade não informada" ? { ...record, city } : record,
    ),
    city,
    deduced,
  };
}
function connectionKey(value: unknown) {
  return String(value ?? "").replace(/\D/g, "");
}
// Every normalized column key that some part of the app actually reads —
// through val()/text() (which look up row[norm(alias)]) or through
// classifyRows()'s own has() presence check. normalizedRow() below keeps
// only these columns instead of a verbatim copy of every column in the
// source spreadsheet, because holding every original column of every row
// in memory — multiplied across many months of history — was the
// dominant remaining cause of the browser tab running out of memory on a
// large backlog import, even after the parsing and cache-write fixes.
//
// This list must stay a superset of every alias passed to val(), text()
// or classifyRows()'s has(): the "keeps every column val()/text()/
// classifyRows() actually reads" test in
// tests/normalized-row-columns.test.mjs re-derives that alias set from
// this same file at test time and fails if this list would drop one — so
// a val/text alias for a new column needs its normalized form added here
// too, or the test catches the gap before it ships.
//
// Visible trade-off: "Exportar Excel" (exportableRow) re-exports whatever
// survives here, so exported sheets now carry only these columns instead
// of a verbatim copy of the original spreadsheet's full column set.
const NORMALIZED_ROW_KEEP_KEYS = new Set([
  "ANO", "ANO DA META", "ATIVIDADE", "ATUALIZACAO REALIZADA", "CANAL",
  "CATEGORIA", "CATEGORIA ATUAL",
  "CATEGORIA DA LIGACAO", "CATEGORIA LIGACAO", "CHAVE ATIVIDADE", "CIDADE",
  "CLIENTE", "COD PROTOCOLO ORIGEM", "COD ZONA", "CODIGO DA ZONA",
  "COMPETENCIA",
  "CODIGO DESCRICAO", "CODIGO PROTOCOLO ORIGEM", "D CADASTRO CIDADE",
  "DAT NEGOCIACAO", "DAT NOTIFICACAO", "DATA", "DATA DA NEGOCIACAO",
  "DATA DA NOTIFICACAO", "DATA DE ENCERRAMENTO", "DATA ENCERRAMENTO",
  "DATA ENCERRAMENTO DATA", "DATA FORMULARIO", "DATA NEGOCIACAO",
  "DATA NOTIFICACAO", "DEPARTAMENTO", "DESC SITUACAO", "DESCRICAO",
  "DESCRICAO DO SERVICO", "DT ENCERRAMENTO", "EQUIPE", "FRENTE",
  "HORA CONCLUSAO",
  "HORA DA CONCLUSAO", "HORA DE CONCLUSAO", "ID", "ID ATIVIDADE",
  "ID DA ATIVIDADE", "INDICADOR", "LOCALIDADE", "MATRICULA",
  "MELHORIA REALIZADA", "MES", "MES DE REFERENCIA", "META", "META MENSAL",
  "N DA LIGACAO", "N DA SOLICITACAO", "N LIGACAO", "N O S", "NOM CLIENTE",
  "NOME CLIENTE", "NOME DA LOCALIDADE", "NOME DEPARTAMENTO",
  "NOME DO CLIENTE", "NOME DO INQUILINO", "NOME DO PROPRIETARIO",
  "NOME DO PROPRIETARIO OU INQUILINO", "NOME DO SOLICITANTE", "NUM LIGACAO",
  "NUMERO", "NUMERO DA SOLICITACAO", "NUMERO LIGACAO", "NUMERO OS",
  "OBJETIVO", "OCORRENCIA ENCERRAMENTO", "PERIODO", "QTD", "QUANTIDADE",
  "RECURSO", "REFERENCIA DE LEITURA", "RESULTADO",
  "RUBRICA", "SERVICO", "SERVICO ADICIONAIS RESPOSTA", "SERVICO REALIZADO",
  "SERVICOS ADICIONAIS RESPOSTA", "SIT TERMO", "SITUACAO",
  "RESPOSTA ADICIONAL POSTERIOR JSON", "BODY ADICIONAL EXECUTADO",
  "SITUACAO DO TERMO", "SITUACAO LIGACAO", "STATUS", "STATUS DA ATIVIDADE",
  // Do Consulta Cliente: a situação da ligação escrita com o artigo
  // ("Situação DA Ligação") e a sub-categoria, que é o campo que separa quem
  // fatura de quem é Social. Sem as duas nesta lista, normalizedRow as
  // descarta na leitura e o cruzamento não encontra nada. "Instalado em" é a
  // data em que a ligação foi instalada: prova de implantação para o motivo do
  // Backlog da venda faturável. "N do Medidor" é o hidrômetro que está lá hoje: com ele a
  // data prova que houve hidrômetro (a "Troca de titularidade" das faturáveis).
  "SITUACAO DA LIGACAO", "SUB CATEGORIA", "INSTALADO EM", "N DO MEDIDOR",
  // Do Atendimento, para os pendentes da Venda Outros Canais da Leste (10/12/2026): o pedido, a data dele e a
  // programação ("não programada" ou o número). As observações técnicas (o motivo da Exoc, que traz dados pessoais)
  // deixaram de ser guardadas no mesmo dia, quando a Exoc saiu do painel.
  "N DO PEDIDO", "DATA DO PEDIDO", "N DA PROGRAMACAO",
  // Da Comissão (16/12/2026): decisão (FAT/ N.FAT), status e motivo recalibrados, classificação e a situação da majoração.
  "FAT N FAT", "RECALIB STATUS", "RECALIB MOTIVO", "VALID PREVISTO", "STTS MAJ",
  "TIPO", "TIPO DE ATIVIDADE", "TIPO DE MUDANCA", "TIPO DE SOLICITACAO",
  "TIPO SITUACAO", "TOTAL", "USUARIO EMITIU O S", "VAL TOTAL", "VALOR",
  "VALOR DA META", "VALOR DO SERVICO", "VALOR META", "VALOR PARCELA",
  "VALOR SERVICO", "VALOR SERVICO NUM",
  "VALOR TOTAL", "ZONA",
]);
// As colunas que carregam o código do termo (ver termServiceResponse) são,
// em duas delas, blobs inteiros de JSON ou XML com o histórico da
// atividade — guardá-las por completo em cada linha custaria mais memória
// do que todo o resto da base junta. Só três regras leem essas colunas
// (appliedTermFront, isTermService e isTermVcg) e todas procuram apenas
// estes marcadores, então é só isso que fica guardado. Uma resposta
// preenchida SEM termo precisa continuar distinta de uma resposta vazia:
// ela não pode liberar um fallback para códigos do histórico da atividade.
const TERM_SERVICE_COLUMN_KEYS = new Set([
  "SERVICO ADICIONAIS RESPOSTA",
  "SERVICOS ADICIONAIS RESPOSTA",
  "RESPOSTA ADICIONAL POSTERIOR JSON",
  "BODY ADICIONAL EXECUTADO",
]);
// Esta coluna é reduzida, já na leitura do arquivo, aos códigos que o painel
// precisa reconhecer: o resto do texto não é usado e pesaria em toda linha.
//
// A consequência é severa e não é óbvia: um código que NÃO esteja nesta lista
// é apagado antes de qualquer filtro ver a linha. Foi assim que a implantação
// de esgoto (218003) chegou ao filtro como "SEM CODIGO DE TERMO" e a aba
// inteira ficou zerada, com as cobranças aparecendo como órfãs.
//
// Ao reconhecer um serviço novo por esta coluna, acrescente o código aqui
// primeiro — e suba PARSER_VERSION no mesmo commit, senão nada muda para quem
// já tem a pasta em cache. O nome não fala mais só em termo justamente por isso.
//
// O 218003 permanece na lista mesmo com a aba de esgoto retirada para
// reconfiguração: ele é inerte enquanto ninguém o lê, e tirá-lo obrigaria a
// mais um bump de versão — uma releitura completa da pasta, para todo mundo,
// sem nenhum ganho.
const PRESERVED_SERVICE_MARKERS =
  /\b(?:110013|210013|310013|218003|RIOVCGEXTIN)\b/g;
function preservedServiceMarkers(value: unknown) {
  const response = norm(value);
  const found = response.match(PRESERVED_SERVICE_MARKERS);
  return found
    ? [...new Set(found)].join(" ")
    : response ? "SEM CODIGO DE TERMO" : null;
}
// Nos exports atuais, uma coluna de respostas preenchida em alguma linha
// decide os serviços aplicados daquela planilha. Uma célula vazia na mesma
// coluna significa ausência de serviço adicional, não autorização para
// buscar outro código em JSON/Body. Conferido em AGOSTO COMPLETO.xlsx:
// esse fallback acrescentava um Serviço em 18/08, elevando 369 para 370.
// Arquivos antigos com a coluna inteira vazia mantêm o fallback histórico;
// a curadoria "Total de Termos" não passa por esta normalização diária.
function preserveCurrentTermResponses(rows: Row[]) {
  const hasCurrentResponses = rows.some((row) =>
    Boolean(val(row, "Serviço adicionais resposta", "Servicos adicionais resposta")),
  );
  if (!hasCurrentResponses) return;
  rows.forEach((row) => {
    if (!val(row, "Serviço adicionais resposta", "Servicos adicionais resposta"))
      row["SERVICO ADICIONAIS RESPOSTA"] = "SEM CODIGO DE TERMO";
  });
}
// Marca da linha cuja coluna "Serviço adicionais resposta" veio preenchida
// com qualquer serviço (vistoria, substituição de HD, termo…). A implantação
// só é Backlog de faturamento quando essa coluna está vazia.
const ADDITIONAL_SERVICE_FLAG = "__SERVICO_ADICIONAL";
const ADDITIONAL_SERVICE_COLUMN_KEYS = new Set([
  "SERVICO ADICIONAIS RESPOSTA",
  "SERVICOS ADICIONAIS RESPOSTA",
]);
function hasAdditionalService(row: Row | null | undefined) {
  return row?.[ADDITIONAL_SERVICE_FLAG] === true;
}
// Marca da linha cujo "Serviço adicionais resposta" traz um desdobro. Pedido do
// usuário (07/10/2026), sobre como achar o desdobro nos arquivos: "aparece alguma
// frase ou tipo de serviço. Se o campo estiver vazio, não houve desdobro". Não há
// uma palavra fixa a procurar: o desdobro é a coluna PREENCHIDA, com qualquer
// frase ou serviço. A coluna é reduzida aos códigos de termo na leitura, então o
// texto some junto com o resto — a marca nasce em normalizedRow, antes disso.
//
// A única exceção são as linhas cuja resposta traz algum código que o painel já
// reconhece (os códigos de termo 110013/210013/310013, o 218003 e a equipe
// RIOVCGEXTIN, PRESERVED_SERVICE_MARKERS): é a resposta de um termo ou de um serviço
// do VCG, que costuma vir como "310013 - descrição", e tratá-la como desdobro marcaria
// a matrícula por causa de um termo. A palavra "desdobro" (ou
// "desdobramento") vale sempre, mesmo ao lado de um código.
//
// A exceção NÃO vale para a O.S. de implantação (Ligação de Água): a resposta ali, mesmo
// só com código de termo ("310013 - IRREGULARIDADE IDENTIFICADA", com ou sem a vistoria
// pós-varredura 310031), é um serviço adicional feito junto da implantação, e conta como
// desdobro (pedido do usuário, 08/10/2026: "Pode contar", sobre as 8 O.S. da VCG de
// set/26 que o painel deixava de fora). Isso é decidido na hora de usar a linha
// (hasDesdobro), pela marca de serviço adicional que já está gravada, então não precisa
// reler a pasta. Só muda a contagem informativa "Faturáveis com desdobro".
const DESDOBRO_FLAG = "__DESDOBRO";
// Marca da linha que traz a venda 313001 como desdobro (serviço adicional executado) de outra O.S. Na Interior Leste a venda
// da ligação nova passou a ser registrada assim, dentro da própria O.S. de implantação (pedido do usuário, 07/12/2026, com o
// "Desdobro para venda - Leste.xlsx": "houve venda de ligação nova na Leste após desdobro. Veja como podemos mapear e trazer
// essas vendas no painel"): a RIOVCGEXTLT executa a 317007 (implantação 3/4" terra), a 345014 (triagem) ou a 317030
// (retrabalho) e lança "313001 - VENDAS FACTÍVEL ÁGUA" em "Serviço adicionais resposta" (e o 313001 no "Body Adicional
// Executado"). As duas colunas são reduzidas aos códigos de termo na leitura, então a marca nasce em normalizedRow.
const SALE_ADDITIONAL_FLAG = "__VENDA_313001_ADICIONAL";
const SALE_ADDITIONAL_PATTERN = /\b313001\b/;
const SALE_ADDITIONAL_COLUMN_KEYS = new Set([...ADDITIONAL_SERVICE_COLUMN_KEYS, "BODY ADICIONAL EXECUTADO"]);
function hasAdditionalSale(row: Row | null | undefined) {
  return row?.[SALE_ADDITIONAL_FLAG] === true;
}
function isDesdobroResponse(value: unknown) {
  const response = norm(value);
  if (!response) return false;
  if (response.includes("DESDOBR")) return true;
  return !response.match(PRESERVED_SERVICE_MARKERS);
}
function hasDesdobro(row: Row | null | undefined) {
  if (row?.[DESDOBRO_FLAG] === true) return true;
  // Na implantação, a coluna preenchida conta mesmo com só código de termo.
  return (
    row?.[ADDITIONAL_SERVICE_FLAG] === true &&
    activityType(row as Row) === "LIGACAO DE AGUA"
  );
}
// Duas marcas novas da O.S. de implantação, gravadas na leitura (PARSER_VERSION 23)
// para abrir os "Clientes sem cadastro" da VCG (pedido do usuário, 08/10/2026):
//
// - Projeto VCG: a "Observação" da O.S. começa com "FAVOR EXECUTAR IMPLANTAÇÃO -
//   CLIENTE ACEITA…". É a implantação que o projeto VCG manda executar, com a
//   matrícula ainda aguardando a tratativa cadastral. Nas 134 implantações da VCG
//   de set/26, 115 tinham essa observação.
// - Notas mensais em aberto: o XML da coluna "Dados dos Débitos" lista as faturas
//   ("NOTA FISCAL MENSAL", valor, referência MM/AAAA). A matrícula que já tem
//   conta mensal emitida já foi faturada alguma vez, mesmo sem titular válido.
//
// As duas colunas somem na leitura (não estão em NORMALIZED_ROW_KEEP_KEYS: o XML
// é grande), então as marcas nascem em normalizedRow, como a do serviço adicional.
const PROJECT_VCG_FLAG = "__PROJETO_VCG";
const MONTHLY_BILLS_COUNT_FLAG = "__NOTAS_MENSAIS_N";
const MONTHLY_BILLS_VALUE_FLAG = "__NOTAS_MENSAIS_VALOR";
const MONTHLY_BILLS_OLDEST_FLAG = "__NOTAS_MENSAIS_REF";
const OBSERVATION_COLUMN_KEY = "OBSERVACAO";
const DEBTS_COLUMN_KEY = "DADOS DOS DEBITOS";
function isProjectVcgObservation(value: unknown) {
  return norm(value).startsWith("FAVOR EXECUTAR IMPLANTACAO CLIENTE ACEITA");
}
// As notas fiscais mensais do XML dos débitos: quantas, o valor somado e a
// referência mais antiga (AAAA-MM, para ordenar).
function parseMonthlyBills(value: unknown) {
  const xml = String(value ?? "");
  const bills = [
    ...xml.matchAll(
      /<debito>\s*<tipofatura>([^<]*)<\/tipofatura>\s*<valor>([^<]*)<\/valor>\s*<referencia>([^<]*)<\/referencia>/gi,
    ),
  ]
    .filter((match) => norm(match[1]).includes("NOTA FISCAL MENSAL"))
    .map((match) => {
      const reference = /(\d{1,2})\/(\d{4})/.exec(match[3]);
      return {
        value: numeric(match[2]),
        reference: reference
          ? `${reference[2]}-${reference[1].padStart(2, "0")}`
          : "",
      };
    });
  if (!bills.length) return null;
  return {
    count: bills.length,
    value: Number(bills.reduce((sum, bill) => sum + bill.value, 0).toFixed(2)),
    oldest:
      bills
        .map((bill) => bill.reference)
        .filter(Boolean)
        .sort()[0] ?? "",
  };
}
function isProjectVcgRow(row: Row | null | undefined) {
  return row?.[PROJECT_VCG_FLAG] === true;
}
function monthlyBillsOfRow(row: Row | null | undefined) {
  const count = Number(row?.[MONTHLY_BILLS_COUNT_FLAG] ?? 0);
  if (!count) return null;
  return {
    count,
    value: Number(row?.[MONTHLY_BILLS_VALUE_FLAG] ?? 0),
    oldest: String(row?.[MONTHLY_BILLS_OLDEST_FLAG] ?? ""),
  };
}
// A matrícula com desdobro em QUALQUER O.S. dela. Ela CONTA nas vendas faturáveis e
// nas implantações (pedido do usuário, 07/10/2026, desfazendo o "se houve desdobro
// nem conta como faturável": "volte para quando os faturáveis eram 62"). A marca,
// posta uma vez em todas as linhas dessa matrícula (markDesdobroMatriculas), serve
// só para contar quantas faturáveis têm desdobro (faturablesWithDesdobro).
const DESDOBRO_MATRICULA_FLAG = "__DESDOBRO_MATRICULA";
function isDesdobroMatricula(row: Row | null | undefined) {
  return row?.[DESDOBRO_MATRICULA_FLAG] === true;
}
// Paquetá pelo bairro (pedido do usuário, 08/12/2026: "Pode corrigir a regra pelo bairro"; lib/regions.ts). Nas planilhas
// Paquetá vem com a cidade/localidade "RIO DE JANEIRO - A" (um pedaço grande do Rio, com 88 bairros) e o bairro "PAQUETA".
// Na leitura, a linha do bairro PAQUETA tem a cidade trocada por "PAQUETA" (nas colunas de cidade/localidade que dizem "RIO
// DE JANEIRO…"), e assim conta como Paquetá na Leste; o resto do Rio-A segue "RIO DE JANEIRO - A" e fica fora das duas
// regiões. Vale para as atividades (Cidade + Bairro), o Serviço Avulso (Nome da Localidade + Nome do Bairro) e qualquer
// planilha com essas colunas.
const PAQUETA_BAIRRO_KEYS = new Set(["BAIRRO", "NOME DO BAIRRO", "NOME BAIRRO"]);
const PAQUETA_CITY_KEYS = new Set(["CIDADE", "NOME DA LOCALIDADE", "LOCALIDADE", "MUNICIPIO", "NOME DO MUNICIPIO"]);
const PAQUETA_CITY = "PAQUETA";
function isPaquetaRow(row: Record<string, unknown>) {
  for (const [key, value] of Object.entries(row))
    if (PAQUETA_BAIRRO_KEYS.has(norm(key)) && norm(value) === PAQUETA_CITY) return true;
  return false;
}
// Termos de Paquetá (pedido do usuário, 08/12/2026: "Preciso que pegue o faturamento e o status de termos de Paquetá destas
// pastas", as pastas Leste/Termos da Leste/Status Termos - Leste e …/Faturamento Termos - Leste; antes: "Paquetá não tem zona
// ele é o distrito 7"). Os relatórios de termos dizem a zona (LOCALIDADE) e Paquetá é um distrito da zona 1, a do Rio de
// Janeiro. A linha de uma pasta de termos é de Paquetá quando: o bairro é PAQUETA; ou é da zona 1 / Rio de Janeiro e o
// distrito é 7; ou, numa pasta de termos DA LESTE, é da zona 1 / Rio de Janeiro e o arquivo não traz bairro nem distrito para
// separar (o usuário pôs ali os termos de Paquetá). Com bairro ou distrito de outro lugar, a linha da zona 1 fica fora.
// A linha marcada ganha a cidade "PAQUETA" (PAQUETA_TERM_FLAG) e conta na Leste.
const PAQUETA_TERM_FLAG = "__PAQUETA_TERMO";
const TERM_ZONE_KEYS = new Set([
  "CIDADE", "D CADASTRO CIDADE", "LOCALIDADE", "NOME DA LOCALIDADE", "ZONA", "COD ZONA", "CODIGO DA ZONA", "MUNICIPIO",
]);
function pathFolders(path: string) {
  return String(path ?? "").split(/[\\/]/).slice(0, -1).map(norm);
}
// O mesmo que termFolderKind de lib/regions.ts (a pasta cujo nome tem "Termo(s)" e "Status" ou "Faturamento"), aqui para
// a leitura das planilhas, que roda sem os módulos de lib/ nos testes.
function termFolderKindOf(path: string): "Status Termos" | "Faturamento Termos" | null {
  for (const folder of pathFolders(path)) {
    const words = folder.split(" ");
    if (!words.includes("TERMO") && !words.includes("TERMOS")) continue;
    if (words.includes("STATUS")) return "Status Termos";
    if (words.includes("FATURAMENTO")) return "Faturamento Termos";
  }
  return null;
}
function isLesteFolderPath(path: string) {
  return pathFolders(path).some((folder) => folder.split(" ").includes("LESTE"));
}
function isPaquetaTermRow(row: Record<string, unknown>, path: string) {
  if (!termFolderKindOf(path)) return false;
  let bairroSeen = false;
  let distritoSeen = false;
  let distrito7 = false;
  let rio = false;
  for (const [key, value] of Object.entries(row)) {
    const column = norm(key);
    const content = norm(value);
    if (!content) continue;
    if (column.split(" ").includes("BAIRRO")) {
      if (content === PAQUETA_CITY) return true;
      bairroSeen = true;
    }
    if (column.split(" ").includes("DISTRITO")) {
      distritoSeen = true;
      if (zoneKey(value) === "7") distrito7 = true;
    }
    if (TERM_ZONE_KEYS.has(column) && (zoneKey(value) === "1" || content.startsWith("RIO DE JANEIRO") || content === PAQUETA_CITY))
      rio = true;
  }
  if (!rio) return false;
  if (distritoSeen) return distrito7;
  if (bairroSeen) return false;
  return isLesteFolderPath(path);
}
// A coluna que normalizedRow olha, guardando o valor ou só uma marca. As outras são tiradas do arquivo antes de ele ser aberto
// (lib/planilha-enxuta.ts), para a leitura ser mais rápida. Se normalizedRow passar a olhar outra coluna, ela entra aqui: o teste
// "a leitura enxuta dá as mesmas linhas" confere.
function isReadColumn(header: string) {
  const key = norm(header);
  if (!key) return false;
  const words = key.split(" ");
  return (
    NORMALIZED_ROW_KEEP_KEYS.has(key) ||
    TERM_SERVICE_COLUMN_KEYS.has(key) ||
    ADDITIONAL_SERVICE_COLUMN_KEYS.has(key) ||
    SALE_ADDITIONAL_COLUMN_KEYS.has(key) ||
    key === OBSERVATION_COLUMN_KEY ||
    key === DEBTS_COLUMN_KEY ||
    PAQUETA_BAIRRO_KEYS.has(key) ||
    PAQUETA_CITY_KEYS.has(key) ||
    TERM_ZONE_KEYS.has(key) ||
    words.includes("BAIRRO") ||
    words.includes("DISTRITO")
  );
}
function normalizedRow(
  row: Record<string, unknown>,
  file: string,
  sheet: string,
  path: string,
  fileModified: number,
  keepAllColumns = false,
): Row {
  const output: Row = {
    __FILE: file,
    __SHEET: sheet,
    __PATH: path,
    __FILE_MODIFIED: fileModified,
  };
  const paqueta = isPaquetaRow(row);
  const paquetaTerm = isPaquetaTermRow(row, path);
  Object.entries(row).forEach(([key, rawValue]) => {
    const normalizedKey = norm(key);
    const value =
      paqueta && PAQUETA_CITY_KEYS.has(normalizedKey) && norm(rawValue).startsWith("RIO DE JANEIRO")
        ? PAQUETA_CITY
        : rawValue;
    if (ADDITIONAL_SERVICE_COLUMN_KEYS.has(normalizedKey) && norm(value)) {
      output[ADDITIONAL_SERVICE_FLAG] = true;
      if (isDesdobroResponse(value)) output[DESDOBRO_FLAG] = true;
    }
    if (SALE_ADDITIONAL_COLUMN_KEYS.has(normalizedKey) && SALE_ADDITIONAL_PATTERN.test(String(value ?? "")))
      output[SALE_ADDITIONAL_FLAG] = true;
    if (normalizedKey === OBSERVATION_COLUMN_KEY && isProjectVcgObservation(value))
      output[PROJECT_VCG_FLAG] = true;
    if (normalizedKey === DEBTS_COLUMN_KEY && value) {
      const bills = parseMonthlyBills(value);
      if (bills) {
        output[MONTHLY_BILLS_COUNT_FLAG] = bills.count;
        output[MONTHLY_BILLS_VALUE_FLAG] = bills.value;
        output[MONTHLY_BILLS_OLDEST_FLAG] = bills.oldest;
      }
    }
    if (!keepAllColumns && !NORMALIZED_ROW_KEEP_KEYS.has(normalizedKey)) return;
    output[normalizedKey] = TERM_SERVICE_COLUMN_KEYS.has(normalizedKey)
      ? preservedServiceMarkers(value)
      : value;
  });
  if (paquetaTerm) {
    output[PAQUETA_TERM_FLAG] = true;
    output.CIDADE = PAQUETA_CITY;
    for (const key of TERM_ZONE_KEYS) if (key in output) output[key] = PAQUETA_CITY;
  }
  return output;
}
function val(row: Row | null | undefined, ...aliases: string[]) {
  if (!row) return null;
  for (const alias of aliases) {
    const value = row[norm(alias)];
    if (value !== undefined && value !== null && String(value).trim() !== "")
      return value;
  }
  return null;
}
function text(row: Row | null | undefined, ...aliases: string[]) {
  return String(val(row, ...aliases) ?? "").trim();
}
function numeric(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const raw = String(value ?? "").trim();
  if (!raw || raw === "-") return 0;
  const cleaned = raw
    .replace(/R\$/gi, "")
    .replace(/\s/g, "")
    .replace(/\.(?=\d{3}(?:\D|$))/g, "")
    .replace(",", ".")
    .replace(/[^0-9.-]/g, "");
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}
function parseDate(value: unknown): Date | null {
  if (!value && value !== 0) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(
      value.getUTCFullYear(),
      value.getUTCMonth(),
      value.getUTCDate(),
      value.getUTCHours(),
      value.getUTCMinutes(),
      value.getUTCSeconds(),
    );
  }
  if (typeof value === "number") {
    const utcDate = new Date(Math.round((value - 25569) * 86400 * 1000));
    const localDate = new Date(
      utcDate.getUTCFullYear(),
      utcDate.getUTCMonth(),
      utcDate.getUTCDate(),
      utcDate.getUTCHours(),
      utcDate.getUTCMinutes(),
      utcDate.getUTCSeconds(),
    );
    return Number.isNaN(localDate.getTime()) ? null : localDate;
  }
  const raw = String(value).trim();
  const br = raw.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/,
  );
  if (br) {
    const year = Number(br[3]) < 100 ? 2000 + Number(br[3]) : Number(br[3]);
    const date = new Date(
      year,
      Number(br[2]) - 1,
      Number(br[1]),
      Number(br[4] ?? 0),
      Number(br[5] ?? 0),
    );
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const iso = raw.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/,
  );
  if (iso) {
    const date = new Date(
      Number(iso[1]),
      Number(iso[2]) - 1,
      Number(iso[3]),
      Number(iso[4] ?? 0),
      Number(iso[5] ?? 0),
      Number(iso[6] ?? 0),
    );
    return Number.isNaN(date.getTime()) ? null : date;
  }
  // A data por extenso, como vem no "Anual Field Leste" (03/12/2026): "quinta-feira, 29 de janeiro de 2026". O dia da
  // semana é ignorado; vale dia, mês por extenso (com ou sem acento, em qualquer caixa) e ano.
  const extenso = norm(raw).match(/(?:^|\s)(\d{1,2}) DE ([A-Z]+) DE (\d{4})(?:\s|$)/);
  if (extenso) {
    const month = PORTUGUESE_MONTHS.indexOf(extenso[2]);
    if (month >= 0) {
      const day = Number(extenso[1]);
      const date = new Date(Number(extenso[3]), month, day);
      // Data inexistente (31 de fevereiro) não vira outro dia.
      return date.getMonth() === month && date.getDate() === day ? date : null;
    }
  }
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}
const PORTUGUESE_MONTHS = [
  "JANEIRO",
  "FEVEREIRO",
  "MARCO",
  "ABRIL",
  "MAIO",
  "JUNHO",
  "JULHO",
  "AGOSTO",
  "SETEMBRO",
  "OUTUBRO",
  "NOVEMBRO",
  "DEZEMBRO",
];
// Data do dia para o nome dos PDFs (pedido do usuário, 11/12/2026): dd.mm.aaaa.
function todayFileStamp(now: Date = new Date()) {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${two(now.getDate())}.${two(now.getMonth() + 1)}.${now.getFullYear()}`;
}

function monthKey(date: Date | null) {
  return date
    ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
    : "";
}
function billingCycleMonthKey(date: Date | null) {
  if (!date) return "";
  const cycleMonth = new Date(
    date.getFullYear(),
    date.getMonth() + (date.getDate() >= 21 ? 1 : 0),
    1,
  );
  return monthKey(cycleMonth);
}
// Intervalo que a coluna de ciclo cobre, escrito por extenso: "21/08 a 20/09"
// para a chave "2026-09". É o que deixa a janela explícita na tela, em vez de
// depender de o leitor conhecer a regra do dia 21.
function billingCycleRangeLabel(cycleMonth: string) {
  const [year, monthNumber] = cycleMonth.split("-").map(Number);
  if (!year || !monthNumber) return "";
  const start = new Date(year, monthNumber - 2, 21),
    end = new Date(year, monthNumber - 1, 20),
    dayMonth = (date: Date) =>
      `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}`;
  return `${dayMonth(start)} a ${dayMonth(end)}`;
}
function dateKey(date: Date | null) {
  return date
    ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
    : "";
}
function referenceMonthKey(value: unknown) {
  if (value instanceof Date || typeof value === "number")
    return monthKey(parseDate(value));
  const raw = String(value ?? "").trim();
  const monthYear = raw.match(/^(\d{1,2})[/-](\d{4})$/);
  if (monthYear)
    return `${monthYear[2]}-${String(Number(monthYear[1])).padStart(2, "0")}`;
  const yearMonth = raw.match(/^(\d{4})[/-](\d{1,2})$/);
  if (yearMonth)
    return `${yearMonth[1]}-${String(Number(yearMonth[2])).padStart(2, "0")}`;
  return monthKey(parseDate(value));
}
function monthLabel(key: string) {
  const [year, month] = key.split("-").map(Number);
  return month && year
    ? `${MONTH_NAMES[month - 1]}/${String(year).slice(-2)}`
    : key;
}
// O mês corrente ainda não terminou: o gráfico o marca como parcial para o último ponto não parecer uma queda.
// As linhas da tabela de metas da Resumo: cada frente e, ao fim de cada indicador, o Total (a meta total do
// Metas.xlsx contra a soma do realizado das frentes). Com uma frente filtrada não há Total.
type GoalTableCard = {
  label: string;
  indicator: string;
  front: string;
  actual: number;
  goal: number | null;
  percentage: number | null;
};
function goalTableRows(
  cards: GoalTableCard[],
  totals: Record<string, number | null>,
  withTotals: boolean,
) {
  const rows: Array<GoalTableCard & { isTotal: boolean }> = [];
  for (const indicator of [...new Set(cards.map((card) => card.indicator))]) {
    const group = cards.filter((card) => card.indicator === indicator);
    group
      .filter((card) => card.front !== "Total")
      .forEach((card) => rows.push({ ...card, isTotal: false }));
    const own = group.find((card) => card.front === "Total");
    if (own) rows.push({ ...own, isTotal: true });
    else if (withTotals && group.length > 1) {
      const actual = group.reduce((sum, card) => sum + card.actual, 0);
      const goal = totals[indicator] ?? null;
      rows.push({
        label: `${group[0].label.split(" · ")[0]} · Total`,
        indicator,
        front: "Total",
        actual,
        goal,
        percentage: goal ? actual / goal : null,
        isTotal: true,
      });
    }
  }
  return rows;
}
// Na Leste, Comercial e Outros canais sem venda e sem meta (maior que zero) saem da tabela de metas e da evolução mês a mês
// (pedido do usuário, 07/12/2026, com o print da tabela da Leste — Comercial 0 · 0 e Outros canais 0 · Sem meta: "Comercial e
// outros canais não precisam aparecer pois estão sem dados"). É a mesma regra da árvore das vendas e dos PDFs da Leste.
function isEmptyLesteSalesFront(card: Pick<GoalTableCard, "indicator" | "front" | "actual" | "goal">) {
  return (
    card.indicator === "venda" &&
    (card.front === "Comercial" || card.front === "Outros canais") &&
    card.actual === 0 &&
    !((card.goal ?? 0) > 0)
  );
}
// Na Leste, a meta de Vendas que falta no Metas.xlsx aparece como 0 na tabela de metas da página inicial, não "Sem meta"
// (pedido do usuário, 10/12/2026, com o print da tabela da Leste — VCG 42 · 0 e Outros canais 29 · Sem meta: "traga as metas
// todas zeradas no pdf e na página inicial também"). Os PDFs da Leste fazem o mesmo (zeroMissingSalesGoals). A Lagos não muda.
function zeroMissingLesteSalesGoal<T extends Pick<GoalTableCard, "indicator" | "goal">>(card: T): T {
  return card.indicator === "venda" && card.goal === null ? { ...card, goal: 0 } : card;
}
// Cada indicador da tabela de metas tem uma faixa de título e uma barra lateral na própria cor, para Vendas,
// Implantações e Termos não se confundirem (pedido do usuário, 21/10/2026, com o print da tabela: "Faça uma
// separação pois está tudo muito igual ao outro"). As cores são as das abas: azul, verde e violeta.
const GOAL_GROUP_STYLES: Record<string, { title: string; band: string; accent: string }> = {
  venda: { title: "Vendas", band: "bg-sky-50 text-sky-800", accent: "border-l-sky-500" },
  implantacao: {
    title: "Implantações",
    band: "bg-emerald-50 text-emerald-800",
    accent: "border-l-emerald-500",
  },
  termos: { title: "Termos", band: "bg-violet-50 text-violet-800", accent: "border-l-violet-500" },
};
function goalGroupStyle(indicator: string) {
  return (
    GOAL_GROUP_STYLES[indicator] ?? {
      title: indicator,
      band: "bg-slate-100 text-slate-700",
      accent: "border-l-slate-400",
    }
  );
}
// Com a faixa do indicador em cima, a linha não repete o nome dele: "Vendas · Comercial" vira "Comercial".
function goalRowLabel(label: string) {
  const parts = label.split(" · ");
  return parts.length > 1 ? parts.slice(1).join(" · ") : label;
}
// O mês (AAAA-MM) em que a O.S. do Atendimento foi encerrada: o mês da Venda Outros Canais.
function attendanceClosingMonth(row: Row) {
  return monthKey(
    parseDate(
      val(
        row,
        "DATA DE ENCERRAMENTO",
        "Data Encerramento",
        "Data Encerramento Data",
        "DT_ENCERRAMENTO",
      ),
    ),
  );
}
// Os pendentes da Venda Outros Canais (pedido do usuário, 10/12/2026, com o "Analítico - acomp. de solicitação": "Na aba
// Venda Outros Canais, preciso que traga as vendas que estão pendentes. Para isso, deve usar os mesmos critérios mas na
// coluna Nº DA PROGRAMAÇÃO as pendentes são as que estiverem com a frase "não programada""). Desde o mesmo dia, só na
// Leste e sem as Exoc ("Retire essa atualização de vendas de outros canais da árvore e do pdf. Não vamos implementar
// agora. E, na leste, coloque vendas de outros canais com essa atualização mas não precisa trazer as exoc´s"). O pedido é
// o de Outros canais (otherChannelRequestRow: serviço, Nº ligação e cidade, os mesmos critérios da venda) que não foi
// executado, e cai numa classe só:
// - Exoc: a O.S. foi encerrada sem execução (ocorrência preenchida e diferente de "0-Executado"); NÃO é pendente e não
//   aparece;
// - Programada, aguardando execução: tem o número da programação e ainda não tem ocorrência (no arquivo de 01 a
//   10/12/2026 eram 5 na Leste);
// - Não programada: "não programada" (ou nada) no Nº da programação, sem ocorrência.
type OtherChannelPendingKind = "notScheduled" | "scheduled" | "exoc";
function otherChannelPendingKind(row: Row): OtherChannelPendingKind | null {
  if (isExecutedAttendance(row)) return null;
  if (text(row, "OCORRENCIA_ENCERRAMENTO", "Ocorrência Encerramento")) return "exoc";
  const schedule = norm(val(row, "Nº DA PROGRAMAÇÃO"));
  return /\d/.test(schedule) && !schedule.includes("NAO PROGRAMADA") ? "scheduled" : "notScheduled";
}
function otherChannelRequestDate(row: Row) {
  return parseDate(val(row, "DATA DO PEDIDO"));
}
// O pedido mais recente da matrícula: o de data do pedido mais nova e, no mesmo dia, o de número maior.
function compareOtherChannelRequests(a: Row, b: Row) {
  const dateA = otherChannelRequestDate(a)?.getTime() ?? -Infinity;
  const dateB = otherChannelRequestDate(b)?.getTime() ?? -Infinity;
  if (dateA !== dateB) return dateA > dateB ? 1 : -1;
  return Number(connectionKey(val(a, "Nº DO PEDIDO")) || 0) - Number(connectionKey(val(b, "Nº DO PEDIDO")) || 0);
}
// `rows`: os pedidos de Outros canais da região, executados ou não (isOtherChannelRequestRow sobre store.attendance; na
// Lagos a lista chega vazia). (1) O mesmo pedido em dois arquivos vale pelo arquivo modificado por último (o arquivo novo
// traz a situação de hoje). (2) A matrícula vale pelo pedido mais recente: o pedido novo toma o lugar do antigo (a Exoc
// "Retornar Depois" seguida de um pedido novo "não programada" conta uma vez, como não programada) e, se o mais recente
// foi executado ou encerrado sem execução (Exoc), não há pendência. (3) O mês é o da DATA DO PEDIDO (o pendente ainda não
// tem encerramento) e a cidade, a do filtro. Não soma em nenhum total: a Venda Outros Canais segue sendo só o executado.
function buildOtherChannelPending(rows: Row[], month: string, city: string): OtherChannelPending {
  const byRequest = new Map<string, Row>();
  for (const row of rows) {
    const connection = connectionKey(val(row, "Nº LIGAÇÃO", "Numero Ligacao", "NUM_LIGACAO"));
    const key =
      connectionKey(val(row, "Nº DO PEDIDO")) ||
      `${connection}|${norm(val(row, "DESCRIÇÃO DO SERVIÇO"))}|${dateLabel(otherChannelRequestDate(row))}`;
    const previous = byRequest.get(key);
    if (!previous || Number(row.__FILE_MODIFIED ?? 0) >= Number(previous.__FILE_MODIFIED ?? 0)) byRequest.set(key, row);
  }
  const latest = new Map<string, Row>();
  for (const row of byRequest.values()) {
    const connection = connectionKey(val(row, "Nº LIGAÇÃO", "Numero Ligacao", "NUM_LIGACAO"));
    const previous = latest.get(connection);
    if (!previous || compareOtherChannelRequests(row, previous) > 0) latest.set(connection, row);
  }
  const counts = { notScheduled: 0, scheduled: 0 };
  for (const row of latest.values()) {
    const kind = otherChannelPendingKind(row);
    if (kind !== "notScheduled" && kind !== "scheduled") continue;
    if (month !== "all" && monthKey(otherChannelRequestDate(row)) !== month) continue;
    if (city !== "all" && norm(val(row, "LOCALIDADE")) !== norm(city)) continue;
    counts[kind] += 1;
  }
  return {
    total: counts.notScheduled + counts.scheduled,
    notScheduled: counts.notScheduled,
    scheduled: counts.scheduled,
  };
}
function currentMonthKey() {
  return monthKey(new Date());
}
function trendMonthLabel(key: string) {
  return key === currentMonthKey() ? `${monthLabel(key)} (parcial)` : monthLabel(key);
}
const GOAL_MONTH_ALIASES = [
  ["JAN", "JANEIRO"],
  ["FEV", "FEVEREIRO"],
  ["MAR", "MARCO"],
  ["ABR", "ABRIL"],
  ["MAI", "MAIO"],
  ["JUN", "JUNHO"],
  ["JUL", "JULHO"],
  ["AGO", "AGOSTO"],
  ["SET", "SETEMBRO"],
  ["OUT", "OUTUBRO"],
  ["NOV", "NOVEMBRO"],
  ["DEZ", "DEZEMBRO"],
] as const;
function goalMonthKey(value: unknown, fallbackYear = new Date().getFullYear()) {
  if (value instanceof Date || typeof value === "number")
    return referenceMonthKey(value);
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const numericMonth = raw.match(/^(\d{1,2})[/-](\d{2}|\d{4})$/);
  if (numericMonth) {
    const month = Number(numericMonth[1]);
    const year = Number(numericMonth[2]);
    if (month >= 1 && month <= 12)
      return `${year < 100 ? 2000 + year : year}-${String(month).padStart(2, "0")}`;
  }
  const normalized = norm(raw);
  const monthIndex = GOAL_MONTH_ALIASES.findIndex((aliases) =>
    aliases.some((alias) =>
      new RegExp(`(?:^| )${alias}(?: |$)`).test(normalized),
    ),
  );
  if (monthIndex >= 0) {
    const yearMatch = normalized.match(/(?:^| )(20\d{2}|\d{2})(?: |$)/);
    const parsedYear = yearMatch ? Number(yearMatch[1]) : fallbackYear;
    const year = parsedYear < 100 ? 2000 + parsedYear : parsedYear;
    return `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
  }
  return /^\d{1,4}[/-]\d{1,2}[/-]\d{1,4}/.test(raw) ||
    /^\d{4}[/-]\d{1,2}$/.test(raw)
    ? referenceMonthKey(value)
    : "";
}
// "Outros canais" / "Outro canal" / "Outros": a venda de outros canais, em qualquer escrita.
const OTHER_CHANNELS_PATTERN = /(?:^| )OUTROS?(?: CANAIS?)?(?: |$)/;
function goalIndicator(value: unknown): GoalIndicator | null {
  const descriptor = norm(value);
  if (descriptor.includes("TERMO")) return "termos";
  if (descriptor.includes("IMPLANT")) return "implantacao";
  if (descriptor.includes("VENDA")) return "venda";
  // A linha só diz "Outros canais": é a meta de venda de outros canais.
  if (/(?:^| )OUTROS? CANAIS?(?: |$)/.test(descriptor)) return "venda";
  return null;
}
function goalFront(
  value: unknown,
  indicator: GoalIndicator | null,
): GoalFront {
  const descriptor = norm(value);
  // A meta de outros canais é só de vendas, e vem antes das outras frentes para uma linha "Venda Outros
  // Canais" não cair no Total (que é a meta que vale para a soma de Comercial + VCG).
  if (indicator === "venda" && OTHER_CHANNELS_PATTERN.test(descriptor)) return "Outros canais";
  // A meta da Recuperação de Cortados (pedido do usuário, 04/12/2026: "A meta do recuperação de cortados é 90 para este
  // mês de dezembro"; o Metas_Leste.xlsx traz "Termos | Recuperação de Cortados | 30"). Sem esta linha ela caía no Total.
  if (/(?:^| )RECUPERACAO(?: |$)/.test(descriptor)) return "Recuperação de Cortados";
  if (descriptor.includes("VCG")) return "VCG";
  if (
    indicator === "venda" &&
    (descriptor.includes("COMERCIAL") ||
      descriptor.includes("SERVICO") ||
      descriptor === "VENDA" ||
      descriptor === "VENDAS")
  )
    return "Comercial";
  if (
    descriptor.includes("SERVICO") ||
    descriptor.includes("COMERCIAL")
  )
    return "Serviços";
  return "Total";
}
function goalHeaderScore(rows: Row[]) {
  const keys = [...new Set(rows.slice(0, 10).flatMap((row) => Object.keys(row)))];
  return keys.reduce((score, key) => {
    if (key.startsWith("__")) return score;
    const normalized = norm(key);
    if (/^(INDICADOR|SERVICO|FRENTE|TIPO|ATIVIDADE)$/.test(normalized))
      return score + 5;
    if (/(^| )(META|OBJETIVO|QUANTIDADE|QTD)( |$)/.test(normalized))
      return score + 5;
    if (/^(MES|COMPETENCIA|PERIODO|DATA|ANO)$/.test(normalized))
      return score + 3;
    if (goalMonthKey(key)) return score + 4;
    return score;
  }, 0);
}
function goalEntriesFromRows(rows: Row[]): GoalEntry[] {
  const totals = new Map<string, GoalEntry>();
  const add = (
    month: string,
    indicator: GoalIndicator | null,
    front: GoalFront,
    rawValue: unknown,
  ) => {
    if (!month || !indicator) return;
    if (rawValue === null || rawValue === undefined || String(rawValue).trim() === "")
      return;
    const value = numeric(rawValue);
    const key = `${month}|${indicator}|${front}`;
    const current = totals.get(key);
    totals.set(key, {
      month,
      indicator,
      front,
      value: (current?.value ?? 0) + value,
    });
  };

  rows.forEach((row) => {
    const explicitYear = numeric(val(row, "Ano", "Ano da meta"));
    const metadata = `${row.__SHEET ?? ""} ${row.__FILE ?? ""}`;
    const metadataYear = norm(metadata).match(/(?:^| )(20\d{2})(?: |$)/);
    const fallbackYear = explicitYear || Number(metadataYear?.[1]) || new Date().getFullYear();
    const descriptorValue = val(
      row,
      "Indicador",
      "Serviço",
      "Servico",
      "Tipo",
      "Atividade",
      "Descrição",
      "Descricao",
    );
    const descriptor = `${descriptorValue ?? ""} ${row.__SHEET ?? ""}`;
    const rowIndicator = goalIndicator(descriptor);
    const explicitFront = val(row, "Frente", "Canal", "Equipe", "Departamento");
    const rowFront = goalFront(explicitFront ?? descriptor, rowIndicator);
    const explicitMonth = goalMonthKey(
      val(
        row,
        "Mês",
        "Mes",
        "Competência",
        "Competencia",
        "Período",
        "Periodo",
        "Mês de referência",
        "Mes de referencia",
        "Data",
      ) ?? row.__SHEET,
      fallbackYear,
    );
    const longValue = val(
      row,
      "Meta",
      "Valor Meta",
      "Valor da Meta",
      "Meta Mensal",
      "Objetivo",
      "Quantidade",
      "Qtd",
    );
    if (explicitMonth && rowIndicator && longValue !== null)
      add(explicitMonth, rowIndicator, rowFront, longValue);

    Object.entries(row).forEach(([key, cellValue]) => {
      if (key.startsWith("__")) return;
      if (
        cellValue === null ||
        cellValue === undefined ||
        String(cellValue).trim() === ""
      )
        return;
      const columnMonth = goalMonthKey(key, fallbackYear);
      if (columnMonth && rowIndicator) {
        add(columnMonth, rowIndicator, rowFront, cellValue);
        return;
      }
      if (!explicitMonth) return;
      const columnIndicator = goalIndicator(key) ?? rowIndicator;
      const normalizedKey = norm(key);
      const hasFrontInColumn =
        normalizedKey.includes("VCG") ||
        normalizedKey.includes("SERVICO") ||
        normalizedKey.includes("COMERCIAL") ||
        normalizedKey.includes("TOTAL") ||
        OTHER_CHANNELS_PATTERN.test(normalizedKey);
      if (!goalIndicator(key) && !hasFrontInColumn) return;
      add(
        explicitMonth,
        columnIndicator,
        hasFrontInColumn ? goalFront(key, columnIndicator) : rowFront,
        cellValue,
      );
    });
  });
  return [...totals.values()].sort(
    (a, b) =>
      a.month.localeCompare(b.month) ||
      a.indicator.localeCompare(b.indicator) ||
      a.front.localeCompare(b.front),
  );
}
function goalValue(
  entries: GoalEntry[],
  month: string,
  indicator: GoalIndicator,
  front: GoalFront,
) {
  return (
    entries.find(
      (entry) =>
        entry.month === month &&
        entry.indicator === indicator &&
        entry.front === front,
    )?.value ?? null
  );
}
// A meta total do mês: a linha "Total" do Metas.xlsx ou, sem ela, a soma das frentes. A meta de Outros canais
// entra na soma (pedido do usuário, 21/10/2026: "Pode juntar vendas de outros canais nos totais igual ao pdf");
// `withOther = false` dá a meta só das frentes de campo (Comercial + VCG), que o PDF e a matriz "por dia"
// seguem usando.
function goalTotalValue(
  entries: GoalEntry[],
  month: string,
  indicator: GoalIndicator,
  withOther = true,
) {
  const total = goalValue(entries, month, indicator, "Total");
  if (total !== null) return total;
  const specific = entries.filter(
    (entry) =>
      entry.month === month &&
      entry.indicator === indicator &&
      entry.front !== "Total" &&
      (withOther || entry.front !== "Outros canais"),
  );
  return specific.length
    ? specific.reduce((sum, entry) => sum + entry.value, 0)
    : null;
}
function monthStartLabel(key: string) {
  const [year, month] = key.split("-").map(Number);
  return month && year
    ? new Date(year, month - 1, 1).toLocaleDateString("pt-BR")
    : key;
}
function dateLabel(date: Date | null) {
  return date ? date.toLocaleDateString("pt-BR") : "—";
}
// A data e a hora de um instante real (a última atualização do painel): "09/10/2026 às
// 11:17", no horário do computador. Não serve para célula de planilha, que não tem fuso.
function dateTimeLabel(date: Date) {
  return `${date.toLocaleDateString("pt-BR")} às ${date.toLocaleTimeString(
    "pt-BR",
    { hour: "2-digit", minute: "2-digit" },
  )}`;
}
const CLOSED_IMPLANTATION_STORAGE_VERSION = 1;
const CLOSED_IMPLANTATION_STORAGE_PREFIX =
  "painel-executivo-interior:implantacoes-fechadas";
function isClosedMonth(value: string, now = new Date()) {
  return /^\d{4}-\d{2}$/.test(value) && value < monthKey(now);
}
function closedImplantationStorageKey(rootName: string, regionId: RegionId) {
  // A Leste guarda o fechamento dela à parte (a pasta conectada é a mesma da Lagos); a chave da Lagos não mudou.
  // A região vem do painel (não da região na tela): as duas regiões ficam abertas ao mesmo tempo.
  const region = regionId === "leste" ? ":LESTE" : "";
  return `${CLOSED_IMPLANTATION_STORAGE_PREFIX}:${norm(rootName) || "PASTA"}${region}`;
}
function loadClosedImplantationSnapshots(rootName: string, region: RegionId) {
  if (typeof window === "undefined" || !rootName)
    return {} as ClosedImplantationSnapshots;
  try {
    const raw = window.localStorage.getItem(
      closedImplantationStorageKey(rootName, region),
    );
    if (!raw) return {} as ClosedImplantationSnapshots;
    const parsed = JSON.parse(raw) as {
      version?: number;
      snapshots?: ClosedImplantationSnapshots;
    };
    if (
      parsed.version !== CLOSED_IMPLANTATION_STORAGE_VERSION ||
      !parsed.snapshots ||
      typeof parsed.snapshots !== "object"
    )
      return {} as ClosedImplantationSnapshots;
    return Object.fromEntries(
      Object.entries(parsed.snapshots).filter(
        ([key, snapshot]) =>
          snapshot?.version === CLOSED_IMPLANTATION_STORAGE_VERSION &&
          snapshot.month === key &&
          Array.isArray(snapshot.records),
      ),
    );
  } catch {
    return {} as ClosedImplantationSnapshots;
  }
}
// A pasta do painel pode mudar de nome (ex.: de "Dashboard Executivo Interior" para "Painel Executivo Interior"): o
// fechamento mensal, guardado pelo nome da pasta, é copiado para o nome novo, sem apagar o antigo.
function carryClosedImplantationSnapshots(fromRoot: string, toRoot: string, region: RegionId) {
  if (typeof window === "undefined" || !fromRoot || !toRoot) return;
  const from = closedImplantationStorageKey(fromRoot, region);
  const to = closedImplantationStorageKey(toRoot, region);
  if (from === to) return;
  try {
    const saved = window.localStorage.getItem(from);
    if (saved && !window.localStorage.getItem(to)) window.localStorage.setItem(to, saved);
  } catch {
    // Sem armazenamento local não há fechamento para levar.
  }
}
function saveClosedImplantationSnapshots(
  rootName: string,
  snapshots: ClosedImplantationSnapshots,
  region: RegionId,
) {
  if (typeof window === "undefined" || !rootName) return;
  try {
    window.localStorage.setItem(
      closedImplantationStorageKey(rootName, region),
      JSON.stringify({
        version: CLOSED_IMPLANTATION_STORAGE_VERSION,
        snapshots,
      }),
    );
  } catch {
    // O painel continua funcionando com os dados atuais caso o navegador
    // bloqueie o armazenamento local do fechamento mensal.
  }
}
function closedImplantationStatus(
  saved: ImplantationBillingStatus,
  current?: ImplantationBillingStatus,
  // A matrícula só foi cobrada numa referência POSTERIOR ao mês. A cobrança de
  // um mês de referência só conta para esse mês e os anteriores: uma coorte
  // guardada como Faturada por causa de cobrança posterior volta à situação que
  // o dado do mês diz (Backlog se ele não disser outra).
  billedLater = false,
): ImplantationBillingStatus {
  if (billedLater && saved === "Faturada" && current !== "Faturada")
    return current ?? "Backlog";
  if (saved === "Faturada" || current === "Faturada") return "Faturada";
  // Social é a categoria da O.S./Cadastro ou do Consulta Cliente, não uma
  // etapa do faturamento: quando o dado atual diz Social, o caso é Social
  // mesmo que a coorte o tenha guardado como sem cadastro ou com serviço
  // adicional (a coorte foi guardada antes de o Consulta Cliente alcançá-lo).
  // Isso não aumenta o Backlog.
  if (current === "Não faturada — Social") return current;
  if (saved === "Backlog" && current && current !== "Backlog") return current;
  return saved;
}
// Mantém a coorte de um mês encerrado e a completa com o que o dado atual tem
// a mais:
// - um caso já na coorte só sai do Backlog ou vira Faturada (closedImplantationStatus);
// - entram os casos que a coorte ainda não tinha. É o que acontece quando o
//   arquivo de um dia foi exportado pela metade, o mês fechou, e o arquivo
//   completo só chegou depois: sem isso, a coorte congelada ficava sem esses
//   casos para sempre;
// - saem os casos de equipes que não implantam (ver isImplantationTeam), para
//   a coorte já gravada acompanhar a regra atual.
function mergeClosedImplantationSnapshot(
  snapshot: ClosedImplantationSnapshot,
  currentRecords: ClosedImplantationRecord[],
  // As matrículas do mês cobradas só em referência posterior (ver closedImplantationStatus).
  billedLater?: Set<string>,
): ClosedImplantationSnapshot {
  const currentByKey = new Map(
    currentRecords.map((record) => [record.key, record]),
  );
  const eligible = snapshot.records.filter((saved) =>
    isImplantationTeam(saved.team),
  );
  let changed = eligible.length !== snapshot.records.length;
  const kept = eligible.map((saved) => {
    const current = currentByKey.get(saved.key),
      status = closedImplantationStatus(
        saved.status,
        current?.status,
        billedLater?.has(saved.connection),
      ),
      value =
        status === "Faturada"
          ? current?.status === "Faturada"
            ? current.value
            : saved.value
          : 0,
      // Coortes guardadas antes do campo `social` o ganham do dado atual.
      social = saved.social ?? current?.social;
    if (
      status === saved.status &&
      value === saved.value &&
      social === saved.social
    )
      return saved;
    changed = true;
    return { ...saved, status, value, social };
  });
  const known = new Set(kept.map((record) => record.key));
  const added = currentRecords.filter((record) => !known.has(record.key));
  if (added.length) changed = true;
  return changed
    ? {
        ...snapshot,
        updatedAt: new Date().toISOString(),
        records: [...kept, ...added],
      }
    : snapshot;
}
function rowFromClosedImplantation(record: ClosedImplantationRecord): Row {
  return {
    [norm("Data")]: parseDate(record.activityDate),
    [norm("Cidade")]: record.city,
    [norm("Matrícula")]: record.connection,
    [norm("Recurso")]: record.team,
    [norm("Categoria")]: record.category,
    [norm("Tipo de Atividade")]: "Ligação de Água",
    [norm("Status da Atividade")]: "Finalizada",
  };
}
function toClosedImplantationRecord(
  record: RealizedImplantationRecord,
): ClosedImplantationRecord {
  const copy: Partial<RealizedImplantationRecord> = { ...record };
  delete copy.row;
  return copy as ClosedImplantationRecord;
}
function classifyRows(rows: Row[]): SourceKind {
  const keys = new Set(rows.slice(0, 25).flatMap((row) => Object.keys(row)));
  const has = (...aliases: string[]) =>
    aliases.some((alias) => keys.has(norm(alias)));
  if (has("Tipo de Atividade") && has("Status da Atividade") && has("Recurso"))
    return "Atividades";
  if (
    has(
      "Atualização realizada",
      "Tipo de Mudança",
      "Resultado",
      "Melhoria realizada",
      "Serviço realizado",
    ) &&
    has(
      "Hora de conclusão",
      "Hora da conclusão",
      "Data Formulário",
      "Data",
    ) &&
    has("ID", "Matrícula", "Matricula", "Equipe")
  )
    return "Forms VCG";
  if (
    has("Descrição do Serviço") &&
    has("Localidade") &&
    has("OCORRENCIA_ENCERRAMENTO", "Ocorrência Encerramento")
  )
    return "Atendimento";
  if (
    has("N. da Ligacao", "N da Ligacao") &&
    has("Nome da Localidade") &&
    has("Rubrica") &&
    has("Valor Parcela") &&
    has("Referencia de Leitura") &&
    has("Situacao Ligacao")
  )
    return "Faturamento Implantação";
  if (
    has("Tipo de Solicitação") &&
    has("Ocorrência Encerramento") &&
    has("Nº Ligação", "Numero Ligacao")
  )
    return "Faturamento Implantação";
  // O arquivo semanal da Comissão (DIM PREVISTO, aba COBRAR; lib/term-commission.ts): tem MATRICULA e DAT_NOTIFICACAO como
  // o Status Termos, então precisa ser reconhecido antes, pelas colunas da decisão dela.
  if (has("FAT/ N.FAT") && has("RECALIB. STATUS") && has("NUMERO_OS"))
    return "Comissão Termos";
  if (
    has("NUMERO_OS", "Número OS", "Numero OS", "Nº O.S") &&
    has(
      "DAT_NOTIFICACAO",
      "Data Notificação",
      "DATA_NOTIFICACAO",
      "DAT_NEGOCIACAO",
      "MATRICULA",
    )
  )
    return "Acompanhamento Termos";
  // Consulta Cliente: a fotografia da base comercial. É ela que diz a
  // situação real de cada matrícula — a sub-categoria, que define se fatura, e
  // a situação da ligação, que define se já foi tratada. As três colunas
  // juntas não existem em nenhuma outra base do painel.
  if (
    has("N° da Ligação", "N da Ligacao") &&
    has("Situação da Ligação", "Situacao da Ligacao") &&
    has("Sub-Categoria", "Sub Categoria")
  )
    return "Consulta Cliente";
  if (has("NUM_LIGACAO") && has("CIDADE")) return "Cadastro";
  return "Não reconhecido";
}

function resolveTermSourceKind(rows: Row[], path: string): SourceKind {
  // A pasta decide: "Status Termos", "Faturamento Termos" e também "Status Termos - Leste", "Faturamento Termos - Leste"
  // (08/12/2026; antes só o nome exato valia, e a pasta da Leste caía na regra das colunas).
  const folderKind = termFolderKindOf(path);
  if (folderKind) return folderKind;

  const billingRows = rows.filter(
    (row) =>
      Boolean(
        val(
          row,
          "Data Negociação",
          "DAT_NEGOCIACAO",
          "DATA_NEGOCIACAO",
        ),
      ) &&
      val(row, "Total", "VAL_TOTAL", "VALOR_TOTAL") !== null,
  ).length;
  return rows.length && billingRows / rows.length >= 0.8
    ? "Faturamento Termos"
    : "Status Termos";
}

// A versão 8 refaz uma única vez o cache para separar faturamento e status dos
// termos pelas pastas corretas e aplicar a tabela oficial de cidade por zona.
// A versão 9 refaz o cache mais uma vez para descartar, já na leitura, as
// linhas de Atendimento que isOtherChannelAttendanceRow nunca usaria de
// qualquer forma — sem isso, um cache gravado antes desta versão continuaria
// guardando o arquivo inteiro até a próxima vez que ele mudasse de tamanho ou
// data de modificação.
// A versão 10 refaz o cache para ler o código do termo também nas colunas
// "Resposta Adicional Posterior JSON" e "Body Adicional Executado" — sem
// isso, os meses cujo código não cai em "Serviço adicionais resposta"
// continuariam com termos faltando até o arquivo mudar de tamanho ou data.
// A versão 11 refaz o cache porque uma aba fantasma (listada pelo SheetJS
// sem conteúdo materializado) derrubava a leitura do arquivo inteiro com
// "Cannot read properties of undefined (reading '!ref')" — um arquivo de
// Atendimento perdia todas as suas linhas por causa de uma segunda aba
// vazia ao lado da aba real. Sem essa versão, o arquivo já marcado como
// erro no cache só seria lido de novo se mudasse de tamanho ou data.
// A versão 12 refaz o cache para reconhecer um arquivo "Total de Termos"
// pelo nome como a nova fonte "Termos Referência" — sem isso, um exemplar
// já lido antes desta versão continuaria classificado como "Atividades"
// (poluindo Venda/Implantação/SLA) até mudar de tamanho ou data.
// A versão 13 preserva respostas preenchidas sem termo e deixa de extrair
// códigos de dentro de IDs maiores. É preciso reler os arquivos: o cache
// anterior já havia perdido a diferença entre resposta negativa e vazia.
// A versão 14 refaz o cache para preservar respostas vazias quando a coluna
// de serviços aplicados está ativa no export diário.
// A versão 15 reconhece "Termos de Janeiro a Agosto" como a fonte histórica
// oficial da aba Termos. Sem reler o cache, esse arquivo continuaria tratado
// como Atividades e contaminaria as demais abas.
// A versão 16 inclui Metas/Metas.xlsx como fonte própria e preserva todas as
// colunas dessa planilha para aceitar tanto o formato mensal quanto o formato
// em matriz. O cache anterior precisa ser relido para a meta deixar de ser fixa.
// A versão 17 preserva o código 218003 na coluna de serviços adicionais. Ela
// nasceu para a aba de implantação de esgoto, depois retirada para
// reconfiguração, e a versão NÃO volta atrás: baixá-la forçaria uma releitura
// completa da pasta em quem já está no 17, sem ganho nenhum.
//
// O motivo do bump continua valendo como lição: a coluna é reduzida aos
// marcadores conhecidos JÁ NA LEITURA, então acrescentar um código sem subir a
// versão não muda nada para quem tem a pasta em cache — o arquivo continua
// guardando "SEM CODIGO DE TERMO" no lugar do código.
//
// A versão 18 acrescenta "Situação da Ligação" e "Sub-Categoria" às colunas
// preservadas, que é o que o Consulta Cliente traz. Vale a mesma lição: sem
// subir a versão, a pasta em cache continuaria sem essas duas colunas e o
// cruzamento das faturáveis não acharia nada.
//
// A versão 19 marca, já na leitura, se a coluna "Serviço adicionais resposta"
// veio preenchida (ADDITIONAL_SERVICE_FLAG). A coluna em si é reduzida aos
// códigos de termo, então sem essa marca uma "VISTORIA DE IRREGULARIDADE" e
// uma célula vazia ficavam iguais — e a implantação com serviço adicional
// caía no Backlog.
//
// A versão 21 marca, já na leitura, o desdobro no "Serviço adicionais resposta"
// (DESDOBRO_FLAG). Pelo mesmo motivo da 19, o texto da coluna não sobrevive à
// leitura: sem reler a pasta, nenhuma matrícula com desdobro seria vista.
//
// A versão 22 muda o que é desdobro: deixa de ser a palavra "desdobro" e passa a
// ser a coluna preenchida com qualquer frase ou serviço (o usuário disse que não há
// uma palavra fixa e que campo vazio é sem desdobro), menos o texto que é só código
// de termo ou do VCG. A marca da versão 21 era outra, então a pasta é relida.
//
// A versão 23 marca, já na leitura, a O.S. de Projeto VCG (a "Observação" começa com
// "FAVOR EXECUTAR IMPLANTAÇÃO - CLIENTE ACEITA", PROJECT_VCG_FLAG) e as notas fiscais
// mensais em aberto do XML de "Dados dos Débitos" (quantas, valor e referência mais
// antiga). As duas colunas não sobrevivem à leitura, então sem reler a pasta o
// "Clientes sem cadastro" da VCG não conseguiria se abrir.
//
// A versão 24 acrescenta o serviço 117007 (implantação 3/4" - TERRA) aos serviços de Outros
// canais. A linha de Atendimento que não é desses serviços é descartada já na leitura
// (isOtherChannelAttendanceRow) e nem chega ao cache, então sem reler a pasta as O.S. 117007
// que o painel nunca guardou não apareceriam.
//
// A versão 25 acrescenta os serviços 117071, 117099, 117090 e 117053 aos de Outros canais (os
// três "SOCIAL" de asfalto, concreto e passeio e o 3/4" com extensão), que a medida do usuário
// já contava. Pelo mesmo motivo da 24, a pasta é relida: essas linhas de Atendimento eram
// descartadas na leitura e nunca chegaram ao cache.
//
// A versão 26 guarda a coluna "N° do Medidor" do Consulta Cliente (N DO MEDIDOR), que a
// "Troca de titularidade" das faturáveis lê. Ela não sobrevivia à leitura, então sem reler a
// pasta nenhuma matrícula teria hidrômetro e a regra nunca valeria.
// A versão 27 reconhece o arquivo de metas com o nome da região ("Metas_Leste.xlsx", 04/12/2026): o que já estava na
// pasta tinha sido guardado como "Não reconhecido" e só é lido de novo com a versão nova.
// A versão 28 marca, já na leitura, a venda 313001 lançada como desdobro de outra O.S. (SALE_ADDITIONAL_FLAG; as vendas da
// Leste depois de jul/26, 07/12/2026). O "Serviço adicionais resposta" e o "Body Adicional Executado" não sobrevivem à
// leitura, então sem reler a pasta nenhuma dessas vendas apareceria.
// A versão 30 marca, na leitura, os termos de Paquetá (PAQUETA_TERM_FLAG) e reconhece as pastas "Status Termos - Leste" e
// "Faturamento Termos - Leste" pelo nome (termFolderKindOf).
// A versão 29 troca, na leitura, a cidade "RIO DE JANEIRO - A" da linha do bairro PAQUETA por "PAQUETA" (Paquetá pelo
// bairro, 08/12/2026). O bairro não sobrevive à leitura, então sem reler a pasta a troca não aconteceria.
// A versão 31 (10/12/2026, os pendentes da Venda Outros Canais) guarda também o pedido de Outros canais NÃO executado
// (isOtherChannelAttendanceRowAtRead) com o Nº do pedido, a data do pedido, o Nº da programação e, só nele, as
// observações técnicas (o motivo da Exoc), e lê o .xls em texto do Atendimento com o leitor próprio
// (tabSeparatedTextSheet: data dd/mm e nenhuma linha perdida). Sem reler a pasta nada disso existiria no cache.
// No mesmo dia (Venda Outros Canais da Leste pela pasta Atendimento compartilhada) a leitura passou a guardar também o
// pedido emitido pelo time da Lagos e deixou de guardar as observações técnicas, sem versão nova: a Leste lê os arquivos
// do Atendimento pela primeira vez (o cache dela não os tem), e a conta da Lagos tira aquele time como antes.
const PARSER_VERSION = 33;

function appendRows<T>(target: T[], rows: T[]) {
  rows.forEach((row) => target.push(row));
}

function emptyCachedFile(input: SelectedFile): CachedFileData {
  return {
    parserVersion: PARSER_VERSION,
    path: input.path,
    name: input.file.name,
    size: input.file.size,
    lastModified: input.file.lastModified,
    activities: [],
    forms: [],
    billing: [],
    termBilling: [],
    termStatus: [],
    termCommission: [],
    attendance: [],
    cadastro: [],
    consultaCliente: [],
    termReference: [],
    goals: [],
    files: [],
  };
}

// Atendimento (call-center attendance) exports cover every kind of
// customer contact for the whole region, but the dashboard only ever
// needs the tiny slice that represents an implantation done through this
// secondary channel — the same criteria "otherChannelRows" below already
// filtered by. In real folders this slice can be a small fraction of a
// percent of the file: one region's Atendimento exports alone measured
// hundreds of MB across a handful of files, dwarfing every other source
// combined, while still boiling down to what fits in a rounding error
// once this filter runs. Applying the exact same predicate right when a
// file is parsed — not only later, every time the dashboard recomputes —
// means the discarded rows are never kept in memory or written to the
// cache in the first place.
function isOtherChannelAttendanceRow(row: Row): boolean {
  return otherChannelAttendanceRow(row, isInteriorCity, excludesLagosAttendanceTeam());
}
// A regra, com o teste de cidade à parte: a conta usa as cidades da região (isOtherChannelAttendanceRow) e a leitura,
// as de qualquer região (isOtherChannelAttendanceRowAtRead). A venda é o pedido de Outros canais (otherChannelRequestRow)
// com a O.S. executada.
function otherChannelAttendanceRow(
  row: Row,
  cityTest: (value: unknown) => boolean,
  excludeLagosTeam: boolean,
): boolean {
  return isExecutedAttendance(row) && otherChannelRequestRow(row, cityTest, excludeLagosTeam);
}
// Atendentes A, B e C são o time da Lagos que lança no sistema as vendas que as equipes de campo da Lagos já fizeram
// (contadas na Venda comercial e na Base Faturável), então o pedido emitido por elas fica fora da Venda Outros Canais da
// Lagos. Na Leste a regra é outra (pedido do usuário, 10/12/2026: "tudo que não é venda do vcg naquele mesmo arquivo do
// atendimento é venda de outros canais. Ou seja, lá só que venda ligação nova é o vcg ou a loja"): a venda VCG é o
// serviço 3xxxxx (317007, 317002…), que não está na lista de Outros canais, e todo pedido dos serviços da lista conta,
// emitido por quem for.
function excludesLagosAttendanceTeam() {
  return ACTIVE_REGION !== "leste";
}
function isExecutedAttendance(row: Row) {
  return norm(val(row, "OCORRENCIA_ENCERRAMENTO", "Ocorrência Encerramento")) === "0 EXECUTADO";
}
function isOtherChannelService(row: Row) {
  const service = norm(val(row, "DESCRIÇÃO DO SERVIÇO")),
    serviceCode = service.match(/^\d{6}/)?.[0] ?? "";
  return OTHER_CHANNEL_SERVICES.has(service) || OTHER_CHANNEL_SERVICE_CODES.has(serviceCode);
}
// O pedido de Outros canais, executado ou não: os mesmos critérios da venda menos a ocorrência (pedido do usuário,
// 10/12/2026: "deve usar os mesmos critérios"). O que não foi executado é o pendente do cartão (otherChannelPendingKind).
function otherChannelRequestRow(
  row: Row,
  cityTest: (value: unknown) => boolean,
  excludeLagosTeam: boolean,
): boolean {
  const location = norm(val(row, "LOCALIDADE")),
    user = norm(val(row, "USUÁRIO EMITIU O.S."));
  return (
    text(row, "Nº LIGAÇÃO", "Numero Ligacao", "NUM_LIGACAO") !== "" &&
    isOtherChannelService(row) &&
    cityTest(location) &&
    (!excludeLagosTeam || !EXCLUDED_ATTENDANCE_USERS.includes(attendanceUserCode(user)))
  );
}
function isOtherChannelRequestRow(row: Row): boolean {
  return otherChannelRequestRow(row, isInteriorCity, excludesLagosAttendanceTeam());
}
// Na leitura (parseSelectedFile) a linha de Atendimento é guardada se for de uma cidade de QUALQUER região: a leitura
// é assíncrona e as duas regiões ficam abertas ao mesmo tempo (03/12/2026), então ela não pode depender da região na
// tela. As contas filtram de novo pelas cidades da região (isOtherChannelAttendanceRow em store.attendance), então
// nenhum número muda; a cópia só guarda algumas linhas a mais da outra região, quando o arquivo as tem.
let anyRegionCities: { keys: Set<string>; zones: Set<string> } | null = null;
function isAnyRegionCity(value: unknown) {
  if (!anyRegionCities) {
    const keys = new Set<string>();
    const zones = new Set<string>();
    for (const { city, zone, aliases = [] } of [...LAGOS_CITY_ZONES, ...LESTE_CITY_ZONES] as {
      city: string;
      zone: string;
      aliases?: string[];
    }[]) {
      keys.add(norm(city));
      aliases.forEach((alias) => keys.add(norm(alias)));
      if (zone) zones.add(zone);
    }
    anyRegionCities = { keys, zones };
  }
  return anyRegionCities.keys.has(norm(value)) || anyRegionCities.zones.has(zoneKey(value));
}
// Desde 10/12/2026 a leitura guarda também o pedido NÃO executado (os pendentes do cartão Venda Outros Canais da
// Leste) e o pedido emitido pelo time da Lagos (a Leste o conta; a conta da Lagos o tira, excludesLagosAttendanceTeam);
// a venda continua sendo só o executado (isOtherChannelAttendanceRow, na conta).
function isOtherChannelAttendanceRowAtRead(row: Row) {
  return otherChannelRequestRow(row, isAnyRegionCity, false);
}

// Written over each raw sheet row once it has been normalized, so the
// original SheetJS object can be collected while the pass is still
// running instead of only after the whole sheet finishes.
const EMPTY_SHEET_ROW: Record<string, unknown> = {};

const CELL_ADDRESS = /^([A-Z]+)(\d+)$/;
// Excel routinely leaves a sheet's declared range ("!ref") spanning the
// entire worksheet — up to A1:XFD1048576 — after someone selects whole
// columns or rows, formats them and saves. The file on disk barely grows,
// but any reader that trusts "!ref" then walks a million rows by sixteen
// thousand columns of nothing: a 1,8 MB export measured here took almost
// 30 seconds to read, against 17 seconds for a genuine 78 MB one. The
// sheet's own cell addresses are the ground truth, so this narrows the
// declared range down to where data actually stops. It only ever shrinks
// the range — a cell living outside "!ref" is left exactly as SheetJS
// would have treated it — so no real row or column can be lost.
function actualSheetBounds(sheet: unknown) {
  let lastRow = -1;
  let lastColumn = -1;
  for (const address in sheet as Record<string, unknown>) {
    if (address.charCodeAt(0) === 33) continue; // "!ref", "!margins", ...
    const parsed = CELL_ADDRESS.exec(address);
    if (!parsed) continue;
    const row = Number(parsed[2]) - 1;
    if (row > lastRow) lastRow = row;
    let column = 0;
    for (let index = 0; index < parsed[1].length; index += 1)
      column = column * 26 + (parsed[1].charCodeAt(index) - 64);
    column -= 1;
    if (column > lastColumn) lastColumn = column;
  }
  return { lastRow, lastColumn };
}

// O relatório do Atendimento que o sistema comercial exporta ("Analítico - acomp. de solicitação", 10/12/2026) vem
// num .xls que é, na verdade, TEXTO separado por tabulação, em windows-1252, e sem aspas: um `"` é parte do texto
// ("3/4\"", "\"SEDE CASA\"") e uma observação com quebra de linha quebra o registro em duas linhas. O SheetJS lia esse
// arquivo errado de dois jeitos: (1) a data "04/12/2026" virava 12 de abril (ele lê o texto no formato americano; só
// o dia acima de 12 escapava) e (2) o campo que começa com `"` abria uma citação que engolia as linhas seguintes (no
// arquivo de 01 a 10/12/2026, 60.287 registros viraram 57.804). Este leitor lê o texto como o sistema escreve: uma
// linha por registro, tabulação entre as colunas, nenhuma aspa especial, e a linha que ficou curta por causa de uma
// quebra no meio da observação é juntada à seguinte. Os valores ficam como texto, como num .csv (a data dd/mm/aaaa
// passa pela parseDate). Só vale para o arquivo em texto cujo cabeçalho tem as colunas do Atendimento (as mesmas de
// classifyRows): as outras planilhas seguem pelo SheetJS, como sempre.
const ATTENDANCE_HEADER_KEYS = [
  ["DESCRICAO DO SERVICO"],
  ["LOCALIDADE"],
  ["OCORRENCIA ENCERRAMENTO"],
];
function decodeSpreadsheetText(bytes: Uint8Array) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
function isTabSeparatedAttendanceText(name: string, bytes: Uint8Array) {
  if (!/\.(xls|xlsx|xlsm)$/i.test(name) || bytes.length < 4) return false;
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return false; // .xlsx de verdade (zip)
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) return false; // .xls binário
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) return false; // UTF-16
  let start = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  while (start < bytes.length && (bytes[start] === 0x20 || bytes[start] === 0x0a || bytes[start] === 0x0d)) start += 1;
  if (bytes[start] === 0x3c) return false; // HTML ou XML
  const limit = Math.min(bytes.length, 65536);
  let end = start;
  while (end < limit && bytes[end] !== 0x0a && bytes[end] !== 0x0d) end += 1;
  const header = decodeSpreadsheetText(bytes.subarray(start, end)).split("\t");
  if (header.length < 2) return false;
  const keys = new Set(header.map(norm));
  return ATTENDANCE_HEADER_KEYS.every((aliases) => aliases.some((alias) => keys.has(alias)));
}
function columnLetters(column: number) {
  let letters = "";
  for (let rest = column + 1; rest > 0; rest = Math.floor((rest - 1) / 26))
    letters = String.fromCharCode(65 + ((rest - 1) % 26)) + letters;
  return letters;
}
const HEADER_SEARCH_ROWS = 31; // o cabeçalho é procurado nestas linhas (INTACT_ROWS de lib/planilha-enxuta.ts)
function tabSeparatedTextSheet(bytes: Uint8Array): Record<string, unknown> {
  // As colunas lidas, achadas nas primeiras linhas; depois delas só o conteúdo dessas colunas vira célula. A linha que só tem
  // valor em outra coluna fica inteira, porque conta no total da Auditoria.
  const readColumns = new Set<number>();
  // Percorre o texto linha a linha, sem montar a lista de todas as linhas: o arquivo de Atendimento pode ter centenas
  // de milhares delas.
  const content = decodeSpreadsheetText(bytes);
  const lineBreak = /\r\n|\r|\n/g;
  const firstBreak = content.search(/\r|\n/);
  const width = content.slice(0, firstBreak < 0 ? content.length : firstBreak).split("\t").length;
  const sheet: Record<string, unknown> = {};
  let row = 0;
  let lastColumn = 0;
  const write = (fields: string[]) => {
    if (fields.every((value) => value === "")) return;
    const suffix = String(row + 1);
    if (row < HEADER_SEARCH_ROWS)
      fields.forEach((value, column) => {
        if (value !== "" && isReadColumn(value)) readColumns.add(column);
      });
    const slim =
      row >= HEADER_SEARCH_ROWS && fields.some((value, column) => readColumns.has(column) && value.trim() !== "");
    fields.forEach((value, column) => {
      if (value === "" || (slim && !readColumns.has(column))) return;
      sheet[columnLetters(column) + suffix] = { t: "s", v: value };
      if (column > lastColumn) lastColumn = column;
    });
    row += 1;
  };
  let current: string[] | null = null;
  for (let start = 0; start <= content.length; ) {
    lineBreak.lastIndex = start;
    const found = lineBreak.exec(content);
    const end = found ? found.index : content.length;
    const fields = content.slice(start, end).split("\t");
    start = found ? end + found[0].length : content.length + 1;
    if (current && current.length < width && current.length + fields.length - 1 <= width) {
      current[current.length - 1] += `\n${fields[0]}`;
      for (let index = 1; index < fields.length; index += 1) current.push(fields[index]);
    } else {
      if (current) write(current);
      current = fields;
    }
    if (current.length >= width) {
      write(current);
      current = null;
    }
  }
  if (current) write(current);
  sheet["!ref"] = `A1:${columnLetters(lastColumn)}${Math.max(row, 1)}`;
  return sheet;
}

const COMMISSION_SHEET_MAX_ROWS = 20000;
function isCommissionWorkbookPath(path: string, name: string): boolean {
  const key = norm(`${path} ${name}`);
  return /DIM PREVISTO|COMISSAO/.test(key) && !/FATURAMENTO|STATUS/.test(norm(name));
}

async function parseSelectedFile(
  input: SelectedFile,
  XLSX: NonNullable<Window["XLSX"]>,
): Promise<CachedFileData> {
  const parsed = emptyCachedFile(input);
  const file = input.file;
  const normalizedFileName = norm(file.name);
  // Os arquivos históricos de termos são planilhas de Atividades como qualquer
  // outra pelas colunas — "Tipo de Atividade", "Status da Atividade",
  // "Recurso" — mas é uma curadoria manual, feita fora do fluxo diário, que
  // cobre um ano inteiro de termos de uma vez. Tratada como Atividades
  // normal ela inflaria Venda/Implantação/SLA com 2 mil e tantas linhas
  // repetidas; por isso o nome do arquivo tira essa planilha do caminho de
  // classificação por colunas antes de chegar em classifyRows, e suas
  // linhas seguem só para store.termReference — usadas exclusivamente para
  // completar, em buildTermCases, os termos que os exports diários (em
  // formatos antigos) não capturam. Ver a seção sobre isso no README.
  const isTermReferenceFile =
    normalizedFileName.startsWith("TERMOS DE JANEIRO A AGOSTO") ||
    normalizedFileName.startsWith("TOTAL DE TERMOS");
  // O arquivo de metas: "Metas.xlsx" e, desde 04/12/2026, também com o nome da região ("Metas_Leste.xlsx", "Metas
  // Leste.xlsx", "Metas Lagos.xlsx"), como o usuário mandou o da Leste. Qual região ele vale é a pasta que decide.
  const isGoalsFile = /^METAS(?: (?:LESTE|LAGOS))? (?:XLSX|XLSM|XLS|CSV)$/.test(normalizedFileName);
  if (
    normalizedFileName.startsWith("DADOS PAINEL EXECUTIVO") ||
    normalizedFileName.startsWith("AUDITORIA PAINEL")
  ) {
    parsed.files.push({
      name: file.name,
      kind: "Não reconhecido",
      rows: 0,
      status: "warning",
      note: "Exportação do próprio painel ignorada para evitar dupla contagem",
    });
    return parsed;
  }
  try {
    const preserveCsvValues = /\.(csv|txt)$/i.test(file.name);
    let buffer: ArrayBuffer | null = await file.arrayBuffer();
    let bytes: Uint8Array<ArrayBuffer> | null = new Uint8Array(buffer);
    // O arquivo da Comissão (DIM PREVISTO) tem ~1 milhão de linhas vazias na aba COBRAR (42 MB): lido inteiro estourava a
    // memória da aba ("Out of Memory", 16/12/2026). Só as primeiras linhas têm dado (menos de 1.000), então a leitura para nelas.
    const isCommissionFile = isCommissionWorkbookPath(input.path, file.name);
    // O "Sheet1" é o nome que o SheetJS dava à aba de um arquivo em texto: a Auditoria segue dizendo "Aba Sheet1".
    // Sem as colunas que a leitura descarta (lib/planilha-enxuta.ts). As Metas guardam todas; null = o arquivo segue inteiro.
    const slim = isGoalsFile || isTabSeparatedAttendanceText(file.name, bytes)
      ? null
      : preserveCsvValues
        ? slimCsv(bytes, isReadColumn)
        : await slimXlsx(bytes, isReadColumn);
    if (slim) buffer = slim.buffer.byteLength === slim.length ? slim.buffer : slim.slice().buffer;
    const wb = isTabSeparatedAttendanceText(file.name, bytes)
      ? { SheetNames: ["Sheet1"], Sheets: { Sheet1: tabSeparatedTextSheet(bytes) } }
      : XLSX.read(buffer, {
      type: "array",
      cellDates: true,
      raw: preserveCsvValues,
      // SheetJS defaults cellHTML to true, building an HTML string for
      // every single cell in the workbook, and cellFormula to true,
      // keeping each formula's source text. The dashboard reads neither —
      // only the cell's value — so on a 30 MB sheet these two defaults
      // alone allocate millions of strings that are never looked at.
      // cellText is deliberately left on: sheet_to_json can fall back to
      // the formatted text, and turning it off could change a value.
      cellHTML: false,
      cellFormula: false,
      ...(isCommissionFile ? { sheetRows: COMMISSION_SHEET_MAX_ROWS } : {}),
    });
    // Os bytes do arquivo já viraram planilha: soltá-los antes de ler as linhas diminui o pico de memória da leitura
    // (a pasta inteira é relida quando a versão da leitura sobe; 11/12/2026, "Out of Memory").
    buffer = null;
    bytes = null;
    if (!wb.SheetNames.length) throw new Error("Sem planilha legível");
    const recognized = new Map<
      SourceKind,
      { sheetName: string; rows: Row[]; total: number }
    >();
    for (const sheetName of wb.SheetNames) {
      const sheet = wb.Sheets[sheetName];
      // SheetJS occasionally lists a sheet's name in `SheetNames` without
      // materializing it in `Sheets` — a chart sheet, a dialog sheet, or a
      // legacy .xls quirk. Reading `sheet["!ref"]` then threw
      // "Cannot read properties of undefined (reading '!ref')" and the
      // exception, uncaught inside this loop, aborted the *whole file*:
      // an Atendimento export with a real, readable data sheet lost every
      // one of its ~360.000 rows because a second, phantom sheet sat next
      // to it. Skipping just this sheet keeps every other sheet in the
      // same file intact.
      if (!sheet) {
        parsed.files.push({
          name: `${file.name} · ${sheetName}`,
          kind: "Não reconhecido",
          rows: 0,
          status: "warning",
          note: "Aba sem conteúdo legível (ignorada)",
        });
        continue;
      }
      const sheetRef = (sheet as { ["!ref"]?: string })["!ref"];
      const declaredRange = sheetRef
        ? XLSX.utils.decode_range(sheetRef)
        : null;
      const sheetRange = declaredRange
        ? (() => {
            const { lastRow, lastColumn } = actualSheetBounds(sheet);
            return lastRow < 0
              ? declaredRange
              : {
                  s: declaredRange.s,
                  e: {
                    r: Math.min(declaredRange.e.r, lastRow),
                    c: Math.min(declaredRange.e.c, lastColumn),
                  },
                };
          })()
        : null;
      // O sheet_to_json pula as colunas que normalizedRow não olha (uma chave a menos por linha e por coluna).
      const skipped = !isGoalsFile && sheetRange ? skippedColumns(sheet, sheetRange, isReadColumn) : null;
      if (skipped) (sheet as Record<string, unknown>)["!cols"] = skipped;
      // Walks a range in a single pass, dropping each raw SheetJS row as
      // soon as it has been normalized and letting `keep` discard rows the
      // dashboard would never use anyway. The previous version chained
      // .filter().map(), which meant three full-size arrays existed at the
      // same time — sheet_to_json's output, the non-empty filter's output
      // and the normalized result — before a single row could be freed. On
      // a 30 MB sheet that alone is enough to run the tab out of memory,
      // no matter how little of it ends up being kept afterwards.
      // `total` still counts every non-empty row read, so Auditoria keeps
      // reporting the file's real size even when `keep` throws most of it
      // away.
      const parseRows = (
        range: unknown,
        keep: (row: Row) => boolean = () => true,
      ): { rows: Row[]; total: number } => {
        const raw = XLSX.utils.sheet_to_json(sheet, {
          defval: null,
          raw: true,
          range,
          skipHidden: Boolean(skipped),
        });
        const rows: Row[] = [];
        let total = 0;
        for (let index = 0; index < raw.length; index += 1) {
          const source = raw[index];
          raw[index] = EMPTY_SHEET_ROW;
          if (
            !Object.values(source).some(
              (value) => value !== null && String(value).trim() !== "",
            )
          )
            continue;
          total += 1;
          const row = normalizedRow(
            source,
            file.name,
            sheetName,
            input.path,
            file.lastModified,
            isGoalsFile,
          );
          if (keep(row)) rows.push(row);
        }
        return { rows, total };
      };
      let selectedRows: Row[] = [];
      let selectedRowsRead = 0;
      let selectedKind: SourceKind = "Não reconhecido";
      let recognizedHeaderRow = -1;
      let firstNonEmptyHeaderRow = -1;
      let bestGoalHeaderScore = -1;
      for (let headerRow = 0; headerRow < HEADER_SEARCH_ROWS; headerRow += 1) {
        // classifyRows only looks at the first 25 rows, and the term-folder
        // ratio check just needs a representative slice, so a bounded
        // sample is enough to pick the header row here. Parsing the whole
        // sheet at every one of the 31 candidate header rows is what ran
        // the browser tab out of memory once enough months of data (tens
        // of thousands of rows per sheet) piled up in the Interior folder.
        const sampleRange = sheetRange
          ? {
              s: { r: headerRow, c: sheetRange.s.c },
              e: {
                r: Math.min(sheetRange.e.r, headerRow + 100),
                c: sheetRange.e.c,
              },
            }
          : headerRow;
        const sample = parseRows(sampleRange).rows;
        if (!sample.length) continue;
        if (firstNonEmptyHeaderRow === -1) firstNonEmptyHeaderRow = headerRow;
        if (isGoalsFile) {
          const score = goalHeaderScore(sample);
          if (score > bestGoalHeaderScore) {
            bestGoalHeaderScore = score;
            recognizedHeaderRow = headerRow;
            selectedKind = "Metas";
          }
          continue;
        }
        const detectedKind = classifyRows(sample);
        const kind = isTermReferenceFile
          ? "Termos Referência"
          : detectedKind === "Acompanhamento Termos"
            ? resolveTermSourceKind(sample, input.path)
            : detectedKind;
        if (kind !== "Não reconhecido") {
          recognizedHeaderRow = headerRow;
          selectedKind = kind;
          break;
        }
      }
      // Only now — once the right header row is known — parse the sheet in
      // full, exactly once, instead of on every candidate header row above.
      const winningHeaderRow =
        recognizedHeaderRow !== -1
          ? recognizedHeaderRow
          : firstNonEmptyHeaderRow;
      // Atendimento is known from the sample above, before the full read,
      // so its rows can be discarded as they are normalized instead of
      // building the whole sheet first and filtering afterwards. This is
      // the only kind whose useful slice is a tiny fraction of the file
      // (see isOtherChannelAttendanceRow) and, in practice, by far the
      // largest source folder.
      if (winningHeaderRow !== -1) {
        // Passing the range as a plain number would make sheet_to_json read
        // through to the end of the declared "!ref" — the very range the
        // clamp above exists to ignore. Spelling the bounds out keeps the
        // header row exactly where it was found while stopping at the last
        // row that actually holds a cell.
        const read = parseRows(
          sheetRange
            ? {
                s: { r: winningHeaderRow, c: sheetRange.s.c },
                e: { r: sheetRange.e.r, c: sheetRange.e.c },
              }
            : winningHeaderRow,
          selectedKind === "Atendimento"
            ? isOtherChannelAttendanceRowAtRead
            : undefined,
        );
        selectedRows = read.rows;
        if (selectedKind === "Atividades")
          preserveCurrentTermResponses(selectedRows);
        selectedRowsRead = read.total;
      }
      if (
        selectedKind === "Não reconhecido" &&
        selectedRows.length &&
        norm(file.name).includes("CADASTRO E VENDA") &&
        selectedRows.some(
          (row) =>
            Boolean(val(row, "Atualização realizada")) &&
            Boolean(val(row, "Equipe")),
        )
      ) {
        selectedKind = "Forms VCG";
      }
      if (selectedKind !== "Não reconhecido") {
        const existing = recognized.get(selectedKind);
        if (existing && selectedKind === "Metas") {
          existing.sheetName = `${existing.sheetName}, ${sheetName}`;
          appendRows(existing.rows, selectedRows);
          existing.total += selectedRowsRead;
        } else if (!existing) {
          recognized.set(selectedKind, {
            sheetName,
            rows: selectedRows,
            total: selectedRowsRead,
          });
        }
      }
      // A aba já virou linhas: solta as células dela antes de abrir a próxima.
      delete (wb.Sheets as Record<string, unknown>)[sheetName];
    }
    if (!recognized.size) {
      parsed.files.push({
        name: file.name,
        kind: "Não reconhecido",
        rows: 0,
        status: "warning",
        note: "Nenhuma aba contém as colunas das bases conhecidas",
      });
      return parsed;
    }
    for (const [kind, { sheetName, rows, total }] of recognized) {
      const termFolderExpected =
        kind === "Faturamento Termos" || kind === "Status Termos";
      const pathFolders = input.path.split("/").slice(0, -1).map(norm);
      const inExpectedTermFolder =
        !termFolderExpected ||
        pathFolders.includes(norm(kind));
      parsed.files.push({
        name: `${file.name} · ${sheetName}`,
        kind,
        // The real number of rows read from the file, not the number kept
        // — Atendimento keeps only its "Outros canais" slice, and the
        // audit trail must still show what the file actually contained.
        rows: total,
        status: inExpectedTermFolder ? "ok" : "warning",
        note: inExpectedTermFolder
          ? `Aba ${sheetName} · ${kind}`
          : `Aba ${sheetName} · origem inferida; mova para a pasta ${kind}`,
      });
      if (kind === "Atividades") appendRows(parsed.activities, rows);
      if (kind === "Forms VCG") appendRows(parsed.forms, rows);
      if (kind === "Faturamento Implantação") appendRows(parsed.billing, rows);
      if (kind === "Faturamento Termos") appendRows(parsed.termBilling, rows);
      if (kind === "Status Termos") appendRows(parsed.termStatus, rows);
      if (kind === "Comissão Termos") appendRows(parsed.termCommission, rows);
      // Already narrowed to isOtherChannelAttendanceRow during the read
      // above, so nothing is filtered a second time here.
      if (kind === "Atendimento") appendRows(parsed.attendance, rows);
      if (kind === "Cadastro") appendRows(parsed.cadastro, rows);
      if (kind === "Consulta Cliente") appendRows(parsed.consultaCliente, rows);
      if (kind === "Termos Referência")
        appendRows(parsed.termReference, rows);
      if (kind === "Metas") appendRows(parsed.goals, rows);
    }
  } catch (error) {
    parsed.files.push({
      name: file.name,
      kind: "Não reconhecido",
      rows: 0,
      status: "error",
      note: error instanceof Error ? error.message : "Falha na leitura",
    });
  }
  return parsed;
}

function combineCachedFiles(
  cachedFiles: CachedFileData[],
  loadedAt: Date,
  rootName = "",
): DataStore {
  const next: DataStore = {
    activities: [],
    forms: [],
    billing: [],
    termBilling: [],
    termStatus: [],
    termCommission: [],
    attendance: [],
    cadastro: [],
    consultaCliente: [],
    termReference: [],
    goals: [],
    files: [],
    loadedAt,
    rootName,
  };
  cachedFiles.forEach((cached) => {
    appendRows(next.activities, cached.activities);
    appendRows(next.forms, cached.forms);
    appendRows(next.billing, cached.billing);
    appendRows(next.termBilling, cached.termBilling ?? []);
    appendRows(next.termStatus, cached.termStatus);
    appendRows(next.termCommission, cached.termCommission ?? []);
    appendRows(next.attendance, cached.attendance);
    appendRows(next.cadastro, cached.cadastro);
    appendRows(next.consultaCliente, cached.consultaCliente ?? []);
    appendRows(next.termReference, cached.termReference ?? []);
    appendRows(next.goals, cached.goals ?? []);
    appendRows(next.files, cached.files);
  });
  next.newestFile = PastaDoPainel.maisRecente(
    cachedFiles
      .filter((cached) => cached.files.some((file) => file.status !== "error" && file.kind !== "Não reconhecido"))
      .map((cached) => ({ nome: cached.name, modificado: cached.lastModified })),
  );
  return next;
}

function activityDate(row: Row) {
  return parseDate(val(row, "Data", "Hora Conclusão", "Hora da Conclusão"));
}
function activityStatus(row: Row) {
  return norm(val(row, "Status da Atividade", "Status"));
}
function activityCode(row: Row) {
  return norm(
    val(row, "Código/Descrição", "Codigo Descricao", "Serviço"),
  ).slice(0, 6);
}
function activityTeam(row: Row) {
  return norm(val(row, "Recurso", "Equipe"));
}
function activityType(row: Row) {
  return norm(val(row, "Tipo de Atividade", "Tipo"));
}
function activityCity(row: Row) {
  return interiorCityFromRow(row, "Cidade", "Localidade");
}
function activityFront(row: Row) {
  const team = activityTeam(row);
  if (team.startsWith("RIOVCGEXTIN")) return "VCG - Rio Bonito";
  if (["RIOVCGEXTLT", "RIOVCGVARTLT", "RIOVCGIAGLT"].some((prefix) => team.startsWith(prefix)))
    return "VCG - Leste";
  if (team.startsWith("RIOVCGPOPIN") || team.startsWith("RIOVCGVENIN"))
    return "VCG Bairro Legal - SFI";
  if (team.startsWith("VCG")) return "VCG - IN";
  if (
    ["RIORECIN", "RIORECLG", "RIOVENIN", "RIOVENLG"].some((prefix) =>
      team.startsWith(prefix),
    )
  )
    return "Venda";
  return "Serviços";
}
function isExecuted(row: Row) {
  return ["FINALIZADA", "ENCERRADA COM OCORRENCIA"].includes(
    activityStatus(row),
  );
}
function activityKey(row: Row) {
  const protocol = text(
    row,
    "Cód. Protocolo Origem",
    "Codigo Protocolo Origem",
    "Número OS",
    "Numero OS",
  );
  return (
    protocol ||
    [
      text(row, "Matrícula", "Matricula"),
      monthKey(activityDate(row)),
      activityCode(row),
      activityTeam(row),
    ].join("|")
  );
}
function activityId(row: Row) {
  return (
    text(row, "ID da Atividade", "ID Atividade", "Chave Atividade") ||
    activityKey(row)
  );
}
function termOsKey(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value))
    return String(Math.trunc(value));
  const beforeSuffix = String(value ?? "")
    .trim()
    .split("/")[0];
  return beforeSuffix.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
}
function termBillingOs(row: Row) {
  return termOsKey(
    val(row, "Nº O.S", "NUMERO_OS", "Número OS", "Numero OS"),
  );
}
function termBillingDate(row: Row) {
  return parseDate(
    val(row, "Data Negociação", "DAT_NEGOCIACAO", "DATA_NEGOCIACAO"),
  );
}
function termBillingCity(row: Row) {
  return interiorCityFromRow(row, "Cidade", "Localidade", "Zona");
}
function termBillingValue(row: Row) {
  return numeric(val(row, "Total", "VAL_TOTAL", "VALOR_TOTAL"));
}
function appliedTermFront(row: Row): "Serviços" | "VCG" | null {
  if (!isExecuted(row) || !isInteriorCity(activityCity(row))) return null;
  const extra = termServiceResponse(row);
  if (extra.includes("310013")) return "VCG";
  if (
    (extra.includes("110013") || extra.includes("210013")) &&
    !activityTeam(row).includes("VCG") &&
    !extra.includes("RIOVCGEXTIN")
  )
    return "Serviços";
  return null;
}
const OFFICIAL_TERM_HISTORY_FILE = "TERMOS DE JANEIRO A AGOSTO";
const OFFICIAL_TERM_HISTORY_START = "2026-01";
const OFFICIAL_TERM_HISTORY_END = "2026-08";
const LIVE_TERM_HISTORY_START = "2026-09";
function isOfficialTermHistoryRow(row: Row) {
  return norm(row.__FILE).startsWith(OFFICIAL_TERM_HISTORY_FILE);
}
function isOfficialTermHistoryPeriod(row: Row) {
  const period = monthKey(activityDate(row));
  return (
    period >= OFFICIAL_TERM_HISTORY_START &&
    period <= OFFICIAL_TERM_HISTORY_END
  );
}
// Na Interior Leste não existe a planilha conferida "Termos de Janeiro a Agosto" (ela é da Lagos): os termos aplicados de
// todos os meses saem das atividades (o histórico do "Anual Field Leste", 03/12/2026, traz a coluna "Serviço adicionais
// resposta" e o "Body Adicional Executado" com os códigos 110013/210013/310013 em todos os meses).
function isLiveTermPeriod(row: Row) {
  if (ACTIVE_REGION === "leste") return Boolean(monthKey(activityDate(row)));
  return monthKey(activityDate(row)) >= LIVE_TERM_HISTORY_START;
}
// Só para linhas de "Termos de Janeiro a Agosto": o arquivo já é a
// consolidação conferida pelo usuário. Portanto, aqui não se decide se a
// linha é um termo — apenas se pertence ao Interior e a qual frente pertence.
function isInteriorTermReferenceRow(row: Row) {
  // O arquivo oficial já contém somente os termos históricos conferidos.
  // Aqui preservamos apenas o recorte territorial do painel; não reabrimos
  // a decisão de negócio usando status ou campos auxiliares do export.
  return isInteriorCity(activityCity(row));
}
// Uma linha do Consulta Cliente, reduzida ao que o painel usa.
type ConsultaClienteRecord = {
  subCategory: string;
  connectionStatus: string;
  city: string;
  customerName: string;
  // Quando a ligação foi instalada (coluna "Instalado em"): é a prova de que
  // houve implantação mesmo quando nenhuma O.S. finalizada traz a matrícula.
  installedAt: Date | null;
  // Há hidrômetro na ligação (coluna "N° do Medidor" preenchida). A data sozinha não prova:
  // 46 mil ligações inativas, desativadas ou cortadas têm "Instalado em" e nenhum medidor.
  hasMeter: boolean;
};

// As sub-categorias que NÃO faturam. É uma lista, não uma palavra: procurar
// por "SOCIAL" no texto acharia 3 das 8 que o negócio trata como Social —
// CAD UNICO e PROJETOS não têm a palavra e também não faturam.
const NON_BILLING_SUB_CATEGORIES = new Set([
  "SOCIAL",
  "CAD UNICO",
  "PROJETOS",
  "BAIXA RENDA",
  // Pedido do usuário (08/12/2026, ao ver o Consulta Cliente de Itaboraí, com ~10 mil ligações em "BAIRRO LEGAL 14",
  // "BAIRRO LEGAL 28", "BAIRRO LEGAL 5"…): "Sim, Bairro Legal conta como Social". Qualquer número vale (canonicalSubCategory).
  "BAIRRO LEGAL",
  // Pedido do usuário (29/12/2026): "IBGE também é Social! Pode gravar". Com qualquer número ou complemento.
  "IBGE",
]);
// A mesma sub-categoria escrita de outro jeito ("CadUnico", "Cad. Único", "BaixaRenda")
// vale como a da lista: a comparação ignora os espaços. Pedido do usuário, 09/10/2026: a
// matrícula 109900024 "é na categoria CadUnico, ou seja, Social" e aparecia no Backlog.
// O que não está na lista segue como veio.
// Pedido do usuário (08/12/2026, com as telas do sistema "Utilização (Sub-Categoria)": 272 "BAIRRO LEGAL - COMERCIAL" e
// 607 "CAD UNICO"): "Revise! O que for cad unico também é social". A sub-categoria que TRAZ uma das sociais vale como ela,
// com o que vier junto ("CAD UNICO - COMERCIAL", "BAIRRO LEGAL - COMERCIAL", "TARIFA SOCIAL", "607 - CAD UNICO"), e o
// arquivo que traz só o código do sistema também é lido pelo código (o Consulta Cliente de 12 cidades vem assim).
const SOCIAL_SUB_CATEGORY_CODES = new Map([
  ["607", "CAD UNICO"],
  ["272", "BAIRRO LEGAL"],
]);
function canonicalSubCategory(value: string) {
  const compact = value.replace(/ /g, "");
  const byCode = SOCIAL_SUB_CATEGORY_CODES.get(compact);
  if (byCode) return byCode;
  for (const name of NON_BILLING_SUB_CATEGORIES)
    if (name.replace(/ /g, "") === compact) return name;
  // As palavras da sub-categoria, já normalizadas por norm() (maiúsculas, sem acento, sem pontuação).
  const words = ` ${value.replace(/\s+/g, " ").trim()} `;
  if (/ CAD ?UNICO\b/.test(words)) return "CAD UNICO";
  if (/ BAIXA ?RENDA\b/.test(words)) return "BAIXA RENDA";
  // "BAIRRO LEGAL 14", "BAIRRO LEGAL - COMERCIAL", "BAIRROLEGAL5": todas são o Bairro Legal ("BAIRRO LEGALIZADO" não).
  if (/ BAIRRO ?LEGAL(?=\d| )/.test(words)) return "BAIRRO LEGAL";
  if (/ IBGE(?=\d| )/.test(words)) return "IBGE";
  if (/ SOCIAL /.test(words)) return "SOCIAL";
  return value;
}
// A categoria da O.S. ou do Cadastro segue a mesma lista da sub-categoria do Consulta Cliente (pedido do usuário,
// 29/12/2026: CAD Único, Bairro Legal e IBGE contam como Social). Antes só a palavra "SOCIAL" valia ali.
function isSocialCategory(value: unknown) {
  const category = norm(value);
  return (
    category.includes("SOCIAL") ||
    NON_BILLING_SUB_CATEGORIES.has(canonicalSubCategory(category))
  );
}
// O que o Consulta Cliente diz da matrícula, para o cartão da revisão mostrar o motivo de
// ela não ser Social: a sub-categoria ou "sem registro".
function consultaSubCategoryLabel(
  consulta: { subCategory: string } | undefined,
) {
  if (!consulta) return "sem registro";
  return consulta.subCategory || "sem sub-categoria";
}

// Uma matrícula de verdade tem 9 dígitos e começa com 1. A venda de ligação
// nova nasce com um número provisório de 11 dígitos (926...), que não existe
// na base comercial e vira uma matrícula real só depois da tratativa.
function isProvisionalConnectionNumber(value: string) {
  return Boolean(value) && !/^1\d{8}$/.test(value);
}

type FaturableStatus =
  | "Faturada"
  | "Faturável"
  | "Social"
  | "Troca de titularidade"
  | "Provisória"
  | "Sem base de consulta";

// Troca de titularidade (pedido do usuário, 27/10/2026: "Se já houve implantação na matrícula antes
// da O.S. e o nome do cliente foi incluído ou modificado, depois de comparar o que veio de rua com o
// Consulta Cliente, ele deve ser classificado como Troca de titularidade, pois não vai faturar porque
// já havia instalação de hidrômetro"). É a ligação que já existia: quem a pediu agora só entrou como
// titular, e a implantação não é cobrada de novo. Em set/26 foram 5 das 8 matrículas de "Tratativa
// cadastral" com hidrômetro de 2023 e 2025: a vistoria trouxe "LOTE NAO CADASTRADO" e a O.S. de religação
// seguinte, o nome da pessoa.
//
// Três provas, todas juntas:
//   1. hidrômetro: o Consulta Cliente mostra medidor (a data "Instalado em" sozinha existe até em ligação
//      inativa sem medidor, que ainda vai precisar de implantação de verdade);
//   2. instalado ANTES da venda, com folga: mais de OWNER_CHANGE_MIN_AGE_DAYS dias antes do mês dela. Sem a
//      folga, a ligação nova instalada no fim do mês anterior e vendida no dia seguinte (a 109900021, instalada
//      em 31/08 e faturada em set/26) passaria por troca de titularidade e sairia da fila de cobrança;
//   3. o nome mudou entre a rua e o Consulta: INCLUÍDO (a rua trouxe nome genérico, ou a resposta do Forms
//      foi "Lote não cadastrado", e hoje o Consulta tem nome de verdade) ou MODIFICADO (a rua trouxe o nome
//      de uma pessoa e hoje o Consulta tem o de outra).
// A ligação provisória não prova nada. Quem já foi faturada continua Faturada e Social continua Social.
const OWNER_CHANGE_MIN_AGE_DAYS = 90;
type OwnerChangeEvidence = {
  installedAt: Date;
  nameChange: "incluído" | "modificado";
  fieldName: string;
  consultaName: string;
};
// O mesmo nome escrito de outro jeito ("MARIA FICTICIA RIBEIRO RODRIGUES" e "MARIA FICTICIA RODRIGUES") não é
// outra pessoa: iguais, ou com pelo menos dois nomes em comum que cubram 60% do menor deles (sem DA, DE, DO).
function sameCustomerName(a: unknown, b: unknown) {
  const tokens = (value: unknown) =>
    new Set(
      norm(value)
        .split(" ")
        .filter((token) => token.length > 1 && !["DA", "DE", "DO", "DAS", "DOS"].includes(token)),
    );
  const left = tokens(a);
  const right = tokens(b);
  if (!left.size || !right.size) return false;
  const shared = [...left].filter((token) => right.has(token)).length;
  if (left.size === 1 || right.size === 1)
    return left.size === right.size && shared === 1;
  return shared >= 2 && shared / Math.min(left.size, right.size) >= 0.6;
}
function ownerChangeEvidence(input: {
  saleMonth: string;
  consulta: ConsultaClienteRecord | undefined;
  // Os nomes que as O.S. de campo (Atividades) trouxeram para a matrícula.
  fieldNames: string[];
  // A resposta do Forms foi "Lote não cadastrado": a rua já disse que não havia cliente.
  registrationForm: boolean;
}): OwnerChangeEvidence | null {
  const { saleMonth, consulta } = input;
  if (!saleMonth || !consulta?.installedAt || !consulta.hasMeter) return null;
  if (consulta.connectionStatus === "PROVISORIA") return null;
  if (!isValidImplantationCustomerName(consulta.customerName)) return null;
  const saleStart = new Date(`${saleMonth}-01T00:00:00`);
  if (
    consulta.installedAt.getTime() >
    saleStart.getTime() - OWNER_CHANGE_MIN_AGE_DAYS * 86400000
  )
    return null;
  const genericName = input.fieldNames.find(
    (name) => !isValidImplantationCustomerName(name),
  );
  if (input.registrationForm || genericName !== undefined)
    return {
      installedAt: consulta.installedAt,
      nameChange: "incluído",
      fieldName: genericName ?? "Lote não cadastrado (Forms)",
      consultaName: consulta.customerName,
    };
  const validNames = input.fieldNames.filter((name) =>
    isValidImplantationCustomerName(name),
  );
  if (
    validNames.length &&
    !validNames.some((name) => sameCustomerName(name, consulta.customerName))
  )
    return {
      installedAt: consulta.installedAt,
      nameChange: "modificado",
      fieldName: validNames[0],
      consultaName: consulta.customerName,
    };
  return null;
}

// A situação real de uma matrícula faturável, na ordem em que as regras
// valem. Cada matrícula cai em exatamente uma:
//
//   Social > Faturada > Troca de titularidade > Provisória de venda > Sem base
//   > Ligação provisória > Faturável
//
// "Social" é a MESMA regra das Implantações (pedido do usuário, 05/10/2026, para a
// árvore de vendas bater com a de implantação): a sub-categoria do Consulta
// Cliente (SOCIAL, CAD UNICO, PROJETOS ou BAIXA RENDA — uma lista, não uma
// palavra: procurar "SOCIAL" no texto acharia 3 das 8 que o negócio trata como
// Social) ou a categoria Social da O.S. ou do Cadastro (`socialElsewhere`).
// A isenção não depende de tratativa, então Social vem antes de tudo.
//
// Social vem antes de Faturada: a matrícula Social que já tem cobrança conta só
// como Social, como nas Implantações. A venda faturada que não é Social é a
// Faturada, e a que ainda não faturou nem é Social é o Backlog (faturável,
// provisória ou sem base).
function faturableStatus(
  connection: string,
  consulta: ConsultaClienteRecord | undefined,
  billed = false,
  socialElsewhere = false,
  ownerChange = false,
): FaturableStatus {
  if (
    socialElsewhere ||
    (consulta && NON_BILLING_SUB_CATEGORIES.has(consulta.subCategory))
  )
    return "Social";
  if (billed) return "Faturada";
  // Já havia hidrômetro e só o titular mudou: não fatura, então sai da fila de cobrança.
  if (ownerChange) return "Troca de titularidade";
  if (isProvisionalConnectionNumber(connection)) return "Provisória";
  if (!consulta) return "Sem base de consulta";
  if (consulta.connectionStatus === "PROVISORIA") return "Provisória";
  return "Faturável";
}
// A mesma classificação aplicada a um conjunto de chaves faturáveis. Os cards
// de Vendas e de VCG contam populações ligeiramente diferentes — o de Vendas
// não passa pelo filtro de dia do Forms —, então cada um precisa classificar a
// SUA, e não herdar o número do outro.
//
// A chave é `mês|MAT|matrícula` quando há matrícula. Quando não há (`|OS|` ou
// `|FORMS|`), não existe o que consultar: cai em "Sem base de consulta", que é
// a resposta honesta — não sabemos, em vez de supor que fatura.
function faturableKeyStatus(
  key: string,
  lookup: Map<string, ConsultaClienteRecord>,
  billedConnections: Set<string>,
  socialConnections: Set<string>,
  ownerChangeConnections: Set<string> = new Set(),
): FaturableStatus {
  const connection = key.includes("|MAT|") ? key.split("|MAT|")[1] : "";
  return faturableStatus(
    connection,
    lookup.get(connection),
    billedConnections.has(connection),
    socialConnections.has(connection),
    ownerChangeConnections.has(connection),
  );
}
function faturableStatusCounts(
  keys: Iterable<string>,
  lookup: Map<string, ConsultaClienteRecord>,
  billedConnections: Set<string>,
  socialConnections: Set<string>,
  ownerChangeConnections: Set<string> = new Set(),
) {
  const counts: Record<FaturableStatus, number> = {
    Faturada: 0,
    "Faturável": 0,
    Social: 0,
    "Troca de titularidade": 0,
    "Provisória": 0,
    "Sem base de consulta": 0,
  };
  for (const key of keys) {
    counts[
      faturableKeyStatus(
        key,
        lookup,
        billedConnections,
        socialConnections,
        ownerChangeConnections,
      )
    ] += 1;
  }
  return counts;
}
// As matrículas com cobrança lançada, pela mesma regra da aba de
// Implantações: parcela positiva no Serviço Avulso OU lançamento faturado no
// Faturamento Implantação, de qualquer frente. Olhar só o Serviço Avulso
// deixava como "Faturável" matrícula que a aba de Implantações já mostrava
// como implantação faturada.
function billedConnectionSet(
  serviceAvulsoByConnection: Map<string, number>,
  billingByFrontConnection: Map<string, ImplantationBillingMatch>,
) {
  const billed = new Set<string>();
  serviceAvulsoByConnection.forEach((value, connection) => {
    if (connection && value > 0) billed.add(connection);
  });
  billingByFrontConnection.forEach((match, key) => {
    const connection = key.slice(key.indexOf("|") + 1);
    if (connection && match.status === "Faturada") billed.add(connection);
  });
  return billed;
}
// As matrículas que alguma base, além do Consulta Cliente, já marca como Social:
// a categoria de qualquer O.S. dela (venda ou implantação) ou a do Cadastro. É a
// mesma evidência que a aba de Implantações usa para "Não faturada — Social".
function socialConnectionSet(
  activityRows: Row[],
  cadastroCategoryByConnection: Map<string, string>,
) {
  const social = new Set<string>();
  cadastroCategoryByConnection.forEach((category, connection) => {
    if (connection && isSocialCategory(category)) social.add(connection);
  });
  activityRows.forEach((row) => {
    const connection = activityFaturableConnection(row);
    const category = text(
      row,
      "Categoria",
      "CATEGORIA",
      "Categoria Atual",
      "Categoria da Ligação",
      "Categoria Ligação",
    );
    if (connection && isSocialCategory(category)) social.add(connection);
  });
  return social;
}
function isGenericTermRequester(value: unknown) {
  const requester = norm(value);
  return [
    "AO CONSUMIDOR",
    "AOS CONSUMIDORES",
    "LOTE NAO CADASTRADO",
    "REALIZE SEU CADASTRO",
    "REALIZE O SEU CADASTRO",
    "NAO INFORMADO",
  ].some((pattern) => requester.includes(pattern));
}
// O rótulo de tela do status da implantação. O VALOR do status não muda:
// ele é gravado nas fotografias dos meses fechados, e renomeá-lo faria o
// painel deixar de reconhecer o que já está salvo em disco.
//
// "Backlog", sozinho, não diz backlog de quê. O painel de cobertura já
// chamava de "Backlog de faturamento" — o mesmo número tinha dois nomes em
// telas diferentes, que é como se cria a dúvida de estar vendo duas coisas.
function implantationStatusLabel(status: ImplantationBillingStatus) {
  return status === "Backlog" ? "Backlog de faturamento" : status;
}
function isValidImplantationCustomerName(value: unknown) {
  const customer = norm(value);
  if (!customer || customer.length < 5) return false;
  if (["NAO", "N A", "SEM NOME", "SEM DADOS"].includes(customer))
    return false;
  return ![
    "AO CONSUMIDOR",
    "AOS CONSUMIDORES",
    "LOTE NAO CADASTRADO",
    "LOTE SEM CADASTRO",
    "REALIZE SEU CADASTRO",
    "REALIZE O SEU CADASTRO",
    "NAO INFORMADO",
    "NAO IDENTIFICADO",
    "CLIENTE NAO IDENTIFICADO",
    "SEM CADASTRO",
    "HABITADO",
  ].some((pattern) => customer.includes(pattern));
}
// Uma ligação nestes estados não passou por tratativa: ela não está em
// serviço. "Cortada" e "Corte Pedido" ficam de fora da lista de propósito —
// ali existe cliente, com dívida, e é justamente alguém a cobrar.
const UNTREATED_CONNECTION_STATUSES = new Set([
  "INATIVA",
  "DESATIVADA",
  "PROVISORIA",
]);

// A base comercial só serve de prova de cadastro quando traz um cliente DE
// VERDADE e a ligação está em serviço. A mera existência da matrícula não
// prova nada: 12.411 das 26.416 linhas de Rio Bonito — 47% — estão com nome
// genérico ("LOTE NAO CADASTRADO", "REALIZE SEU CADASTRO"), e 7.453 delas
// também estão inativas. Foi assumir o contrário que mandou para Backlog
// dezenas de casos em que a tratativa nunca aconteceu.
function isTreatedConsultaCliente(consulta: ConsultaClienteRecord | undefined) {
  return Boolean(
    consulta &&
      isValidImplantationCustomerName(consulta.customerName) &&
      !UNTREATED_CONNECTION_STATUSES.has(consulta.connectionStatus),
  );
}
function consolidateImplantationBillingRows(rows: Row[]) {
  const billingByRequest = new Map<string, ImplantationBillingRecord>();
  rows.forEach((row) => {
    const department = norm(
        val(row, "Nome Departamento", "Departamento"),
      ),
      connection = connectionKey(val(row, "Nº Ligação", "Numero Ligacao")),
      billingFront =
        department === "VEM COM A GENTE"
          ? "VCG"
          : department === "IMPLANTACAO DE LIGACAO AGUA"
            ? "Serviços"
            : null;
    if (!connection || !billingFront) return;
    const value = numeric(
        val(row, "Valor Serviço Num", "Valor do Serviço", "Valor Serviço"),
      ),
      request = connectionKey(
        val(
          row,
          "Nº da Solicitação",
          "Numero da Solicitacao",
          "Número da Solicitação",
        ),
      ),
      endDate = parseDate(
        val(
          row,
          "Data Encerramento Data",
          "Data Encerramento",
          "DATA DE ENCERRAMENTO",
        ),
      ),
      recordIdentity = request
        ? `SOL|${request}`
        : [
            "REG",
            connection,
            endDate?.toISOString() ?? "",
            norm(val(row, "Tipo de Solicitação")),
            String(value),
          ].join("|"),
      key = billingFront + "|" + recordIdentity,
      current = billingByRequest.get(key);
    if (!current || value > current.value)
      billingByRequest.set(key, {
        connection,
        front: billingFront,
        value,
        period: monthKey(endDate),
      });
  });
  return [...billingByRequest.values()];
}
function implantationBillingByFrontConnection(
  records: ImplantationBillingRecord[],
) {
  const matches = new Map<string, ImplantationBillingMatch>();
  records.forEach((record) => {
    const key = `${record.front}|${record.connection}`,
      current = matches.get(key),
      status = record.value > 0 ? "Faturada" : "Não faturada";
    matches.set(key, {
      status:
        status === "Faturada" || current?.status === "Faturada"
          ? "Faturada"
          : "Não faturada",
      value: (current?.value ?? 0) + record.value,
    });
  });
  return matches;
}
function serviceAvulsoValueByConnection(rows: Row[]) {
  const values = new Map<string, number>();
  rows.forEach((row) => {
    const connection = serviceAvulsoConnection(row);
    if (!connection) return;
    values.set(
      connection,
      (values.get(connection) ?? 0) + numeric(val(row, "Valor Parcela")),
    );
  });
  return values;
}
// A cobrança de uma referência só conta para o mês selecionado e os anteriores:
// o que foi cobrado numa referência POSTERIOR (a implantação de 30/09 cobrada em
// out/26, por exemplo) não entra nas Faturadas de setembro, que então fecham com
// o faturamento de set/26 e com as "implantações de outros meses". Em "todos os
// meses" (`through` = "all") não há corte.
function billingReferenceCounts(reference: string, through: string) {
  return through === "all" || !through || !reference || reference <= through;
}
function serviceAvulsoThroughMonth(rows: Row[], through: string) {
  return serviceAvulsoValueByConnection(
    rows.filter((row) =>
      billingReferenceCounts(
        referenceMonthKey(val(row, "Referencia de Leitura")),
        through,
      ),
    ),
  );
}
function legacyBillingThroughMonth(
  records: ImplantationBillingRecord[],
  through: string,
) {
  return implantationBillingByFrontConnection(
    records.filter((record) => billingReferenceCounts(record.period, through)),
  );
}
function buildRealizedImplantationRecords(
  rows: Row[],
  billingByFrontConnection: Map<string, ImplantationBillingMatch>,
  serviceAvulsoByConnection: Map<string, number>,
  customerCandidatesByConnection: Map<string, CustomerNameCandidate[]>,
  cadastroCategoryByConnection: Map<string, string>,
  cadastroCityByConnection: Map<string, string>,
  consultaClienteByConnection: Map<string, ConsultaClienteRecord>,
) {
  const realized = new Map<
    string,
    { row: Row; front: "Serviços" | "VCG"; connection: string }
  >();
  // Qualquer linha da implantação com serviço adicional basta: a matrícula
  // pode ter mais de uma linha e só a primeira vira o registro.
  const additionalServiceKeys = new Set<string>();
  rows.forEach((row) => {
    const sourceFront = activityFront(row);
    if (sourceFront !== "Serviços" && !sourceFront.includes("VCG")) return;
    const groupedFront: "Serviços" | "VCG" = sourceFront.includes("VCG")
        ? "VCG"
        : "Serviços",
      connection = connectionKey(implantationMatricula(row)),
      key = `${groupedFront}|${connection}`;
    if (connection && !realized.has(key))
      realized.set(key, { row, front: groupedFront, connection });
    if (connection && hasAdditionalService(row)) additionalServiceKeys.add(key);
  });
  // A frente da implantação vem da equipe que executou ("Recurso", ver
  // activityFront); a frente do faturamento vem do "Nome Departamento" da
  // linha faturada. Quando uma implantação executada pelo VCG é faturada no
  // departamento de Serviços (ou o inverso), a chave "frente|matrícula" não
  // casa e o faturamento simplesmente desaparece da frente que fez o
  // serviço — o caso cai em Backlog com valor zero, mesmo já faturado.
  //
  // Quando a matrícula tem uma única frente executora, o faturamento dela é
  // dessa frente, qualquer que seja o departamento do lançamento. Se as duas
  // frentes implantaram a mesma matrícula, o casamento estrito por frente é
  // mantido: aí cada lançamento já tem uma frente executora correspondente e
  // reaproveitá-lo duplicaria o valor.
  const realizedFrontsByConnection = new Map<string, Set<"Serviços" | "VCG">>();
  realized.forEach(({ connection, front }) => {
    const fronts = realizedFrontsByConnection.get(connection) ?? new Set();
    fronts.add(front);
    realizedFrontsByConnection.set(connection, fronts);
  });
  const billingForRecord = (
    key: string,
    record: { front: "Serviços" | "VCG"; connection: string },
  ) => {
    const strict = billingByFrontConnection.get(key);
    if (strict || realizedFrontsByConnection.get(record.connection)?.size !== 1)
      return strict;
    return billingByFrontConnection.get(
      `${record.front === "VCG" ? "Serviços" : "VCG"}|${record.connection}`,
    );
  };
  return [...realized.entries()].map(([key, record]) => {
    const billing = billingForRecord(key, record),
      serviceAvulsoValue = serviceAvulsoByConnection.get(record.connection),
      serviceAvulsoLocated = serviceAvulsoByConnection.has(record.connection),
      sourceCategory = text(
        record.row,
        "Categoria",
        "CATEGORIA",
        "Categoria Atual",
        "Categoria da Ligação",
        "Categoria Ligação",
      ),
      category = standardSalesCategory(
        sourceCategory ||
          cadastroCategoryByConnection.get(record.connection) ||
          "",
      ),
      consulta = consultaClienteByConnection.get(record.connection),
      // "Social" pela categoria da O.S. OU pela sub-categoria da base
      // comercial. A categoria da O.S. só diz "Social" quando alguém
      // preencheu assim; a base comercial sabe que CAD UNICO, PROJETOS e
      // BAIXA RENDA também não faturam.
      social =
        norm(category).includes("SOCIAL") ||
        (consulta
          ? NON_BILLING_SUB_CATEGORIES.has(consulta.subCategory)
          : false),
      customerCandidates =
        customerCandidatesByConnection.get(record.connection) ?? [],
      validCustomer = customerCandidates.find((item) =>
        isValidImplantationCustomerName(item.name),
      ),
      customer = validCustomer ??
        (isValidImplantationCustomerName(consulta?.customerName)
          ? { name: consulta!.customerName, source: "Consulta Cliente" }
          : null) ??
        customerCandidates[0] ?? {
          name: "Não informado",
          source: "Atividades",
        },
      billedByServiceAvulso =
        serviceAvulsoLocated && (serviceAvulsoValue ?? 0) > 0,
      billedByLegacy = billing?.status === "Faturada",
      status: ImplantationBillingStatus =
        billedByServiceAvulso || billedByLegacy
          ? "Faturada"
          : social
            ? "Não faturada — Social"
            : // A consulta promove para Backlog só quando PROVA que há
              // cliente: nome de verdade e ligação em serviço. Existir na
              // base não prova — quase metade das matrículas de Rio Bonito
              // está lá com nome genérico, esperando a mesma tratativa.
              //
              // E promove apenas: quando a consulta não encontra ou não
              // prova, o critério antigo continua valendo. Fora das cidades
              // cobertas a ausência não diz nada.
              validCustomer || isTreatedConsultaCliente(consulta)
              ? // Só é Backlog com a coluna "Serviço adicionais resposta"
                // vazia: um serviço adicional ali (vistoria pós-varredura,
                // substituição de HD…) impede o faturamento da implantação.
                //
                // Na VCG a exceção é a ligação que o Consulta Cliente mostra
                // Ativa e com titular de verdade: nada ficou impeditivo, então o
                // serviço adicional não a segura e ela segue como Backlog, pronta
                // para cobrar (pedido do usuário, 20/10/2026, com a matrícula
                // 109900015: "Porque esse cliente está como tratativa pendente se
                // já está tudo certo com ele?" e "Essa não teve nenhum serviço que
                // fosse impeditivo"). Em Serviços ele já era Backlog.
                additionalServiceKeys.has(key) &&
                !(
                  record.front === "VCG" &&
                  consulta?.connectionStatus === "ATIVA" &&
                  isValidImplantationCustomerName(consulta.customerName)
                )
                ? "Com serviço adicional"
                : "Backlog"
              : "Clientes sem cadastro";
    return {
      key,
      period: monthKey(activityDate(record.row)),
      ...record,
      sourceFront: activityFront(record.row),
      city: cityFromRowOrBases(
        activityCity(record.row),
        record.connection,
        cadastroCityByConnection,
        consultaClienteByConnection,
      ),
      team: activityTeam(record.row),
      activityDate: activityDate(record.row)?.toISOString() ?? "",
      category,
      customerName: customer.name,
      customerNameSource: customer.source,
      // "Nome válido" diz o que a coluna "Cliente" mostra: o nome das O.S. ou, na
      // falta dele, o do Consulta Cliente. Antes só olhava as O.S. e marcava
      // "Não" ao lado de um nome de verdade vindo do Consulta Cliente. A
      // situação (status) não muda: ela já usava o Consulta Cliente.
      hasValidCustomerName:
        Boolean(validCustomer) ||
        isValidImplantationCustomerName(consulta?.customerName),
      status,
      social,
      value: billedByServiceAvulso
        ? (serviceAvulsoValue ?? 0)
        : billedByLegacy
          ? (billing?.value ?? 0)
          : 0,
    } satisfies RealizedImplantationRecord;
  });
}
// Quantas implantações há em cada situação. A matrícula Social conta só como
// Social, mesmo quando já faturou: as Faturadas são as que faturaram e não são
// Social. A implantação com serviço adicional não tem situação própria na
// contagem: em Serviços ela é Backlog e na VCG ela é Cliente sem cadastro. Cada
// implantação cai numa situação só, então Faturadas + Social + Backlog + sem
// cadastro = implantadas, nos cards, no Excel, na árvore e na auditoria.
function countImplantationSituations(
  records: Pick<RealizedImplantationRecord, "status" | "social" | "front">[],
) {
  const count = (matches: (record: (typeof records)[number]) => boolean) =>
    records.filter(matches).length;
  return {
    billed: count((record) => record.status === "Faturada" && !record.social),
    // O status "Não faturada — Social" já diz que é Social, mesmo numa coorte
    // guardada antes do campo `social`; a Social que faturou vem da marca.
    social: count(isSocialImplantation),
    // Todas as que têm cobrança lançada, Social ou não: a base do ticket médio,
    // que divide o valor faturado (de todas elas) por quantas são.
    charged: count((record) => record.status === "Faturada"),
    backlog: count(
      (record) =>
        record.status === "Backlog" ||
        (record.status === "Com serviço adicional" && record.front !== "VCG"),
    ),
    withoutRegistration: count(
      (record) =>
        record.status === "Clientes sem cadastro" ||
        (record.status === "Com serviço adicional" && record.front === "VCG"),
    ),
    // Só informativo: quantas das de cima têm serviço adicional (já estão no
    // Backlog de Serviços e nos Clientes sem cadastro da VCG; não somam de novo).
    additionalService: count(
      (record) => record.status === "Com serviço adicional",
    ),
  };
}
// A situação de UMA implantação, a mesma que countImplantationSituations conta nos
// cards (cada implantação cai numa só): usada pelo quadro da ponte com a Base.
function implantationSituationKey(
  record: Pick<RealizedImplantationRecord, "status" | "social" | "front">,
): ImplantationSituation {
  const counts = countImplantationSituations([record]);
  if (counts.billed) return "billed";
  if (counts.social) return "social";
  if (counts.backlog) return "backlog";
  return "withoutRegistration";
}
// Como a tabela "Faturamento do período por mês de implantação" fecha com as
// Faturadas de uma frente. A tabela traz as matrículas cobradas na referência do
// período; as Faturadas são as implantações do mês já cobradas em qualquer
// referência e que não são Social. A diferença é sempre uma destas três:
// cobrança em referência posterior (+), Social faturada que a tabela conta e as
// Faturadas não (−), ou matrícula cobrada sem implantação faturada no painel (−).
type BilledReconciliation = {
  table: number;
  later: number;
  socialInTable: number;
  others: number;
  billed: number;
};
// As partes da conta: `entries` são as cobranças do período (com a frente e o mês
// da implantação) e `records` as implantações do mês com a situação de cada uma.
function reconcileBilledWithPeriod(
  entries: { front: "Serviços" | "VCG" | null; implantationMonth: string; connection: string }[],
  records: { front: "Serviços" | "VCG"; status: string; social: boolean; connection: string }[],
  target: "Serviços" | "VCG",
  month: string,
): BilledReconciliation | null {
  if (month === "all") return null;
  const table = new Set(
    entries
      .filter(
        (item) =>
          item.front === target &&
          item.implantationMonth === month &&
          item.connection,
      )
      .map((item) => item.connection),
  );
  const charged = records.filter(
    (record) => record.front === target && record.status === "Faturada",
  );
  const billedSet = new Set(
    charged.filter((record) => !record.social).map((r) => r.connection),
  );
  const socialSet = new Set(
    charged.filter((record) => record.social).map((r) => r.connection),
  );
  return {
    table: table.size,
    later: [...billedSet].filter((c) => !table.has(c)).length,
    socialInTable: [...socialSet].filter((c) => table.has(c)).length,
    others: [...table].filter((c) => !billedSet.has(c) && !socialSet.has(c))
      .length,
    billed: billedSet.size,
  };
}
// A linha "faturado neste mês" de uma frente, da MESMA base do total e do "de outros meses":
// as cobranças lançadas no período (billingCohortEntries) cuja implantação é do próprio mês.
// O total do período é essa base inteira e o "de outros meses" é a parte cuja implantação é
// de outro mês, então total = neste mês + outros meses, na quantidade e no valor, em qualquer
// mês (pedido do usuário, 08/10/2026: "Essa conta não fecha!", em out/26; em set/26 fechava
// porque a linha vinha de outra base, as implantações já faturadas até o mês).
function billedThisMonthFrom(
  entries: {
    connection: string;
    value: number;
    front: "Serviços" | "VCG" | null;
    fromOtherMonth: boolean;
  }[],
  target: "Serviços" | "VCG",
  isInstallment: (value: number) => boolean,
) {
  const rows = entries.filter(
    (item) => !item.fromOtherMonth && item.front === target,
  );
  return {
    connections: new Set(rows.map((item) => item.connection).filter(Boolean))
      .size,
    value: rows.reduce((sum, item) => sum + item.value, 0),
    kinds: classifyBilling(rows),
    installmentValue: rows
      .filter((item) => isInstallment(item.value))
      .reduce((sum, item) => sum + item.value, 0),
  };
}
function billedReconciliationText(rec: BilledReconciliation) {
  const n = (value: number) => value.toLocaleString("pt-BR");
  const parts = [`${n(rec.table)} nesta tabela`];
  if (rec.later)
    parts.push(`+ ${n(rec.later)} com cobrança em referência posterior`);
  if (rec.socialInTable)
    parts.push(`− ${n(rec.socialInTable)} Social cobrada no mês (conta em Social)`);
  if (rec.others)
    parts.push(`− ${n(rec.others)} sem implantação faturada no painel`);
  return `${parts.join(" ")} = ${n(rec.billed)} Faturadas`;
}
// A implantação que a aba de Implantações conta como Social: "Não faturada —
// Social", ou Faturada com a marca Social (a Social que faturou conta só aqui).
function isSocialImplantation(
  record: Pick<RealizedImplantationRecord, "status" | "social">,
) {
  return (
    record.status === "Não faturada — Social" ||
    (record.status === "Faturada" && record.social)
  );
}
function isNonBillableConnection(value: unknown) {
  const status = norm(value);
  return ["DESATIVADA", "INATIVA", "PROVISORIA"].some((pattern) =>
    status.includes(pattern),
  );
}
function termStatusValue(row: Row) {
  return norm(
    val(
      row,
      "Situação do Termo",
      "Situação",
      "Status",
      "TIPO_SITUACAO",
      "DESC_SITUACAO",
      "SIT_TERMO",
      "TIPO",
    ),
  );
}
function termStatusPriority(row: Row) {
  const value = termStatusValue(row);
  if (value.includes("NEGOCI")) return 3;
  if (value.includes("CANCEL")) return 2;
  if (value.includes("AGUARD")) return 1;
  return 0;
}
function termStatusEventTimestamp(row: Row) {
  const value = termStatusValue(row);
  const negotiation = parseDate(
    val(
      row,
      "Data Negociação",
      "DAT_NEGOCIACAO",
      "DATA_NEGOCIACAO",
      "Data da Negociação",
    ),
  );
  const notification = parseDate(
    val(
      row,
      "Data Notificação",
      "DAT_NOTIFICACAO",
      "DATA_NOTIFICACAO",
      "Data da Notificação",
    ),
  );
  return Number(
    (value.includes("NEGOCI") ? negotiation : null) ??
      notification ??
      negotiation,
  );
}
function compareTermStatusRecency(a: Row, b: Row) {
  // Cada arquivo da pasta Status Termos é uma fotografia da base. Portanto,
  // a data de modificação do arquivo decide primeiro: um status antigo nunca
  // pode vencer um status mais novo apenas por ter maior prioridade.
  const fileDifference =
    numeric(b.__FILE_MODIFIED) - numeric(a.__FILE_MODIFIED);
  if (fileDifference) return fileDifference;
  const eventDifference =
    termStatusEventTimestamp(b) - termStatusEventTimestamp(a);
  if (eventDifference) return eventDifference;
  const priorityDifference = termStatusPriority(b) - termStatusPriority(a);
  if (priorityDifference) return priorityDifference;
  return String(b.__PATH ?? b.__FILE ?? "").localeCompare(
    String(a.__PATH ?? a.__FILE ?? ""),
  );
}
function latestTermStatusRow(rows: Row[]) {
  return rows.length ? rows.slice().sort(compareTermStatusRecency)[0] : null;
}
// O motivo de isenção do termo que a comissão já respondeu que não fatura.
const COMMISSION_NON_BILLING_REASON = "Não fatura (análise da comissão)";
const COMMISSION_FILE_NON_BILLING_REASON = "Não fatura (arquivo da Comissão)";
// Arquivo da Comissão (pedido do usuário, 16/12/2026): põe numa caixinha o termo "Sem Status" ou "Aguardando comparecimento" que ela
// já analisou. O termo já faturado/negociado ou cancelado no sistema NÃO muda. Cancelado pela Comissão vira Cancelado; "NÃO FATURAR" vira
// isento; o resto, se estava sem status, passa a Aguardando comparecimento (a situação que o arquivo da Comissão traz).
function applyCommissionPlacement(
  cases: TermCase[],
  index: ReadonlyMap<string, CommissionEntry>,
): TermCase[] {
  if (!index.size) return cases;
  return cases.map((term) => {
    const entry = index.get(commissionOsKey(term.os));
    if (
      !entry ||
      term.billed ||
      (term.status !== "Sem Status" && term.status !== "Aguardando comparecimento")
    )
      return term;
    if (isCommissionCancelled(entry))
      return { ...term, status: "Cancelado", range: "Cancelado", commissionPlacement: "Cancelado pela Comissão" };
    const notBilling = entry.decision === "NAO_FATURAR" && !term.nonBillable;
    const wasNoStatus = term.status === "Sem Status";
    const range = wasNoStatus
      ? term.days !== null && term.days <= 10
        ? "Aguardando no prazo"
        : "Aguardando vencido"
      : term.range;
    return {
      ...term,
      status: "Aguardando comparecimento",
      range,
      ...(notBilling
        ? { nonBillable: true, nonBillableReason: COMMISSION_FILE_NON_BILLING_REASON }
        : {}),
      commissionPlacement: notBilling
        ? "Não fatura (Comissão)"
        : wasNoStatus
          ? "Aguardando comparecimento (Comissão)"
          : "",
    };
  });
}
function buildTermCases(
  activities: Row[],
  statusRows: Row[],
  billingRows: Row[],
  // De jan/26 a ago/26, a fonte exclusiva é "Termos de Janeiro a Agosto".
  // De set/26 em diante, a fonte exclusiva volta a ser os exports correntes
  // de Atividades. Status e faturamento continuam sendo cruzados por O.S.
  referenceRows: Row[] = [],
  // As O.S. que a comissão já respondeu que não faturam (lib/non-billing-terms.ts): viram termo isento.
  nonBillingOs: ReadonlySet<string> = new Set(),
): TermCase[] {
  const appliedCases: Array<{
    key: string;
    os: string;
    appliedRows: Row[];
    fromReference: boolean;
  }> = [];
  const toAppliedCase = (row: Row, index: number, fromReference: boolean) => {
    // Exports diários: appliedTermFront decide *se* é um termo (status
    // executado + código reconhecido) — regra validada mês a mês contra
    // dados reais, não deve mudar. Planilha de referência: o usuário já
    // validou cada linha manualmente, então só falta confirmar a cidade;
    // a frente (Serviços ou VCG) de qualquer uma das duas vem da equipe.
    if (fromReference) {
      if (!isInteriorTermReferenceRow(row)) return null;
    } else if (!appliedTermFront(row)) return null;
    const os = termOsKey(
      val(
        row,
        "Cód. Protocolo Origem",
        "Codigo Protocolo Origem",
        "Número OS",
        "Numero OS",
      ),
    );
    if (!os) return null;
    const applicationId =
      text(row, "ID da Atividade", "ID Atividade", "Chave Atividade") ||
      activityDedupKey(row) ||
      String(index);
    return { key: `${os}|${applicationId}`, os, appliedRows: [row], fromReference };
  };
  referenceRows
    .filter(isOfficialTermHistoryRow)
    .filter(isOfficialTermHistoryPeriod)
    .forEach((row, index) => {
      const item = toAppliedCase(row, index, true);
      if (!item) return;
      appliedCases.push(item);
    });

  activities.filter(isLiveTermPeriod).forEach((row, index) => {
    const item = toAppliedCase(row, index, false);
    if (!item) return;
    appliedCases.push(item);
  });

  const statusByOs = new Map<string, Row[]>();
  statusRows.forEach((row) => {
    const os = termOsKey(
      val(row, "Nº O.S", "NUMERO_OS", "Número OS", "Numero OS"),
    );
    if (os) statusByOs.set(os, [...(statusByOs.get(os) ?? []), row]);
  });
  const billingByOs = new Map<string, Row[]>();
  billingRows.forEach((row) => {
    const os = termOsKey(
      val(row, "Nº O.S", "NUMERO_OS", "Número OS", "Numero OS"),
    );
    if (os) billingByOs.set(os, [...(billingByOs.get(os) ?? []), row]);
  });

  const appliedCasesByOsAndDate = new Map<
    string,
    (typeof appliedCases)[number]
  >();
  appliedCases.forEach((item) => {
    const applicationDates = item.appliedRows
      .map(activityDate)
      .filter(Boolean) as Date[];
    const applicationDate = applicationDates.length
      ? new Date(Math.min(...applicationDates.map(Number)))
      : null;
    // A mesma O.S. pode ter mais de um termo válido quando as aplicações
    // ocorreram em datas diferentes. Só linhas repetidas da mesma O.S. no
    // mesmo dia são consolidadas.
    const groupKey = `${item.os}|${dateKey(applicationDate) || item.key}`;
    const existing = appliedCasesByOsAndDate.get(groupKey);
    if (existing) {
      existing.appliedRows.push(...item.appliedRows);
      existing.fromReference =
        existing.fromReference && item.fromReference;
      return;
    }
    appliedCasesByOsAndDate.set(groupKey, {
      ...item,
      key: groupKey,
      appliedRows: [...item.appliedRows],
    });
  });

  return [...appliedCasesByOsAndDate.values()].map(
    ({ key, os, appliedRows, fromReference }) => {
    const statusItems = statusByOs.get(os) ?? [];
    const billingItems = billingByOs.get(os) ?? [];
    const selectedStatus = latestTermStatusRow(statusItems);
    const priority = selectedStatus ? termStatusPriority(selectedStatus) : 0;
    const status: TermCaseStatus =
      priority === 3
        ? "Negociado"
        : priority === 2
          ? "Cancelado"
          : priority === 1
            ? "Aguardando comparecimento"
            : "Sem Status";
    const applicationDates = appliedRows
      .map(activityDate)
      .filter(Boolean) as Date[];
    const notifications = statusItems
      .map((row) =>
        parseDate(
          val(row, "Data Notificação", "DAT_NOTIFICACAO", "DATA_NOTIFICACAO"),
        ),
      )
      .filter(Boolean) as Date[];
    const negotiations = billingItems
      .map((row) =>
        parseDate(
          val(row, "Data Negociação", "DAT_NEGOCIACAO", "DATA_NEGOCIACAO"),
        ),
      )
      .filter(Boolean) as Date[];
    const application = applicationDates.length
      ? new Date(Math.min(...applicationDates.map(Number)))
      : null;
    const notification = notifications.length
      ? new Date(Math.min(...notifications.map(Number)))
      : null;
    const negotiation = negotiations.length
      ? new Date(Math.max(...negotiations.map(Number)))
      : null;
    const billed = Boolean(negotiation);
    const start = notification ?? application;
    const end = billed && negotiation ? negotiation : new Date();
    const days = start
      ? Math.max(0, Math.floor((end.getTime() - start.getTime()) / 86400000))
      : null;
    const range =
      billed
        ? days !== null && days <= 10
          ? "Faturado em até 10 dias"
          : "Faturado após 10 dias"
        : status === "Aguardando comparecimento"
          ? days !== null && days <= 10
            ? "Aguardando no prazo"
            : "Aguardando vencido"
          : status;
    // A equipe que aplicou o termo: é ela que decide a frente (Serviços ou
    // VCG) e a linha da tabela "por frente de serviço", então os dois sempre
    // batem. O código do serviço só decide se a linha é um termo.
    const team = text(
      appliedRows.find((row) => text(row, "Recurso", "Equipe")) ??
        appliedRows[0],
      "Recurso",
      "Equipe",
    );
    const front = termFrontForTeam(team);
    const requester = text(
      appliedRows.find((row) => text(row, "Nome do Solicitante")) ??
        appliedRows[0],
      "Nome do Solicitante",
    );
    const category = text(
      appliedRows.find((row) => text(row, "Categoria")) ?? appliedRows[0],
      "Categoria",
    );
    const connectionRow =
      statusItems
        .filter((row) => text(row, "Situação Ligação"))
        .sort(compareTermStatusRecency)[0] ??
      selectedStatus ??
      statusItems[0];
    const connectionStatus = text(connectionRow, "Situação Ligação");
    const genericRequester = isGenericTermRequester(requester);
    const socialCategory = isSocialCategory(category);
    const invalidConnection = isNonBillableConnection(connectionStatus);
    // Os três motivos de sempre vêm primeiro (nenhum termo que já era isento muda de motivo); a O.S. que a
    // comissão respondeu que não fatura é o último (pedido do usuário, 21/10/2026).
    const nonBillableReason = genericRequester
      ? "Nome Genérico"
      : socialCategory
        ? "Categoria Social"
        : invalidConnection
          ? "Situação da ligação"
          : nonBillingOs.has(os)
            ? COMMISSION_NON_BILLING_REASON
            : "";
    const negotiatedValues = billingItems
      .map((row) => numeric(val(row, "Total", "VAL_TOTAL", "VALOR_TOTAL")));
    return {
      key,
      os,
      matricula: text(
        appliedRows.find((row) => text(row, "Matrícula", "Matricula")) ??
          appliedRows[0],
        "Matrícula",
        "Matricula",
      ),
      application,
      notification,
      negotiation,
      city: interiorCityLabel(activityCity(appliedRows[0])),
      front,
      requester,
      category,
      team,
      activityType: text(
        appliedRows.find((row) => activityType(row)) ?? appliedRows[0],
        "Tipo de Atividade",
        "Tipo",
      ),
      activityStatus: text(
        appliedRows.find((row) => activityStatus(row)) ?? appliedRows[0],
        "Status da Atividade",
        "Status",
      ),
      serviceResponse: [
        ...new Set(appliedRows.map(termServiceResponse).filter(Boolean)),
      ].join(" · "),
      connectionStatus,
      status,
      billed,
      days,
      range,
      value: negotiatedValues.length ? Math.max(...negotiatedValues) : 0,
      nonBillable: Boolean(nonBillableReason),
      nonBillableReason,
      sourceFiles: [
        ...new Set(appliedRows.map((row) => String(row.__FILE ?? "")).filter(Boolean)),
      ].join(" · "),
      statusSourceFiles: [
        ...new Set(
          [selectedStatus, connectionRow]
            .map((row) => String(row?.__FILE ?? ""))
            .filter(Boolean),
        ),
      ].join(" · "),
      billingSourceFiles: [
        ...new Set(billingItems.map((row) => String(row.__FILE ?? "")).filter(Boolean)),
      ].join(" · "),
      fromReference,
    };
    },
  );
}
function activityDedupKey(row: Row) {
  const explicitKey = text(
    row,
    "ID da Atividade",
    "ID Atividade",
    "Chave Atividade",
  );
  if (explicitKey) return explicitKey;
  return [
    activityDate(row)?.toISOString().slice(0, 10) ?? "",
    text(row, "Matrícula", "Matricula"),
    activityCode(row),
    activityTeam(row),
    activityType(row),
    activityStatus(row),
    text(
      row,
      "Cód. Protocolo Origem",
      "Codigo Protocolo Origem",
      "Número OS",
      "Numero OS",
    ),
  ].join("|");
}
// A mesma atividade pode estar em mais de um arquivo — o exportado no meio do
// dia e o completo que o substituiu depois, por exemplo. Vale a linha do
// arquivo modificado por último, que é a fotografia mais recente da atividade;
// no empate, a que veio por último. Antes valia a ordem em que o sistema de
// arquivos listava a pasta, e uma cópia antiga podia vencer a completa.
function deduplicateActivities(rows: Row[]) {
  const unique = new Map<string, Row>();
  rows.forEach((row) => {
    const key = activityDedupKey(row);
    const current = unique.get(key);
    if (
      !current ||
      numeric(row.__FILE_MODIFIED) >= numeric(current.__FILE_MODIFIED)
    )
      unique.set(key, row);
  });
  return [...unique.values()];
}
function uniqueCount<T>(rows: T[], key: (row: T) => string) {
  return new Set(rows.map(key).filter(Boolean)).size;
}
function distinctCount<T>(rows: T[], key: (row: T) => string) {
  return new Set(rows.map(key)).size;
}
function isCommercialSale(row: Row) {
  const team = activityTeam(row),
    code = activityCode(row),
    type = activityType(row);
  const vcg = ["RIOVCGPOPIN", "RIOVCGEXTIN", "RIOVCGVENIN"].some((prefix) =>
    team.includes(prefix),
  );
  const regularCommercial =
    type === "VENDA POTENCIAIS FACTIVEIS" && !vcg;
  const vcgSaleOnCommercialCode = vcg && code.includes("113001");
  return (
    activityStatus(row) === "FINALIZADA" &&
    !code.includes("114003") &&
    !code.includes("118048") &&
    (regularCommercial || vcgSaleOnCommercialCode) &&
    // A venda VCG não é Comercial (na Lagos ela já ficava fora pela equipe; na Leste, a 313001 da RIOVCGVENLT e da
    // RIOTRVLT, 03/12/2026).
    !isVcgSale(row)
  );
}
// A venda faturável (O.S. 313001). A matrícula com desdobro CONTA: o usuário pediu
// em 07/10/2026 para voltar à contagem anterior ("volte para quando os faturáveis
// eram 62"); o desdobro só é contado à parte (faturablesWithDesdobro).
// Na Interior Leste, TODA O.S. 313001 finalizada é venda VCG (Base Faturável), de qualquer equipe (decisões do usuário,
// 03/12/2026: "Conta como venda VCG" e, ao ver que a RIOVCGEXTLT, a RIOCMMCM, a RIOSETLT e a RIOCOMLT também tinham 313001,
// "Sim, toda 313001 conta como venda VCG"). Na Lagos segue só a 313001 das equipes VCG_TEAMS. O 113001 e o 213001 seguem
// Comercial nas duas.
// Na Leste, a venda 313001 lançada como desdobro de outra O.S. finalizada também é venda VCG (07/12/2026, veja
// SALE_ADDITIONAL_FLAG): a venda vale no mês e na matrícula da O.S. que a trouxe, e a Base Faturável conta "mês + matrícula"
// uma vez só, então a mesma venda em O.S. própria e em desdobro não conta duas vezes. Na Lagos não muda.
function isVcgSale(row: Row) {
  const team = activityTeam(row),
    code = activityCode(row);
  if (activityStatus(row) !== "FINALIZADA") return false;
  if (ACTIVE_REGION === "leste") return code === "313001" || hasAdditionalSale(row);
  return VCG_TEAMS.includes(team) && code === "313001";
}
// Pelo VCG, quem implanta é só a equipe RIOVCGEXTIN (Rio Bonito). As outras
// equipes com nome de VCG (RIOVCGPOPIN, RIOVCGVENIN, RIOVCGVARTIN…) não
// implantam: uma Ligação de Água delas não é implantação, nem de VCG nem de
// Serviços. As demais equipes seguem como antes.
function isImplantationTeam(team: unknown) {
  const name = norm(team);
  const vcgNamed = name.startsWith("RIOVCG") || name.startsWith("VCG");
  // Na Interior Leste implantam pelo VCG a RIOVCGEXTLT (03/12/2026, a par da RIOVCGEXTIN da Lagos) e também a RIOVCGVARTLT
  // e a RIOVCGIAGLT (decisão do usuário, 03/12/2026: "as duas equipes também implantam").
  return (
    !vcgNamed ||
    name.startsWith("RIOVCGEXTIN") ||
    LESTE_VCG_IMPLANTATION_PREFIXES.some((prefix) => name.startsWith(prefix))
  );
}
const LESTE_VCG_IMPLANTATION_PREFIXES = ["RIOVCGEXTLT", "RIOVCGVARTLT", "RIOVCGIAGLT"];
// Toda Ligação de Água finalizada é implantação. O desdobro NÃO tira implantação
// (pedido do usuário, 07/10/2026: "não mexa nas implantações, somente nas vendas
// faturáveis; implantações vamos manter todas as finalizadas").
function isImplantation(row: Row) {
  return (
    activityType(row) === "LIGACAO DE AGUA" &&
    activityStatus(row) === "FINALIZADA" &&
    isImplantationTeam(activityTeam(row)) &&
    Boolean(connectionKey(implantationMatricula(row)))
  );
}
function implantationMatricula(row: Row) {
  return connectionKey(val(row, "Matrícula", "Matricula"));
}
// A nota da árvore: a matrícula duplicada com o mesmo serviço é desconsiderada.
// A mesma matrícula executada mais de uma vez (a 109900058 em 21/09 e em 23/09,
// por exemplo) conta uma vez por frente; `executions` são as execuções finalizadas
// e `matriculas` as matrículas distintas, que é o que se conta.
type ImplantationDuplicates = {
  services: { executions: number; matriculas: number };
  vcg: { executions: number; matriculas: number };
};
function duplicateImplantationsNote(duplicates: ImplantationDuplicates) {
  const n = (value: number) => value.toLocaleString("pt-BR");
  const base =
    "Matrículas duplicadas com o mesmo serviço são desconsideradas: cada matrícula conta uma vez em cada frente.";
  const repeated = (
    [
      ["Serviços", duplicates.services],
      ["VCG", duplicates.vcg],
    ] as const
  )
    .filter(([, item]) => item.executions > item.matriculas)
    .map(([name, item]) => {
      const extra = item.executions - item.matriculas;
      return `${name} ${n(item.executions)} execuções → ${n(item.matriculas)} matrículas (${n(extra)} repetida${extra === 1 ? "" : "s"} desconsiderada${extra === 1 ? "" : "s"})`;
    });
  return repeated.length ? `${base} Neste período: ${repeated.join(" · ")}.` : base;
}
function hasRepeatedImplantations(duplicates: ImplantationDuplicates) {
  return [duplicates.services, duplicates.vcg].some(
    (item) => item.executions > item.matriculas,
  );
}
// A contagem de uma lista de cidades (uma por venda), agrupando pela forma normalizada para as
// grafias da mesma cidade caírem na mesma linha, como no ranking de vendas por cidade.
function cityCountsOf(cities: string[]) {
  const totals = new Map<string, { name: string; value: number }>();
  cities.forEach((city) => {
    const key = norm(city);
    const current = totals.get(key);
    if (current) current.value += 1;
    else totals.set(key, { name: city, value: 1 });
  });
  return [...totals.values()];
}
function implantationMeasure(rows: Row[]) {
  return distinctCount(rows, implantationMatricula);
}
function isServiceAvulsoBillingRow(row: Row) {
  return Boolean(
    val(row, "N. da Ligacao", "N da Ligacao") &&
      val(row, "Rubrica") &&
      val(row, "Valor Parcela") !== null &&
      val(row, "Referencia de Leitura") &&
      val(row, "Nome da Localidade"),
  );
}
function isWaterImplantationCharge(row: Row) {
  return /^LIG AGUA(?:\s|$)/.test(norm(val(row, "Rubrica")));
}
function serviceAvulsoConnection(row: Row) {
  return connectionKey(val(row, "N. da Ligacao", "N da Ligacao"));
}
// O código que marca um termo aplicado (110013/210013 para Serviços,
// 310013 para VCG) não vem sempre na mesma coluna: dependendo de quando a
// atividade foi exportada ele aparece em "Serviço adicionais resposta",
// em "Resposta Adicional Posterior JSON" ou em "Body Adicional Executado".
// Numa base de 2026 conferida linha a linha, os meses de janeiro a junho
// traziam o código só na coluna JSON, julho só na Body, e agosto/setembro
// em ambas — ler apenas a primeira delas perdia 64 termos do ano. Quando
// a resposta explícita está preenchida, ela decide os serviços aplicados;
// JSON/Body são fallback somente quando essa resposta está vazia. Procurar
// substrings numéricas em todo o histórico também confundia IDs com códigos.
function termServiceResponse(row: Row) {
  const response = norm(
    val(row, "Serviço adicionais resposta", "Servicos adicionais resposta"),
  );
  if (response) return preservedServiceMarkers(response) ?? "";
  const fallback = [
    norm(val(row, "Resposta Adicional Posterior JSON")),
    norm(val(row, "Body Adicional Executado")),
  ]
    .filter(Boolean)
    .join(" ");
  return preservedServiceMarkers(fallback) ?? "";
}
function isTermService(row: Row) {
  const extra = termServiceResponse(row);
  return (
    isExecuted(row) &&
    (extra.includes("110013") || extra.includes("210013")) &&
    !extra.includes("310013") &&
    !activityTeam(row).includes("VCG") &&
    !extra.includes("RIOVCGEXTIN")
  );
}
function isTermVcg(row: Row) {
  const extra = termServiceResponse(row);
  return isExecuted(row) && extra.includes("310013");
}
function isVisitedVcg(row: Row) {
  return (
    VCG_TEAMS.includes(activityTeam(row)) &&
    ["302002", "313001"].includes(activityCode(row)) &&
    (activityDate(row)?.getTime() ?? 0) >= VCG_START_DATE.getTime() &&
    isExecuted(row)
  );
}
function isProgrammedVcg(row: Row) {
  const status = activityStatus(row);
  return (
    VCG_TEAMS.includes(activityTeam(row)) &&
    ["302002", "313001"].includes(activityCode(row)) &&
    (activityDate(row)?.getTime() ?? 0) >= VCG_START_DATE.getTime() &&
    ![
      "PARALISADA",
      "PARALISADAS",
      "PARALIZADA",
      "PARALIZADAS",
      "CANCELADA",
      "CANCELADAS",
    ].includes(status)
  );
}
function formDate(row: Row) {
  return parseDate(
    val(
      row,
      "Hora de conclusão",
      "Hora da conclusão",
      "Hora Conclusão",
      "Data Formulário",
      "Data",
    ),
  );
}
// O que é venda e o que é tratativa cadastral dentro das faturáveis:
// - Venda: a O.S. de venda VCG (313001) do Field, ou a resposta "Venda factível"
//   do Forms;
// - Tratativa cadastral: a resposta "Lote não cadastrado — novo cliente" do
//   Forms (a equipe tratou o cadastro de um lote que não existia e ele virou
//   cliente). Só entra aqui a matrícula que não tem venda em nenhuma das duas
//   fontes.
type FaturableKind = "Venda" | "Tratativa cadastral";
function formFaturableKind(row: Row): FaturableKind {
  const value = norm(
    text(
      row,
      "Atualização realizada",
      "Tipo de Mudança",
      "Resultado",
      "Melhoria realizada",
      "Serviço realizado",
    ),
  );
  const isSale =
    value.includes("FATURAVEL") ||
    (value.includes("VENDA") && value.includes("FACT"));
  return !isSale && value.includes("LOTE") && value.includes("NOVO CLIENTE")
    ? "Tratativa cadastral"
    : "Venda";
}
function faturableKind(hasFieldSale: boolean, formRows: Row[]): FaturableKind {
  if (hasFieldSale) return "Venda";
  return formRows.some((row) => formFaturableKind(row) === "Venda") ||
    !formRows.length
    ? "Venda"
    : "Tratativa cadastral";
}
// Em qual caixinha cai cada matrícula faturável, seja venda ou tratativa
// cadastral: Faturadas (já tem cobrança e não é Social), Social (a mesma regra das
// Implantações) ou Backlog (o que falta faturar). Nenhum número fica solto: cada
// uma cai em exatamente uma caixinha, e Faturadas + Social + Backlog = o total do
// tipo. A matrícula com desdobro conta como as outras. O Backlog se abre em três
// etapas (BacklogStage).
type FaturableBox = "billed" | "social" | "ownerChange" | "backlog";
type FaturableBoxCounts = { total: number } & Record<FaturableBox, number>;
type FaturableKindBoxes = {
  sale: FaturableBoxCounts;
  cadastral: FaturableBoxCounts;
};
function faturableBox(status: FaturableStatus): FaturableBox {
  if (status === "Faturada") return "billed";
  if (status === "Social") return "social";
  if (status === "Troca de titularidade") return "ownerChange";
  return "backlog";
}
function faturableKindBoxes(
  items: Iterable<{ kind: FaturableKind; status: FaturableStatus }>,
): FaturableKindBoxes {
  const empty = (): FaturableBoxCounts => ({
    total: 0,
    billed: 0,
    social: 0,
    ownerChange: 0,
    backlog: 0,
  });
  const boxes: FaturableKindBoxes = { sale: empty(), cadastral: empty() };
  for (const item of items) {
    const counts = item.kind === "Venda" ? boxes.sale : boxes.cadastral;
    counts.total += 1;
    counts[faturableBox(item.status)] += 1;
  }
  return boxes;
}
// O tipo e a situação de cada chave da população do card da aba Vendas (o mesmo
// recorte que faturableStatusCounts classifica).
function faturableKeyItems(
  keys: Iterable<string>,
  fieldSaleKeys: Set<string>,
  formRowsByKey: Map<string, Row[]>,
  lookup: Map<string, ConsultaClienteRecord>,
  billedConnections: Set<string>,
  socialConnections: Set<string>,
  ownerChangeConnections: Set<string> = new Set(),
) {
  return [...keys].map((key) => ({
    key,
    kind: faturableKind(
      fieldSaleKeys.has(key),
      formRowsByKey.get(key) ?? [],
    ),
    status: faturableKeyStatus(
      key,
      lookup,
      billedConnections,
      socialConnections,
      ownerChangeConnections,
    ),
  }));
}
// O motivo de a matrícula do Backlog ainda não ter faturado: houve implantação
// finalizada? O que as O.S. de Ligação de Água dizem dela — a última finalizada
// (a implantação) e a última que não terminou (paralisada, encerrada com
// ocorrência, cancelada) — mais a data de instalação do Consulta Cliente.
type ImplantationTrail = {
  finalizedAt: Date | null;
  // A implantação finalizada é uma Instalação de HD executada, e não uma Ligação de
  // Água finalizada (a matrícula não tem nenhuma).
  finalizedByHd?: boolean;
  attempt: { date: Date | null; status: string } | null;
};
// A Instalação de HD (Hidrometria, 204001/104001) executada: o hidrômetro da venda foi
// instalado. A substituição de HD não é instalação.
function isHdInstallation(row: Row) {
  return (
    activityStatus(row) === "FINALIZADA" &&
    norm(val(row, "Código/Descrição", "Codigo Descricao", "Serviço")).includes(
      "INSTALACAO DE HD",
    )
  );
}
function implantationTrailByConnection(
  rows: Row[],
  connections: Set<string>,
) {
  const trails = new Map<string, ImplantationTrail>();
  // A Instalação de HD executada de cada matrícula (a mais recente).
  const hdInstalledAt = new Map<string, Date>();
  rows.forEach((row) => {
    const waterConnection = activityType(row) === "LIGACAO DE AGUA";
    if (!waterConnection && !isHdInstallation(row)) return;
    const connection = implantationMatricula(row);
    if (!connection || !connections.has(connection)) return;
    const trail = trails.get(connection) ?? { finalizedAt: null, attempt: null };
    const date = activityDate(row);
    const later = (current: Date | null) =>
      !current || Boolean(date && date.getTime() > current.getTime());
    if (!waterConnection) {
      const current = hdInstalledAt.get(connection) ?? null;
      if (date && later(current)) hdInstalledAt.set(connection, date);
    } else if (isImplantation(row)) {
      if (later(trail.finalizedAt)) trail.finalizedAt = date;
    } else if (activityStatus(row) !== "FINALIZADA") {
      if (!trail.attempt || later(trail.attempt.date))
        trail.attempt = { date, status: activityStatus(row) };
    }
    trails.set(connection, trail);
  });
  // Pedido do usuário, 20/10/2026, com a matrícula 109900025 (venda de 14/10, Instalação de
  // HD executada em 15/10, ligação ainda Inativa): para a matrícula da venda faturável, a
  // Instalação de HD executada vale como implantação finalizada quando ela não tem nenhuma
  // Ligação de Água finalizada. Só a trilha do Backlog lê isso; a aba Implantações segue
  // contando só a Ligação de Água finalizada.
  hdInstalledAt.forEach((date, connection) => {
    const trail = trails.get(connection);
    if (trail && !trail.finalizedAt) {
      trail.finalizedAt = date;
      trail.finalizedByHd = true;
    }
  });
  return trails;
}
// O Backlog da venda faturável se abre em três etapas (pedido do usuário,
// 07/10/2026), na ordem em que a matrícula caminha até a cobrança:
//
//   Pendente de Implantação · não houve implantação finalizada;
//   Pendente de Tratativa   · houve implantação finalizada, mas
//                             ainda falta cadastro (nome válido), a ligação está
//                             inativa ou está provisória;
//   Aguardando faturamento  · tudo certo para faturar: só falta a cobrança.
//
// A matrícula com desdobro (na VCG, a implantação com serviço adicional) cai em
// Pendente de Tratativa, salvo se o Consulta Cliente a mostrar Ativa e com titular
// válido; em Serviços o serviço adicional segue em Aguardando faturamento. A Instalação
// de HD executada vale como implantação finalizada (implantationTrailByConnection).
type BacklogStage = "pendingImplantation" | "pendingTreatment" | "awaitingBilling";
const BACKLOG_STAGES: { key: BacklogStage; label: string }[] = [
  { key: "pendingImplantation", label: "Pendente de Implantação" },
  { key: "pendingTreatment", label: "Pendente de Tratativa" },
  { key: "awaitingBilling", label: "Aguardando faturamento" },
];
type BacklogReasonKey =
  | "implantedAwaiting"
  | "implantedNoRegistration"
  | "implantedInactive"
  | "implantedProvisional"
  | "implantedAdditionalService"
  | "installedNoOrder"
  | "attemptPaused"
  | "attemptOccurrence"
  | "attemptCancelled"
  | "attemptOther"
  | "installedBefore"
  | "noImplantation";
type BacklogReason = {
  key: BacklogReasonKey;
  label: string;
  stage: BacklogStage;
  detail: string;
  // Só quando a matrícula já foi implantada: a data e o que prova isso (para o Excel).
  implantedAt?: Date;
  implantedProof?: string;
};
// Os motivos na ordem em que o card os lista, cada um com a etapa a que pertence:
// primeiro quem já teve implantação finalizada (e o que falta para faturar),
// depois quem não teve.
const BACKLOG_REASONS: {
  key: BacklogReasonKey;
  label: string;
  stage: BacklogStage;
}[] = [
  {
    key: "implantedAwaiting",
    label: "Implantada, aguardando faturamento",
    stage: "awaitingBilling",
  },
  {
    key: "implantedNoRegistration",
    label: "Implantada, cliente sem cadastro",
    stage: "pendingTreatment",
  },
  {
    key: "implantedInactive",
    label: "Implantada, ligação inativa",
    stage: "pendingTreatment",
  },
  {
    key: "implantedProvisional",
    label: "Implantada, ligação provisória",
    stage: "pendingTreatment",
  },
  {
    key: "implantedAdditionalService",
    label: "Implantada, com serviço adicional (VCG)",
    stage: "pendingTreatment",
  },
  {
    key: "installedNoOrder",
    label: "Ligação instalada, sem O.S. finalizada",
    stage: "pendingImplantation",
  },
  {
    key: "attemptPaused",
    label: "Implantação paralisada",
    stage: "pendingImplantation",
  },
  {
    key: "attemptOccurrence",
    label: "Implantação encerrada com ocorrência",
    stage: "pendingImplantation",
  },
  {
    key: "attemptCancelled",
    label: "Implantação cancelada",
    stage: "pendingImplantation",
  },
  {
    key: "attemptOther",
    label: "Implantação não finalizada",
    stage: "pendingImplantation",
  },
  {
    key: "installedBefore",
    label: "Ligação instalada antes do período",
    stage: "pendingImplantation",
  },
  {
    key: "noImplantation",
    label: "Sem implantação",
    stage: "pendingImplantation",
  },
];
const BACKLOG_REASON_INFO = new Map(
  BACKLOG_REASONS.map((reason) => [reason.key, reason] as const),
);
// `situation` é a situação da implantação da matrícula (Faturada, Não faturada —
// Social, Backlog, Com serviço adicional ou Clientes sem cadastro), com a `front`
// do registro: a das Implantações do mês, quando a implantação é desse mês, ou a
// mesma regra aplicada à implantação de outro mês. `null` é a matrícula sem
// implantação finalizada; aí só o Consulta Cliente (nome do cliente) fala do
// cadastro. A matrícula Social não é Backlog (é a caixinha Social), então não há
// motivo "Social" aqui.
function backlogReason(input: {
  saleMonth: string;
  trail: ImplantationTrail | undefined;
  situation: string | null;
  front?: "Serviços" | "VCG" | null;
  consulta: ConsultaClienteRecord | undefined;
  connection?: string;
}): BacklogReason {
  const { saleMonth, trail, situation, consulta } = input;
  // Pedido do usuário, 23/10/2026 (109900030: "Esse teve implantação em 2023"; 109900025: "teve
  // Instalação de HD e ainda está como pendente de implantação"): sem O.S. finalizada nos arquivos
  // lidos, a data de instalação do Consulta Cliente prova que a ligação foi instalada, e instalada
  // é implantada. A ligação provisória não entra (ela segue sem implantação).
  // Correção do usuário, 31/12/2026: a data sozinha não basta; o Consulta Cliente tem de trazer
  // também o número do hidrômetro (hasMeter). Sem ele, a data não prova instalação nenhuma.
  const installedAt = consulta?.hasMeter ? consulta.installedAt : null;
  const finalizedAt = trail?.finalizedAt ?? null;
  // Ligação PROVISÓRIA ou POTENCIAL ainda não existe de verdade: mesmo com data e hidrômetro, só a O.S. finalizada prova a
  // implantação (usuário, 31/12/2026: venda com ligação Potencial é "Implantação Pendente").
  const installedByConsulta =
    !finalizedAt &&
    Boolean(installedAt) &&
    !["PROVISORIA", "POTENCIAL"].includes(consulta?.connectionStatus ?? "");
  const implantedAt = finalizedAt ?? (installedByConsulta ? installedAt : null);
  const implantedProof = finalizedAt
    ? trail?.finalizedByHd
      ? "Instalação de HD executada"
      : "O.S. de Ligação de Água finalizada"
    : installedByConsulta
      ? "Instalado em + N° do Medidor (Consulta Cliente)"
      : "";
  const reason = (key: BacklogReasonKey, detail: string): BacklogReason => {
    const info = BACKLOG_REASON_INFO.get(key);
    return {
      key,
      label: info?.label ?? key,
      stage: info?.stage ?? "pendingImplantation",
      detail,
      ...(implantedAt ? { implantedAt, implantedProof } : {}),
    };
  };
  if (implantedAt) {
    const done = installedByConsulta
      ? `Ligação instalada em ${dateLabel(implantedAt)} (Consulta Cliente, com hidrômetro; vale como implantação)`
      : trail?.finalizedByHd
        ? `Instalação de HD executada em ${dateLabel(implantedAt)} (vale como implantação)`
        : `Implantação finalizada em ${dateLabel(implantedAt)}`;
    const noRegistration =
      situation === "Clientes sem cadastro" ||
      (situation === null &&
        Boolean(consulta) &&
        !isValidImplantationCustomerName(consulta?.customerName));
    if (noRegistration)
      return reason(
        "implantedNoRegistration",
        `${done}; o cliente ainda está sem cadastro (nome genérico): pendente de tratativa antes de faturar.`,
      );
    // Inativa, desativada ou provisória no Consulta Cliente: a ligação ainda não
    // está pronta para cobrar.
    if (consulta && UNTREATED_CONNECTION_STATUSES.has(consulta.connectionStatus))
      return consulta.connectionStatus === "PROVISORIA"
        ? reason(
            "implantedProvisional",
            `${done}; a ligação está provisória no Consulta Cliente: pendente de tratativa antes de faturar.`,
          )
        : reason(
            "implantedInactive",
            `${done}; a ligação está ${consulta.connectionStatus.toLowerCase()} no Consulta Cliente: pendente de tratativa antes de faturar.`,
          );
    // Na VCG o serviço adicional impede o faturamento da implantação e ela conta
    // em Clientes sem cadastro (countImplantationSituations); em Serviços ele
    // continua Backlog pronto para faturar.
    if (situation === "Com serviço adicional" && input.front === "VCG")
      return reason(
        "implantedAdditionalService",
        `${done}; a O.S. tem serviço adicional (Serviço adicionais resposta), que na VCG impede o faturamento e conta em Clientes sem cadastro: pendente de tratativa.`,
      );
    return reason(
      "implantedAwaiting",
      `${done}; tudo certo para faturar, ainda sem cobrança no Serviço Avulso.`,
    );
  }
  const attempt = trail?.attempt ?? null;
  const attemptText = attempt
    ? `${
        attempt.status === "PARALISADA"
          ? "paralisada"
          : attempt.status === "ENCERRADA COM OCORRENCIA"
            ? "encerrada com ocorrência"
            : attempt.status === "CANCELADA"
              ? "cancelada"
              : attempt.status.toLowerCase()
      } em ${dateLabel(attempt.date)}`
    : "";
  // A data sem hidrômetro não vale como instalação: o motivo só avisa que ela existe.
  const dateWithoutMeter =
    consulta?.installedAt && !consulta.hasMeter
      ? ` O Consulta Cliente traz "Instalado em" ${dateLabel(consulta.installedAt)}, mas sem número de hidrômetro: não vale como implantação.`
      : "";
  if (installedAt) {
    const saleStart = new Date(`${saleMonth}-01T00:00:00`);
    if (saleMonth && installedAt.getTime() < saleStart.getTime())
      return reason(
        "installedBefore",
        `Ligação instalada em ${dateLabel(installedAt)} (Consulta Cliente), antes do mês da venda: a implantação não é deste período, e o Serviço Avulso lido não mostra cobrança de ligação de água para ela.`,
      );
    return reason(
      "installedNoOrder",
      `Ligação instalada em ${dateLabel(installedAt)} (Consulta Cliente), mas nenhuma O.S. de implantação finalizada nos arquivos lidos${
        attemptText ? `; a última O.S. de implantação está ${attemptText}` : ""
      }. Pendente de implantação.`,
    );
  }
  if (attempt) {
    const key: BacklogReasonKey =
      attempt.status === "PARALISADA"
        ? "attemptPaused"
        : attempt.status === "ENCERRADA COM OCORRENCIA"
          ? "attemptOccurrence"
          : attempt.status === "CANCELADA"
            ? "attemptCancelled"
            : "attemptOther";
    return reason(key, `Implantação ${attemptText}; ainda não foi finalizada.${dateWithoutMeter}`);
  }
  return reason(
    "noImplantation",
    (consulta?.connectionStatus === "PROVISORIA"
      ? "Sem O.S. de implantação nos arquivos lidos; a ligação está provisória no Consulta Cliente."
      : input.connection && isProvisionalConnectionNumber(input.connection)
        ? "Matrícula provisória (não tem 9 dígitos começando em 1): a implantação sai com a matrícula definitiva, que ainda não aparece nos arquivos lidos."
        : "Sem O.S. de Ligação de Água nos arquivos lidos para esta matrícula.") + dateWithoutMeter,
  );
}
// Quantas matrículas do Backlog caem em cada motivo, na ordem do card; só entram
// os motivos que têm alguma.
function backlogReasonCounts(reasons: Iterable<BacklogReason>) {
  const counts = new Map<BacklogReasonKey, number>();
  for (const reason of reasons)
    counts.set(reason.key, (counts.get(reason.key) ?? 0) + 1);
  return BACKLOG_REASONS.filter((item) => counts.has(item.key)).map((item) => ({
    key: item.key,
    label: item.label,
    count: counts.get(item.key) ?? 0,
  }));
}
// Quantas matrículas do Backlog estão em cada etapa. As três somam o Backlog:
// cada matrícula tem um motivo só, e cada motivo pertence a uma etapa só.
function backlogStageCounts(reasons: Iterable<{ stage: BacklogStage }>) {
  const counts: Record<BacklogStage, number> = {
    pendingImplantation: 0,
    pendingTreatment: 0,
    awaitingBilling: 0,
  };
  for (const reason of reasons) counts[reason.stage] += 1;
  return counts;
}
// As matrículas com desdobro: qualquer O.S. delas, de qualquer tipo e de qualquer
// mês lido, que traga a marca de desdobro (DESDOBRO_FLAG).
function connectionsWithDesdobro(rows: Row[]) {
  const connections = new Set<string>();
  rows.forEach((row) => {
    if (!hasDesdobro(row)) return;
    const connection = activityFaturableConnection(row);
    if (connection) connections.add(connection);
  });
  return connections;
}
// Carimba, em cópias das linhas, a matrícula que tem desdobro. Só as linhas
// dessas matrículas são copiadas; as demais seguem as mesmas do cache.
function markDesdobroMatriculas(rows: Row[], connections: Set<string>) {
  if (!connections.size) return rows;
  return rows.map((row) =>
    connections.has(activityFaturableConnection(row))
      ? { ...row, [DESDOBRO_MATRICULA_FLAG]: true }
      : row,
  );
}
// Quando a implantação conta como Backlog nas Implantações: a "Backlog" e, só em
// Serviços, a "Com serviço adicional" (na VCG ela é Cliente sem cadastro). É a
// mesma regra de `countImplantationSituations`, escrita para um registro só.
function implantationCountsAsBacklog(record: {
  status: ImplantationBillingStatus;
  front: "Serviços" | "VCG";
}) {
  return (
    record.status === "Backlog" ||
    (record.status === "Com serviço adicional" && record.front !== "VCG")
  );
}
// A matrícula pode ter um registro de implantação por frente. Vale o que conta
// como Backlog, se houver; senão, o primeiro.
function pickImplantationSituation<
  T extends { status: ImplantationBillingStatus; front: "Serviços" | "VCG" },
>(records: T[]): T | null {
  return records.find(implantationCountsAsBacklog) ?? records[0] ?? null;
}
function groupFaturableFormRows(rows: Row[]) {
  const grouped = new Map<string, Row[]>();
  rows.forEach((row) => {
    const key = formFaturableKey(row);
    if (key) grouped.set(key, [...(grouped.get(key) ?? []), row]);
  });
  return grouped;
}
// Duas matrículas que o Forms trouxe com o tipo errado. Ficam só os códigos delas (attendanceUserCode), que precisam ser os
// das matrículas de verdade para a regra valer (30/12/2026).
const FORM_ADDRESS_FIX_CODES = ["mnh2inx6ek", "1fdwh6zxah4"];
const NOT_FATURABLE_FORM_TYPE = "Não faturável";
const UNPROVEN_REGISTRATION_FORM_TYPE = "Sem O.S. de venda ou cadastro";
const UNPROVEN_REGISTRATION_FLAG = "__TRATATIVA_SEM_PROVA";
// A O.S. que trouxe o cadastro completo: vistoria ou verificação cadastral FINALIZADA (302002, 202002, 202012).
function isCadastralService(row: Row) {
  const service = norm(
    val(row, "Código/Descrição", "Codigo Descricao", "Serviço"),
  );
  return (
    activityStatus(row) === "FINALIZADA" &&
    (/^[123]020(02|12)\b/.test(service) ||
      /\b(VISTORIA|VERIFICACAO)\b.*\b(CADASTRAL|RECADASTRO|RECADASTRAMENTO)\b/.test(service))
  );
}
// Regra do usuário, 31/12/2026: "não houve nenhuma ordem de serviço que trouxesse venda ou cadastro completo via vistoria
// cadastral ou verificação cadastral. Se não teve nenhum desses serviços e o nome não está válido, não pode estar como
// backlog de faturáveis." A resposta do Forms sozinha não basta, e a implantação não substitui a O.S. Vale só para quem
// cairia no Backlog (`settledConnections` = já cobradas e Sociais, que ficam). A matrícula que o Consulta Cliente não tem
// (a provisória 926… ou fora da base carregada) continua contando: a falta do registro não prova que o nome é inválido.
// Marca, em cópias, as respostas sem prova; `formType` lê a marca, então a regra vale em todas as contas.
function markUnprovenRegistrations(
  forms: Row[],
  activities: Row[],
  consultaByConnection: Map<string, ConsultaClienteRecord>,
  settledConnections: Set<string>,
) {
  const candidates = new Set(
    forms
      .filter((row) => formType(row) === "Faturável")
      .map(formMatricula)
      .filter((connection) => {
        const consulta = consultaByConnection.get(connection);
        return (
          Boolean(consulta) &&
          !settledConnections.has(connection) &&
          !NON_BILLING_SUB_CATEGORIES.has(consulta?.subCategory ?? "") &&
          !isValidImplantationCustomerName(consulta?.customerName)
        );
      }),
  );
  if (!candidates.size) return forms;
  activities.forEach((row) => {
    const connection = activityFaturableConnection(row);
    if (
      candidates.has(connection) &&
      (isVcgSale(row) || isCommercialSale(row) || isCadastralService(row))
    )
      candidates.delete(connection);
  });
  if (!candidates.size) return forms;
  return forms.map((row) =>
    candidates.has(formMatricula(row)) && formType(row) === "Faturável"
      ? { ...row, [UNPROVEN_REGISTRATION_FLAG]: true }
      : row,
  );
}
function formType(row: Row) {
  const raw = text(
    row,
    "Atualização realizada",
    "Tipo de Mudança",
    "Resultado",
    "Melhoria realizada",
    "Serviço realizado",
  )
    .replace(/\s+/g, " ")
    .replace(/[;|]+$/g, "")
    .trim();
  const value = norm(raw);
  const id = text(row, "ID", "Número", "Numero");
  const matricula = formMatricula(row);
  if (["14", "18"].includes(id) || FORM_ADDRESS_FIX_CODES.includes(attendanceUserCode(matricula)))
    return "Ajuste de Endereço";
  if (!value) return "";
  // A resposta que NEGA a venda ("Não faturável", "Venda não factível") não é faturável (31/12/2026).
  if (/\bNAO (E )?(FATURAVEL|FACT)|\bINFACT/.test(value)) return NOT_FATURABLE_FORM_TYPE;
  if (row[UNPROVEN_REGISTRATION_FLAG]) return UNPROVEN_REGISTRATION_FORM_TYPE;
  if (
    value.includes("FATURAVEL") ||
    (value.includes("LOTE") && value.includes("NOVO CLIENTE")) ||
    (value.includes("VENDA") && value.includes("FACT"))
  )
    return "Faturável";
  if (
    value.includes("BAIRRO") ||
    value.includes("ENDERECO") ||
    value.includes("PORTA")
  )
    return "Ajuste de Endereço";
  if (
    value.includes("CONTATO") ||
    value.includes("TELEFONE") ||
    value.includes("E MAIL") ||
    value.includes("EMAIL")
  )
    return "Ajuste de Contato";
  if (value.includes("TITULAR")) return "Troca de Titularidade";
  if (value.includes("CATEGORIA"))
    return value.includes("AJUSTE")
      ? "Ajuste de Categoria"
      : "Alteração de Categoria";
  if (value.includes("NEGOCI")) return "Negociação";
  if (value.includes("ECONOMIA")) return "Alteração de Economia";

  const lowercaseWords = new Set(["DA", "DAS", "DE", "DO", "DOS", "E"]);
  return raw
    .toLocaleLowerCase("pt-BR")
    .split(/\s+/)
    .map((word, index) => {
      if (index > 0 && lowercaseWords.has(norm(word))) return word;
      return word.charAt(0).toLocaleUpperCase("pt-BR") + word.slice(1);
    })
    .join(" ");
}
// As respostas do Forms que o painel reconhece têm nome próprio; o resto é texto livre digitado
// ("Hd Implantado Não Seria O Que Está Na Os"), uma barra de 1 cada. Na tela elas se juntam em "Outros"
// (o Excel segue com cada uma).
const KNOWN_FORM_TYPES = new Set([
  "Faturável",
  NOT_FATURABLE_FORM_TYPE,
  UNPROVEN_REGISTRATION_FORM_TYPE,
  "Ajuste de Endereço",
  "Ajuste de Contato",
  "Troca de Titularidade",
  "Ajuste de Categoria",
  "Alteração de Categoria",
  "Negociação",
  "Alteração de Economia",
]);
function groupFreeTextFormServices<
  T extends { name: string; value: number; uniqueMatriculas: number | null },
>(items: T[]): T[] {
  // Só o texto livre RARO (até 2 respostas) vira "Outros": o que se repete mais ganha o próprio nome na lista,
  // porque pode ser uma categoria nova que o painel ainda não reconhece.
  const rare = items.filter(
    (item) => !KNOWN_FORM_TYPES.has(item.name) && item.value <= 2,
  );
  if (!rare.length) return items;
  const total = rare.reduce((sum, item) => sum + item.value, 0);
  return [
    ...items.filter((item) => !rare.includes(item)),
    {
      ...rare[0],
      name: `Outros (${rare.length} ${rare.length === 1 ? "resposta diferente" : "respostas diferentes"})`,
      value: total,
      uniqueMatriculas: null,
    },
  ].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
}
function formTeam(row: Row) {
  return norm(val(row, "Equipe", "Recurso"));
}
function formId(row: Row) {
  const explicitId = text(row, "ID", "Número", "Numero");
  if (explicitId) return `ID|${explicitId}`;
  return [
    "SEM ID",
    formDate(row)?.getTime() ?? "SEM DATA",
    formMatricula(row) || "SEM MATRICULA",
    formTeam(row) || "SEM EQUIPE",
    formType(row) || "SEM RESULTADO",
  ].join("|");
}
function formMatricula(row: Row) {
  return connectionKey(
    val(row, "Matrícula", "Matricula", "NUM_LIGACAO", "Nº Ligação"),
  );
}
function deduplicateForms(rows: Row[]) {
  const unique = new Map<string, Row>();
  rows.forEach((row) => {
    const key = formId(row);
    if (!key) return;
    const current = unique.get(key);
    if (
      !current ||
      numeric(row.__FILE_MODIFIED) >= numeric(current.__FILE_MODIFIED)
    )
      unique.set(key, row);
  });
  return [...unique.values()];
}
function activityFaturableConnection(row: Row) {
  return connectionKey(
    val(row, "Matrícula", "Matricula", "NUM_LIGACAO", "Nº Ligação"),
  );
}
function activityFaturableKey(row: Row) {
  const connection = connectionKey(
    val(row, "Matrícula", "Matricula", "NUM_LIGACAO", "Nº Ligação"),
  );
  const period = monthKey(activityDate(row)) || "SEM MES";
  return connection
    ? `${period}|MAT|${connection}`
    : `${period}|OS|${activityId(row)}`;
}
function formFaturableKey(row: Row) {
  const connection = formMatricula(row);
  const period = monthKey(formDate(row)) || "SEM MES";
  return connection
    ? `${period}|MAT|${connection}`
    : `${period}|FORMS|${formId(row)}`;
}
// As vendas VCG (O.S. 313001 do Field e resposta Faturável do Forms) cuja matrícula ainda é provisória, uma
// entrada por matrícula, para a caixa de troca da aba Cadastro - VCG (pedido do usuário, 21/10/2026). Lê as
// linhas como vieram dos arquivos, ANTES da troca: a 926 que já foi trocada continua na lista para dar para
// desfazer. `realSources` diz em que fonte já existe uma venda com cada matrícula real, para avisar que a troca
// vai juntar as duas num só.
type ProvisionalSaleSource = "Forms" | "Field";
type ProvisionalSaleEntry = {
  matricula: string;
  sources: ProvisionalSaleSource[];
  date: Date | null;
  team: string;
  city: string;
};
function collectProvisionalVcgSales(activities: Row[], forms: Row[]) {
  const pending = new Map<string, ProvisionalSaleEntry>();
  const realSources: Record<string, ProvisionalSaleSource[]> = {};
  const add = (
    connection: string,
    source: ProvisionalSaleSource,
    date: Date | null,
    team: string,
    city: string,
  ) => {
    if (!connection) return;
    if (!isProvisionalConnectionNumber(connection)) {
      const list = (realSources[connection] ??= []);
      if (!list.includes(source)) list.push(source);
      return;
    }
    const entry = pending.get(connection) ?? {
      matricula: connection,
      sources: [],
      date: null,
      team: "",
      city: "",
    };
    if (!entry.sources.includes(source)) entry.sources.push(source);
    if (date && (!entry.date || date.getTime() > entry.date.getTime()))
      entry.date = date;
    entry.team ||= team;
    entry.city ||= city;
    pending.set(connection, entry);
  };
  deduplicateActivities(
    activities.filter((row) => isInteriorCity(activityCity(row))),
  )
    .filter(isVcgSale)
    .forEach((row) =>
      add(
        activityFaturableConnection(row),
        "Field",
        activityDate(row),
        activityTeam(row),
        interiorCityLabel(activityCity(row)),
      ),
    );
  deduplicateForms(forms)
    .filter((row) => formType(row) === "Faturável")
    .forEach((row) =>
      add(formMatricula(row), "Forms", formDate(row), formTeam(row), ""),
    );
  return {
    pending: [...pending.values()].sort(
      (a, b) =>
        (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0) ||
        a.matricula.localeCompare(b.matricula),
    ),
    realSources,
  };
}
// Os nomes (já normalizados) das colunas que o painel lê como matrícula nas linhas do Forms e do Field.
const MATRICULA_COLUMN_KEYS = [
  "Matrícula",
  "Matricula",
  "NUM_LIGACAO",
  "Nº Ligação",
].map((alias) => norm(alias));
function termRecords(rows: Row[]): TermRecord[] {
  const grouped = new Map<string, Row[]>();
  rows.forEach((row) => {
    const os = termOsKey(
      val(row, "Nº O.S", "NUMERO_OS", "Número OS", "Numero OS"),
    );
    if (os) grouped.set(os, [...(grouped.get(os) ?? []), row]);
  });
  return [...grouped.entries()].map(([os, items]) => {
    const currentStatus = latestTermStatusRow(items) ?? items[0];
    const top = termStatusPriority(currentStatus);
    const status: TermRecord["status"] =
      top === 3
        ? "Negociação"
        : top === 2
          ? "Cancelada"
          : top === 1
            ? "Aguardando comparecimento"
            : "Outro";
    const notifications = items
      .map((row) =>
        parseDate(
          val(
            row,
            "DAT_NOTIFICACAO",
            "Data Notificação",
            "DATA_NOTIFICACAO",
            "Data da Notificação",
          ),
        ),
      )
      .filter(Boolean) as Date[];
    const negotiations = items
      .map((row) =>
        parseDate(
          val(
            row,
            "DAT_NEGOCIACAO",
            "Data Negociação",
            "DATA_NEGOCIACAO",
            "Data da Negociação",
          ),
        ),
      )
      .filter(Boolean) as Date[];
    const notification = notifications.length
      ? new Date(Math.min(...notifications.map(Number)))
      : null;
    const negotiation = negotiations.length
      ? new Date(Math.max(...negotiations.map(Number)))
      : null;
    const end =
      status === "Negociação" && negotiation ? negotiation : new Date();
    const days = notification
      ? Math.max(
          0,
          Math.floor((end.getTime() - notification.getTime()) / 86400000),
        )
      : null;
    const range =
      status === "Negociação"
        ? days !== null && days <= 10
          ? "Negociado no prazo"
          : "Negociado fora do prazo"
        : status === "Aguardando comparecimento"
          ? days !== null && days <= 10
            ? "Aguardando no prazo"
            : "Aguardando vencido"
          : status;
    return {
      os,
      matricula: text(
        currentStatus,
        "MATRICULA",
        "Matrícula",
        "NUM_LIGACAO",
      ),
      notification,
      city: interiorCityFromRow(
        items.find((row) =>
          val(row, "CIDADE", "d_ Cadastro.CIDADE", "Localidade", "Zona"),
        ) ?? currentStatus,
        "CIDADE",
        "d_ Cadastro.CIDADE",
        "Localidade",
        "Zona",
      ),
      status,
      days,
      range,
      value: Math.max(
        ...items.map((row) =>
          numeric(val(row, "VAL_TOTAL", "Valor", "VALOR_TOTAL")),
        ),
        0,
      ),
    };
  });
}

function attendanceKey(row: Row) {
  const connection = connectionKey(
    val(row, "Nº LIGAÇÃO", "Numero Ligacao", "NUM_LIGACAO"),
  );
  const service = norm(val(row, "DESCRIÇÃO DO SERVIÇO"));
  const date = parseDate(
    val(
      row,
      "DATA DE ENCERRAMENTO",
      "Data Encerramento",
      "Data Encerramento Data",
      "DT_ENCERRAMENTO",
    ),
  );
  return `${connection}|${service}|${date?.toISOString().slice(0, 10) ?? ""}`;
}

function uniqueRows(rows: Row[], keyFn: (row: Row) => string) {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = keyFn(row);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// O Excel do painel: quantas células cabem numa aba. Com "Todos os meses" a aba Atividades da Leste tinha ~550 mil linhas
// × ~30 colunas e a biblioteca do Excel quebrava ("Too many properties to enumerate"); com 6 milhões de células ela ainda monta a
// aba (medido); 2 milhões dá folga. Acima disso a aba é dividida em partes com as mesmas colunas: a 1ª guarda o nome, as outras
// ganham "_2", "_3"… (o nome da aba no Excel tem no máximo 31 caracteres), todas com as mesmas colunas na mesma ordem.
const EXCEL_SHEET_MAX_CELLS = 2_000_000;
function excelSheetParts<T extends Record<string, unknown>>(name: string, rows: T[], maxCells = EXCEL_SHEET_MAX_CELLS) {
  const columns = new Set<string>();
  for (const row of rows) for (const key of Object.keys(row)) columns.add(key);
  const rowsPerPart = Math.max(1, Math.floor(maxCells / Math.max(1, columns.size)));
  if (rows.length <= rowsPerPart) return [{ name, rows, header: undefined as string[] | undefined }];
  // Todas as partes com as mesmas colunas, na mesma ordem (senão cada parte só teria as colunas das suas linhas).
  const header = [...columns];
  const parts: Array<{ name: string; rows: T[]; header: string[] | undefined }> = [];
  for (let start = 0; start < rows.length; start += rowsPerPart) {
    const index = parts.length + 1;
    const suffix = index === 1 ? "" : `_${index}`;
    parts.push({ name: `${name.slice(0, 31 - suffix.length)}${suffix}`, rows: rows.slice(start, start + rowsPerPart), header });
  }
  return parts;
}
function exportableRow(row: Row): Record<string, unknown> {
  const { __FILE, __SHEET, __PATH, __FILE_MODIFIED, __SERVICO_AVULSO, ...data } = row;
  void __FILE_MODIFIED;
  void __SERVICO_AVULSO;
  return {
    "Arquivo de origem": __FILE ?? "",
    "Aba de origem": __SHEET ?? "",
    "Caminho de origem": __PATH ?? "",
    ...data,
  };
}

function exportableTermCase(record: TermCase): Record<string, unknown> {
  return {
    "Nº O.S.": record.os,
    Matrícula: record.matricula,
    Frente: record.front,
    Cidade: record.city,
    Zona: interiorCityZone(record.city),
    Equipe: record.team,
    "Tipo de atividade": record.activityType,
    "Status da atividade": record.activityStatus,
    "Serviço adicional identificado": record.serviceResponse,
    "Data de aplicação": record.application,
    "Data de notificação": record.notification,
    "Data de negociação": record.negotiation,
    "Nome do solicitante": record.requester,
    Categoria: record.category,
    "Situação da ligação": record.connectionStatus,
    "Situação do termo": record.status,
    Faturado: record.billed ? "Sim" : "Não",
    Dias: record.days,
    Faixa: record.range,
    Valor: record.value,
    Isento: record.nonBillable ? "Sim" : "Não",
    "Motivo da isenção": record.nonBillableReason,
    Origem: record.fromReference
      ? "Termos de Janeiro a Agosto"
      : "Arquivos da pasta — set/26 em diante",
    "Arquivo da aplicação": record.sourceFiles,
    "Arquivo de status": record.statusSourceFiles,
    "Arquivo de faturamento": record.billingSourceFiles,
  };
}

const FOLDER_DB = "painel-executivo-interior";
const FOLDER_STORE = "folder-handles";
const FILE_CACHE_STORE = "parsed-files";
const CACHE_META_STORE = "cache-meta";
// A bulk import can bring in many months of files in one go. Writing every
// changed file through one shared IndexedDB transaction makes the browser
// hold a structured-clone of each of them until the whole batch finishes —
// that pile-up is what ran the tab out of memory once enough months of
// data had built up. Flushing a few files at a time keeps that peak
// bounded and, just as important, means files already flushed survive a
// crash later in the same import instead of the whole batch being lost.
const CACHE_WRITE_BATCH_SIZE = 5;
// Atualização automática (pedido do usuário, 14/10/2026, "Pode fazer a opção A"): o painel confere a
// pasta do OneDrive a cada minuto (e ao voltar para a aba) e recarrega sozinho quando um arquivo
// entra, muda ou sai. Se a pasta mudou, espera alguns segundos e confere de novo antes de ler, para
// não pegar uma planilha que o OneDrive ainda está gravando. Veja lib/folder-watch.ts.
const FOLDER_POLL_MS = 60_000;
const FOLDER_SETTLE_MS = 5_000;
const FOLDER_MIN_GAP_MS = 15_000;
type AutoSyncTrigger = "poll" | "shared";
type AutoSyncOutcome =
  | "synced"
  | "unchanged"
  | "unavailable"
  | "deferred"
  | "failed";
// A pasta é a conectada na Central de links (lib/pasta-do-painel.js), uma só para as duas regiões; a que este painel
// guardava antes, no banco da Lagos, só vale quando a Central não tem nenhuma. A cópia dos dados lidos fica no
// banco da região na tela: o da Lagos é o de sempre e o da Leste tem o sufixo "-leste".
function regionCacheDb(region: RegionId) {
  return region === "leste" ? `${FOLDER_DB}-leste` : FOLDER_DB;
}
function openFolderDb(name = FOLDER_DB) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(FOLDER_STORE))
        request.result.createObjectStore(FOLDER_STORE);
      if (!request.result.objectStoreNames.contains(FILE_CACHE_STORE))
        request.result.createObjectStore(FILE_CACHE_STORE);
      if (!request.result.objectStoreNames.contains(CACHE_META_STORE))
        request.result.createObjectStore(CACHE_META_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function getSavedDirectoryHandle() {
  const db = await openFolderDb();
  const handle = await new Promise<LocalDirectoryHandle | null>(
    (resolve, reject) => {
      const request = db
        .transaction(FOLDER_STORE, "readonly")
        .objectStore(FOLDER_STORE)
        .get("dashboard-root");
      request.onsuccess = () =>
        resolve((request.result as LocalDirectoryHandle | undefined) ?? null);
      request.onerror = () => reject(request.error);
    },
  );
  db.close();
  return handle;
}
// A pasta-raiz: a da Central de links ou, sem ela, a guardada antes por este painel (reserva).
async function getRootDirectoryHandle() {
  const central = (await PastaDoPainel.raizDaCentral()) as LocalDirectoryHandle | null;
  if (central) return central;
  return getSavedDirectoryHandle().catch(() => null);
}
// A subpasta deste painel dentro da pasta-raiz, achada só pelo nome. Fica guardada durante a sessão, para a conferência
// de minuto em minuto não procurar de novo. Exige a permissão de leitura já dada.
let panelFolder: { root: LocalDirectoryHandle; handle: LocalDirectoryHandle; notice: string } | null = null;
async function findPanelFolder(root: LocalDirectoryHandle, again = false) {
  if (!again && panelFolder && (await panelFolder.root.isSameEntry?.(root).catch(() => false))) return panelFolder;
  const found = await PastaDoPainel.acha(root, "executivo");
  panelFolder = {
    root,
    handle: found?.pasta ?? root,
    notice: !found ? PastaDoPainel.TEXTOS.naoAchou(root.name) : found.caminho ? PastaDoPainel.TEXTOS.achou(found.caminho) : "",
  };
  return panelFolder;
}
async function getCachedDashboard(region: RegionId) {
  const db = await openFolderDb(regionCacheDb(region));
  const result = await new Promise<{
    files: CachedFileData[];
    meta: CacheMeta | null;
    staleDropped: boolean;
  }>((resolve, reject) => {
    const transaction = db.transaction(
      [FILE_CACHE_STORE, CACHE_META_STORE],
      "readonly",
    );
    const files: CachedFileData[] = [];
    let staleDropped = false;
    // A cursor hands off one cached file at a time instead of asking
    // IndexedDB to deserialize every one of them into a single array
    // before returning any of it, the way getAll() does. Now that a crash
    // mid-import no longer wipes out files already saved (see
    // syncDashboardCache's batching above), the cache can hold more
    // months of history than any one run ever had live in memory at
    // once — so this single bulk read, on every page load, became its
    // own source of memory pressure just to open the dashboard.
    const filesCursorRequest = transaction
      .objectStore(FILE_CACHE_STORE)
      .openCursor();
    filesCursorRequest.onsuccess = () => {
      const cursor = filesCursorRequest.result;
      if (!cursor) return;
      const cached = cursor.value as CachedFileData;
      // A file cached by an older parser can never be reused: loadFiles()
      // re-reads it from disk anyway because its parserVersion no longer
      // matches. Keeping it here would mean holding an entire outdated
      // copy of the history in memory — and rendering it — while every
      // file is being re-read to replace it, which is exactly the peak
      // that a PARSER_VERSION bump used to create. Dropping it right at
      // the cursor means the old copy is never materialized at all.
      if (cached?.parserVersion === PARSER_VERSION) files.push(cached);
      else staleDropped = true;
      cursor.continue();
    };
    const metaRequest = transaction
      .objectStore(CACHE_META_STORE)
      .get("latest");
    transaction.oncomplete = () =>
      resolve({
        files,
        meta: (metaRequest.result as CacheMeta | undefined) ?? null,
        staleDropped,
      });
    transaction.onerror = () => reject(transaction.error);
  });
  db.close();
  return result;
}
// O arquivo que a outra região já leu (as pastas Faturamento, Atendimento e Termos valem para as duas): a leitura não depende
// da região, então a cópia dela serve e o arquivo não é lido de novo.
async function getFilesReadByOtherRegion(region: RegionId, inputs: SelectedFile[]) {
  const found = new Map<string, CachedFileData>();
  if (!inputs.length) return found;
  const db = await openFolderDb(regionCacheDb(region === "leste" ? "lagos" : "leste"));
  try {
    const store = db.transaction(FILE_CACHE_STORE, "readonly").objectStore(FILE_CACHE_STORE);
    await Promise.all(
      inputs.map(
        ({ path, file }) =>
          new Promise<void>((resolve) => {
            const request = store.get(path);
            request.onerror = () => resolve();
            request.onsuccess = () => {
              const cached = request.result as CachedFileData | undefined;
              if (
                cached?.parserVersion === PARSER_VERSION &&
                cached.size === file.size &&
                cached.lastModified === file.lastModified
              )
                found.set(path, cached);
              resolve();
            };
          }),
      ),
    );
  } finally {
    db.close();
  }
  return found;
}
async function syncDashboardCache({
  write,
  remove,
  meta,
  region,
  clear = false,
}: {
  write: CachedFileData[];
  remove: string[];
  meta: CacheMeta;
  region: RegionId;
  clear?: boolean;
}) {
  const db = await openFolderDb(regionCacheDb(region));
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(
      [FILE_CACHE_STORE, CACHE_META_STORE],
      "readwrite",
    );
    const fileStore = transaction.objectStore(FILE_CACHE_STORE);
    if (clear) fileStore.clear();
    remove.forEach((path) => fileStore.delete(path));
    write.forEach((cached) => fileStore.put(cached, cached.path));
    transaction.objectStore(CACHE_META_STORE).put(meta, "latest");
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
  db.close();
}
async function collectAllDirectoryFiles(
  directory: LocalDirectoryHandle,
  parentPath = "",
): Promise<SelectedFile[]> {
  // Os arquivos e as subpastas são abertos ao mesmo tempo, na ordem da listagem; o que não é planilha nem é aberto.
  const found: Promise<SelectedFile[]>[] = [];
  for await (const entry of directory.values()) {
    const path = parentPath ? `${parentPath}/${entry.name}` : entry.name;
    if (entry.kind !== "file") found.push(collectAllDirectoryFiles(entry, path));
    else if (isDataFileName(entry.name)) found.push(entry.getFile().then((file) => [{ file, path }]));
  }
  return (await Promise.all(found)).flat();
}
// Os arquivos da pasta conectada que são da região na tela: o que está dentro de uma pasta "Leste" é só da Leste, e
// o resto é da Lagos (lib/regions.ts). A leitura, a assinatura da atualização automática e o cache só veem estes.
async function collectDirectoryFiles(
  directory: LocalDirectoryHandle,
  region: RegionId,
): Promise<SelectedFile[]> {
  return filesForRegion(
    await collectAllDirectoryFiles(directory),
    region,
    directory.name,
  );
}
// A biblioteca do Excel que a página já carregou (app/page.tsx), para os leitores em segundo plano.
function spreadsheetLibraryUrl() {
  const script = document.querySelector<HTMLScriptElement>('script[src*="xlsx.full.min.js"]');
  return script?.src ?? new URL("vendor/xlsx.full.min.js", document.baseURI).href;
}
// A assinatura dos arquivos guardados na cópia: a mesma conta de folderSignature (caminho, tamanho e data), então
// pasta sem mudança dá a mesma assinatura que a cópia e não é lida de novo.
function cachedFolderSignature(files: CachedFileData[]) {
  return folderSignature(
    files.map(({ path, name, size, lastModified }) => ({
      path,
      file: { name, size, lastModified },
    })),
  );
}

const brNumber = (value: number) => Math.round(value).toLocaleString("pt-BR");
const brDecimal = (value: number) =>
  value.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
const brCurrency = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const brPercent = (value: number) =>
  `${(value * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
const brGoalPercent = (value: number) =>
  `${(value * 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;

// O que é venda e o que é tratativa cadastral dentro das faturáveis (as duas
// somam o número grande do card) e em qual caixinha cada uma caiu: nenhum número
// fica solto. Faturadas + Social + Troca de titularidade + Backlog = o total do tipo.
function FaturableKindLine({
  label,
  counts,
  kind,
}: {
  label: string;
  counts: FaturableBoxCounts;
  kind: "sale" | "cadastral";
}) {
  return (
    <div data-faturable-kind={kind}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-slate-600">{label}</span>
        <span className="shrink-0 font-bold text-[#102840] tabular-nums">
          {brNumber(counts.total)}
        </span>
      </div>
      <p
        className="text-[11px] leading-snug text-slate-500"
        data-faturable-boxes={kind}
      >
        Faturadas {brNumber(counts.billed)} · Social {brNumber(counts.social)} ·
        {counts.ownerChange
          ? ` Troca de titularidade ${brNumber(counts.ownerChange)} ·`
          : ""}{" "}
        Backlog {brNumber(counts.backlog)}
      </p>
    </div>
  );
}
function FaturableKinds({ kinds }: { kinds: FaturableKindBoxes }) {
  return (
    <div
      className="mt-1 space-y-1.5 border-t border-slate-100 pt-2"
      data-faturable-kinds
    >
      <FaturableKindLine label="Venda" counts={kinds.sale} kind="sale" />
      <FaturableKindLine
        label="Tratativa cadastral"
        counts={kinds.cadastral}
        kind="cadastral"
      />
    </div>
  );
}
// Onde estão as faturáveis Social: o Social do card conta as faturáveis estejam
// elas implantadas no período ou não, e o das Implantações só as implantações do
// período. A nota abre o Social do card nessas partes, que somam o número dele.
function SocialSplitNote({
  split,
  periodLabel,
}: {
  split: SocialSplit;
  periodLabel: string;
}) {
  if (!split.total) return null;
  return (
    <p className="text-[11px] leading-snug text-slate-500" data-social-split>
      Das {brNumber(split.total)} Social: {brNumber(split.implantedAndSocial)}{" "}
      implantadas em {periodLabel} e Social nas Implantações ·{" "}
      {brNumber(split.outside)} fora das implantações de {periodLabel}
      {split.implantedNotSocial
        ? ` · ${brNumber(split.implantedNotSocial)} implantadas, mas não Social nas Implantações`
        : ""}
      .
    </p>
  );
}
// Onde estão as Faturadas da Base: o card conta a cobrança em qualquer referência e
// a matrícula em qualquer mês de implantação, e as Implantações só as implantadas
// no período, cobradas até o mês. A nota abre as Faturadas em partes que somam o
// número delas (pedido do usuário, 08/10/2026: "os números devem conversar").
function BilledSplitNote({
  split,
  periodLabel,
}: {
  split: BilledSplit;
  periodLabel: string;
}) {
  if (!split.total) return null;
  const parts = [
    `${brNumber(split.inPeriodBilled)} implantadas em ${periodLabel} e faturadas nas Implantações`,
    split.inPeriodOther
      ? `${brNumber(split.inPeriodOther)} implantadas em ${periodLabel}, mas não faturadas lá`
      : "",
    split.before ? `${brNumber(split.before)} implantadas antes` : "",
    split.after ? `${brNumber(split.after)} implantadas depois` : "",
    split.none ? `${brNumber(split.none)} sem implantação finalizada` : "",
  ].filter(Boolean);
  return (
    <p className="text-[11px] leading-snug text-slate-500" data-billed-split>
      Das {brNumber(split.total)} Faturadas: {parts.join(" · ")}.
    </p>
  );
}
// As Faturadas de cada frente contra a cobrança do mês: o card conta a implantação já
// faturada em qualquer referência até o mês e a linha "faturado neste mês" só a cobrada na
// referência do mês. Quando uma implantação foi cobrada ANTES do mês, o card a conta e a
// linha não, e esta nota abre a diferença, SEMPRE (mesmo quando as duas coincidem):
// "VCG: das 6, 5 cobradas em out/26 · 1 cobrada antes de out/26". Pedido do usuário,
// 09/10/2026: "Não mexa na regra mas o número fica estranho e tem que está explicando
// sempre". Em "todos os meses" não há mês para comparar: a nota diz quantas têm cobrança
// no Serviço Avulso e quantas só no Faturamento Implantação.
type BilledByMonthChargeCounts = {
  inMonth: number;
  earlier: number;
  other: number;
  total: number;
};
function billedByMonthChargeText(
  label: string,
  counts: BilledByMonthChargeCounts,
  periodLabel: string,
  allMonths: boolean,
) {
  if (!counts.total) return `${label}: nenhuma Faturada`;
  const parts = allMonths
    ? [
        `${brNumber(counts.inMonth)} com cobrança no Serviço Avulso`,
        `${brNumber(counts.other)} só no Faturamento Implantação`,
      ]
    : [
        `${brNumber(counts.inMonth)} cobradas em ${periodLabel}`,
        `${brNumber(counts.earlier)} cobradas antes de ${periodLabel}`,
        ...(counts.other
          ? [`${brNumber(counts.other)} só no Faturamento Implantação`]
          : []),
      ];
  return `${label}: das ${brNumber(counts.total)}, ${parts.join(" · ")}`;
}
function BilledByMonthChargeNote({
  services,
  vcg,
  periodLabel,
  allMonths,
}: {
  services: BilledByMonthChargeCounts;
  vcg: BilledByMonthChargeCounts;
  periodLabel: string;
  allMonths: boolean;
}) {
  return (
    <div className="mt-1.5 space-y-0.5" data-billed-by-month-charge>
      {[
        { label: "Serviços", counts: services },
        { label: "VCG", counts: vcg },
      ].map((row) => (
        <p
          key={row.label}
          className="text-[11px] leading-snug text-slate-500"
          data-billed-by-month-charge-front={row.label}
        >
          {billedByMonthChargeText(row.label, row.counts, periodLabel, allMonths)}
        </p>
      ))}
    </div>
  );
}
// Cada situação das Implantações da VCG, dentro e fora da Base Faturável do mês: as
// duas partes somam o número do card (pedido do usuário, 08/10/2026).
function BaseBridgeNote({
  inBase,
  outside,
}: {
  inBase: number;
  outside: number;
}) {
  return (
    <p
      className="mt-1.5 text-[11px] leading-snug text-slate-500"
      data-base-bridge
    >
      VCG: {brNumber(inBase)} na Base Faturável · {brNumber(outside)} fora da Base
    </p>
  );
}
// A frase do card Social das Implantações da VCG (pedido do usuário, 09/10/2026: o card das
// Implantações tem 11 Social e o da Base Faturável tem 8, e ele quis uma frase curta que
// explicasse de onde vem a diferença). A Base conta as VENDAS do mês e as Implantações as
// LIGAÇÕES do mês: só as Social que são as duas coisas aparecem nos dois cards, e as outras
// são ligações cuja venda não é deste mês. Não afirma de que mês é a venda, porque a Base só
// diz se a matrícula está ou não entre as vendas do mês.
function socialBaseSentenceText(
  inBase: number,
  outside: number,
  periodLabel: string,
) {
  const total = inBase + outside;
  if (!total) return "";
  const sales = `vendas de ${periodLabel} (Base Faturável)`;
  if (!outside)
    return `VCG: todas as ${brNumber(total)} Social de ${periodLabel} também são ${sales}.`;
  if (!inBase)
    return `VCG: nenhuma das ${brNumber(total)} Social de ${periodLabel} é uma das ${sales}.`;
  return `VCG: das ${brNumber(total)} Social de ${periodLabel}, só ${brNumber(inBase)} também são ${sales}; as outras ${brNumber(outside)} não são.`;
}
function SocialBaseSentence({
  inBase,
  outside,
  periodLabel,
}: {
  inBase: number;
  outside: number;
  periodLabel: string;
}) {
  const sentence = socialBaseSentenceText(inBase, outside, periodLabel);
  if (!sentence) return null;
  return (
    <p
      className="mt-1.5 text-[11px] leading-snug text-slate-500"
      data-social-base-sentence
    >
      {sentence}
    </p>
  );
}
// Os Clientes sem cadastro da VCG abertos pela origem da O.S.; as três linhas somam
// o número do card (pedido do usuário, 08/10/2026).
function WithoutRegistrationOrigins({
  split,
}: {
  split: WithoutRegistrationSplit;
}) {
  if (!split.total) return null;
  const rows = [
    {
      key: "monthlyBills" as const,
      detail: split.monthlyBills
        ? ` (${brCurrency(split.monthlyBillsValue)}${
            split.monthlyBillsOldest
              ? ` · desde ${monthReferenceLabel(split.monthlyBillsOldest)}`
              : ""
          })`
        : "",
    },
    { key: "projectVcg" as const, detail: "" },
    { key: "other" as const, detail: "" },
  ];
  return (
    <div
      className="mt-1.5 space-y-1 border-l-2 border-slate-200 pl-2.5"
      data-without-registration-origins
    >
      <p className="text-[11px] font-medium text-slate-600">VCG</p>
      {rows.map(({ key, detail }) => (
        <div
          key={key}
          className="flex items-baseline justify-between gap-3 text-[11px]"
          data-without-registration-origin={key}
        >
          <span className="text-slate-500">
            {WITHOUT_REGISTRATION_LABEL[key]}
            {detail}
          </span>
          <span className="shrink-0 font-semibold text-slate-700 tabular-nums">
            {brNumber(split[key])}
          </span>
        </div>
      ))}
    </div>
  );
}
// O Backlog aberto embaixo, nas três etapas que o somam (pedido do usuário,
// 07/10/2026): Pendente de Implantação, Pendente de Tratativa e Aguardando
// faturamento.
// As etapas ficam numa caixinha recuada, com fundo e a barra na cor do Backlog, e mais estreita que o
// card (pedido do usuário, 28/10/2026, "Dá uma diferenciada para o olhar não se perder e pensar que é
// o mesmo"): os números das etapas não ficam na coluna de Faturadas, Social e Backlog, e não são em negrito.
function BacklogStages({ stages }: { stages: Record<BacklogStage, number> }) {
  return (
    <div
      className="ml-3 max-w-64 space-y-0.5 rounded-md border-l-2 border-[#102840]/40 bg-slate-50 py-1.5 pr-2.5 pl-2.5"
      data-backlog-stages
    >
      {BACKLOG_STAGES.map((stage) => (
        <div
          key={stage.key}
          className="flex items-baseline justify-between gap-3 text-[11px]"
          data-backlog-stage={stage.key}
        >
          <span className="text-slate-500">
            <span aria-hidden="true" className="mr-1 text-slate-400">
              ↳
            </span>
            {stage.label}
          </span>
          <span className="shrink-0 text-slate-600 tabular-nums">
            {brNumber(stages[stage.key])}
          </span>
        </div>
      ))}
    </div>
  );
}
// Por que o Backlog ainda não faturou: a implantação (Ligação de Água) finalizada
// ou não, e o que ficou faltando. Fica recolhido; cada matrícula, com a data e o
// motivo por extenso, está no Excel das faturáveis.
function FaturableBacklogReasons({
  reasons,
}: {
  reasons: { key: string; label: string; count: number }[];
}) {
  if (!reasons.length) return null;
  return (
    <details
      className="mt-2 border-t border-slate-100 pt-2"
      data-backlog-reasons
    >
      <summary className="cursor-pointer text-xs font-medium text-slate-700">
        Por que o Backlog ainda não faturou
      </summary>
      <ul className="mt-1.5 space-y-1">
        {reasons.map((reason) => (
          <li
            key={reason.key}
            className="flex items-baseline justify-between gap-3 text-[11px] text-slate-600"
            data-backlog-reason={reason.key}
          >
            <span>{reason.label}</span>
            <strong className="shrink-0 text-slate-800 tabular-nums">
              {brNumber(reason.count)}
            </strong>
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
        A lista por matrícula, com a data e o motivo, está no Excel das
        matrículas faturáveis.
      </p>
    </details>
  );
}
function KpiCard({
  label,
  value,
  note,
  detail,
  action,
  icon: Icon,
  tone = "blue",
  surface = "default",
}: {
  label: string;
  value: string;
  // Legenda opcional abaixo do número. Vários cards (Vendas, Implantação e
  // Termos) ficam sem ela a pedido do usuário; sem legenda, nada é desenhado.
  note?: string;
  detail?: React.ReactNode;
  // Ação do próprio card (hoje, baixar a lista por trás do número). Fica
  // depois do detalhe e fora do fluxo de impressão: no PDF um botão é só
  // um retângulo sem função.
  action?: React.ReactNode;
  icon: typeof Activity;
  tone?: "blue" | "green" | "yellow" | "red";
  surface?: "default" | "services" | "vcg";
}) {
  const toneClass = {
    blue: "bg-[#E7F0F6] text-[#102840]",
    green: "bg-emerald-50 text-emerald-700",
    yellow: "bg-amber-50 text-amber-700",
    red: "bg-red-50 text-red-700",
  }[tone];
  const surfaceClass = {
    default: "border-slate-200 bg-white",
    services: "border-sky-200 bg-sky-50/35",
    vcg: "border-emerald-200 bg-emerald-50/30",
  }[surface];
  const compactValue = value.length > 9;
  return (
    <Card
      className={`dashboard-kpi-card h-full min-h-40 min-w-0 gap-3 overflow-hidden py-4 shadow-[0_10px_28px_-24px_rgba(15,23,42,0.7)] transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_34px_-24px_rgba(15,23,42,0.55)] ${surfaceClass}`}
    >
      <CardContent className="relative min-w-0 px-4">
        <div className="min-w-0">
          <p className="break-words pr-12 text-[11px] font-bold leading-[1.35] uppercase tracking-[0.06em] text-slate-500">
            {label}
          </p>
          <p
            className="dashboard-kpi-value mt-2 max-w-full font-bold text-slate-950 tabular-nums"
            data-compact={compactValue}
          >
            {value}
          </p>
          {note ? (
            <p className="dashboard-kpi-note mt-1 break-words text-xs leading-[1.45] text-slate-500">
              {note}
            </p>
          ) : null}
          {detail ? (
            <div className="mt-4 border-t border-slate-200/80 pt-3">
              {detail}
            </div>
          ) : null}
          {action ? (
            <div className="mt-3" data-no-print>
              {action}
            </div>
          ) : null}
          <div
            className={`absolute top-0 right-4 shrink-0 rounded-xl p-2.5 ${toneClass}`}
          >
            <Icon className="size-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
// As colunas da ponte com a Base Faturável, nos Excel de situação das implantações:
// se a matrícula está na Base do mês (só VCG) e a origem da O.S. de implantação.
function implantationBridgeColumns(
  record: Pick<RealizedImplantationRecord, "front" | "status" | "connection">,
  bridge:
    | { inBase: boolean; marks: ImplantationMarks | undefined }
    | undefined,
) {
  const marks = bridge?.marks;
  const withoutRegistration =
    record.front === "VCG" &&
    (record.status === "Clientes sem cadastro" ||
      record.status === "Com serviço adicional");
  return {
    "Na Base Faturável?":
      record.front === "VCG" ? (bridge?.inBase ? "Sim" : "Não") : "",
    "Origem da O.S.": marks?.projectVcg ? "Projeto VCG" : "",
    "Sem cadastro: origem": withoutRegistration
      ? WITHOUT_REGISTRATION_LABEL[withoutRegistrationOrigin(marks)]
      : "",
    "Notas mensais emitidas": marks?.bills?.count ?? "",
    "Valor das notas mensais (R$)": marks?.bills?.value ?? "",
    "Nota mensal mais antiga": marks?.bills?.oldest
      ? monthReferenceLabel(marks.bills.oldest)
      : "",
  };
}
// A repartição por frente dos cards de implantação. Serviços e VCG são os
// dois únicos valores possíveis de `front`, então as duas linhas sempre somam
// o número grande do card — não é uma amostra, é a conta inteira.
//
// As cores são as mesmas que a aba usa para as frentes em todo lugar: azul
// para Serviços, verde para VCG. Quem já associou a cor não precisa ler o
// rótulo.
function FrontSplit({
  services,
  vcg,
}: {
  services: number;
  vcg: number;
}) {
  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-slate-600">Serviços</span>
        <span className="shrink-0 font-bold text-[#102840] tabular-nums">
          {brNumber(services)}
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-slate-600">VCG</span>
        <span className="shrink-0 font-bold text-emerald-700 tabular-nums">
          {brNumber(vcg)}
        </span>
      </div>
    </div>
  );
}
// Realizado por dia em matriz: os dias nas colunas e uma linha para cada
// frente, no mesmo quadro. A cor da célula é a intensidade da produção do dia
// (escala própria de cada linha). Só entram datas com serviço executado;
// sábado e domingo ficam em vermelho e não têm meta — a meta diária (meta do
// mês ÷ dias úteis) só aparece nos dias úteis. O modelo é o mesmo do PDF.
function DailyGoalMatrix({ chart }: { chart: DailyMatrixInput }) {
  const bands = buildDailyMatrix(chart);
  const summary = goalPerBusinessDay(chart);
  const red = NON_BUSINESS_COLORS;
  // Azul claro na primeira linha (Comercial, Serviços) e verde claro na segunda
  // (Faturável, VCG), em tons suaves, nas três matrizes.
  const frontCell =
    "h-7 min-w-[30px] rounded text-center text-[11px] font-semibold tabular-nums";
  const labelCell =
    "sticky left-0 z-10 bg-white py-0.5 pr-2 text-left text-xs font-semibold whitespace-nowrap text-slate-800";
  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-sky-200 bg-sky-50/60 px-3 py-2 text-xs leading-relaxed text-slate-700">
        {summary ? (
          <>
            {chart.frontMonthGoals &&
            (chart.frontMonthGoals.services !== null ||
              chart.frontMonthGoals.vcg !== null ||
              (chart.frontMonthGoals.recovery ?? null) !== null) ? (
              <p data-goal-split-line>
                Meta de {chart.goalMonthLabel}:{" "}
                <b style={{ color: MATRIX_PALETTE.services.ink }}>
                  {chart.servicesLabel}{" "}
                  {chart.frontMonthGoals.services !== null
                    ? brNumber(chart.frontMonthGoals.services)
                    : "sem meta"}
                </b>{" "}
                ·{" "}
                {chart.recoveryLabel ? (
                  <>
                    <b style={{ color: MATRIX_PALETTE.recovery.ink }}>
                      {chart.recoveryLabel}{" "}
                      {(chart.frontMonthGoals.recovery ?? null) !== null
                        ? brNumber(chart.frontMonthGoals.recovery as number)
                        : "sem meta"}
                    </b>{" "}
                    ·{" "}
                  </>
                ) : null}
                <b style={{ color: MATRIX_PALETTE.vcg.ink }}>
                  {chart.vcgLabel}{" "}
                  {chart.frontMonthGoals.vcg !== null
                    ? brNumber(chart.frontMonthGoals.vcg)
                    : "sem meta"}
                </b>{" "}
                · <b className="text-[#102840]">Total {brNumber(summary.monthGoal)}</b>.
              </p>
            ) : null}
            <p>
              {chart.frontMonthGoals &&
              (chart.frontMonthGoals.services !== null ||
                chart.frontMonthGoals.vcg !== null ||
                (chart.frontMonthGoals.recovery ?? null) !== null)
                ? "Total"
                : `Meta de ${chart.goalMonthLabel}:`}{" "}
              <b className="text-[#102840]">{brNumber(summary.monthGoal)}</b> ÷{" "}
              <b className="text-[#102840]">
                {brNumber(summary.businessDays)} dias úteis
              </b>{" "}
              = cada dia útil precisa render{" "}
              <b className="text-sm text-[#102840]">
                {brDecimal(summary.total)}
              </b>
              .
            </p>
            <p className="mt-0.5">
              Por frente:{" "}
              <b style={{ color: MATRIX_PALETTE.services.ink }}>
                {chart.servicesLabel}{" "}
                {summary.services !== null
                  ? brDecimal(summary.services)
                  : "sem meta"}
              </b>{" "}
              ·{" "}
              {chart.recoveryLabel ? (
                <>
                  <b style={{ color: MATRIX_PALETTE.recovery.ink }}>
                    {chart.recoveryLabel}{" "}
                    {(summary.recovery ?? null) !== null
                      ? brDecimal(summary.recovery as number)
                      : "sem meta"}
                  </b>{" "}
                  ·{" "}
                </>
              ) : null}
              <b style={{ color: MATRIX_PALETTE.vcg.ink }}>
                {chart.vcgLabel}{" "}
                {summary.vcg !== null ? brDecimal(summary.vcg) : "sem meta"}
              </b>
              {" "}por dia útil.
            </p>
          </>
        ) : (
          <p>
            Sem meta cadastrada no Metas.xlsx para {chart.goalMonthLabel}.
          </p>
        )}
      </div>
      {bands.length ? (
        bands.map((band) => (
          <div
            key={band.month}
            className="overflow-x-auto rounded-lg border border-slate-200 p-1.5"
          >
            <table className="w-full border-separate border-spacing-0.5" data-heat-matrix>
              <thead>
                <tr>
                  <th className={`${labelCell} text-[11px] text-slate-500`}>
                    {band.label}
                  </th>
                  {band.columns.map((column) => (
                    <th
                      key={column.day}
                      className="min-w-[28px] rounded px-0 py-0.5 text-center leading-none font-normal"
                      style={{
                        color: column.businessDay ? "#0f172a" : red.ink,
                      }}
                      title={
                        column.businessDay
                          ? undefined
                          : "Dia não útil · sem meta"
                      }
                    >
                      <b className="block text-[11px]">{column.dd}</b>
                      <span
                        className="block text-[9px]"
                        style={{
                          color: column.businessDay ? "#94a3b8" : red.weekdayInk,
                        }}
                      >
                        {column.weekday}
                      </span>
                    </th>
                  ))}
                  <th className="w-14 px-1 text-center text-[11px] font-semibold text-slate-600">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["services", chart.servicesLabel, MATRIX_PALETTE.services.accent],
                    // A Recuperação de Cortados, só nos Termos (07/12/2026), entre Serviços e VCG.
                    ...(chart.recoveryLabel
                      ? ([["recovery", chart.recoveryLabel, MATRIX_PALETTE.recovery.accent]] as const)
                      : []),
                    ["vcg", chart.vcgLabel, MATRIX_PALETTE.vcg.accent],
                  ] as const
                ).map(([key, label, color]) => (
                  <tr key={key}>
                    <th className={labelCell}>
                      <i
                        className="mr-1.5 inline-block size-2 rounded-sm"
                        style={{ background: color }}
                      />
                      {label}
                    </th>
                    {band.columns.map((column) => {
                      const heat = heatColor(
                        key,
                        column[key],
                        band.max[key],
                      );
                      return (
                        <td
                          key={column.day}
                          className={frontCell}
                          style={{
                            background: heat?.background ?? "#f4f6f9",
                            color: heat?.color,
                          }}
                          title={`${column.dd}/${band.month.slice(5)} · ${label}: ${column[key]}`}
                        >
                          {column[key] || ""}
                        </td>
                      );
                    })}
                    <td className="rounded bg-slate-100 text-center text-xs font-bold text-[#102840] tabular-nums">
                      {brNumber(band.totals[key])}
                    </td>
                  </tr>
                ))}
                <tr aria-hidden="true">
                  <td colSpan={band.columns.length + 2} className="h-1.5" />
                </tr>
                <tr>
                  <th className={`${labelCell} text-slate-700`}>
                    <span className="pl-3.5">Total do dia</span>
                  </th>
                  {band.columns.map((column) => (
                    <td
                      key={column.day}
                      className="h-6 rounded bg-slate-100 text-center text-xs font-bold text-slate-700 tabular-nums"
                    >
                      {column.total}
                    </td>
                  ))}
                  <td className="rounded bg-slate-100 text-center text-xs font-bold text-[#102840] tabular-nums">
                    {brNumber(band.totals.total)}
                  </td>
                </tr>
                {summary ? (
                  <tr>
                    <th className={`${labelCell} font-medium text-slate-400`}>
                      <span className="pl-3.5">
                        Meta {brDecimal(summary.total)}/dia
                      </span>
                    </th>
                    {band.columns.map((column) => (
                      <td
                        key={column.day}
                        className="h-5 rounded text-center text-xs leading-none text-slate-400"
                      >
                        {column.goal !== null ? "•" : ""}
                      </td>
                    ))}
                    <td />
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        ))
      ) : (
        <p className="rounded-lg border border-slate-200 px-3 py-4 text-center text-sm text-slate-500">
          Sem produção no período.
        </p>
      )}
    </div>
  );
}
function Panel({
  title,
  subtitle,
  step,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  // Passo da leitura dentro da seção. Existe para que a ordem dos painéis
  // seja lida como uma sequência — o quê, onde, por quê — e não como uma
  // pilha de gráficos que por acaso ficaram nessa posição.
  step?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card
      className={`min-w-0 gap-4 overflow-hidden border-slate-200 py-0 shadow-none ${className}`}
    >
      <CardHeader className="min-w-0 border-b border-slate-100 px-4 py-4 sm:px-5">
        {step ? (
          <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
            {step}
          </p>
        ) : null}
        <CardTitle className="break-words text-sm leading-snug font-bold text-[#102840]">
          {title}
        </CardTitle>
        {subtitle ? (
          <p className="break-words text-xs leading-relaxed text-slate-500">
            {subtitle}
          </p>
        ) : null}
      </CardHeader>
      <CardContent className="min-w-0 px-4 pb-5 sm:px-5">
        {children}
      </CardContent>
    </Card>
  );
}
// Tabela "mês de aplicação × faturamento" da aba Termos. As duas visões — o
// ciclo 21 a 20 e o mês de calendário inteiro — saem DESTE componente, só com
// colunas de faturamento diferentes: assim nunca deixam de ser o mesmo desenho
// e têm sempre os mesmos totais por situação.
type TermBillingBucket = TermCycleBucket | "total";
type TermBillingMatrix = {
  columns: string[];
  rows: Array<{
    applicationMonth: string;
    values: Record<string, number>;
    billed: number;
    cancelled: number;
    exempt: number;
    noStatus: number;
    waiting: number;
    total: number;
  }>;
  columnTotals: Record<string, number>;
  totals: Record<TermBillingBucket, number>;
};
function TermBillingMatrixPanel({
  title,
  subtitle,
  heading,
  example,
  matrix,
  exporting,
  onExport,
}: {
  title: string;
  subtitle: string;
  heading: string;
  example: string;
  matrix: TermBillingMatrix;
  exporting: boolean;
  onExport: (bucket: TermBillingBucket) => void;
}) {
  const { columns, rows, columnTotals, totals } = matrix;
  return (
    <Panel title={title} subtitle={subtitle}>
      <div className="mb-4 flex flex-wrap gap-2" data-no-print>
        <Button
          size="sm"
          variant="outline"
          className="border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
          onClick={() => onExport("billed")}
          disabled={exporting || !totals.billed}
          aria-label="Baixar Excel do total faturado"
        >
          <FileSpreadsheet />
          Total faturado · {brNumber(totals.billed)}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="border-red-200 bg-red-50 text-red-800 hover:bg-red-100"
          onClick={() => onExport("cancelled")}
          disabled={exporting || !totals.cancelled}
          aria-label="Baixar Excel dos termos cancelados"
        >
          <FileSpreadsheet />
          Cancelado · {brNumber(totals.cancelled)}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100"
          onClick={() => onExport("exempt")}
          disabled={exporting || !totals.exempt}
          aria-label="Baixar Excel dos termos isentos"
        >
          <FileSpreadsheet />
          Isento · {brNumber(totals.exempt)}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
          onClick={() => onExport("noStatus")}
          disabled={exporting || !totals.noStatus}
          aria-label="Baixar Excel dos termos sem status"
        >
          <FileSpreadsheet />
          Sem status · {brNumber(totals.noStatus)}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100"
          onClick={() => onExport("waiting")}
          disabled={exporting || !totals.waiting}
          aria-label="Baixar Excel dos termos aguardando comparecimento"
        >
          <FileSpreadsheet />
          Aguardando comp. · {brNumber(totals.waiting)}
        </Button>
        <Button
          size="sm"
          className="bg-[#102840] text-white hover:bg-[#0B1E30]"
          onClick={() => onExport("total")}
          disabled={exporting || !totals.total}
          aria-label="Baixar Excel de todos os termos"
        >
          {exporting ? <RefreshCw className="animate-spin" /> : <Download />}
          Total · {brNumber(totals.total)}
        </Button>
      </div>
      {rows.length && columns.length ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="bg-slate-100 px-3 py-2 text-center text-[10px] font-bold uppercase tracking-[0.06em] text-[#102840] sm:text-[11px]">
            {heading}
          </div>
          {/* Mesma tabela para todo mundo, em qualquer tamanho de
          janela: em telas estreitas ela rola na horizontal em vez
          de trocar para um layout diferente, para que o link
          aberto por qualquer pessoa mostre sempre a mesma visão. */}
          <div className="overflow-x-auto">
            <Table className="w-full min-w-[920px] table-fixed text-[11px]">
              <TableHeader className="bg-[#102840] text-white">
                <TableRow className="border-[#102840] hover:bg-[#102840]">
                  <TableHead className="w-[10%] whitespace-normal px-1.5 font-bold text-white">
                    Mês de aplicação
                  </TableHead>
                  {columns.map((column) => (
                    <TableHead
                      key={column}
                      className="px-1 text-center font-bold text-white"
                    >
                      {monthLabel(column)}
                    </TableHead>
                  ))}
                  <TableHead className="w-[8%] bg-emerald-600 px-1 text-center font-bold text-white">
                    Total faturado
                  </TableHead>
                  <TableHead className="w-[6%] px-1 text-center font-bold text-white">
                    Cancelado
                  </TableHead>
                  <TableHead className="w-[5%] px-1 text-center font-bold text-white">
                    Isento
                  </TableHead>
                  <TableHead className="w-[6%] px-1 text-center font-bold text-white">
                    Sem Status
                  </TableHead>
                  <TableHead className="w-[8%] whitespace-normal px-1 text-center font-bold text-white">
                    Aguardando comp.
                  </TableHead>
                  <TableHead className="w-[6%] px-1 text-center font-bold text-white">
                    Total
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow
                    key={row.applicationMonth}
                    className="even:bg-slate-50/70"
                  >
                    <TableCell className="font-semibold text-[#102840]">
                      {monthStartLabel(row.applicationMonth)}
                    </TableCell>
                    {columns.map((column) => (
                      <TableCell
                        key={column}
                        className="text-center tabular-nums"
                      >
                        {Number(row.values[column] ?? 0)
                          ? brNumber(Number(row.values[column]))
                          : ""}
                      </TableCell>
                    ))}
                    <TableCell className="bg-emerald-50 text-center font-bold text-emerald-800 tabular-nums">
                      {brNumber(row.billed)}
                    </TableCell>
                    <TableCell className="text-center tabular-nums">
                      {brNumber(row.cancelled)}
                    </TableCell>
                    <TableCell className="text-center tabular-nums">
                      {brNumber(row.exempt)}
                    </TableCell>
                    <TableCell className="text-center tabular-nums">
                      {brNumber(row.noStatus)}
                    </TableCell>
                    <TableCell className="text-center tabular-nums">
                      {brNumber(row.waiting)}
                    </TableCell>
                    <TableCell className="bg-slate-100 text-center font-bold tabular-nums">
                      {brNumber(row.total)}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="border-[#102840] bg-[#102840] font-bold text-white hover:bg-[#102840]" data-total-row>
                  <TableCell className="text-center text-white">Total</TableCell>
                  {columns.map((column) => (
                    <TableCell
                      key={column}
                      className="text-center text-white tabular-nums"
                    >
                      {brNumber(Number(columnTotals[column] ?? 0))}
                    </TableCell>
                  ))}
                  <TableCell className="bg-emerald-600 text-center text-white tabular-nums">
                    {brNumber(totals.billed)}
                  </TableCell>
                  <TableCell className="text-center text-white tabular-nums">
                    {brNumber(totals.cancelled)}
                  </TableCell>
                  <TableCell className="text-center text-white tabular-nums">
                    {brNumber(totals.exempt)}
                  </TableCell>
                  <TableCell className="text-center text-white tabular-nums">
                    {brNumber(totals.noStatus)}
                  </TableCell>
                  <TableCell className="text-center text-white tabular-nums">
                    {brNumber(totals.waiting)}
                  </TableCell>
                  <TableCell className="text-center text-white tabular-nums">
                    {brNumber(totals.total)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </div>
      ) : (
        <p className="py-10 text-center text-sm text-slate-500">
          Nenhum termo com data de faturamento foi encontrado.
        </p>
      )}
      <p className="mt-3 text-xs leading-relaxed text-slate-500">
        {example} O total da linha soma faturados, cancelados ou isentos, sem
        status e aguardando comparecimento.
        Atualização totalmente dinâmica, sem valores fixos.
      </p>
    </Panel>
  );
}
function ChartTip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const displayLabel =
    label && /^\d{4}-\d{2}$/.test(label) ? monthLabel(label) : label;
  return (
    <div className="rounded-lg border bg-white px-3 py-2 text-xs shadow-xl">
      <p className="mb-1 font-bold">{displayLabel}</p>
      {payload.map((item) => (
        <p key={item.name} style={{ color: item.color }}>
          {item.name}:{" "}
          {item.name === "Efetividade"
            ? `${brDecimal(item.value)}%`
            : brNumber(item.value)}
        </p>
      ))}
    </div>
  );
}

// A região escolhida fica no navegador. O HTML estático não sabe qual é: até ler, o painel não monta nenhuma região
// (getServerSnapshot = null).
// Sem recarregar a cada troca (pedido do usuário, 03/12/2026: "Toda vez que eu mudar de superintendência vai carregar
// novamente? Isso é chato"): o painel de uma região é montado na primeira visita e FICA montado, escondido, quando se
// troca para a outra. Voltar a ele é instantâneo (os dados e as contas já estão prontos). O painel escondido fica parado:
// não confere a pasta nem o servidor e não muda de estado (useRegionVisible), porque as listas de cidades são as da
// região na tela; ao voltar a aparecer ele confere a pasta, como ao voltar para a aba do navegador.
// As duas regiões carregam juntas (pedido do usuário, 04/12/2026: "Quando carregar, poderia carregar os dois juntos"):
// a região na tela abre primeiro e, quando ela termina de abrir (regionReady), a outra é montada escondida e abre a cópia
// dela e confere a pasta, sem esperar o usuário clicar no botão. Uma de cada vez, para não somar o pico de memória das duas
// leituras. Cada painel faz as contas com as cidades dele: activateRegion(region) no começo de cada render do painel e
// antes do que ele faz fora do render, e a região na tela volta a valer depois de cada render (useLayoutEffect).
const regionListeners = new Set<() => void>();
let chosenRegion: RegionId | null = null;
const visitedRegions = new Set<RegionId>();
let regionStateVersion = 0;
function notifyRegionListeners() {
  regionStateVersion += 1;
  regionListeners.forEach((listener) => listener());
}
// A região terminou de abrir (dados salvos na tela e a pasta conferida): a outra pode ser montada.
function markRegionReady(region: RegionId) {
  // Desde 16/12/2026 a outra região NÃO é mais montada sozinha: com as duas carregadas juntas a aba estourava a memória
  // ("Out of Memory", pedido do usuário: "Só a região aberta"). Ela abre quando o usuário clica em LAGOS/LESTE ou
  // quando o "Baixar PDF" precisa dela (mountRegion).
  visitedRegions.add(region);
}
// Monta (e carrega) a região pedida, se ainda não estiver montada.
function mountRegion(region: RegionId) {
  if (visitedRegions.has(region)) return;
  visitedRegions.add(region);
  notifyRegionListeners();
}
// O que cada painel oferece para o PDF das duas regiões (Lagos + Leste): os dados do PDF dele, já com as contas dele.
type RegionReportSource = {
  // Dados abertos e contas em dia (sem leitura nem conta pela metade).
  ready: boolean;
  month: string;
  data: () => SummaryReportData;
  // Põe o painel no mês pedido (o PDF das duas regiões é do mesmo mês nas duas).
  setMonth: (month: string) => void;
};
const regionReportSources = new Map<RegionId, RegionReportSource>();
function subscribeRegion(listener: () => void) {
  regionListeners.add(listener);
  return () => {
    regionListeners.delete(listener);
  };
}
function readRegion(): RegionId {
  if (chosenRegion) return chosenRegion;
  try {
    return parseRegion(window.localStorage.getItem(REGION_STORAGE_KEY));
  } catch {
    // Sem armazenamento local, abre na Lagos.
    return "lagos";
  }
}
function chooseRegion(next: RegionId) {
  chosenRegion = next;
  try {
    window.localStorage.setItem(REGION_STORAGE_KEY, next);
  } catch {
    // A troca vale nesta aba mesmo sem guardar a escolha.
  }
  notifyRegionListeners();
}
// true enquanto a região deste painel é a que está na tela.
function useRegionVisible(region: RegionId) {
  return useSyncExternalStore(
    subscribeRegion,
    () => readRegion() === region,
    () => false,
  );
}
// Para o leitor em segundo plano (worker/leitor.ts).
export { PARSER_VERSION, parseSelectedFile };

export default function DashboardClient() {
  const region = useSyncExternalStore<RegionId | null>(
    subscribeRegion,
    readRegion,
    () => null,
  );
  // Muda quando a outra região é montada (markRegionReady).
  useSyncExternalStore(
    subscribeRegion,
    () => regionStateVersion,
    () => 0,
  );
  // O ícone da aba do navegador acompanha a região (padrão de cores da empresa, 07/12/2026): "PI" na gota azul sobre
  // o azul-marinho no Interior e "L" branco sobre o ciano #16A5B8 na Leste.
  useEffect(() => {
    if (!region) return;
    document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"], link[rel="shortcut icon"]').forEach((link) => {
      link.href = regionFaviconHref(link.href, region);
    });
  }, [region]);
  if (!region) return <main className="min-h-screen bg-[#F3F6F9]" />;
  // As cidades da região na tela, antes de qualquer painel renderizar.
  activateRegion(region);
  visitedRegions.add(region);
  return (
    <>
      {REGION_IDS.filter((item) => visitedRegions.has(item)).map((item) => (
        <div
          key={item}
          hidden={item !== region}
          data-region-panel={item}
          data-region-theme={item}
        >
          <MemoRegionDashboard region={item} onRegionChange={chooseRegion} />
        </div>
      ))}
    </>
  );
}

function RegionDashboard({
  region,
  onRegionChange,
}: {
  region: RegionId;
  onRegionChange: (region: RegionId) => void;
}) {
  // As contas deste render usam as cidades desta região (as duas regiões ficam abertas ao mesmo tempo).
  activateRegion(region);
  const regionLabel = REGION_LABELS[region];
  const theme = REGION_THEMES[region];
  const DASHBOARD_TAB_CLASS = `${DASHBOARD_TAB_BASE_CLASS} ${theme.tabActive}`;
  // O painel escondido (o da outra região) fica parado: as conferências de pasta e de servidor só rodam no que está
  // na tela (visibleRef), e a troca de matrícula que chega com ele escondido só entra no estado quando ele aparece.
  const visible = useRegionVisible(region);
  // Depois de cada render deste painel, volta a valer a região que está na tela (o que roda fora do render, como os
  // cliques, usa as cidades dela).
  useLayoutEffect(() => {
    activateRegion(readRegion());
  });
  const visibleRef = useRef(visible);
  const pendingMatriculaEditsRef = useRef(false);
  const shownBeforeRef = useRef(false);
  const filtersTouchedRef = useRef(false);
  const latestKnownMonthRef = useRef("");
  const lastSharedRevisionRef = useRef("");
  const localLoadedAtRef = useRef<Date | null>(null);
  // A assinatura (caminho, tamanho e data de cada planilha) da pasta que está carregada na tela.
  const folderSignatureRef = useRef<string | null>(null);
  // Carregando, gerando PDF ou Excel: a atualização automática espera, para não trocar os dados no meio.
  const busyRef = useRef(false);
  const autoSyncBusyRef = useRef(false);
  const syncPausedRef = useRef(false);
  const syncGenerationRef = useRef(0);
  const updateDashboardRef = useRef<() => Promise<void>>(async () => {});
  const autoSyncRef = useRef<(trigger: AutoSyncTrigger) => Promise<AutoSyncOutcome>>(
    async () => "deferred",
  );
  const [store, setStore] = useState<DataStore>(EMPTY);
  const [filters, setFilters] = useState(DEFAULT_EXECUTIVE_FILTERS);
  const [filterResetVersion, setFilterResetVersion] = useState(0);
  const setMonth = (value: string) =>
    setFilters((current) => ({ ...current, month: value, day: "all" }));
  const setCity = (value: string) =>
    setFilters((current) => ({ ...current, city: value, day: "all" }));
  const setFront = (value: string) =>
    setFilters((current) => ({ ...current, front: value, day: "all" }));
  const setDay = (value: string) =>
    setFilters((current) => ({ ...current, day: value }));
  const setVcgDay = (value: string) =>
    setFilters((current) => ({ ...current, vcgDay: value }));
  const [activeTab, setActiveTab] = useState("resumo");
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // A situação da pasta da Central de links: sem pasta, à espera de um clique, encontrada ou com erro.
  const [folderNotice, setFolderNotice] = useState<{
    kind: "none" | "browser" | "click" | "found" | "error";
    text: string;
    name: string;
  } | null>(null);
  const [vcgReviewExpanded, setVcgReviewExpanded] = useState(false);
  const [cacheStatus, setCacheStatus] = useState("Abrindo dados salvos...");
  const [closedImplantationSnapshots, setClosedImplantationSnapshots] =
    useState<ClosedImplantationSnapshots>({});
  const [closedImplantationRoot, setClosedImplantationRoot] = useState("");
  const [showBackToTop, setShowBackToTop] = useState(false);
  // O valor nunca é lido na tela (a linha "Última atualização compartilhada" saiu); só a troca de revisão importa.
  // Guardar o objeto novo a cada conferência de 20 s refazia a tela inteira à toa e travava o painel parado.
  const [, setLastSharedUpdateState] = useState<SharedUpdate | null>(null);
  const setLastSharedUpdate = (next: SharedUpdate) =>
    setLastSharedUpdateState((previous) =>
      previous?.revision === next.revision ? previous : next,
    );
  const [pendingSharedUpdate, setPendingSharedUpdate] =
    useState<SharedUpdate | null>(null);
  // Ligada quando o navegador já autorizou a leitura da pasta: aí o painel se atualiza sozinho.
  const [autoSyncActive, setAutoSyncActive] = useState(false);
  // Sem internet o painel abre pela cópia guardada (public/sw.js); o cabeçalho avisa.
  const [offline, setOffline] = useState(false);
  // Trocas das matrículas provisórias (926...) pela real, compartilhadas por todos os painéis
  // (lib/provisional-matricula.ts): o mapa vale para as contas, a mensagem é da caixa de troca.
  const [matriculaEdits, setMatriculaEdits] = useState<MatriculaEdits>({});
  const matriculaEditsRef = useRef<MatriculaEdits>({});
  // Conta as mudanças feitas aqui: uma leitura do servidor que começou antes de uma troca não pode desfazê-la.
  const matriculaEditsVersionRef = useRef(0);
  const [matriculaEditMessage, setMatriculaEditMessage] = useState<string | null>(null);
  const syncMatriculaEditsRef = useRef<() => Promise<void>>(async () => {});

  // Se o painel for desmontado (ao fechar a página), uma leitura em andamento para de gravar o cache e de mexer na tela
  // (loadFiles confere a geração antes de cada passo).
  useEffect(
    () => () => {
      syncGenerationRef.current += 1;
    },
    [],
  );

  // Ao aparecer de novo: entra a troca de matrícula que chegou com ele escondido e a pasta é conferida, como ao voltar
  // para a aba do navegador.
  useEffect(() => {
    visibleRef.current = visible;
    if (!visible) return;
    if (pendingMatriculaEditsRef.current) {
      pendingMatriculaEditsRef.current = false;
      setMatriculaEdits(matriculaEditsRef.current);
    }
    // Na primeira vez (ao montar) quem lê a pasta é a abertura do painel; daí em diante, cada volta confere a pasta.
    if (shownBeforeRef.current) void autoSyncRef.current("poll");
    shownBeforeRef.current = true;
  }, [visible]);

  useEffect(() => {
    const updateOffline = () => setOffline(!navigator.onLine);
    updateOffline();
    window.addEventListener("online", updateOffline);
    window.addEventListener("offline", updateOffline);
    return () => {
      window.removeEventListener("online", updateOffline);
      window.removeEventListener("offline", updateOffline);
    };
  }, []);

  useEffect(() => {
    const updateBackToTopVisibility = () => {
      if (visibleRef.current) setShowBackToTop(window.scrollY > 480);
    };

    updateBackToTopVisibility();
    window.addEventListener("scroll", updateBackToTopVisibility, {
      passive: true,
    });
    return () =>
      window.removeEventListener("scroll", updateBackToTopVisibility);
  }, []);

  function applyDataStore(next: DataStore) {
    // Roda depois de uma leitura assíncrona: as cidades têm de ser as desta região.
    activateRegion(region);
    localLoadedAtRef.current = next.loadedAt;
    setStore(next);
    setClosedImplantationSnapshots(
      loadClosedImplantationSnapshots(next.rootName, region),
    );
    setClosedImplantationRoot(next.rootName);
    const dates = next.activities
      .filter((row) => isInteriorCity(activityCity(row)))
      .map(activityDate)
      .filter(Boolean) as Date[];
    const latestDate = dates.reduce(
      (latest, date) => Math.max(latest, date.getTime()),
      0,
    );
    const latestMonth = latestDate ? monthKey(new Date(latestDate)) : "";
    // A newer month appearing (e.g. after adding files for a month that
    // didn't exist before) must select it automatically even when the user
    // already touched a filter earlier in the session — otherwise
    // "Atualizar dashboard" silently keeps everyone on the old month and
    // the freshly added data never shows up on its own.
    const hasNewerMonth = latestMonth > latestKnownMonthRef.current;
    if (!filtersTouchedRef.current || hasNewerMonth) {
      setFilters({
        ...DEFAULT_EXECUTIVE_FILTERS,
        month: latestMonth || "all",
      });
    }
    latestKnownMonthRef.current = latestMonth;
    // De volta à região que está na tela (este painel pode estar escondido).
    activateRegion(readRegion());
  }

  useEffect(() => {
    let active = true;
    const generation = syncGenerationRef.current;
    void (async () => {
      try {
        const [cached, root] = await Promise.all([
          getCachedDashboard(region),
          PastaDoPainel.suporta() ? getRootDirectoryHandle() : Promise.resolve(null),
        ]);
        if (!active || generation !== syncGenerationRef.current) return;
        if (cached.files.length) {
          // cached.meta.loadedAt is a real Date written by new Date() (see
          // below), preserved as-is by IndexedDB's structured clone — not a
          // spreadsheet timestamp with no timezone of its own. parseDate()
          // exists for the latter: it reads a Date's UTC-labeled fields and
          // rebuilds them as local ones, which is right for a value read out
          // of an Excel cell but silently shifts a real instant by the
          // local UTC offset — showing "Atualizado às" a few hours off from
          // when the folder was actually last read.
          const cachedLoadedAt = cached.meta?.loadedAt;
          const loadedAt =
            cachedLoadedAt instanceof Date &&
            !Number.isNaN(cachedLoadedAt.getTime())
              ? cachedLoadedAt
              : new Date();
          applyDataStore(
            combineCachedFiles(
              cached.files,
              loadedAt,
              cached.meta?.rootName ?? "Pasta selecionada",
            ),
          );
          setCacheStatus("Dados salvos abertos neste computador");
        } else {
          setCacheStatus("Pronto para ler a pasta");
        }
        if (!root) showMissingFolder();
        if (root) {
          const permission = await root.queryPermission?.({ mode: "read" });
          if (generation !== syncGenerationRef.current) return;
          if (permission !== "granted") setFolderNotice({ kind: "click", text: "", name: root.name });
          if (permission === "granted" && window.XLSX) {
            setAutoSyncActive(true);
            // Só lê se a pasta mudou (pedido do usuário, 03/12/2026: "Ele só deve ler se houver alguma mudança nas
            // pastas"). Os dados salvos já estão na tela; a pasta é conferida em silêncio (sem "carregando") pela
            // assinatura — caminho, tamanho e data de cada planilha —, contra a dos arquivos guardados na cópia.
            // Igual: nada é lido. Diferente: lê só o que entrou ou mudou (loadFiles reaproveita o resto).
            setLoading(false);
            autoSyncBusyRef.current = true;
            try {
              const { handle, notice } = await findPanelFolder(root, true);
              if (notice) setFolderNotice({ kind: "found", text: notice, name: root.name });
              const change = await detectStableFolderChange({
                loadedSignature: cachedFolderSignature(cached.files),
                scan: async () => {
                  const files = await collectDirectoryFiles(handle, region);
                  return { files, signature: folderSignature(files) };
                },
                wait: (ms) =>
                  new Promise<void>((resolve) => window.setTimeout(resolve, ms)),
                // Sem cópia guardada não há o que esperar: a primeira leitura é feita na hora.
                settleMs: cached.files.length ? FOLDER_SETTLE_MS : 0,
              });
              if (generation !== syncGenerationRef.current) return;
              if (change.status === "unchanged") {
                folderSignatureRef.current = cachedFolderSignature(cached.files);
                if (cached.files.length)
                  setCacheStatus("Tudo em dia · nenhum arquivo novo ou alterado na pasta");
                else if (region === "leste")
                  setMessage(
                    "Nenhuma planilha da Interior Leste foi encontrada. Coloque os arquivos da Leste numa pasta chamada Leste, dentro da pasta do painel.",
                  );
                return;
              }
              if (change.status === "unstable") {
                // A pasta ainda está sendo gravada (ou indisponível): fica a cópia, e a próxima conferência tenta de novo.
                folderSignatureRef.current = cachedFolderSignature(cached.files);
                setCacheStatus("Dados salvos · a pasta ainda está sendo sincronizada");
                return;
              }
              await loadFiles(change.scan.files, {
                rootName: handle.name,
                background: true,
                existingCache: cached,
              });
            } finally {
              if (generation === syncGenerationRef.current)
                autoSyncBusyRef.current = false;
            }
            return;
          }
          if (cached.files.length)
            setCacheStatus("Dados salvos · clique em Atualizar para sincronizar");
        }
      } catch (error) {
        if (active && generation === syncGenerationRef.current) {
          setCacheStatus("Não foi possível ler a pasta");
          showFolderError(error);
        }
      } finally {
        if (active && generation === syncGenerationRef.current) setLoading(false);
        // Esta região abriu: a outra pode ser carregada (as duas carregam juntas, uma depois da outra).
        markRegionReady(region);
      }
    })();
    return () => {
      active = false;
    };
    // A restauração deve acontecer somente na montagem. loadFiles usa o
    // snapshot persistido obtido por este mesmo efeito.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function interruptUpdate() {
    syncPausedRef.current = true;
    syncGenerationRef.current += 1;
    autoSyncBusyRef.current = false;
    busyRef.current = false;
    setLoading(false);
    setAutoSyncActive(false);
    setCacheStatus("Atualização interrompida · dados anteriores mantidos");
    setMessage("Atualização interrompida. Clique em Atualizar dashboard para retomar.");
  }

  async function loadFiles(
    files: FileList | File[] | SelectedFile[],
    options: {
      resetCache?: boolean;
      rootName?: string;
      background?: boolean;
      // Lets a caller that already has a fresh cache snapshot (e.g. the
      // mount effect below, right after its own getCachedDashboard() call)
      // hand it over instead of making loadFiles read the exact same data
      // back out of IndexedDB again a moment later. Nothing else writes to
      // the cache in between, so re-reading it would just deserialize the
      // same rows a second time — doubling, for as long as the previous
      // render's store is still alive, how much of the cached history sits
      // in memory at once. That doubling only ever showed up on the
      // automatic startup sync (open the tab with a folder already
      // authorized), never on a manual "Atualizar dashboard" click, which
      // has no earlier read to reuse.
      existingCache?: {
        files: CachedFileData[];
        meta: CacheMeta | null;
        staleDropped: boolean;
      };
    } = {},
  ): Promise<{ ok: boolean; changed: boolean }> {
    const generation = syncGenerationRef.current;
    const cancelled = () => generation !== syncGenerationRef.current || syncPausedRef.current;
    const XLSX = window.XLSX;
    if (!XLSX) {
      setMessage(
        "O leitor de Excel ainda está carregando. Aguarde alguns segundos e tente novamente.",
      );
      return { ok: false, changed: false };
    }
    const selected = Array.from(
      files as ArrayLike<File | SelectedFile>,
    )
      .map((item): SelectedFile =>
        "file" in item
          ? item
          : {
              file: item,
              path: item.webkitRelativePath || item.name,
            },
      )
      .filter(({ file }) => isDataFileName(file.name));
    if (!selected.length) {
      setMessage(
        region === "leste"
          ? "Nenhuma planilha da Interior Leste foi encontrada. Coloque os arquivos da Leste numa pasta chamada Leste, dentro da pasta do painel."
          : "Nenhum Excel ou CSV válido foi encontrado na seleção.",
      );
      return { ok: false, changed: false };
    }
    // O que está sendo lido agora; vira a referência da atualização automática se a leitura terminar.
    const readSignature = folderSignature(selected);
    setLoading(true);
    setMessage(null);
    try {
      const existing = options.resetCache
        ? { files: [] as CachedFileData[], meta: null, staleDropped: false }
        : (options.existingCache ?? (await getCachedDashboard(region)));
      if (cancelled()) return { ok: false, changed: false };
      const existingByPath = new Map(
        existing.files.map((cached) => [cached.path, cached]),
      );
      const rootName =
        options.rootName || existing.meta?.rootName || "Pasta selecionada";
      carryClosedImplantationSnapshots(existing.meta?.rootName ?? "", rootName, region);
      const loadedAt = new Date();
      let cacheWriteFailed = false;
      async function flushCacheBatch(
        write: CachedFileData[],
        remove: string[],
        clear = false,
      ) {
        if (cancelled()) return;
        try {
          await syncDashboardCache({
            write,
            remove,
            clear,
            meta: { loadedAt, rootName },
            region,
          });
        } catch {
          cacheWriteFailed = true;
        }
      }
      // Clear the store up front, once, in its own tiny transaction —
      // never as part of the batches below, or a reset would wipe out the
      // very files this same run already flushed. A cache left behind by
      // an older parser gets the same treatment: every entry in it is
      // about to be re-read anyway, so clearing it now reclaims the disk
      // it was holding instead of leaving orphans behind for files that
      // meanwhile disappeared from the folder.
      if (options.resetCache || existing.staleDropped)
        await flushCacheBatch([], [], true);
      const readFiles = new Map<string, CachedFileData>();
      let pendingWrite: CachedFileData[] = [];
      let reused = 0;
      let processed = 0;
      const keep = async (parsed: CachedFileData) => {
        readFiles.set(parsed.path, parsed);
        pendingWrite.push(parsed);
        if (pendingWrite.length >= CACHE_WRITE_BATCH_SIZE) {
          const batch = pendingWrite;
          pendingWrite = [];
          await flushCacheBatch(batch, []);
        }
      };
      const isSame = (cached: CachedFileData | undefined, { file }: SelectedFile) =>
        cached?.parserVersion === PARSER_VERSION &&
        cached.size === file.size &&
        cached.lastModified === file.lastModified;
      const changedFiles: SelectedFile[] = [];
      for (const input of selected) {
        const cached = existingByPath.get(input.path);
        if (cached && isSame(cached, input)) {
          readFiles.set(input.path, cached);
          reused += 1;
        } else changedFiles.push(input);
      }
      const readElsewhere = options.resetCache
        ? new Map<string, CachedFileData>()
        : await getFilesReadByOtherRegion(region, changedFiles).catch(() => new Map<string, CachedFileData>());
      for (const cached of readElsewhere.values()) {
        await keep(cached);
        reused += 1;
      }
      const toRead = changedFiles.filter(({ path }) => !readElsewhere.has(path));
      if (cancelled()) return { ok: false, changed: false };
      // Shown during the automatic startup sync too, not just manual
      // updates: when a browser gives up mid-way, a screenshot tells which
      // file it had reached.
      let finished = 0;
      const showProgress = (name: string) =>
        setCacheStatus(`Processando arquivo ${Math.min(finished + 1, toRead.length)} de ${toRead.length} · ${name}`);
      await readInParallel<SelectedFile, CachedFileData>({
        inputs: toRead,
        processors: navigator.hardwareConcurrency || 2,
        library: spreadsheetLibraryUrl(),
        version: PARSER_VERSION,
        createWorker: () => new Worker(new URL("../leitor.worker.js", spreadsheetLibraryUrl())),
        fallback: (input) => parseSelectedFile(input, XLSX),
        started: ({ file }) => showProgress(file.name),
        done: async (input, parsed) => {
          finished += 1;
          processed += 1;
          await keep(parsed);
          if (finished < toRead.length) showProgress(input.file.name);
        },
        cancelled,
      });
      if (cancelled()) return { ok: false, changed: false };
      // Na ordem da pasta, como sempre: a ordem de leitura não muda nenhum resultado.
      const nextFiles = selected.flatMap(({ path }) => readFiles.get(path) ?? []);
      const activePaths = new Set(nextFiles.map((cached) => cached.path));
      const removed = existing.files
        .filter((cached) => !activePaths.has(cached.path))
        .map((cached) => cached.path);
      await flushCacheBatch(pendingWrite, removed);
      if (cancelled()) return { ok: false, changed: false };
      void navigator.storage?.persist?.().catch(() => false);
      if (cacheWriteFailed)
        setMessage(
          "Os dados foram atualizados, mas o navegador não conseguiu guardar a cópia local. Confira o espaço disponível no computador.",
        );
      const next = combineCachedFiles(nextFiles, loadedAt, rootName);
      // The automatic startup sync already rendered options.existingCache
      // once, a moment ago, via the mount effect's own applyDataStore()
      // call. If nothing here actually changed, `next` holds the exact
      // same rows as what is already in `store` — just wrapped in a new
      // DataStore object. Calling applyDataStore() again would still make
      // `prepared`'s useMemo (the heaviest cross-referencing over the full
      // history, see below) recompute a second time back-to-back, before
      // the first pass's now-unreferenced structures have any chance to be
      // garbage-collected. That back-to-back recomputation — not leftover
      // duplicate row data, already fixed above — is what could still
      // spike memory right when the "Verificando arquivos novos ou
      // alterados..." check runs, so skip the redundant render entirely
      // when there is truly nothing new to show.
      const nothingChanged = processed === 0 && readElsewhere.size === 0 && removed.length === 0;
      if (!(options.existingCache && nothingChanged)) applyDataStore(next);
      setCacheStatus(
        processed
          ? `${processed} arquivo${processed > 1 ? "s" : ""} atualizado${processed > 1 ? "s" : ""} · ${reused} reaproveitado${reused !== 1 ? "s" : ""}`
          : `Tudo em dia · ${reused} arquivo${reused !== 1 ? "s" : ""} reaproveitado${reused !== 1 ? "s" : ""}`,
      );
      if (!next.activities.length)
        setMessage(
          "A pasta foi lida, mas a base Atividades-INTERIOR não foi reconhecida. Confira os arquivos na Auditoria.",
        );
      folderSignatureRef.current = readSignature;
      return { ok: true, changed: !nothingChanged };
    } catch {
      if (cancelled()) return { ok: false, changed: false };
      setMessage(
        "Não foi possível concluir a atualização. Os últimos dados salvos continuam disponíveis.",
      );
      setCacheStatus("Últimos dados salvos mantidos");
      return { ok: false, changed: false };
    } finally {
      if (!cancelled()) setLoading(false);
    }
  }

  function showMissingFolder() {
    setFolderNotice(
      PastaDoPainel.suporta()
        ? { kind: "none", text: PastaDoPainel.TEXTOS.semPasta, name: "" }
        : { kind: "browser", text: PastaDoPainel.TEXTOS.semNavegador, name: "" },
    );
  }
  // Pasta renomeada ou movida: a procura guardada não vale mais, e a pasta precisa ser conectada de novo na Central.
  function showFolderError(error: unknown) {
    const name = panelFolder?.root.name ?? "da Central de links";
    panelFolder = null;
    setFolderNotice({
      kind: "error",
      text: PastaDoPainel.sumiu(error)
        ? PastaDoPainel.TEXTOS.sumiu(name)
        : "Não foi possível ler a pasta. Clique em Atualizar dashboard para tentar de novo.",
      name: "",
    });
  }

  async function updateDashboard(publish = true) {
    // A atualização automática já está lendo a pasta: duas leituras ao mesmo tempo gravariam o cache duas vezes.
    if (autoSyncBusyRef.current) {
      setMessage(
        "A atualização automática está em andamento. Aguarde alguns segundos.",
      );
      return;
    }
    syncPausedRef.current = false;
    const generation = ++syncGenerationRef.current;
    try {
      const root = PastaDoPainel.suporta() ? await getRootDirectoryHandle() : null;
      if (!root) {
        showMissingFolder();
        return;
      }
      let permission = await root.queryPermission?.({ mode: "read" });
      if (permission !== "granted")
        permission = await root.requestPermission?.({ mode: "read" });
      if (permission !== "granted") {
        setFolderNotice({ kind: "click", text: "", name: root.name });
        return;
      }
      setAutoSyncActive(true);
      setLoading(true);
      const { handle, notice } = await findPanelFolder(root, true);
      setFolderNotice(notice ? { kind: "found", text: notice, name: root.name } : null);
      const files = await collectDirectoryFiles(handle, region);
      if (generation !== syncGenerationRef.current) return;
      const result = await loadFiles(files, {
        rootName: handle.name,
      });
      if (generation !== syncGenerationRef.current) return;
      setLoading(false);
      if (!result.ok) return;
      if (publish) {
        await publishSharedUpdate();
      } else {
        setPendingSharedUpdate(null);
        setMessage("Dashboard sincronizado com a atualização compartilhada.");
      }
    } catch (error) {
      if (generation !== syncGenerationRef.current) return;
      setLoading(false);
      showFolderError(error);
    }
  }

  async function publishSharedUpdate() {
    try {
      const response = await fetch("/api/dashboard-update", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!response.ok) return;
      const payload = (await response.json()) as { latest?: SharedUpdate };
      if (!payload.latest) return;
      lastSharedRevisionRef.current = payload.latest.revision;
      setLastSharedUpdate(payload.latest);
      setPendingSharedUpdate(null);
    } catch {
      // A leitura local continua funcionando mesmo se o aviso compartilhado
      // estiver temporariamente indisponível.
    }
  }

  async function checkSharedUpdate() {
    try {
      const response = await fetch("/api/dashboard-update", {
        cache: "no-store",
      });
      if (!response.ok) return;
      const payload = (await response.json()) as {
        latest?: SharedUpdate | null;
      };
      const latest = payload.latest;
      if (!latest?.revision) return;
      setLastSharedUpdate(latest);

      // Se o cache local ainda está sendo aberto, não estabeleça a revisão
      // como referência: a próxima verificação precisa compará-la com a hora
      // real dos dados salvos neste computador.
      const localLoadedAt = localLoadedAtRef.current;
      if (!localLoadedAt) return;

      if (lastSharedRevisionRef.current === latest.revision) return;
      const sharedTime = Date.parse(latest.updatedAt);
      if (
        !(
          Number.isFinite(sharedTime) &&
          sharedTime > localLoadedAt.getTime() + 1_000
        )
      ) {
        lastSharedRevisionRef.current = latest.revision;
        return;
      }

      // Alguém atualizou depois dos dados deste computador. Com a pasta já autorizada o painel
      // recarrega sozinho, sem clique (pedido do usuário, 14/10/2026, "opção A"); só sem
      // autorização, ou se a leitura falhar, aparece o aviso para clicar em Atualizar dashboard.
      const outcome = await autoSyncRef.current("shared");
      // Ocupado ou com a pasta ainda sendo gravada: a revisão fica sem marcar e a próxima
      // verificação (20 segundos) tenta de novo.
      if (outcome === "deferred") return;
      lastSharedRevisionRef.current = latest.revision;
      if (outcome === "unavailable" || outcome === "failed") {
        setPendingSharedUpdate(latest);
        return;
      }
      setPendingSharedUpdate(null);
      if (outcome === "unchanged")
        setCacheStatus("Sem novidades na pasta deste computador");
    } catch {
      // Sem conexão, mantém os dados locais e tenta novamente no próximo ciclo.
    }
  }

  // A atualização automática: confere a pasta e, se um arquivo entrou, mudou ou saiu, lê só o que
  // mudou (o cache reaproveita o resto) e, se foi uma mudança descoberta aqui, avisa os outros
  // navegadores. "poll" é a conferência periódica; "shared" é o aviso de outra pessoa, que não
  // publica de volta (senão cada recarga viraria um novo aviso para todos).
  async function autoSyncFolder(
    trigger: AutoSyncTrigger,
  ): Promise<AutoSyncOutcome> {
    if (syncPausedRef.current) return "unavailable";
    // O painel da outra região, escondido, não lê a pasta (as cidades e o cache na tela são os da região visível).
    if (!visibleRef.current) return "deferred";
    if (autoSyncBusyRef.current || busyRef.current) return "deferred";
    const generation = syncGenerationRef.current;
    if (!PastaDoPainel.suporta() || !window.XLSX) return "unavailable";
    // Aba escondida não confere a pasta; ao voltar para ela a conferência roda na hora.
    if (document.visibilityState !== "visible") return "deferred";
    // A conferência é silenciosa (sem "carregando" e sem travar os botões): só a leitura, quando a pasta mudou,
    // mostra o carregando (loadFiles).
    autoSyncBusyRef.current = true;
    try {
      const root = await getRootDirectoryHandle();
      const permission = root
        ? await root.queryPermission?.({ mode: "read" })
        : null;
      // Sem pasta guardada ou sem autorização (o navegador pede de novo ao ser reaberto, e isso
      // exige um clique): não dá para ler sozinho.
      if (generation !== syncGenerationRef.current) return "failed";
      if (!root || permission !== "granted") {
        setAutoSyncActive(false);
        return "unavailable";
      }
      setAutoSyncActive(true);
      const { handle } = await findPanelFolder(root);
      // Sem leitura anterior nesta aba (o leitor de Excel ainda não tinha carregado na abertura,
      // por exemplo) a referência é "nada carregado", e a primeira conferência faz a leitura.
      const loadedSignature = folderSignatureRef.current ?? "";
      const change = await detectStableFolderChange({
        loadedSignature,
        scan: async () => {
          const files = await collectDirectoryFiles(handle, region);
          return { files, signature: folderSignature(files) };
        },
        wait: (ms) => new Promise<void>((resolve) => window.setTimeout(resolve, ms)),
        settleMs: FOLDER_SETTLE_MS,
      });
      if (generation !== syncGenerationRef.current) return "failed";
      if (change.status === "unchanged") return "unchanged";
      if (change.status === "unstable") return "deferred";
      // Trocou de região enquanto conferia: este painel ficou escondido e não lê agora.
      if (!visibleRef.current) return "deferred";
      const result = await loadFiles(change.scan.files, {
        rootName: handle.name,
        background: true,
      });
      if (generation !== syncGenerationRef.current || !result.ok) return "failed";
      if (trigger === "poll" && result.changed) await publishSharedUpdate();
      return "synced";
    } catch (error) {
      if (PastaDoPainel.sumiu(error)) panelFolder = null; // a próxima conferência procura a pasta de novo
      return "failed";
    } finally {
      if (generation === syncGenerationRef.current) {
        autoSyncBusyRef.current = false;
      }
    }
  }

  // As duas conferências usam refs para manter um único intervalo durante a sessão: a função mais
  // recente fica em autoSyncRef (atribuída a cada render, antes dos efeitos que a chamam).
  useEffect(() => {
    busyRef.current = loading || exportingPdf || exportingExcel;
  }, [loading, exportingPdf, exportingExcel]);
  useEffect(() => {
    autoSyncRef.current = autoSyncFolder;
  });

  useEffect(() => {
    let active = true;
    const check = () => {
      if (active && visibleRef.current) void checkSharedUpdate();
    };
    check();
    const timer = window.setInterval(check, 20_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
    // A verificação usa refs para manter um único intervalo durante a sessão.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sem a permissão salva, o navegador só a pede num clique: vale o botão "Carregar a pasta" ou o primeiro clique em
  // qualquer lugar da página (menos em links e campos). Só o painel da região na tela escuta.
  useEffect(() => {
    updateDashboardRef.current = updateDashboard;
  });
  const waitingClick = visible && folderNotice?.kind === "click";
  useEffect(() => {
    if (!waitingClick) return;
    const load = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (target?.closest("a, input, select, textarea, label, [data-pasta-carregar], [data-pasta-atualizar]")) return;
      document.removeEventListener("click", load, true);
      void updateDashboardRef.current();
    };
    document.addEventListener("click", load, true);
    return () => document.removeEventListener("click", load, true);
  }, [waitingClick]);
  // O aviso "Pasta do painel encontrada" some sozinho; o de pasta não encontrada fica.
  useEffect(() => {
    if (folderNotice?.kind !== "found" || !folderNotice.text.startsWith("Pasta do painel encontrada")) return;
    const timer = window.setTimeout(() => setFolderNotice(null), 8_000);
    return () => window.clearTimeout(timer);
  }, [folderNotice]);

  // Conferência periódica da pasta (a cada minuto, e ao voltar para a aba ou para a janela).
  useEffect(() => {
    let active = true;
    let lastRun = 0;
    const run = () => {
      if (!active) return;
      const now = Date.now();
      if (now - lastRun < FOLDER_MIN_GAP_MS) return;
      lastRun = now;
      void autoSyncRef.current("poll");
    };
    const timer = window.setInterval(run, FOLDER_POLL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", run);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", run);
    };
  }, []);

  function commitMatriculaEdits(next: MatriculaEdits) {
    matriculaEditsRef.current = next;
    matriculaEditsVersionRef.current += 1;
    // Escondido, o painel não refaz as contas agora: a troca entra quando ele aparecer.
    if (visibleRef.current) setMatriculaEdits(next);
    else pendingMatriculaEditsRef.current = true;
    saveCachedMatriculaEdits(next);
  }
  // Busca as trocas no servidor (as de todo mundo), junta com as feitas aqui que ainda não chegaram lá e
  // reenvia essas. Sem servidor, fica o que já está no navegador.
  async function syncMatriculaEdits() {
    const versionAtStart = matriculaEditsVersionRef.current;
    const server = await fetchSharedMatriculaEdits();
    if (!server) return;
    let merged = mergeSharedMatriculaEdits(server, matriculaEditsRef.current);
    for (const [original, edit] of Object.entries(merged)) {
      if (!edit.pending) continue;
      const saved = await saveSharedMatriculaEdit(original, edit.real);
      if (saved) merged = mergeSharedMatriculaEdits(saved, merged);
    }
    // Se houve troca ou desfazer aqui enquanto isto rodava, a leitura (que começou antes) está velha: a próxima
    // conferência, em 30 s, traz o estado certo.
    if (matriculaEditsVersionRef.current !== versionAtStart) return;
    if (JSON.stringify(merged) !== JSON.stringify(matriculaEditsRef.current))
      commitMatriculaEdits(merged);
  }
  async function saveMatriculaEdit(original: string, real: string) {
    const saved = await saveSharedMatriculaEdit(original, real);
    if (saved) {
      setMatriculaEditMessage(null);
      commitMatriculaEdits(
        mergeSharedMatriculaEdits(saved, matriculaEditsRef.current),
      );
      return true;
    }
    commitMatriculaEdits({
      ...matriculaEditsRef.current,
      [original]: {
        real,
        updatedAt: new Date().toISOString(),
        updatedBy: "Neste navegador",
        pending: true,
      },
    });
    setMatriculaEditMessage(
      "O servidor não respondeu: a troca vale só neste navegador por enquanto e será enviada sozinha quando ele voltar.",
    );
    return true;
  }
  async function undoMatriculaEdit(original: string) {
    if (matriculaEditsRef.current[original]?.pending) {
      const { [original]: _removed, ...rest } = matriculaEditsRef.current;
      void _removed;
      commitMatriculaEdits(rest);
      return true;
    }
    const saved = await removeSharedMatriculaEdit(original);
    if (!saved) {
      setMatriculaEditMessage(
        "Não consegui desfazer a troca: o servidor não respondeu. Tente de novo em instantes.",
      );
      return false;
    }
    setMatriculaEditMessage(null);
    commitMatriculaEdits(
      mergeSharedMatriculaEdits(saved, matriculaEditsRef.current),
    );
    return true;
  }
  useEffect(() => {
    syncMatriculaEditsRef.current = syncMatriculaEdits;
  });
  useEffect(() => {
    let active = true;
    // O navegador abre já com as últimas trocas conhecidas; o servidor atualiza em seguida e a cada 30 s.
    matriculaEditsRef.current = loadCachedMatriculaEdits();
    const first = window.setTimeout(() => {
      if (active) setMatriculaEdits(matriculaEditsRef.current);
    }, 0);
    const sync = () => {
      if (active && visibleRef.current) void syncMatriculaEditsRef.current();
    };
    sync();
    const timer = window.setInterval(sync, MATRICULA_EDITS_POLL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") sync();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);
  // As linhas do Forms e do Field com a matrícula provisória já trocada: é DAQUI que saem todas as contas,
  // então a troca vale em todas as abas, nos PDFs e nos Excel.
  const matriculaTargets = useMemo(
    () => matriculaEditTargets(matriculaEdits),
    [matriculaEdits],
  );
  const editedActivities = useMemo(
    () => applyMatriculaEdits(store.activities, matriculaTargets, MATRICULA_COLUMN_KEYS),
    [store.activities, matriculaTargets],
  );
  const editedForms = useMemo(
    () => applyMatriculaEdits(store.forms, matriculaTargets, MATRICULA_COLUMN_KEYS),
    [store.forms, matriculaTargets],
  );
  // A caixa de troca lê as linhas como vieram dos arquivos (antes da troca) para a 926 já trocada continuar
  // na lista e dar para desfazer.
  const provisionalSales = useMemo(
    () => collectProvisionalVcgSales(store.activities, store.forms),
    [store.activities, store.forms],
  );
  const provisionalEditor = useMemo(() => {
    const present = new Set(provisionalSales.pending.map((entry) => entry.matricula));
    return {
      pending: provisionalSales.pending.filter((entry) => !matriculaEdits[entry.matricula]),
      edited: provisionalSales.pending
        .filter((entry) => matriculaEdits[entry.matricula])
        .map((entry) => ({ ...entry, edit: matriculaEdits[entry.matricula] })),
      unused: Object.entries(matriculaEdits)
        .filter(([original]) => !present.has(original))
        .map(([original, edit]) => ({ original, edit })),
      realOriginals: Object.fromEntries(originalsByReal(matriculaEdits)),
    };
  }, [provisionalSales, matriculaEdits]);

  // O preparo das fontes depende somente dos arquivos carregados. Mantê-lo
  // separado impede que cada clique em mês, cidade, frente ou dia refaça os
  // cruzamentos mais pesados do painel.
  const prepared = useMemo(() => {
    // O Consulta Cliente é a fotografia da base comercial. Indexado pela
    // matrícula, ele responde as duas perguntas que o Forms e o Field não
    // sabem responder: esta ligação fatura, e ela já foi tratada.
    const consultaClienteByConnection = new Map<string, ConsultaClienteRecord>();
    // A matrícula em mais de um arquivo vale pelo arquivo modificado por último (a mesma regra
    // das atividades repetidas); no empate, a primeira linha, como sempre foi.
    const consultaClienteModified = new Map<string, number>();
    store.consultaCliente.forEach((row) => {
      const key = connectionKey(val(row, "N° da Ligação", "N da Ligacao"));
      if (!key) return;
      const modified = numeric(row.__FILE_MODIFIED);
      if (
        consultaClienteByConnection.has(key) &&
        (consultaClienteModified.get(key) ?? 0) >= modified
      )
        return;
      consultaClienteModified.set(key, modified);
      consultaClienteByConnection.set(key, {
        subCategory: canonicalSubCategory(
          norm(val(row, "Sub-Categoria", "Sub Categoria")),
        ),
        connectionStatus: norm(
          val(row, "Situação da Ligação", "Situacao da Ligacao"),
        ),
        city: text(row, "Localidade"),
        customerName: text(row, "Nome do Cliente"),
        installedAt: parseDate(val(row, "Instalado em")),
        hasMeter: Boolean(text(row, "N° do Medidor", "N do Medidor")),
      });
    });
    // As localidades que a base cobre. Fora delas o painel NÃO pode
    // reclassificar nada: a ausência da matrícula ali não significa que ela
    // não exista, significa que a consulta não alcança aquela cidade.
    // Quantas matrículas da base inteira estão sem cadastro. É a régua que dá
    // sentido ao número da conversão: sozinho, "18 de 20 cadastradas" não diz
    // se foi o VCG que fez ou se a cidade toda já é assim.
    const consultaClienteTotal = consultaClienteByConnection.size;
    const consultaClienteWithoutRegistration = [
      ...consultaClienteByConnection.values(),
    ].filter((item) => !isValidImplantationCustomerName(item.customerName))
      .length;
    const consultaClienteCities = new Set(
      [...consultaClienteByConnection.values()]
        .map((item) => norm(item.city))
        .filter(Boolean),
    );
    const cadastroCityByConnection = new Map<string, string>();
    const cadastroCategoryByConnection = new Map<string, string>();
    store.cadastro.forEach((row) => {
      const key = connectionKey(
        val(row, "NUM_LIGACAO", "Nº Ligação", "Numero Ligacao"),
      );
      const registeredCity = interiorCityFromRow(
        row,
        "CIDADE",
        "Cidade",
        "Localidade",
      );
      if (key && isInteriorCity(registeredCity))
        cadastroCityByConnection.set(key, interiorCityLabel(registeredCity));
      const registeredCategory = text(
        row,
        "CATEGORIA",
        "Categoria",
        "Categoria Atual",
        "Categoria da Ligação",
        "Categoria Ligação",
      );
      if (key && registeredCategory)
        cadastroCategoryByConnection.set(key, registeredCategory);
    });
    const dedupedActivities = deduplicateActivities(
      editedActivities.filter((row) => isInteriorCity(activityCity(row))),
    );
    // As matrículas com desdobro seguem nas vendas faturáveis; o carimbo vai nas
    // linhas e o conjunto nos Forms, só para contar quantas são.
    const desdobroConnections = connectionsWithDesdobro(dedupedActivities);
    const scopedActivities = markDesdobroMatriculas(
      dedupedActivities,
      desdobroConnections,
    );
    const customerCandidatesByConnection = new Map<
      string,
      CustomerNameCandidate[]
    >();
    const customerCandidateKeysByConnection = new Map<string, Set<string>>();
    const addCustomerCandidate = (
      connection: string,
      name: unknown,
      source: string,
    ) => {
      const customerName = String(name ?? "").trim();
      if (!connection || !customerName) return;
      const candidates = customerCandidatesByConnection.get(connection) ?? [];
      const candidateKeys =
        customerCandidateKeysByConnection.get(connection) ?? new Set<string>();
      const candidateKey = `${norm(customerName)}|${source}`;
      if (!candidateKeys.has(candidateKey)) {
        candidates.push({ name: customerName, source });
        candidateKeys.add(candidateKey);
      }
      customerCandidatesByConnection.set(connection, candidates);
      customerCandidateKeysByConnection.set(connection, candidateKeys);
    };
    store.cadastro.forEach((row) => {
      const connection = connectionKey(
        val(row, "NUM_LIGACAO", "Nº Ligação", "Numero Ligacao"),
      );
      addCustomerCandidate(
        connection,
        val(
          row,
          "NOM_CLIENTE",
          "NOME_CLIENTE",
          "Nome Cliente",
          "Nome do Cliente",
          "Cliente",
        ),
        "Cadastro",
      );
    });
    store.billing.forEach((row) => {
      const connection = connectionKey(
        val(
          row,
          "Nº Ligação",
          "Numero Ligacao",
          "N. da Ligacao",
          "N da Ligacao",
          "NUM_LIGACAO",
        ),
      );
      addCustomerCandidate(
        connection,
        val(row, "Nome Cliente", "Nome do Cliente", "NOM_CLIENTE"),
        isServiceAvulsoBillingRow(row)
          ? "Serviço Avulso"
          : "Base de faturamento",
      );
    });
    scopedActivities.forEach((row) => {
      const connection = implantationMatricula(row);
      addCustomerCandidate(
        connection,
        val(
          row,
          "Nome do proprietário ou inquilino?",
          "Nome do proprietario ou inquilino",
          "Nome do proprietário",
          "Nome do inquilino",
          "Nome Cliente",
          "Nome do Cliente",
        ),
        "Atividades · cliente informado",
      );
      addCustomerCandidate(
        connection,
        val(row, "Nome do Solicitante"),
        "Atividades · solicitante",
      );
    });
    const implantationFrontsByConnection = new Map<string, Set<string>>();
    const implantationDatesByFrontConnection = new Map<string, Date[]>();
    scopedActivities.filter(isImplantation).forEach((row) => {
      const connection = implantationMatricula(row);
      if (!connection) return;
      const fronts = implantationFrontsByConnection.get(connection) ?? new Set();
      fronts.add(activityFront(row));
      implantationFrontsByConnection.set(connection, fronts);
      const groupedFront = activityFront(row).includes("VCG")
          ? "VCG"
          : "Serviços",
        date = activityDate(row),
        key = `${groupedFront}|${connection}`;
      if (date)
        implantationDatesByFrontConnection.set(key, [
          ...(implantationDatesByFrontConnection.get(key) ?? []),
          date,
        ]);
    });
    const serviceAvulsoCandidates = store.billing.filter(
      (row) =>
        isServiceAvulsoBillingRow(row) &&
        isWaterImplantationCharge(row) &&
        isInteriorCity(val(row, "Nome da Localidade")),
    );
    // O CSV Serviço Avulso é a fonte oficial do valor. Arquivos auxiliares
    // podem conter exatamente as mesmas linhas e não devem duplicar o total.
    // Havendo mais de um snapshot do Serviço Avulso para a mesma referência,
    // utiliza-se somente o arquivo mais recente; todas as linhas físicas desse
    // arquivo permanecem válidas, inclusive matrículas e valores repetidos.
    //
    // Água e esgoto saem do MESMO arquivo, separados só pela rubrica, então a
    // escolha do snapshot é a mesma para os dois. Ela vive aqui numa função só:
    // reescrevê-la para o esgoto era a forma garantida de as duas divergirem
    // depois, e o erro que ela evita — somar dois snapshots do mesmo mês —
    // dobra o faturamento sem nenhum aviso na tela.
    const latestServiceAvulsoSnapshot = (candidates: Row[]) => {
      const named = candidates.filter((row) =>
        norm(row.__FILE).includes("SERVICO AVULSO"),
      );
      const pool = named.length ? named : candidates;
      const latestByPeriod = new Map<
        string,
        { file: string; modified: number }
      >();
      pool.forEach((row) => {
        const period =
            referenceMonthKey(val(row, "Referencia de Leitura")) ||
            "SEM PERIODO",
          file = String(row.__FILE ?? "SEM ARQUIVO"),
          modified = numeric(row.__FILE_MODIFIED),
          current = latestByPeriod.get(period);
        if (
          !current ||
          modified > current.modified ||
          (modified === current.modified && file.localeCompare(current.file) > 0)
        )
          latestByPeriod.set(period, { file, modified });
      });
      return {
        pool,
        rows: pool.filter((row) => {
          const period =
              referenceMonthKey(val(row, "Referencia de Leitura")) ||
              "SEM PERIODO",
            selected = latestByPeriod.get(period);
          return selected?.file === String(row.__FILE ?? "SEM ARQUIVO");
        }),
      };
    };
    const waterSnapshot = latestServiceAvulsoSnapshot(serviceAvulsoCandidates);
    const serviceAvulsoRows = waterSnapshot.rows;
    const serviceAvulsoSourceFiles = [
      ...new Set(serviceAvulsoRows.map((row) => String(row.__FILE ?? ""))),
    ].filter(Boolean);
    const serviceAvulsoIgnoredRows = Math.max(
      0,
      serviceAvulsoCandidates.length - serviceAvulsoRows.length,
    );

    // Cobrança de outro serviço do Serviço Avulso (religação, corte...): não é
    // ligação de água e não faz a matrícula faturada, mas explica por que ela
    // aparece lá — e a pessoa que confere precisa ver. Só entram os arquivos que a
    // água usa (o snapshot mais recente de cada referência), para não repetir
    // linha de um arquivo substituído.
    const serviceAvulsoFiles = new Set(serviceAvulsoSourceFiles);
    const otherServiceChargesByConnection = new Map<string, string[]>();
    store.billing.forEach((row) => {
      if (
        !isServiceAvulsoBillingRow(row) ||
        isWaterImplantationCharge(row) ||
        !serviceAvulsoFiles.has(String(row.__FILE ?? "")) ||
        !isInteriorCity(val(row, "Nome da Localidade"))
      )
        return;
      const connection = serviceAvulsoConnection(row);
      if (!connection) return;
      otherServiceChargesByConnection.set(connection, [
        ...(otherServiceChargesByConnection.get(connection) ?? []),
        `${String(val(row, "Rubrica") ?? "").trim()} · ${String(
          val(row, "Referencia de Leitura") ?? "",
        )} · ${brCurrency(numeric(val(row, "Valor Parcela")))}`,
      ]);
    });

    const otherChannelRows = uniqueRows(
      store.attendance.filter(isOtherChannelAttendanceRow),
      attendanceKey,
    );
    // Os pedidos de Outros canais da região, executados ou não: a base dos pendentes do cartão (buildOtherChannelPending).
    // Só na Leste (pedido do usuário, 10/12/2026: "Retire essa atualização de vendas de outros canais da árvore e do pdf.
    // Não vamos implementar agora. E, na leste, coloque vendas de outros canais com essa atualização"): na Lagos a lista
    // fica vazia, então o cartão e o PDF da Lagos voltam a ser os de antes dos pendentes.
    const otherChannelRequestRows =
      ACTIVE_REGION === "leste" ? store.attendance.filter(isOtherChannelRequestRow) : [];
    const rawBillingByConnection = new Map<string, Row[]>();
    const rawBillingByTrimmedConnection = new Map<string, Row[]>();
    store.billing.forEach((row) => {
      const connection = connectionKey(
        val(
          row,
          "Nº Ligação",
          "Numero Ligacao",
          "N. da Ligacao",
          "N da Ligacao",
          "NUM_LIGACAO",
        ),
      );
      if (!connection) return;
      rawBillingByConnection.set(connection, [
        ...(rawBillingByConnection.get(connection) ?? []),
        row,
      ]);
      // Índice auxiliar para detectar dígito verificador sobrando de um dos
      // lados: "109900023" na atividade contra "1099000239" no faturamento.
      const trimmed = connection.slice(0, -1);
      if (trimmed)
        rawBillingByTrimmedConnection.set(trimmed, [
          ...(rawBillingByTrimmedConnection.get(trimmed) ?? []),
          row,
        ]);
    });
    const eligibleBillingRows = store.billing.filter((row) => {
      const department = norm(val(row, "Nome Departamento", "Departamento")),
        requestType = norm(val(row, "Tipo de Solicitação"));
      return (
        norm(val(row, "Ocorrência Encerramento", "OCORRENCIA_ENCERRAMENTO")) ===
          "0 EXECUTADO" &&
        ["IMPLANTACAO DE LIGACAO AGUA", "VEM COM A GENTE"].includes(
          department,
        ) &&
        requestType.includes("IMPLANTACAO DE LIGACAO DE AGUA")
      );
    });
    const allConsolidatedBilling = consolidateImplantationBillingRows(
        eligibleBillingRows,
      ),
      billingByFrontConnection = implantationBillingByFrontConnection(
        allConsolidatedBilling,
      ),
      serviceAvulsoByConnection =
        serviceAvulsoValueByConnection(serviceAvulsoRows);
    // As mesmas bases de cobrança, cortadas na referência de cada mês: é com elas
    // que a situação das implantações de um mês é decidida.
    const billingThroughCache = new Map<
      string,
      {
        serviceAvulso: Map<string, number>;
        legacy: Map<string, ImplantationBillingMatch>;
      }
    >();
    const billingThrough = (through: string) => {
      const cached = billingThroughCache.get(through);
      if (cached) return cached;
      const maps = {
        serviceAvulso: serviceAvulsoThroughMonth(serviceAvulsoRows, through),
        legacy: legacyBillingThroughMonth(allConsolidatedBilling, through),
      };
      billingThroughCache.set(through, maps);
      return maps;
    };
    const billedEver = billedConnectionSet(
      serviceAvulsoByConnection,
      billingByFrontConnection,
    );
    const scopedForms = markUnprovenRegistrations(
      deduplicateForms(editedForms),
      scopedActivities,
      consultaClienteByConnection,
      new Set([
        ...billedEver,
        ...socialConnectionSet(scopedActivities, cadastroCategoryByConnection),
      ]),
    );
    // As matrículas cobradas, mas só em referência posterior ao mês.
    const billedLaterThrough = (through: string) => {
      const maps = billingThrough(through),
        billedByThen = billedConnectionSet(maps.serviceAvulso, maps.legacy);
      return new Set([...billedEver].filter((item) => !billedByThen.has(item)));
    };
    const implantationRowsByMonth = new Map<string, Row[]>();
    scopedActivities.filter(isImplantation).forEach((row) => {
      const period = monthKey(activityDate(row));
      if (!period) return;
      implantationRowsByMonth.set(period, [
        ...(implantationRowsByMonth.get(period) ?? []),
        row,
      ]);
    });
    const closedImplantationCandidates = new Map<
      string,
      ClosedImplantationRecord[]
    >();
    const billedLaterByMonth = new Map<string, Set<string>>();
    implantationRowsByMonth.forEach((rows, period) => {
      const through = billingThrough(period);
      billedLaterByMonth.set(period, billedLaterThrough(period));
      closedImplantationCandidates.set(
        period,
        buildRealizedImplantationRecords(
          rows,
          through.legacy,
          through.serviceAvulso,
          customerCandidatesByConnection,
          cadastroCategoryByConnection,
          cadastroCityByConnection,
          consultaClienteByConnection,
        ).map(toClosedImplantationRecord),
      );
    });
    // Das pastas de termos da Leste, quando a pasta compartilhada do mesmo tipo existe, só entram os termos de Paquetá (o
    // resto vem da pasta compartilhada, como desde 07/12/2026; lib/regions.ts, lesteTermRows).
    const termStatusRows = lesteTermRows(store.termStatus, PAQUETA_TERM_FLAG);
    // Faturamento dos termos (30/12/2026): nos meses que têm Serviço Avulso, vale o Serviço Avulso (rubricas de termo,
    // lib/term-billing-rubrics.ts); o Faturamento Termos segue só nos meses sem arquivo do Serviço Avulso.
    const serviceAvulsoMonths = new Set(
      store.billing
        .filter(isServiceAvulsoBillingRow)
        .map((row) => referenceMonthKey(val(row, "Referencia de Leitura")))
        .filter(Boolean),
    );
    const termBillingRowsRead = lesteTermRows(store.termBilling, PAQUETA_TERM_FLAG).filter(
      (row) => !serviceAvulsoMonths.has(monthKey(termBillingDate(row))),
    );
    const termChargeSnapshot = latestServiceAvulsoSnapshot(
      store.billing.filter(
        (row) =>
          isServiceAvulsoBillingRow(row) &&
          isTermBillingRubric(val(row, "Rubrica")) &&
          isInteriorCity(val(row, "Nome da Localidade")),
      ),
    );
    const casesFromActivities = buildTermCases(
      scopedActivities,
      termStatusRows,
      termBillingRowsRead,
      store.termReference,
      NON_BILLING_TERM_OS,
    );
    const termCharges = assignTermCharges(
      groupTermCharges(
        termChargeSnapshot.rows.map((row) => ({
          connection: serviceAvulsoConnection(row),
          month: referenceMonthKey(val(row, "Referencia de Leitura")),
          value: numeric(val(row, "Valor Parcela")),
          city: interiorCityFromRow(row, "Nome da Localidade"),
          rubric: String(val(row, "Rubrica") ?? "").trim(),
          file: String(row.__FILE ?? ""),
        })),
      ),
      casesFromActivities,
    );
    // O Serviço Avulso não traz o dia da cobrança: a data é o dia 1 da referência (cai no mesmo mês também no ciclo
    // 21 a 20), e o prazo em dias fica sem valor.
    const chargeDate = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1);
    const serviceAvulsoTermRows: Row[] = termCharges.rows.map(({ charge, term }) => ({
      "N O S": term?.os ?? "",
      MATRICULA: charge.connection,
      "DATA NEGOCIACAO": chargeDate(charge.month),
      TOTAL: charge.value,
      CIDADE: charge.city,
      RUBRICA: charge.rubrics.join(" · "),
      __SERVICO_AVULSO: charge.month,
      __FILE: charge.files.join(" · "),
    }));
    const allTermCases = applyCommissionPlacement(
      casesFromActivities.map((term) => {
        const charge = termCharges.billedTerms.get(term);
        if (!charge) return term;
        return {
          ...term,
          negotiation: chargeDate(charge.month),
          billed: true,
          days: null,
          range: "Faturado",
          value: charge.value,
          billingSourceFiles: charge.files.join(" · "),
        };
      }),
      buildCommissionIndex(store.termCommission),
    );
    const termBillingCandidates = termBillingRowsRead.filter(
      (row) => termBillingDate(row) && isInteriorCity(termBillingCity(row)),
    );
    const latestTermBillingSourceByPeriod = new Map<
      string,
      { source: string; modified: number }
    >();
    // O faturamento de cada mês vem do arquivo mais novo daquele mês; os termos de Paquetá (que vêm de outra pasta) têm a
    // escolha deles, para o arquivo de Paquetá não tomar o lugar do arquivo das outras cidades (nem o contrário).
    const termBillingPeriodKey = (row: Row) =>
      (monthKey(termBillingDate(row)) || "SEM PERIODO") + (row[PAQUETA_TERM_FLAG] === true ? "|PAQUETA" : "");
    termBillingCandidates.forEach((row) => {
      const period = termBillingPeriodKey(row),
        source = String(row.__PATH ?? row.__FILE ?? "SEM ARQUIVO"),
        modified = numeric(row.__FILE_MODIFIED),
        current = latestTermBillingSourceByPeriod.get(period);
      if (
        !current ||
        modified > current.modified ||
        (modified === current.modified && source.localeCompare(current.source) > 0)
      )
        latestTermBillingSourceByPeriod.set(period, { source, modified });
    });
    const historicalTermBillingRows = termBillingCandidates.filter((row) => {
      const period = termBillingPeriodKey(row),
        selected = latestTermBillingSourceByPeriod.get(period),
        source = String(row.__PATH ?? row.__FILE ?? "SEM ARQUIVO");
      return selected?.source === source;
    });
    const scopedTermBillingRows = [...historicalTermBillingRows, ...serviceAvulsoTermRows];
    const termBillingSourceFiles = [
      ...new Set(scopedTermBillingRows.map((row) => String(row.__FILE ?? ""))),
    ].filter(Boolean);
    const termBillingIgnoredRows = Math.max(
      0,
      termBillingCandidates.length - historicalTermBillingRows.length,
    );
    const scopedTermsAll = termRecords(termStatusRows)
      .map((row) => ({
        ...row,
        city:
          row.city ||
          cadastroCityByConnection.get(connectionKey(row.matricula)) ||
          "",
      }))
      .filter((row) => !row.city || isInteriorCity(row.city));
    const goalEntries = goalEntriesFromRows(store.goals);
    const months = new Set<string>();
    scopedActivities.forEach((row) => {
      const key = monthKey(activityDate(row));
      if (key) months.add(key);
    });
    scopedForms.forEach((row) => {
      const key = monthKey(formDate(row));
      if (key) months.add(key);
    });
    scopedTermsAll.forEach((row) => {
      const key = monthKey(row.notification);
      if (key) months.add(key);
    });
    scopedTermBillingRows.forEach((row) => {
      const key = monthKey(termBillingDate(row));
      if (key) months.add(key);
    });
    allTermCases.forEach((row) => {
      const key = monthKey(row.application ?? row.notification);
      if (key) months.add(key);
    });
    serviceAvulsoRows.forEach((row) => {
      const key = referenceMonthKey(val(row, "Referencia de Leitura"));
      if (key) months.add(key);
    });
    const monthOptions = [...months].sort().reverse();
    const cityOptions = [...INTERIOR_CITY_LABELS];
    const frontOptions = [
      ...new Set(scopedActivities.map(activityFront)),
    ].sort();
    const lastActivity =
      editedActivities
        .map(activityDate)
        .filter(Boolean)
        .sort((a, b) => Number(b) - Number(a))[0] ?? null;
    const lastForms =
      scopedForms
        .map(formDate)
        .filter(Boolean)
        .sort((a, b) => Number(b) - Number(a))[0] ?? null;
    const criticalInvalid = editedActivities.filter(
      (row) =>
        !activityDate(row) ||
        !activityTeam(row) ||
        !activityStatus(row) ||
        !activityType(row),
    ).length;
    const duplicates = Math.max(
      0,
      editedActivities.length - deduplicateActivities(editedActivities).length,
    );
    return {
      consultaClienteByConnection,
      consultaClienteCities,
      consultaClienteTotal,
      consultaClienteWithoutRegistration,
      cadastroCityByConnection,
      cadastroCategoryByConnection,
      customerCandidatesByConnection,
      scopedActivities,
      scopedForms,
      desdobroConnections,
      implantationFrontsByConnection,
      implantationDatesByFrontConnection,
      serviceAvulsoRows,
      serviceAvulsoSourceFiles,
      serviceAvulsoIgnoredRows,
      otherServiceChargesByConnection,
      otherChannelRows,
      otherChannelRequestRows,
      eligibleBillingRows,
      billingByFrontConnection,
      serviceAvulsoByConnection,
      closedImplantationCandidates,
      billedLaterByMonth,
      billingThrough,
      billedLaterThrough,
      allTermCases,
      scopedTermBillingRows,
      termBillingSourceFiles,
      termBillingIgnoredRows,
      scopedTermsAll,
      goalEntries,
      goalsLoaded: store.goals.length > 0,
      months,
      monthOptions,
      cityOptions,
      frontOptions,
      lastActivity,
      lastForms,
      criticalInvalid,
      duplicates,
      rawBillingByConnection,
      rawBillingByTrimmedConnection,
    };
  }, [store, editedActivities, editedForms]);

  // Trocar o mês (ou outro filtro) refaz todas as contas do painel, e isso leva alguns segundos com o ano inteiro
  // carregado. Pedido do usuário (03/12/2026): "Quando mudo o mês no filtro demora a mudar a tela. Coloque uma mensagem
  // grande dizendo 'Carregando Dados'". O filtro escolhido (filters) muda na hora; as contas (model) usam a versão
  // "atrasada" (useDeferredValue), que o React calcula depois de já ter mostrado a tela com o aviso "Carregando dados".
  // Os dados e os filtros vão juntos: quando chega uma leitura nova que também troca o mês, as contas são feitas uma vez
  // só, já com os dois novos (antes eram duas: uma com os dados novos e o mês velho, outra com o mês novo).
  const modelInputs = useMemo(() => ({ prepared, filters }), [prepared, filters]);
  const shownInputs = useDeferredValue(modelInputs);
  const recalculating = shownInputs !== modelInputs;
  const { month, city, front, day, vcgDay } = shownInputs.filters;

  useEffect(() => {
    activateRegion(region);
    if (
      !store.rootName ||
      closedImplantationRoot !== store.rootName ||
      !prepared.monthOptions.length
    )
      return;
    const timestamp = new Date().toISOString();
    const next = { ...closedImplantationSnapshots };
    let changed = false;
    prepared.monthOptions.filter((key) => isClosedMonth(key)).forEach((key) => {
      const currentRecords =
          prepared.closedImplantationCandidates.get(key) ?? [],
        stored = next[key],
        // Um snapshot vazio não congela coorte nenhuma — só esconde o mês,
        // porque a partir dele o painel para de olhar o dado ao vivo e o
        // merge abaixo nunca acrescenta registro que apareça depois. Ele
        // aparece quando a captura roda antes de a base do mês estar
        // carregada (uma leitura interrompida no meio, por exemplo), então
        // é tratado como "ainda não capturado" e regravado quando houver o
        // que capturar.
        existing = stored?.records.length ? stored : undefined;
      if (!currentRecords.length) return;
      if (!existing) {
        next[key] = {
          version: CLOSED_IMPLANTATION_STORAGE_VERSION,
          month: key,
          capturedAt: timestamp,
          updatedAt: timestamp,
          records: currentRecords,
        };
        changed = true;
        return;
      }
      const merged = mergeClosedImplantationSnapshot(
        existing,
        currentRecords,
        prepared.billedLaterByMonth.get(key),
      );
      if (merged !== existing) {
        next[key] = merged;
        changed = true;
      }
    });
    if (!changed) return;
    saveClosedImplantationSnapshots(store.rootName, next, region);
    const updateTimer = window.setTimeout(
      () => setClosedImplantationSnapshots(next),
      0,
    );
    return () => window.clearTimeout(updateTimer);
  }, [
    closedImplantationRoot,
    closedImplantationSnapshots,
    prepared,
    region,
    store.rootName,
  ]);

  const model = useMemo(() => {
    const {
      consultaClienteByConnection,
      consultaClienteCities,
      consultaClienteTotal,
      consultaClienteWithoutRegistration,
      cadastroCityByConnection,
      cadastroCategoryByConnection,
      customerCandidatesByConnection,
      scopedActivities,
      scopedForms,
      desdobroConnections,
      implantationFrontsByConnection,
      implantationDatesByFrontConnection,
      serviceAvulsoRows,
      serviceAvulsoSourceFiles,
      serviceAvulsoIgnoredRows,
      otherServiceChargesByConnection,
      otherChannelRows,
      otherChannelRequestRows,
      eligibleBillingRows,
      billingByFrontConnection,
      serviceAvulsoByConnection,
      billingThrough,
      billedLaterThrough,
      allTermCases,
      scopedTermBillingRows,
      termBillingSourceFiles,
      termBillingIgnoredRows,
      scopedTermsAll,
      goalEntries,
      goalsLoaded,
      months,
      monthOptions,
      cityOptions,
      frontOptions,
      lastActivity,
      lastForms,
      criticalInvalid,
      duplicates,
      rawBillingByConnection,
      rawBillingByTrimmedConnection,
    } = shownInputs.prepared;
    // Um snapshot sem nenhum registro nunca é uma coorte legítima: significa
    // que a captura aconteceu antes de a base daquele mês estar carregada
    // (uma leitura interrompida no meio, por exemplo). Como a coorte fechada
    // substitui inteiramente o dado ao vivo, tratá-lo como válido zeraria o
    // mês para sempre — o merge só percorre os registros já gravados e nunca
    // acrescenta os que aparecerem depois. Ignorá-lo devolve o dado real e
    // deixa a captura acontecer de novo, agora com a base completa.
    const storedClosedImplantationSnapshot =
      closedImplantationRoot === store.rootName &&
      month !== "all" &&
      isClosedMonth(month)
        ? closedImplantationSnapshots[month]
        : undefined;
    const closedImplantationSnapshot =
      storedClosedImplantationSnapshot?.records.length
        ? storedClosedImplantationSnapshot
        : undefined;
    const selectedClosedImplantationRecords =
      closedImplantationSnapshot?.records.filter(
        (record) =>
          (city === "all" || norm(record.city) === norm(city)) &&
          (front === "all" || record.sourceFront === front) &&
          (day === "all" ||
            dateKey(parseDate(record.activityDate)) === day),
      ) ?? [];
    // "*_InScope" mantém apenas o recorte de mês/cidade/frente — serve de
    // base para o filtro de dia (que reduz ainda mais) e para calcular as
    // opções do próprio seletor de dia, que não pode encolher conforme o
    // dia já escolhido.
    const activitiesInScope = scopedActivities.filter(
      (row) =>
        (month === "all" || monthKey(activityDate(row)) === month) &&
        (city === "all" || norm(activityCity(row)) === norm(city)) &&
        (front === "all" || activityFront(row) === front),
    );
    const activities = activitiesInScope.filter(
      (row) => day === "all" || dateKey(activityDate(row)) === day,
    );
    // Aba "Cadastro Comercial e VCG" (só na Leste, só na tela; 22/12/2026): mês e cidade do filtro, sem frente nem dia.
    const cadastroLeste =
      ACTIVE_REGION === "leste"
        ? buildCadastroLeste(
            scopedActivities
              .filter(
                (row) =>
                  (month === "all" || monthKey(activityDate(row)) === month) &&
                  (city === "all" || norm(activityCity(row)) === norm(city)),
              )
              .map((row) => ({
                team: activityTeam(row),
                code: activityCode(row),
                status: activityStatus(row),
                date: activityDate(row),
                connection: connectionKey(text(row, "Matrícula", "Matricula")),
              })),
          )
        : [];
    const resolvedFormCity = (row: Row) =>
      interiorCityFromRow(
        row,
        "Cidade",
        "CIDADE",
        "Localidade",
        "LOCALIDADE",
      ) ||
      cadastroCityByConnection.get(formMatricula(row)) ||
      "";
    const generalFormsInScope = scopedForms.filter(
      (row) =>
        (month === "all" || monthKey(formDate(row)) === month) &&
        (city === "all" || norm(resolvedFormCity(row)) === norm(city)) &&
        (front === "all" || front.includes("VCG")) &&
        VCG_TEAMS.includes(formTeam(row)) &&
        (formDate(row)?.getTime() ?? 0) >= VCG_START_DATE.getTime(),
    );
    const generalForms = generalFormsInScope.filter(
      (row) => day === "all" || dateKey(formDate(row)) === day,
    );
    const termsInScope = scopedTermsAll.filter(
      (row) =>
        (month === "all" || monthKey(row.notification) === month) &&
        (city === "all" || norm(row.city) === norm(city)),
    );
    const termCasesAllPeriods = allTermCases.filter((row) => {
      const selectedTermFront = front.includes("VCG") ? "VCG" : front;
      return (
        (city === "all" || norm(row.city) === norm(city)) &&
        (front === "all" || row.front === selectedTermFront)
      );
    });
    const termCasesInScope = termCasesAllPeriods.filter(
      (row) => month === "all" || monthKey(row.application) === month,
    );
    // Dias com algum tipo de serviço (atendimento comercial/implantação,
    // formulário VCG ou termo aplicado) dentro do mês/cidade/frente já
    // selecionados — é a lista exibida no filtro de dia.
    const dayOptions = [
      ...new Set(
        [
          ...activitiesInScope.map((row) => dateKey(activityDate(row))),
          ...generalFormsInScope.map((row) => dateKey(formDate(row))),
          ...termCasesInScope.map((row) => dateKey(row.application)),
        ].filter(Boolean),
      ),
    ].sort();
    const vcgDayOptions = [
      ...new Set(
        [
          ...activities
            .filter(isVisitedVcg)
            .map((row) => dateKey(activityDate(row))),
          ...generalForms.map((row) => dateKey(formDate(row))),
        ].filter(Boolean),
      ),
    ].sort();
    const vcgActivities = activities.filter(
      (row) =>
        isVisitedVcg(row) &&
        (vcgDay === "all" ||
          dateKey(activityDate(row)) === vcgDay),
    );
    const forms = generalForms.filter(
      (row) =>
        vcgDay === "all" ||
        dateKey(formDate(row)) === vcgDay,
    );
    const terms = termsInScope.filter(
      (row) => day === "all" || dateKey(row.notification) === day,
    );
    const termCases = termCasesInScope.filter(
      (row) => day === "all" || dateKey(row.application) === day,
    );

    const commercialRows = activities.filter(isCommercialSale),
      vcgSaleRows = activities.filter(isVcgSale),
      vcgDaySaleRows = vcgActivities.filter(isVcgSale);
    const commercial = commercialRows.length;
    const generalValidForms = generalForms.filter((row) => formType(row));
    // Toda resposta Faturável do Forms é faturável, com ou sem desdobro.
    const isFaturableForm = (row: Row) => formType(row) === "Faturável";
    const generalFaturableForms = generalValidForms.filter(isFaturableForm);
    const validForms = forms.filter((row) => formType(row));
    const faturableForms = validForms.filter(isFaturableForm);
    const faturableKeys = new Set([
      ...vcgSaleRows.map(activityFaturableKey),
      ...generalFaturableForms.map(formFaturableKey),
    ]);
    const faturableSourceByKey = new Map<
      string,
      { row: Row; source: "Atividades" | "Forms" }
    >();
    vcgSaleRows.forEach((row) => {
      const key = activityFaturableKey(row);
      if (key && !faturableSourceByKey.has(key))
        faturableSourceByKey.set(key, { row, source: "Atividades" });
    });
    generalFaturableForms.forEach((row) => {
      const key = formFaturableKey(row);
      if (key && !faturableSourceByKey.has(key))
        faturableSourceByKey.set(key, { row, source: "Forms" });
    });
    const vcgSales = faturableKeys.size;
    // O card "Faturável" da aba Vendas conta a MESMA coisa que o da aba VCG,
    // por um recorte um pouco mais largo (sem o filtro de dia do Forms). Ele
    // tem de dizer a mesma verdade: o número grande é o que vai faturar.
    const billedFaturableConnections = billedConnectionSet(
      serviceAvulsoByConnection,
      billingByFrontConnection,
    );
    // Social pela mesma regra das Implantações: o Consulta Cliente (o
    // `faturableStatus` o lê) ou a categoria Social da O.S. ou do Cadastro.
    const socialFaturableConnections = socialConnectionSet(
      scopedActivities,
      cadastroCategoryByConnection,
    );
    // A prova da cobrança de cada matrícula: as parcelas de ligação de água do
    // Serviço Avulso (referência e valor) ou, na falta delas, o lançamento do
    // Faturamento Implantação. É o que o Excel das matrículas faturáveis mostra
    // para dar para conferir por que uma matrícula caiu em Faturadas e outra não.
    const billingEvidenceByConnection = new Map<
      string,
      { reference: string; value: number; source: string }[]
    >();
    serviceAvulsoRows.forEach((row) => {
      const connection = serviceAvulsoConnection(row),
        value = numeric(val(row, "Valor Parcela"));
      if (!connection || value <= 0) return;
      billingEvidenceByConnection.set(connection, [
        ...(billingEvidenceByConnection.get(connection) ?? []),
        {
          reference: String(val(row, "Referencia de Leitura") ?? ""),
          value,
          source: "Serviço Avulso",
        },
      ]);
    });
    billingByFrontConnection.forEach((match, key) => {
      const connection = key.slice(key.indexOf("|") + 1);
      if (!connection || match.status !== "Faturada") return;
      if (billingEvidenceByConnection.has(connection)) return;
      billingEvidenceByConnection.set(connection, [
        {
          reference: "",
          value: match.value,
          source: "Faturamento Implantação",
        },
      ]);
    });
    // Troca de titularidade (pedido do usuário, 27/10/2026): a ligação que já tinha hidrômetro antes
    // da venda e cujo nome foi incluído ou modificado entre a rua (as O.S. de Atividades e o Forms) e o
    // Consulta Cliente. Não fatura. A prova de cada matrícula fica guardada para o Excel.
    const vcgSalesFieldKeys = new Set(vcgSaleRows.map(activityFaturableKey));
    const vcgSalesFormRowsByKey = groupFaturableFormRows(generalFaturableForms);
    const ownerChangeByConnection = new Map<string, OwnerChangeEvidence>();
    [...faturableKeys].sort().forEach((key) => {
      if (!key.includes("|MAT|")) return;
      const connection = key.split("|MAT|")[1];
      if (
        !connection ||
        ownerChangeByConnection.has(connection) ||
        isProvisionalConnectionNumber(connection)
      )
        return;
      const evidence = ownerChangeEvidence({
        saleMonth: key.split("|")[0],
        consulta: consultaClienteByConnection.get(connection),
        fieldNames: (customerCandidatesByConnection.get(connection) ?? [])
          .filter((item) => item.source.startsWith("Atividades"))
          .map((item) => item.name),
        registrationForm:
          faturableKind(
            vcgSalesFieldKeys.has(key),
            vcgSalesFormRowsByKey.get(key) ?? [],
          ) === "Tratativa cadastral",
      });
      if (evidence) ownerChangeByConnection.set(connection, evidence);
    });
    const ownerChangeFaturableConnections = new Set(
      ownerChangeByConnection.keys(),
    );
    const vcgSalesStatus = faturableStatusCounts(
      faturableKeys,
      consultaClienteByConnection,
      billedFaturableConnections,
      socialFaturableConnections,
      ownerChangeFaturableConnections,
    );
    // Dentro das faturáveis, o que é venda e o que é tratativa cadastral, e em
    // qual caixinha (Faturadas, Social, Troca de titularidade ou Backlog) cada tipo caiu.
    const vcgSalesItems = faturableKeyItems(
      faturableKeys,
      vcgSalesFieldKeys,
      vcgSalesFormRowsByKey,
      consultaClienteByConnection,
      billedFaturableConnections,
      socialFaturableConnections,
      ownerChangeFaturableConnections,
    );
    const vcgSalesKindBoxes = faturableKindBoxes(vcgSalesItems);
    const vcgFaturableOsKeys = new Set(
      vcgDaySaleRows.map(activityFaturableKey).filter(Boolean),
    );
    const vcgFaturableFormKeys = new Set(
      faturableForms.map(formFaturableKey).filter(Boolean),
    );
    const vcgFaturableFormRecords = uniqueCount(faturableForms, formId);
    const vcgFaturableOverlap = [...vcgFaturableOsKeys].filter((key) =>
      vcgFaturableFormKeys.has(key),
    ).length;
    const vcgFaturableFieldOnly = [...vcgFaturableOsKeys].filter(
      (key) => !vcgFaturableFormKeys.has(key),
    ).length;
    // A repartição do card precisa ser EXCLUSIVA, senão ela não soma.
    // vcgFaturableForms conta toda matrícula presente no Forms, inclusive as
    // que também estão no Field — é o número certo para o indicador solto do
    // Resumo Executivo, e o número errado ao lado de "Só Field" e "Nas duas":
    // quem lê os três juntos soma e chega a um total que não existe.
    //
    // Só Forms + Só Field + Nas duas = total. É também a mesma repartição da
    // coluna "Fonte" do Excel, que já era exclusiva — o Resumo daquele arquivo
    // dizia 18 no Forms enquanto a aba de detalhe trazia 13 com essa fonte.
    const vcgFaturableFormsOnly = [...vcgFaturableFormKeys].filter(
      (key) => !vcgFaturableOsKeys.has(key),
    ).length;
    const vcgFaturable = new Set([
      ...vcgFaturableOsKeys,
      ...vcgFaturableFormKeys,
    ]).size;
    // O card mostra o total e a repartição por fonte; para ir atrás das
    // matrículas é preciso a lista. A chave já une as duas fontes — é ela que
    // define "sem duplicidades" —, então o registro guarda a linha de cada
    // lado e diz de onde a matrícula veio.
    const vcgFaturableFieldRowByKey = new Map<string, Row>();
    vcgDaySaleRows.forEach((row) => {
      const key = activityFaturableKey(row);
      if (key && !vcgFaturableFieldRowByKey.has(key))
        vcgFaturableFieldRowByKey.set(key, row);
    });
    const vcgFaturableFormRowByKey = new Map<string, Row>();
    faturableForms.forEach((row) => {
      const key = formFaturableKey(row);
      if (key && !vcgFaturableFormRowByKey.has(key))
        vcgFaturableFormRowByKey.set(key, row);
    });
    const vcgFaturableFormRowsByKey = groupFaturableFormRows(faturableForms);
    const vcgFaturableRecords = [
      ...new Set([...vcgFaturableOsKeys, ...vcgFaturableFormKeys]),
    ]
      .map((key) => {
        const fieldRow = vcgFaturableFieldRowByKey.get(key),
          formRow = vcgFaturableFormRowByKey.get(key),
          date = fieldRow ? activityDate(fieldRow) : formRow ? formDate(formRow) : null,
          connection =
            (fieldRow ? activityFaturableConnection(fieldRow) : "") ||
            (formRow ? formMatricula(formRow) : ""),
          consulta = consultaClienteByConnection.get(connection),
          // A situação real desta matrícula na base comercial. É ela que diz
          // se o "faturável" do Forms vai mesmo virar cobrança, e as duas
          // colunas que a sustentam viajam junto para dar para conferir. Uma
          // matrícula já faturada (Serviço Avulso ou Faturamento
          // Implantação) cai em "Faturada" e sai das outras quatro.
          status = faturableStatus(
            connection,
            consulta,
            billedFaturableConnections.has(connection),
            socialFaturableConnections.has(connection),
            ownerChangeFaturableConnections.has(connection),
          ),
          evidence = billingEvidenceByConnection.get(connection) ?? [];
        return {
          key,
          connection,
          status,
          // Em qual caixinha ela caiu: Faturadas, Social ou Backlog.
          box: faturableBox(status),
          // A cobrança que a sustenta (vazia quando não foi faturada).
          billingReference: [
            ...new Set(evidence.map((item) => item.reference).filter(Boolean)),
          ].join(" · "),
          billingValue: evidence.reduce((sum, item) => sum + item.value, 0),
          billingSource: [...new Set(evidence.map((item) => item.source))].join(
            " + ",
          ),
          otherCharges: (
            otherServiceChargesByConnection.get(connection) ?? []
          ).join("; "),
          consultaSubCategory: consulta?.subCategory ?? "",
          consultaConnectionStatus: consulta?.connectionStatus ?? "",
          consultaCustomerName: consulta?.customerName ?? "",
          consultaInstalledAt: consulta?.installedAt ?? null,
          // A prova da Troca de titularidade (nula nas outras caixinhas).
          ownerChange: ownerChangeByConnection.get(connection) ?? null,
          // Os mesmos três rótulos do card e do Resumo desta planilha, para
          // que filtrar por Fonte devolva exatamente o número de lá. Antes a
          // coluna dizia "Forms" para a matrícula que só existe no Forms,
          // enquanto o Resumo chamava de "No Forms" um total que incluía as
          // presentes nas duas — mesma palavra, dois sentidos, no mesmo
          // arquivo.
          source:
            fieldRow && formRow
              ? "Nas duas fontes"
              : fieldRow
                ? "Só Field"
                : "Só Forms",
          // Venda (O.S. 313001 ou "Venda factível" do Forms) ou tratativa
          // cadastral ("Lote não cadastrado — novo cliente" do Forms).
          kind: faturableKind(
            Boolean(fieldRow),
            vcgFaturableFormRowsByKey.get(key) ?? [],
          ),
          month: monthKey(date),
          date,
          city: fieldRow ? activityCity(fieldRow) : "",
          team: fieldRow ? activityTeam(fieldRow) : formRow ? formTeam(formRow) : "",
        };
      })
      .sort(
        (a, b) =>
          a.month.localeCompare(b.month) ||
          a.source.localeCompare(b.source) ||
          a.connection.localeCompare(b.connection),
      );
    // As cinco situações são exclusivas e somam o total apurado: cada
    // matrícula faturável do Forms/Field cai em exatamente uma.
    // A verificação cadastral do VCG, medida.
    //
    // A equipe só visita matrícula que precisa de cadastro — é o trabalho
    // dela. Então o TOQUE do VCG serve de marcador: se a matrícula que ele
    // tocou hoje tem nome de cliente de verdade na base comercial, o cadastro
    // foi feito. Em set/26 foram 18 de 20, contra 47% da cidade inteira sem
    // cadastro. Dez por cento contra quarenta e sete não é ruído.
    //
    // É inferência, não prova: alguma podia já ter nome antes do VCG chegar.
    // A prova viria de comparar dois retratos do Consulta Cliente em datas
    // diferentes, e por isso a tela diz que é o retrato de hoje.
    //
    // Só entram as matrículas REAIS localizadas na base. A provisória de venda
    // não existe lá, e a matrícula fora das cidades cobertas não pode ser
    // avaliada — nos dois casos a ausência não é resposta.
    // Os serviços que o VCG registrou para cada matrícula. "Troca de
    // Titularidade" é a prova de que ela JÁ TINHA nome: não se troca o titular
    // de um lote não cadastrado. Sem essa distinção, uma atualização de
    // titular contava como cadastro feito, inflando a conversão.
    //
    // Usa os Forms sem o filtro de dia de propósito: "esta matrícula já tinha
    // nome?" é uma pergunta sobre o histórico dela, não sobre o dia que está
    // selecionado na tela.
    const formTypesByConnection = new Map<string, Set<string>>();
    generalValidForms.forEach((row) => {
      const key = formMatricula(row);
      if (!key) return;
      const current = formTypesByConnection.get(key) ?? new Set<string>();
      current.add(formType(row));
      formTypesByConnection.set(key, current);
    });
    const hadOwnerChange = (connection: string) =>
      formTypesByConnection.get(connection)?.has("Troca de Titularidade") ??
      false;

    const vcgCadastralRecords = vcgFaturableRecords.filter(
      (record) =>
        !isProvisionalConnectionNumber(record.connection) &&
        consultaClienteByConnection.has(record.connection),
    );
    // Três estados, nesta ordem: quem ainda está genérico não está feito, seja
    // qual for o serviço; quem teve troca de titularidade já tinha nome antes;
    // o que sobra é cadastro que o VCG fez nascer.
    // O nome que o Field registrou NA VISITA. É o "antes" que faltava: o
    // Consulta Cliente diz o nome de hoje, e a O.S. diz o nome que estava lá
    // quando a equipe chegou. Quando o Field trouxe genérico e a base traz
    // nome de verdade, a conversão está PROVADA — não é mais inferência.
    //
    // Só as fontes de Atividades servem de "antes". O Cadastro e a base de
    // faturamento são retratos de hoje, como o próprio Consulta Cliente.
    const fieldNameWasGeneric = (connection: string) => {
      const doField = (
        customerCandidatesByConnection.get(connection) ?? []
      ).filter((item) => item.source.startsWith("Atividades"));
      if (!doField.length) return false;
      return !doField.some((item) =>
        isValidImplantationCustomerName(item.name),
      );
    };
    const vcgCadastralPending = vcgCadastralRecords.filter(
      (record) => !isValidImplantationCustomerName(record.consultaCustomerName),
    );
    const vcgCadastralOwnerChange = vcgCadastralRecords.filter(
      (record) =>
        isValidImplantationCustomerName(record.consultaCustomerName) &&
        hadOwnerChange(record.connection),
    );
    const vcgCadastralDone = vcgCadastralRecords.filter(
      (record) =>
        isValidImplantationCustomerName(record.consultaCustomerName) &&
        !hadOwnerChange(record.connection),
    );
    // O subconjunto com prova documental, dentro de "cadastro feito".
    const vcgCadastralProven = vcgCadastralDone.filter((record) =>
      fieldNameWasGeneric(record.connection),
    );
    const vcgCadastralByTeam = [
      ...vcgCadastralRecords.reduce((map, record) => {
        const team = record.team || "Sem equipe";
        const current = map.get(team) ?? { team, total: 0, done: 0 };
        current.total += 1;
        if (
          isValidImplantationCustomerName(record.consultaCustomerName) &&
          !hadOwnerChange(record.connection)
        )
          current.done += 1;
        map.set(team, current);
        return map;
      }, new Map<string, { team: string; total: number; done: number }>()).values(),
    ].sort((a, b) => b.total - a.total || a.team.localeCompare(b.team));

    // As provisórias de VENDA, separadas das outras. Duas coisas diferentes
    // caem em "Provisória": o número de 11 dígitos que a venda de ligação nova
    // cria (926...), que não existe na base comercial, e a matrícula real cuja
    // ligação ainda está provisória. Só a primeira é um cadastro que ainda
    // precisa nascer — e é dela que não se sabe o destino.
    const vcgProvisionalSaleRecords = vcgFaturableRecords.filter(
      (record) =>
        record.status === "Provisória" &&
        isProvisionalConnectionNumber(record.connection),
    );
    const vcgProvisionalConnectionRecords = vcgFaturableRecords.filter(
      (record) =>
        record.status === "Provisória" &&
        !isProvisionalConnectionNumber(record.connection),
    );
    // Quantas entraram em cada mês de venda, e há quanto tempo esperam. O
    // "tratadas" NÃO é calculável: o número provisório não existe em base
    // nenhuma depois da tratativa, então não há como saber o destino de uma
    // delas em particular. O que dá para mostrar é a idade — e uma provisória
    // de três meses parada é uma informação acionável, enquanto um bloco sem
    // idade parece um problema eterno.
    const hoje = Date.now();
    const vcgProvisionalAgeDays = (record: { date: Date | null }) =>
      record.date
        ? Math.max(0, Math.floor((hoje - record.date.getTime()) / 86400000))
        : null;
    const vcgProvisionalByMonth = [
      ...vcgProvisionalSaleRecords.reduce((map, record) => {
        const current = map.get(record.month) ?? {
          month: record.month,
          count: 0,
          oldestDays: 0,
        };
        current.count += 1;
        current.oldestDays = Math.max(
          current.oldestDays,
          vcgProvisionalAgeDays(record) ?? 0,
        );
        map.set(record.month, current);
        return map;
      }, new Map<string, { month: string; count: number; oldestDays: number }>()).values(),
    ].sort((a, b) => a.month.localeCompare(b.month));
    // As faixas de idade. Quem está há mais de 90 dias esperando não está
    // esperando: ou a tratativa emperrou, ou a venda se perdeu.
    const vcgProvisionalAging = [
      { label: "Até 30 dias", min: 0, max: 30 },
      { label: "31 a 60 dias", min: 31, max: 60 },
      { label: "61 a 90 dias", min: 61, max: 90 },
      { label: "Mais de 90 dias", min: 91, max: Infinity },
    ].map((faixa) => ({
      ...faixa,
      count: vcgProvisionalSaleRecords.filter((record) => {
        const idade = vcgProvisionalAgeDays(record);
        return idade !== null && idade >= faixa.min && idade <= faixa.max;
      }).length,
    }));
    const vcgFaturableConfirmed = vcgFaturableRecords.filter(
      (record) => record.status === "Faturável",
    ).length;
    const vcgFaturableSocial = vcgFaturableRecords.filter(
      (record) => record.status === "Social",
    ).length;
    const vcgFaturableProvisional = vcgFaturableRecords.filter(
      (record) => record.status === "Provisória",
    ).length;
    const vcgFaturableNoLookup = vcgFaturableRecords.filter(
      (record) => record.status === "Sem base de consulta",
    ).length;
    const vcgFaturableBilled = vcgFaturableRecords.filter(
      (record) => record.status === "Faturada",
    ).length;
    // Troca de titularidade: já havia hidrômetro antes da venda e o nome mudou; não fatura.
    const vcgFaturableOwnerChange = vcgFaturableRecords.filter(
      (record) => record.status === "Troca de titularidade",
    ).length;
    // Dentro das faturáveis do card, o que é venda e o que é tratativa cadastral,
    // cada uma na sua caixinha: as duas somam o número grande.
    const vcgFaturableKindBoxes = faturableKindBoxes(vcgFaturableRecords);
    // As caixinhas da venda faturável: Faturadas (já tem cobrança e não é
    // Social), Social (a mesma regra das Implantações: Consulta Cliente, O.S. ou
    // Cadastro), Troca de titularidade (já havia hidrômetro; não fatura) e Backlog (o que
    // ainda não faturou). Faturadas + Social + Troca de titularidade + Backlog =
    // total. O Backlog se abre em três etapas, mais abaixo, pelo motivo de cada
    // matrícula.
    const vcgFaturableBacklog =
      vcgFaturableConfirmed + vcgFaturableProvisional + vcgFaturableNoLookup;
    const vcgSalesSocial = vcgSalesStatus.Social;
    const vcgSalesOwnerChange = vcgSalesStatus["Troca de titularidade"];
    const vcgSalesBacklog =
      vcgSalesStatus["Faturável"] +
      vcgSalesStatus["Provisória"] +
      vcgSalesStatus["Sem base de consulta"];
    // Quantas cidades a consulta alcança hoje. Enquanto for só uma, dizer
    // isso na tela é mais honesto do que deixar "Sem base de consulta"
    // parecer um erro de cadastro.
    const consultaClienteCityCount = consultaClienteCities.size;
    const otherRows = otherChannelRows.filter((row) => {
      const key = attendanceClosingMonth(row);
      const location = norm(val(row, "LOCALIDADE"));
      return (
        (month === "all" || key === month) &&
        (city === "all" || location === norm(city))
      );
    });
    const otherSales = otherRows.length;
    // Os pendentes da Venda Outros Canais (10/12/2026): só com todas as frentes, como a Venda Outros Canais no total.
    const otherChannelPending = buildOtherChannelPending(
      front === "all" ? otherChannelRequestRows : [],
      month,
      city,
    );
    // O Total de vendas soma a Venda Outros Canais (pedido do usuário, 21/10/2026: "Pode juntar vendas de outros
    // canais nos totais igual ao pdf"), como o Total do PDF. Só com todas as frentes: Outros Canais é do
    // Atendimento e não pertence a nenhuma frente do filtro. `fieldSales` é o que as equipes de campo
    // venderam (Comercial + Base Faturável): o PDF e "Vendas / dia" seguem nele.
    const otherInTotal = front === "all" ? otherSales : 0;
    const fieldSales = commercial + vcgSales;
    const salesTotal = fieldSales + otherInTotal;
    const rowCategory = (row: Row, connection: string) => {
      const sourceCategory = text(
        row,
        "Categoria",
        "CATEGORIA",
        "Categoria Atual",
        "Categoria da Ligação",
        "Categoria Ligação",
      );
      return standardSalesCategory(
        sourceCategory || cadastroCategoryByConnection.get(connection) || "",
      );
    };
    // Onde cada equipe trabalha, aprendido das próprias Atividades: elas
    // trazem venda, colaborador e cidade na mesma linha. Só entra no mapa a
    // equipe que aparece sempre na mesma cidade — quem roda em duas fica de
    // fora, porque chutar entre elas seria pior que admitir que não se sabe.
    const cityByTeam = (() => {
      const seen = new Map<string, Set<string>>();
      scopedActivities.forEach((row) => {
        const team = activityTeam(row);
        const city = interiorCityLabel(activityCity(row));
        if (!team || !city) return;
        const cities = seen.get(team) ?? new Set<string>();
        cities.add(city);
        seen.set(team, cities);
      });
      const resolved = new Map<string, string>();
      seen.forEach((cities, team) => {
        if (cities.size === 1) resolved.set(team, [...cities][0]);
      });
      return resolved;
    })();
    const commercialSalesRecords: SalesRecord[] = commercialRows.map(
      (row, index) => {
        const connection = connectionKey(
          val(row, "Matrícula", "Matricula", "NUM_LIGACAO", "Nº Ligação"),
        );
        return {
          key: `COMERCIAL|${activityId(row) || index}`,
          channel: "Venda comercial",
          team: activityTeam(row) || "Equipe não informada",
          city: cityFromRowOrBases(
            activityCity(row),
            connection,
            cadastroCityByConnection,
            consultaClienteByConnection,
            activityTeam(row),
            cityByTeam,
          ),
          category: rowCategory(row, connection),
        };
      },
    );
    const faturableSalesRecords: SalesRecord[] = [
      ...faturableSourceByKey.entries(),
    ].map(([key, item]) => {
      const connection =
        item.source === "Atividades"
          ? connectionKey(
              val(
                item.row,
                "Matrícula",
                "Matricula",
                "NUM_LIGACAO",
                "Nº Ligação",
              ),
            )
          : formMatricula(item.row);
      return {
        key: `FATURAVEL|${key}`,
        channel: "Faturável",
        team:
          (item.source === "Atividades"
            ? activityTeam(item.row)
            : formTeam(item.row)) || "Forms VCG",
        city: cityFromRowOrBases(
          interiorCityFromRow(
            item.row,
            "Cidade",
            "CIDADE",
            "Localidade",
            "LOCALIDADE",
          ),
          connection,
          cadastroCityByConnection,
          consultaClienteByConnection,
          item.source === "Atividades" ? activityTeam(item.row) : formTeam(item.row),
          cityByTeam,
        ),
        category: rowCategory(item.row, connection),
      };
    });
    // A última tentativa, e só para as faturáveis: o VCG hoje atua numa
    // cidade só, então a faturável sem cidade na base é dessa cidade. O
    // `deduced` é o que vai para o rodapé do ranking — uma cidade deduzida
    // que não se anuncia é uma cidade inventada.
    const {
      records: resolvedFaturableSalesRecords,
      city: soleFaturableCity,
      deduced: salesCityFromSingleVcgCity,
    } = resolveCityFromSingleOperatingCity(faturableSalesRecords);
    const countedSalesRecords = [
      ...commercialSalesRecords,
      ...resolvedFaturableSalesRecords,
    ];
    const rankedSales = (
      records: SalesRecord[],
      field: "team" | "city",
    ) => {
      // Rede de segurança do agrupamento de cidade: `city` já chega canônico
      // por cityFromRowOrBases, mas um município fora da lista do interior
      // volta com a grafia da base. Agrupar pela forma normalizada mantém as
      // grafias na mesma linha em vez de abrir duas barras para o mesmo lugar.
      const totals = new Map<string, { name: string; value: number }>();
      records.forEach((record) => {
        const label = record[field];
        const key = field === "city" ? norm(label) : label;
        const current = totals.get(key);
        if (current) current.value += 1;
        else totals.set(key, { name: label, value: 1 });
      });
      return [...totals.values()].sort(
        (a, b) => b.value - a.value || a.name.localeCompare(b.name),
      );
    };
    const salesByTeam = rankedSales(countedSalesRecords, "team").slice(0, 10);
    const salesByCity = rankedSales(countedSalesRecords, "city").slice(0, 10);
    const currentImplRows = activities.filter(
        (row) =>
          isImplantation(row) &&
          (activityFront(row) === "Serviços" ||
            activityFront(row).includes("VCG")),
      ),
      implRows = closedImplantationSnapshot
        ? selectedClosedImplantationRecords.map(
            (record) => rowFromClosedImplantation(record),
          )
        : currentImplRows,
      implServicesRows = closedImplantationSnapshot
        ? selectedClosedImplantationRecords
            .filter((record) => record.front === "Serviços")
            .map((record) => rowFromClosedImplantation(record))
        : implRows.filter((row) => activityFront(row) === "Serviços"),
      implVcgRows = closedImplantationSnapshot
        ? selectedClosedImplantationRecords
            .filter((record) => record.front === "VCG")
            .map((record) => rowFromClosedImplantation(record))
        : implRows.filter((row) => activityFront(row).includes("VCG"));
    const implServices = implantationMeasure(implServicesRows),
      implVcg = implantationMeasure(implVcgRows),
      implantationTotal = implServices + implVcg;
    // As execuções finalizadas do período, vindas do dado atual (a coorte guardada
    // de um mês fechado já traz uma por matrícula), para a nota da árvore dizer
    // quantas repetidas foram desconsideradas.
    const implantationDuplicates: ImplantationDuplicates = {
      services: (() => {
        const rows = currentImplRows.filter(
          (row) => activityFront(row) === "Serviços",
        );
        return { executions: rows.length, matriculas: implantationMeasure(rows) };
      })(),
      vcg: (() => {
        const rows = currentImplRows.filter((row) =>
          activityFront(row).includes("VCG"),
        );
        return { executions: rows.length, matriculas: implantationMeasure(rows) };
      })(),
    };
    const implServicesDays = distinctCount(
      implServicesRows,
      (row) => activityDate(row)?.toISOString().slice(0, 10) ?? "",
    );
    const implVcgDays = distinctCount(
      implVcgRows,
      (row) => activityDate(row)?.toISOString().slice(0, 10) ?? "",
    );
    const finalizedDays = distinctCount(
      activities.filter((row) => activityStatus(row) === "FINALIZADA"),
      (row) => activityDate(row)?.toISOString().slice(0, 10) ?? "",
    );
    const avgImplServicesDay = implServicesDays
      ? implServices / implServicesDays
      : 0;
    const avgImplVcgDay = implVcgDays ? implVcg / implVcgDays : 0;
    const avgSalesDay = finalizedDays ? fieldSales / finalizedDays : 0;
    // As mesmas linhas que os cards contam, cada uma no seu dia: a venda
    // comercial por O.S. e a faturável por chave única (mês + matrícula), na
    // data da O.S. ou da resposta do Forms que a trouxe.
    const salesDailyProduction = dailyProductionSeries([
      ...commercialRows.map((row) => ({
        day: dateKey(activityDate(row)),
        front: "services" as const,
      })),
      ...[...faturableSourceByKey.values()].map(({ row, source }) => ({
        day: dateKey(source === "Atividades" ? activityDate(row) : formDate(row)),
        front: "vcg" as const,
      })),
    ]);
    // Implantação conta matrícula distinta: cada uma entra uma vez, no
    // primeiro dia em que foi implantada na frente.
    const firstImplantationDays = (rows: Row[]) => {
      const days = new Map<string, string>();
      rows.forEach((row) => {
        const connection = implantationMatricula(row);
        const day = dateKey(activityDate(row));
        if (!connection || !day) return;
        const current = days.get(connection);
        if (!current || day < current) days.set(connection, day);
      });
      return [...days.values()];
    };
    const implantationDailyProduction = dailyProductionSeries([
      ...firstImplantationDays(implServicesRows).map((day) => ({
        day,
        front: "services" as const,
      })),
      ...firstImplantationDays(implVcgRows).map((day) => ({
        day,
        front: "vcg" as const,
      })),
    ]);

    // O Serviço Avulso é a fonte do valor faturado no mês. A referência de
    // leitura define o período de faturamento, independentemente do mês em que
    // a implantação foi aberta. Cada linha física representa um lançamento:
    // matrículas repetidas contam e somam, mesmo quando o valor também se repete.
    const serviceAvulsoAvailableForPeriod = serviceAvulsoRows.some(
      (row) =>
        month === "all" ||
        referenceMonthKey(val(row, "Referencia de Leitura")) === month,
    );
    const serviceAvulsoBillingRows = serviceAvulsoRows.filter((row) => {
      const connection = serviceAvulsoConnection(row),
        registeredFronts = implantationFrontsByConnection.get(connection),
        selectedFrontMatches =
          front === "all" ||
          (front === "Serviços" && registeredFronts?.has("Serviços")) ||
          (front.includes("VCG") &&
            [...(registeredFronts ?? [])].some((item) =>
              item.includes("VCG"),
            ));
      return (
        (month === "all" ||
          referenceMonthKey(val(row, "Referencia de Leitura")) === month) &&
        (city === "all" ||
          norm(interiorCityLabel(val(row, "Nome da Localidade"))) ===
            norm(city)) &&
        selectedFrontMatches
      );
    });
    const serviceAvulsoBilled = serviceAvulsoBillingRows.filter(
        (row) => numeric(val(row, "Valor Parcela")) > 0,
      ).length,
      serviceAvulsoBilledValue = serviceAvulsoBillingRows.reduce(
        (sum, row) => sum + numeric(val(row, "Valor Parcela")),
        0,
      );

    // Linhas de faturamento elegíveis para ligação de água. O histórico
    // completo alimenta a situação das implantações realizadas; o recorte do
    // mês permanece disponível apenas no Excel de origem.
    const billingImplantationRows = eligibleBillingRows.filter((row) => {
      const date = parseDate(
          val(
            row,
            "Data Encerramento Data",
            "Data Encerramento",
            "DATA DE ENCERRAMENTO",
            "DT_ENCERRAMENTO",
          ),
        ),
        department = norm(val(row, "Nome Departamento", "Departamento")),
        selectedFrontMatches =
          front === "all" ||
          (front === "Serviços" &&
            department === "IMPLANTACAO DE LIGACAO AGUA") ||
          (front.includes("VCG") && department === "VEM COM A GENTE");
      return (
        (month === "all" || monthKey(date) === month) && selectedFrontMatches
      );
    });
    const consolidatedBilling =
      consolidateImplantationBillingRows(billingImplantationRows);
    const billingMetrics = (
      records: Array<{
        connection: string;
        front: "Serviços" | "VCG";
        value: number;
      }>,
    ) => ({
      // As duas contagens são distintas e independentes, como no DAX. Se uma
      // matrícula tiver uma solicitação com valor e outra zerada, ela pertence
      // aos dois indicadores.
      billed: new Set(
        records
          .filter((record) => record.value > 0)
          .map((record) => record.connection),
      ).size,
      notBilled: new Set(
        records
          .filter((record) => record.value === 0)
          .map((record) => record.connection),
      ).size,
      value: records.reduce((sum, record) => sum + record.value, 0),
    });
    const legacyBillingTotal = billingMetrics(consolidatedBilling);
    const billed = serviceAvulsoAvailableForPeriod
      ? serviceAvulsoBilled
      : legacyBillingTotal.billed;
    const notBilled = legacyBillingTotal.notBilled;
    const billedValue = serviceAvulsoAvailableForPeriod
      ? serviceAvulsoBilledValue
      : legacyBillingTotal.value;
    const latestImplantationBeforeBilling = (
      connection: string,
      billingPeriod: string,
      forcedFront?: "Serviços" | "VCG",
    ) => {
      const selectedFronts: Array<"Serviços" | "VCG"> = forcedFront
        ? [forcedFront]
        : front === "Serviços"
          ? ["Serviços"]
          : front.includes("VCG")
            ? ["VCG"]
            : ["Serviços", "VCG"];
      const datesFor = (fronts: Array<"Serviços" | "VCG">) =>
        fronts.flatMap(
          (item) =>
            implantationDatesByFrontConnection.get(`${item}|${connection}`) ??
            [],
        );
      // forcedFront vem do departamento do lançamento, mas estas datas são
      // indexadas pela frente que executou. Pelo mesmo desalinhamento tratado
      // em buildRealizedImplantationRecords, um lançamento do departamento de
      // Serviços referente a uma implantação VCG não encontraria data alguma
      // e o caso sumiria de "implantações de outros meses". Não achando nada
      // na frente forçada, procura-se a implantação nas duas frentes.
      const dates = datesFor(selectedFronts);
      return (
        (dates.length ? dates : datesFor(["Serviços", "VCG"]))
          .filter(
            (date) =>
              monthKey(date) &&
              (!billingPeriod || monthKey(date) <= billingPeriod),
          )
          .sort((a, b) => b.getTime() - a.getTime())[0] ?? null
      );
    };
    const serviceAvulsoFromOtherMonths = serviceAvulsoBillingRows.filter(
      (row) => {
        const billingPeriod = referenceMonthKey(
            val(row, "Referencia de Leitura"),
          ),
          implantationDate = latestImplantationBeforeBilling(
            serviceAvulsoConnection(row),
            billingPeriod,
          );
        return (
          numeric(val(row, "Valor Parcela")) > 0 &&
          implantationDate !== null &&
          monthKey(implantationDate) !== billingPeriod
        );
      },
    );
    const legacyFromOtherMonths = consolidatedBilling.filter((record) => {
      const implantationDate = latestImplantationBeforeBilling(
        record.connection,
        record.period,
        record.front,
      );
      return (
        record.value > 0 &&
        implantationDate !== null &&
        monthKey(implantationDate) !== record.period
      );
    });
    const billedFromOtherMonths = serviceAvulsoAvailableForPeriod
        ? new Set(
            serviceAvulsoFromOtherMonths
              .map(serviceAvulsoConnection)
              .filter(Boolean),
          ).size
        : new Set(
            legacyFromOtherMonths.map((record) => record.connection),
          ).size,
      billedFromOtherMonthsValue = serviceAvulsoAvailableForPeriod
        ? serviceAvulsoFromOtherMonths.reduce(
            (sum, row) => sum + numeric(val(row, "Valor Parcela")),
            0,
          )
        : legacyFromOtherMonths.reduce(
            (sum, record) => sum + record.value,
            0,
          );

    // Faturamento do período aberto por MÊS DE IMPLANTAÇÃO. O Serviço Avulso
    // é agrupado pela referência de leitura, então um mês de faturamento
    // mistura implantações feitas nele com implantações de meses anteriores
    // cuja cobrança só saiu agora. Sem esse detalhamento, "faturadas" parece
    // não bater com "implantadas" — foi exatamente o que gerou a dúvida do
    // VCG, cuja cobrança sai em referência posterior à da implantação.
    const billingCohortRows = (
      serviceAvulsoAvailableForPeriod
        ? serviceAvulsoBillingRows.map((row) => ({
            connection: serviceAvulsoConnection(row),
            value: numeric(val(row, "Valor Parcela")),
            period: referenceMonthKey(val(row, "Referencia de Leitura")),
          }))
        : consolidatedBilling.map((record) => ({
            connection: record.connection,
            value: record.value,
            period: record.period,
          }))
    ).filter((item) => item.value > 0);
    // O "Vem Com a Gente" (VCG, o projeto de varredura da Águas do Rio) cobra a
    // implantação parcelada, em 48x, então uma linha do Serviço Avulso de valor baixo é parcela dele.
    // A regra é do usuário (14/10/2026): menor que R$ 600 é Parcela, de R$ 600 para cima é
    // Implantação (lib/billing-kind.ts). Antes o limite era a metade da mediana das cobranças LIG AGUA
    // carregadas; agora é um só, o mesmo na tela, nas árvores, na tabela e no Excel.
    const isServiceAvulsoInstallment = isInstallmentValue;

    const billingCohortEntries = billingCohortRows.map((item) => {
      const implantationDate = latestImplantationBeforeBilling(
          item.connection,
          item.period,
        ),
        implantationMonth = monthKey(implantationDate) || "",
        fronts = implantationFrontsByConnection.get(item.connection),
        executedFront = !fronts?.size
          ? null
          : [...fronts].some((name) => name.includes("VCG"))
            ? ("VCG" as const)
            : ("Serviços" as const),
        // Sem implantação localizada nos arquivos carregados, uma parcela é
        // creditada ao VCG; uma cobrança cheia continua sem frente, porque aí
        // não há nada que a distinga de uma implantação de Serviços ainda não
        // importada.
        front =
          executedFront ??
          (isServiceAvulsoInstallment(item.value) ? ("VCG" as const) : null);
      return {
        ...item,
        implantationMonth,
        front,
        // Parcela do VCG pelo VALOR (menor que R$ 600), tenha ou não a
        // implantação localizada nos arquivos: a etiqueta "N parcela(s)" do bloco de
        // outros meses conta todas (pedido do usuário, 09/10/2026: "Pode mudar a
        // etiqueta para contar todas"). Antes só contava as sem implantação localizada
        // (4 de 15 em out/26), embora as 15 tivessem valor de parcela.
        installment: front === "VCG" && isServiceAvulsoInstallment(item.value),
        // A classe da cobrança: Parcela abaixo de R$ 600, Implantação de R$ 600 para cima.
        kind: billingKindOf(item.value),
        fromOtherMonth: implantationMonth !== item.period,
      };
    });

    const billingByImplantationMonth = [
      ...billingCohortEntries
        .reduce(
          (groups, item) => {
            const current = groups.get(item.implantationMonth) ?? {
              month: item.implantationMonth,
              services: new Set<string>(),
              vcg: new Set<string>(),
              connections: new Set<string>(),
              // Por matrícula: Implantação se alguma cobrança dela passa de R$ 600, senão Parcela.
              full: new Map<string, boolean>(),
              launches: 0,
              value: 0,
            };
            if (item.connection) {
              current.connections.add(item.connection);
              current.full.set(
                item.connection,
                (current.full.get(item.connection) ?? false) ||
                  item.kind === "Implantação",
              );
              if (item.front === "VCG") current.vcg.add(item.connection);
              if (item.front === "Serviços")
                current.services.add(item.connection);
            }
            current.launches += 1;
            current.value += item.value;
            return groups.set(item.implantationMonth, current);
          },
          new Map<
            string,
            {
              month: string;
              services: Set<string>;
              vcg: Set<string>;
              connections: Set<string>;
              full: Map<string, boolean>;
              launches: number;
              value: number;
            }
          >(),
        )
        .values(),
    ]
      .map((item) => ({
        month: item.month,
        services: item.services.size,
        vcg: item.vcg.size,
        connections: item.connections.size,
        // Implantação + Parcela = Matrículas.
        implantations: [...item.full.values()].filter(Boolean).length,
        installments: [...item.full.values()].filter((full) => !full).length,
        launches: item.launches,
        value: item.value,
      }))
      // Meses mais recentes primeiro; a linha sem implantação localizada fica
      // por último, já que não representa uma coorte.
      .sort((a, b) =>
        a.month && b.month
          ? b.month.localeCompare(a.month)
          : a.month
            ? -1
            : 1,
      );

    // Quanto do faturamento do período veio de implantações de OUTROS meses,
    // por frente. É o número que faltava para o VCG: a coorte do mês mostra 1
    // faturada, mas no período o VCG recebeu o faturamento de implantações
    // anteriores, cuja cobrança só saiu agora.
    const otherMonthsFrontMetrics = (target: "Serviços" | "VCG") => {
      const rows = billingCohortEntries.filter(
        (item) => item.fromOtherMonth && item.front === target,
      );
      return {
        connections: new Set(rows.map((item) => item.connection).filter(Boolean))
          .size,
        // Matrículas (como o número grande ao lado) em Implantação e em Parcela.
        kinds: classifyBilling(rows),
        value: rows.reduce((sum, item) => sum + item.value, 0),
      };
    };
    const billingFromOtherMonthsServices = otherMonthsFrontMetrics("Serviços");
    const billingFromOtherMonthsVcg = otherMonthsFrontMetrics("VCG");

    // A coorte de um mês encerrado fica guardada. Um caso já fechado só pode
    // sair do Backlog ou se tornar Faturada, nunca voltar a aumentar o Backlog
    // daquele mês; casos que só aparecem depois (arquivo completo que chegou
    // depois do fechamento) são acrescentados à coorte, ver
    // mergeClosedImplantationSnapshot.
    // A cobrança que decide a situação do mês é a das referências até ele, sem
    // as posteriores (ver billingReferenceCounts).
    const billingOfMonth = billingThrough(month),
      billedLaterThanMonth = billedLaterThrough(month);
    const currentRealizedBillingRecords = buildRealizedImplantationRecords(
        currentImplRows,
        billingOfMonth.legacy,
        billingOfMonth.serviceAvulso,
        customerCandidatesByConnection,
        cadastroCategoryByConnection,
        cadastroCityByConnection,
        consultaClienteByConnection,
      ),
      currentRealizedByKey = new Map(
        currentRealizedBillingRecords.map((record) => [record.key, record]),
      ),
      realizedBillingRecords: RealizedImplantationRecord[] =
        closedImplantationSnapshot
          ? selectedClosedImplantationRecords.map((saved) => {
              const current = currentRealizedByKey.get(saved.key),
                status = closedImplantationStatus(
                  saved.status,
                  current?.status,
                  billedLaterThanMonth.has(saved.connection),
                ),
                value =
                  status === "Faturada"
                    ? current?.status === "Faturada"
                      ? current.value
                      : saved.value
                    : 0;
              return {
                ...saved,
                row: rowFromClosedImplantation(saved),
                status,
                value,
                social: saved.social ?? current?.social ?? false,
              };
            })
          : currentRealizedBillingRecords,
      realizedBillingMetrics = (records: typeof realizedBillingRecords) => ({
        ...countImplantationSituations(records),
        value: records.reduce(
          (sum, record) =>
            sum + (record.status === "Faturada" ? record.value : 0),
          0,
        ),
        // Uma implantação faturada só por parcela conta como faturada — ela
        // ESTÁ sendo cobrada, em 48x, e mandá-la de volta ao Backlog faria o
        // VCG inteiro parecer não faturado outra vez. O que ela não pode é
        // passar por cobrança cheia: R$ 30,66 ao lado de R$ 1.272,96 no mesmo
        // total faz o valor da frente parecer errado. Por isso a contagem e o
        // valor das parceladas ficam destacados à parte.
        billedByInstallment: records.filter(
          (record) =>
            record.status === "Faturada" &&
            isServiceAvulsoInstallment(record.value),
        ).length,
        installmentValue: records.reduce(
          (sum, record) =>
            sum +
            (record.status === "Faturada" &&
            isServiceAvulsoInstallment(record.value)
              ? record.value
              : 0),
          0,
        ),
      }),
      realizedBillingTotal = realizedBillingMetrics(realizedBillingRecords),
      realizedBillingServices = realizedBillingMetrics(
        realizedBillingRecords.filter((record) => record.front === "Serviços"),
      ),
      realizedBillingVcg = realizedBillingMetrics(
        realizedBillingRecords.filter((record) => record.front === "VCG"),
      ),
      realizedBilled = realizedBillingTotal.billed,
      realizedCharged = realizedBillingTotal.charged,
      realizedSocial = realizedBillingTotal.social,
      realizedBacklog = realizedBillingTotal.backlog,
      realizedAdditionalService = realizedBillingTotal.additionalService,
      realizedWithoutRegistration = realizedBillingTotal.withoutRegistration,
      realizedBilledValue = realizedBillingTotal.value,
      vcgUnbilledReviewRecords = realizedBillingRecords
        .filter(
          (record) =>
            record.front === "VCG" &&
            // As com serviço adicional da VCG contam em Clientes sem cadastro.
            ["Backlog", "Clientes sem cadastro", "Com serviço adicional"].includes(
              record.status,
            ),
        )
        .sort(
          (a, b) =>
            a.status.localeCompare(b.status) ||
            activityCity(a.row).localeCompare(activityCity(b.row)) ||
            a.connection.localeCompare(b.connection),
        );
    // O que o Consulta Cliente diz de cada matrícula da revisão (o cartão mostra).
    const vcgReviewConsultaLabels = new Map(
      vcgUnbilledReviewRecords.map((record) => [
        record.connection,
        consultaSubCategoryLabel(
          consultaClienteByConnection.get(record.connection),
        ),
      ]),
    );

    // O Backlog da venda faturável só aceita a matrícula com implantação
    // finalizada (Ligação de Água) que cumpre todos os requisitos do Backlog das
    // Implantações; o resto do que ainda não faturou é "Sem
    // Implantação", cada uma com o seu motivo. As O.S. são as de todos os meses
    // lidos, não só as do mês filtrado: a implantação de uma venda de setembro
    // pode ser de outubro.
    const connectionOfKey = (key: string) =>
      key.includes("|MAT|") ? key.split("|MAT|")[1] : "";
    const backlogReasonConnections = new Set<string>();
    vcgSalesItems.forEach((item) =>
      backlogReasonConnections.add(connectionOfKey(item.key)),
    );
    vcgFaturableRecords.forEach((record) =>
      backlogReasonConnections.add(record.connection),
    );
    backlogReasonConnections.delete("");
    const backlogTrails = implantationTrailByConnection(
      scopedActivities,
      backlogReasonConnections,
    );
    const implantationSituationByConnection = new Map<string, string>(
      realizedBillingRecords.map((record) => [record.connection, record.status]),
    );
    // A situação da implantação de cada matrícula para o Backlog: o registro das
    // Implantações quando a implantação é do período (o mesmo que a aba mostra,
    // inclusive a coorte guardada de um mês encerrado) e, quando é de outro mês,
    // a mesma regra aplicada às O.S. de implantação da matrícula (nome válido,
    // serviço adicional, cobrança), para venda e implantação dizerem a mesma coisa.
    const implantationRecordsByConnection = new Map<
      string,
      { status: ImplantationBillingStatus; front: "Serviços" | "VCG" }[]
    >();
    const addImplantationRecord = (record: {
      connection: string;
      status: ImplantationBillingStatus;
      front: "Serviços" | "VCG";
    }) =>
      implantationRecordsByConnection.set(record.connection, [
        ...(implantationRecordsByConnection.get(record.connection) ?? []),
        { status: record.status, front: record.front },
      ]);
    realizedBillingRecords.forEach(addImplantationRecord);
    buildRealizedImplantationRecords(
      scopedActivities.filter(
        (row) =>
          isImplantation(row) &&
          backlogReasonConnections.has(implantationMatricula(row)) &&
          !implantationRecordsByConnection.has(implantationMatricula(row)),
      ),
      billingByFrontConnection,
      serviceAvulsoByConnection,
      customerCandidatesByConnection,
      cadastroCategoryByConnection,
      cadastroCityByConnection,
      consultaClienteByConnection,
    ).forEach(addImplantationRecord);
    // Onde estão as faturáveis Social: as implantadas no período (e se a
    // Implantação também as conta como Social) e as que estão fora delas. Só
    // divide o Social dos cards; nenhum número deles muda.
    const socialInImplantationByConnection = new Map<string, boolean>();
    realizedBillingRecords.forEach((record) =>
      socialInImplantationByConnection.set(
        record.connection,
        (socialInImplantationByConnection.get(record.connection) ?? false) ||
          isSocialImplantation(record),
      ),
    );
    const vcgSalesSocialSplit = splitSocialFaturables(
      vcgSalesItems
        .filter((item) => faturableBox(item.status) === "social")
        .map((item) => connectionOfKey(item.key)),
      socialInImplantationByConnection,
    );
    const vcgFaturableSocialSplit = splitSocialFaturables(
      vcgFaturableRecords
        .filter((record) => record.box === "social")
        .map((record) => record.connection),
      socialInImplantationByConnection,
    );
    // A ponte com as Implantações (pedido do usuário, 08/10/2026: "os números devem
    // conversar entre si"). Nenhum número dos cards muda; cada lado ganha a abertura
    // do que o outro conta.
    //
    // 1) As Faturadas da Base, por onde está a implantação de cada matrícula: no
    //    período (e se as Implantações também a contam como Faturada), antes, depois
    //    ou sem implantação finalizada.
    const billedInImplantationByConnection = new Map<string, boolean>();
    realizedBillingRecords.forEach((record) =>
      billedInImplantationByConnection.set(
        record.connection,
        (billedInImplantationByConnection.get(record.connection) ?? false) ||
          (record.status === "Faturada" && !record.social),
      ),
    );
    const finalizedMonthOf = (connection: string) =>
      monthKey(backlogTrails.get(connection)?.finalizedAt ?? null);
    const vcgSalesBilledSplit: BilledSplit = splitBilledFaturables(
      vcgSalesItems
        .filter((item) => faturableBox(item.status) === "billed")
        .map((item) => {
          const connection = connectionOfKey(item.key);
          return { connection, finalizedMonth: finalizedMonthOf(connection) };
        }),
      billedInImplantationByConnection,
      month,
    );
    const vcgFaturableBilledSplit: BilledSplit = splitBilledFaturables(
      vcgFaturableRecords
        .filter((record) => record.box === "billed")
        .map((record) => ({
          connection: record.connection,
          finalizedMonth: finalizedMonthOf(record.connection),
        })),
      billedInImplantationByConnection,
      month,
    );
    // 2) As marcas da O.S. de implantação (Projeto VCG e notas mensais em aberto)
    //    de cada matrícula, lidas das O.S. de todos os meses, e a abertura dos
    //    Clientes sem cadastro da VCG por origem.
    const implantationMarksByConnection = new Map<string, ImplantationMarks>();
    scopedActivities.forEach((row) => {
      if (!isImplantation(row)) return;
      const connection = implantationMatricula(row);
      if (!connection) return;
      const current = implantationMarksByConnection.get(connection) ?? {
        projectVcg: false,
        bills: null,
      };
      const bills = monthlyBillsOfRow(row);
      implantationMarksByConnection.set(connection, {
        projectVcg: current.projectVcg || isProjectVcgRow(row),
        bills:
          bills && (!current.bills || bills.count > current.bills.count)
            ? bills
            : current.bills,
      });
    });
    const withoutRegistrationVcgRecords = realizedBillingRecords.filter(
      (record) =>
        record.front === "VCG" &&
        (record.status === "Clientes sem cadastro" ||
          record.status === "Com serviço adicional"),
    );
    const vcgWithoutRegistrationSplit: WithoutRegistrationSplit =
      splitWithoutRegistration(
        withoutRegistrationVcgRecords.map((record) => record.connection),
        implantationMarksByConnection,
      );
    // 3) Cada situação das Implantações da VCG, dentro e fora da Base Faturável (a
    //    Base do mês, as mesmas matrículas do card "Base Faturável"). A conta é a
    //    dos cards (countImplantationSituations), então dentro + fora = o card.
    const baseConnections = new Set(
      vcgSalesItems.map((item) => connectionOfKey(item.key)).filter(Boolean),
    );
    const vcgImplantationRecords = realizedBillingRecords.filter(
      (record) => record.front === "VCG",
    );
    const vcgInBase = countImplantationSituations(
      vcgImplantationRecords.filter((record) =>
        baseConnections.has(record.connection),
      ),
    );
    const vcgOutsideBase = countImplantationSituations(
      vcgImplantationRecords.filter(
        (record) => !baseConnections.has(record.connection),
      ),
    );
    // 4) O quadro único da ponte: cada matrícula da Base lida pelos dois lados, a
    //    caixinha dela na Base (linhas) e a situação dela nas Implantações da VCG do
    //    período (colunas).
    const vcgSituationByConnection = new Map<string, ImplantationSituation>(
      vcgImplantationRecords.map((record) => [
        record.connection,
        implantationSituationKey(record),
      ]),
    );
    const baseImplantationBridge: BaseImplantationBridge =
      buildBaseImplantationBridge(
        vcgSalesItems.map((item) => ({
          connection: connectionOfKey(item.key),
          box: faturableBox(item.status),
        })),
        vcgSituationByConnection,
      );
    const backlogReasonOf = (connection: string, saleMonth: string) => {
      const implantation = pickImplantationSituation(
        implantationRecordsByConnection.get(connection) ?? [],
      );
      return backlogReason({
        saleMonth,
        trail: backlogTrails.get(connection),
        situation: implantation?.status ?? null,
        front: implantation?.front ?? null,
        consulta: consultaClienteByConnection.get(connection),
        connection,
      });
    };
    // As três caixinhas (Faturadas, Social e Backlog) vêm da situação da
    // matrícula, como sempre; só o Backlog se abre nas três etapas, cada
    // matrícula pelo seu motivo.
    const vcgSalesBacklogReasonList = vcgSalesItems
      .filter((item) => faturableBox(item.status) === "backlog")
      .map((item) =>
        backlogReasonOf(connectionOfKey(item.key), item.key.split("|")[0]),
      );
    const vcgSalesBacklogReasons = backlogReasonCounts(
      vcgSalesBacklogReasonList,
    );
    const vcgSalesBacklogStages = backlogStageCounts(vcgSalesBacklogReasonList);
    // As cidades da Venda Outros Canais que entram no total (nenhuma quando o filtro de frente corta Outros Canais).
    const otherInTotalCities =
      front === "all"
        ? otherRows.map(
            (row) =>
              interiorCityLabel(val(row, "LOCALIDADE")) || "Cidade não informada",
          )
        : [];
    // A árvore das vendas (aba Vendas e Implantação): os mesmos números dos cards.
    const salesTree = buildSalesTree({
      total: salesTotal,
      commercial,
      faturable: {
        total: vcgSales,
        billed: vcgSalesStatus["Faturada"],
        social: vcgSalesSocial,
        ownerChange: vcgSalesOwnerChange,
        backlog: vcgSalesBacklog,
        stages: BACKLOG_STAGES.map((stage) => ({
          key: stage.key,
          label: stage.label,
          value: vcgSalesBacklogStages[stage.key],
        })),
      },
      otherChannels: otherInTotal,
      // O "+" por cidade de cada número, menos o da Base Faturável (pedido do usuário,
      // 14/10/2026: "Faturável não precisa pois sabemos que são todas de Rio Bonito"). As
      // cidades do total são as do ranking de vendas por cidade, sem o corte do top 10, mais as
      // da Venda Outros Canais, que agora soma no total.
      cities: {
        total: cityCountsOf([
          ...countedSalesRecords.map((record) => record.city),
          ...otherInTotalCities,
        ]),
        commercial: cityCountsOf(commercialSalesRecords.map((record) => record.city)),
        otherChannels: cityCountsOf(otherInTotalCities),
      },
    });
    const vcgFaturableRecordsWithReason = vcgFaturableRecords.map((record) => {
      const implantation = backlogTrails.get(record.connection);
      return {
        ...record,
        // A implantação finalizada e a situação dela, para o Excel.
        implantationFinalizedAt: implantation?.finalizedAt ?? null,
        implantationSituation:
          implantationSituationByConnection.get(record.connection) ?? "",
        // Só a caixinha Social: onde ela está em relação às Implantações do período.
        socialPlace:
          record.box === "social"
            ? socialPlace(record.connection, socialInImplantationByConnection)
            : null,
        // Só a caixinha Faturadas: onde está a implantação da matrícula.
        billedPlace:
          record.box === "billed"
            ? billedPlace(
                record.connection,
                billedInImplantationByConnection,
                finalizedMonthOf(record.connection),
                month,
              )
            : null,
        // O motivo (e com ele a etapa) só existe para o Backlog; as outras
        // caixinhas dizem o porquê pela própria situação.
        reason:
          record.box === "backlog"
            ? backlogReasonOf(record.connection, record.month)
            : null,
      };
    });
    const vcgFaturableBacklogReasonList = vcgFaturableRecordsWithReason.flatMap(
      (record) => (record.reason ? [record.reason] : []),
    );
    const vcgFaturableBacklogReasons = backlogReasonCounts(
      vcgFaturableBacklogReasonList,
    );
    const vcgFaturableBacklogStages = backlogStageCounts(
      vcgFaturableBacklogReasonList,
    );
    // A árvore das implantações (aba "Árvore"): LNA → Serviços e VCG → a
    // situação de cada matrícula. Só reúne os números acima.
    // Cada número da árvore abre por cidade: as mesmas implantações e a mesma
    // contagem de situações, agrupadas pela cidade da implantação.
    const implantationTreeCities = [
      ...new Set(realizedBillingRecords.map((record) => record.city)),
    ].map((city) => {
      const inCity = realizedBillingRecords.filter(
        (record) => record.city === city,
      );
      const front = (name: "Serviços" | "VCG") => {
        const items = inCity.filter((record) => record.front === name);
        return { implanted: items.length, ...countImplantationSituations(items) };
      };
      return { city, services: front("Serviços"), vcg: front("VCG") };
    });
    const implantationTree = buildImplantationTree({
      services: { implanted: implServices, ...realizedBillingServices },
      vcg: { implanted: implVcg, ...realizedBillingVcg },
      byCity: implantationTreeCities,
    });

    // O faturamento do período por frente: o total de cada coluna da tabela por
    // mês de implantação (as implantações do mês e as de meses anteriores), com o
    // valor. É o "total faturado neste mês" de cada frente.
    const billedInPeriod = (target: "Serviços" | "VCG") => ({
      connections: billingByImplantationMonth.reduce(
        (sum, item) => sum + (target === "VCG" ? item.vcg : item.services),
        0,
      ),
      value: billingCohortEntries
        .filter((item) => item.front === target)
        .reduce((sum, item) => sum + item.value, 0),
    });
    // A linha "neste mês" vem da mesma base do total e do "de outros meses".
    const billedThisMonthServices = billedThisMonthFrom(
      billingCohortEntries,
      "Serviços",
      isServiceAvulsoInstallment,
    );
    const billedThisMonthVcg = billedThisMonthFrom(
      billingCohortEntries,
      "VCG",
      isServiceAvulsoInstallment,
    );
    // As Faturadas do card contra as cobranças lançadas no mês: quantas têm cobrança na
    // referência do mês e quantas só têm cobrança de antes (ou do arquivo antigo).
    // Em "todos os meses" não há mês para comparar: "com cobrança" é qualquer referência do
    // Serviço Avulso, e o que sobra só tem o arquivo antigo de Faturamento Implantação.
    const chargedThroughMonth = new Set(
      month === "all"
        ? []
        : [...billingOfMonth.serviceAvulso]
            .filter(([, value]) => value > 0)
            .map(([connection]) => connection),
    );
    const billedByMonthCharge = (target: "Serviços" | "VCG") =>
      splitBilledByMonthCharge(
        realizedBillingRecords
          .filter(
            (record) =>
              record.front === target &&
              record.status === "Faturada" &&
              !record.social,
          )
          .map((record) => record.connection),
        new Set(
          billingCohortEntries
            .filter(
              (item) =>
                (month === "all" || !item.fromOtherMonth) &&
                item.front === target,
            )
            .map((item) => item.connection)
            .filter(Boolean),
        ),
        chargedThroughMonth,
      );
    const billedByMonthChargeServices = billedByMonthCharge("Serviços");
    const billedByMonthChargeVcg = billedByMonthCharge("VCG");
    const billedInPeriodServices = {
      ...billedInPeriod("Serviços"),
      kinds: addKinds(billedThisMonthServices.kinds, billingFromOtherMonthsServices.kinds),
      billed: realizedBillingServices.billed,
      socialCharged:
        realizedBillingServices.charged - realizedBillingServices.billed,
      others: billingFromOtherMonthsServices.connections,
    };
    const billedInPeriodVcg = {
      ...billedInPeriod("VCG"),
      kinds: addKinds(billedThisMonthVcg.kinds, billingFromOtherMonthsVcg.kinds),
      billed: realizedBillingVcg.billed,
      socialCharged: realizedBillingVcg.charged - realizedBillingVcg.billed,
      others: billingFromOtherMonthsVcg.connections,
    };
    // As árvores da aba Vendas e Implantação: a mini árvore das implantações (os
    // mesmos números da árvore da aba Árvore, com as quatro folhas de sempre) e a do
    // faturamento de cada frente (total = neste mês + meses anteriores).
    const implantationSummaryTree =
      buildImplantationSummaryTree(implantationTree);
    const billingTree = buildBillingTree({
      services: {
        total: billedInPeriodServices,
        thisMonth: billedThisMonthServices,
        otherMonths: billingFromOtherMonthsServices,
      },
      vcg: {
        total: billedInPeriodVcg,
        thisMonth: billedThisMonthVcg,
        otherMonths: billingFromOtherMonthsVcg,
      },
      allMonths: month === "all",
    });
    // E a conta que fecha a linha do mês dessa tabela com as Faturadas.
    const billedReconciliationServices = reconcileBilledWithPeriod(
      billingCohortEntries,
      realizedBillingRecords,
      "Serviços",
      month,
    );
    const billedReconciliationVcg = reconcileBilledWithPeriod(
      billingCohortEntries,
      realizedBillingRecords,
      "VCG",
      month,
    );

    // Conciliação: por que uma implantação finalizada não aparece como
    // faturada. O cruzamento passa por vários filtros encadeados e, quando
    // um deles derruba a linha, o caso some sem dizer onde quebrou — só
    // resta o rótulo genérico "Backlog"/"Clientes sem cadastro". Aqui a
    // matrícula é procurada na base bruta de faturamento, SEM nenhum filtro,
    // e o primeiro filtro que a rejeitaria vira o motivo informado.
    const billingMatchFor = (connection: string) => {
      const exact = rawBillingByConnection.get(connection);
      if (exact?.length) return { match: "Exata" as const, rows: exact };
      const withoutDigit = rawBillingByConnection.get(connection.slice(0, -1));
      if (withoutDigit?.length)
        return { match: "Sem o último dígito" as const, rows: withoutDigit };
      const withDigit = rawBillingByTrimmedConnection.get(connection);
      if (withDigit?.length)
        return { match: "Com um dígito a mais" as const, rows: withDigit };
      return { match: "Não encontrada" as const, rows: [] as Row[] };
    };
    const billingRejectionReason = (row: Row) => {
      if (
        norm(val(row, "Ocorrência Encerramento", "OCORRENCIA_ENCERRAMENTO")) !==
        "0 EXECUTADO"
      )
        return "Ocorrência de encerramento não é 0-EXECUTADO";
      if (
        !["IMPLANTACAO DE LIGACAO AGUA", "VEM COM A GENTE"].includes(
          norm(val(row, "Nome Departamento", "Departamento")),
        )
      )
        return "Departamento fora de Implantação de Ligação Água / Vem Com a Gente";
      if (
        !norm(val(row, "Tipo de Solicitação")).includes(
          "IMPLANTACAO DE LIGACAO DE AGUA",
        )
      )
        return "Tipo de solicitação não é implantação de ligação de água";
      if (
        numeric(
          val(row, "Valor Serviço Num", "Valor do Serviço", "Valor Serviço"),
        ) <= 0
      )
        return "Linha elegível, porém sem valor";
      return "";
    };
    const serviceAvulsoRejectionReason = (row: Row) => {
      if (!isServiceAvulsoBillingRow(row))
        return "Linha sem as colunas de Serviço Avulso";
      if (!isWaterImplantationCharge(row))
        return `Rubrica fora de "LIG AGUA": ${text(row, "Rubrica") || "vazia"}`;
      if (!isInteriorCity(val(row, "Nome da Localidade")))
        return `Localidade fora do interior: ${text(row, "Nome da Localidade") || "vazia"}`;
      return "";
    };
    const billingReconciliation = realizedBillingRecords
      .filter((record) => record.status !== "Faturada")
      .map((record) => {
        const { match, rows } = billingMatchFor(record.connection),
          // Basta uma linha aproveitável para a matrícula conciliar; o motivo
          // reportado é o da linha que chegou mais longe nos filtros.
          reasons = rows.map(billingRejectionReason),
          serviceAvulsoReasons = rows.map(serviceAvulsoRejectionReason),
          eligible = reasons.some((reason) => !reason),
          serviceAvulsoEligible = serviceAvulsoReasons.some(
            (reason) => !reason,
          ),
          best = rows[reasons.findIndex((reason) => !reason)] ?? rows[0],
          reason = !rows.length
            ? "Matrícula não encontrada na base de faturamento"
            : match !== "Exata"
              ? `Matrícula só bate ${match.toLowerCase()} — número diferente entre atividade e faturamento`
              : eligible || serviceAvulsoEligible
                ? "Linha aproveitável encontrada — conferir a frente e a consolidação"
                : (reasons.find(Boolean) ??
                  serviceAvulsoReasons.find(Boolean) ??
                  "Motivo não identificado");
        return {
          connection: record.connection,
          front: record.front,
          status: record.status,
          city: activityCity(record.row),
          team: activityTeam(record.row),
          activityDate: record.activityDate,
          customerName: record.customerName,
          match,
          billingRows: rows.length,
          department: text(best, "Nome Departamento", "Departamento"),
          requestType: text(best, "Tipo de Solicitação"),
          occurrence: text(
            best,
            "Ocorrência Encerramento",
            "OCORRENCIA_ENCERRAMENTO",
          ),
          rubrica: text(best, "Rubrica"),
          locality: text(best, "Nome da Localidade"),
          billingValue: numeric(
            val(
              best,
              "Valor Serviço Num",
              "Valor do Serviço",
              "Valor Serviço",
              "Valor Parcela",
            ),
          ),
          reason,
        };
      });
    const billingReconciliationSummary = [
      ...billingReconciliation
        .reduce((counts, item) => {
          const key = `${item.front}|${item.reason}`;
          return counts.set(key, (counts.get(key) ?? 0) + 1);
        }, new Map<string, number>())
        .entries(),
    ]
      .map(([key, count]) => {
        const [itemFront, ...rest] = key.split("|");
        return { front: itemFront, reason: rest.join("|"), count };
      })
      .sort((a, b) => b.count - a.count || a.front.localeCompare(b.front));

    const socialImplantationCityTotals = new Map<
      string,
      { city: string; services: number; vcg: number }
    >();
    realizedBillingRecords
      .filter((record) => record.category === "Social")
      .forEach((record) => {
        const cityName =
          activityCity(record.row) ||
          cadastroCityByConnection.get(record.connection) ||
          "";
        if (!isInteriorCity(cityName)) return;
        const key = norm(cityName);
        const label =
          INTERIOR_CITY_LABELS.find((item) => norm(item) === key) ?? cityName;
        const current = socialImplantationCityTotals.get(key) ?? {
          city: label,
          services: 0,
          vcg: 0,
        };
        if (record.front === "Serviços") current.services += 1;
        else current.vcg += 1;
        socialImplantationCityTotals.set(key, current);
      });
    const socialImplantationsByCity = [
      ...socialImplantationCityTotals.values(),
    ]
      .sort(
        (a, b) =>
          b.services + b.vcg - (a.services + a.vcg) ||
          a.city.localeCompare(b.city),
      )
      .slice(0, 10);

    const results = uniqueCount(validForms, formId),
      resultDays = uniqueCount(
        validForms,
        (row) => dateKey(formDate(row)),
      ),
      avgResultsDay = resultDays ? results / resultDays : 0,
      visitedRows = vcgActivities;
    const visited = uniqueCount(visitedRows, activityId),
      effectiveness = visited ? results / visited : 0;
    const negotiated = terms.filter((row) => row.status === "Negociação"),
      cancelled = terms.filter((row) => row.status === "Cancelada"),
      waiting = terms.filter(
        (row) => row.status === "Aguardando comparecimento",
      ),
      waitingExpired = terms.filter(
        (row) => row.range === "Aguardando vencido",
      ),
      negotiatedOnTime = terms.filter(
        (row) => row.range === "Negociado no prazo",
      ),
      negotiatedLate = terms.filter(
        (row) => row.range === "Negociado fora do prazo",
      );
    const negotiatedValue = negotiated.reduce((sum, row) => sum + row.value, 0);

    const termDashboardServices = termCases.filter(
        (row) => row.front === "Serviços",
      ),
      termDashboardVcg = termCases.filter((row) => row.front === "VCG"),
      termDashboardNegotiated = termCases.filter(
        (row) => row.billed,
      ),
      // As cinco situações abaixo obedecem a UMA ordem de precedência, e cada
      // termo cai em exatamente uma delas:
      //
      //   Faturado > Cancelado > Isento > Aguardando / Sem Status
      //
      // Isento vem antes de Aguardando porque a isenção não expira: um termo
      // isento não passa a ser cobrável por ter vencido o prazo de
      // comparecimento. Antes desta ordem, "Aguardando" não descontava os
      // isentos e "Isentos" só contava os que estavam em Sem Status — o mesmo
      // termo inflava Aguardando vencidos e não aparecia em Isentos, e a fila
      // faturável (que sempre descontou) divergia da tela ao lado: 315 contra
      // 95 vencidos, 220 isentos invisíveis no meio.
      termDashboardCancelled = termCases.filter(
        (row) => !row.billed && row.status === "Cancelado",
      ),
      // Negociado no Status Termos e sem cobrança (pedido do usuário, 30/12/2026): com o faturamento vindo do Serviço Avulso,
      // o termo negociado pode não ter cobrança, e precisa de uma situação própria para não sumir da conta.
      termDashboardNegotiatedNotBilled = termCases.filter(
        (row) => !row.billed && !row.nonBillable && row.status === "Negociado",
      ),
      termDashboardWaiting = termCases.filter(
        (row) =>
          !row.billed &&
          !row.nonBillable &&
          row.status === "Aguardando comparecimento",
      ),
      termDashboardWaitingOnTime = termDashboardWaiting.filter(
        (row) => row.range === "Aguardando no prazo",
      ),
      termDashboardWaitingExpired = termDashboardWaiting.filter(
        (row) => row.range === "Aguardando vencido",
      ),
      termDashboardNoStatus = termCases.filter(
        (row) =>
          !row.billed && !row.nonBillable && row.status === "Sem Status",
      ),
      termDashboardNonBillable = termCases.filter(
        (row) =>
          !row.billed && row.nonBillable && row.status !== "Cancelado",
      ),
      termDashboardNegotiatedOnTime = termDashboardNegotiated.filter(
        (row) => row.days !== null && row.days <= 10,
      ),
      termDashboardNegotiatedLate = termDashboardNegotiated.filter(
        (row) => row.days !== null && row.days > 10,
      ),
      termDashboardCritical = termDashboardWaiting.filter(
        (row) => row.days !== null && row.days > 15,
      );
    const termDashboardAppliedBilledServices =
      termDashboardNegotiated.filter((row) => row.front === "Serviços");
    const termDashboardAppliedBilledVcg = termDashboardNegotiated.filter(
      (row) => row.front === "VCG",
    );
    const sumTermValuesByOs = (rows: TermCase[]) => {
      const valuesByOs = new Map<string, number>();
      rows.forEach((row) =>
        valuesByOs.set(
          row.os,
          Math.max(valuesByOs.get(row.os) ?? 0, row.value),
        ),
      );
      return [...valuesByOs.values()].reduce((sum, value) => sum + value, 0);
    };
    const termDashboardAppliedBilledValue = sumTermValuesByOs(
      termDashboardNegotiated,
    );
    const termDashboardAppliedBilledServicesValue =
      sumTermValuesByOs(termDashboardAppliedBilledServices);
    const termDashboardAppliedBilledVcgValue = sumTermValuesByOs(
      termDashboardAppliedBilledVcg,
    );
    const termDashboardBillableQueue = termCases.filter(
      (row) =>
        !row.billed &&
        !row.nonBillable &&
        (row.status === "Aguardando comparecimento" ||
          row.status === "Sem Status"),
    );
    const commissionFileIndex = buildCommissionIndex(store.termCommission);
    const termCommissionSummary = summarizeCommission(commissionFileIndex);
    // Listas para mandar à Comissão (pedido do usuário, 16/12/2026): o que ela disse que vai faturar e ainda não faturou, e o
    // que está aguardando comparecimento ou sem status, para ela dar o parecer. Três grupos sem sobreposição.
    const commissionOpenTerms = termCases.filter(
      (t) => !t.billed && !t.nonBillable && t.status !== "Cancelado" && t.status !== "Negociado",
    );
    const termCommissionToBill = commissionOpenTerms.filter((t) =>
      isCommissionReleased(t.os, commissionFileIndex),
    );
    const termCommissionAwaiting = commissionOpenTerms.filter(
      (t) =>
        t.status === "Aguardando comparecimento" &&
        t.range === "Aguardando vencido" &&
        !isCommissionReleased(t.os, commissionFileIndex),
    );
    const termCommissionNoStatus = commissionOpenTerms.filter(
      (t) => t.status === "Sem Status" && !isCommissionReleased(t.os, commissionFileIndex),
    );
    const termCommissionPlaced = {
      cancelled: termCases.filter((t) => t.commissionPlacement === "Cancelado pela Comissão").length,
      notBilling: termCases.filter((t) => t.commissionPlacement === "Não fatura (Comissão)").length,
      awaiting: termCases.filter((t) => t.commissionPlacement === "Aguardando comparecimento (Comissão)").length,
    };
    // Reincidentes faturáveis (pedido do usuário, 19/10/2026; lib/term-recurrence.ts): o termo da fila
    // que tem outra O.S. mais antiga na mesma matrícula só fatura com aval da gerência. Continua
    // FATURÁVEL (fica no total da fila e na previsão), mas NÃO está liberado nem é "futuro": quem
    // trabalha a fila não pode cobrá-lo sem o aval, e mostrá-lo também em Liberados faria a soma dos
    // cards passar do total ("dá a entender que tem mais de 186 termos", 19/10/2026). Por isso a fila
    // se parte em TRÊS, sem sobreposição: reincidentes + futuros + liberados = total faturáveis.
    // A reincidência é da matrícula, então olha allTermCases (sem filtro de mês, cidade ou frente).
    const termRecurrenceIndex = buildRecurrenceIndex(allTermCases);
    // A Comissão já liberou o termo para faturar (arquivo semanal, lib/term-commission.ts): ele deixa de depender do aval
    // e vai para a fila comum, com a observação "Reincidente" (decisão do usuário, 16/12/2026).
    const termCommissionIndex = buildCommissionIndex(store.termCommission);
    const isHeldRecurrent = (term: { os: string; matricula: string }) =>
      isRecurrentTerm(term as never, termRecurrenceIndex) &&
      !isCommissionReleased(term.os, termCommissionIndex);
    const termRecurrenceItems = recurrentQueueItems(
      termDashboardBillableQueue.filter((term) => !isCommissionReleased(term.os, termCommissionIndex)),
      termRecurrenceIndex,
    );
    const termRecurrence = summarizeRecurrence(termRecurrenceItems);
    const termRecurrentKeys = new Set(
      termRecurrenceItems.map(({ term }) => term.key),
    );
    const termBillableOrdinaryQueue = termDashboardBillableQueue.filter(
      (row) => !termRecurrentKeys.has(row.key),
    );
    // A fila inteira inclui quem ainda está dentro dos 10 dias de
    // comparecimento — esse cliente tem prazo e não há o que cobrar dele
    // ainda. Separa-se então o que já está liberado.
    //
    // A separação tem DUAS naturezas, e por isso aparece aberta em vez de num
    // número só: "Aguardando vencido" passou dos 10 dias contados da
    // notificação; "Sem Status" não tem relógio nenhum, porque a O.S. não foi
    // localizada na pasta Status Termos — não há prazo correndo a favor do
    // cliente, mas também não há confirmação de que ele foi notificado.
    // Somar as duas num rótulo só esconderia essa diferença de quem decide.
    const termBillableWithinDeadline = termBillableOrdinaryQueue.filter(
      (row) => row.range === "Aguardando no prazo",
    );
    const termBillableExpired = termBillableOrdinaryQueue.filter(
      (row) => row.range === "Aguardando vencido",
    );
    const termBillableNoStatus = termBillableOrdinaryQueue.filter(
      (row) => row.status === "Sem Status",
    );
    const termBillableReleased = [
      ...termBillableExpired,
      ...termBillableNoStatus,
    ];
    // A projeção precisa usar casos realmente faturados da mesma
    // irregularidade, mesmo quando foram aplicados em meses anteriores.
    // Uma O.S. aparece no máximo uma vez em cada base de irregularidade.
    const billedTermByIrregularityAndOs = new Map<
      string,
      { irregularity: string; value: number }
    >();
    allTermCases
      .filter((row) => row.billed && row.value > 0)
      .forEach((row) => {
        const irregularity = termIrregularityCode(row);
        const key = `${irregularity}|${row.os}`;
        const current = billedTermByIrregularityAndOs.get(key);
        if (!current || row.value > current.value)
          billedTermByIrregularityAndOs.set(key, {
            irregularity,
            value: row.value,
          });
      });
    const termForecastStatsByIrregularity = new Map<
      string,
      { count: number; value: number }
    >();
    billedTermByIrregularityAndOs.forEach(({ irregularity, value }) => {
      const current = termForecastStatsByIrregularity.get(irregularity) ?? {
        count: 0,
        value: 0,
      };
      current.count += 1;
      current.value += value;
      termForecastStatsByIrregularity.set(irregularity, current);
    });
    const termForecastAverageByIrregularity = Object.fromEntries(
      [...termForecastStatsByIrregularity].map(([irregularity, stats]) => [
        irregularity,
        stats.value / stats.count,
      ]),
    ) as Record<string, number>;
    const termForecastReferenceCountsByIrregularity = Object.fromEntries(
      [...termForecastStatsByIrregularity].map(([irregularity, stats]) => [
        irregularity,
        stats.count,
      ]),
    ) as Record<string, number>;
    const termBillableQueueProjections = termDashboardBillableQueue.map(
      (row) => ({
        irregularity: termIrregularityCode(row),
        average:
          termForecastAverageByIrregularity[termIrregularityCode(row)] ?? 0,
      }),
    );
    const termForecastCoveredCount = termBillableQueueProjections.filter(
      (item) => item.average > 0,
    ).length;
    const termForecastMissingReferenceCount =
      termDashboardBillableQueue.length - termForecastCoveredCount;
    const termDashboardBillableQueueForecast =
      termBillableQueueProjections.reduce(
        (sum, item) => sum + item.average,
        0,
      );
    const termBillableReleasedForecast = termBillableReleased.reduce(
      (sum, row) =>
        sum +
        (termForecastAverageByIrregularity[termIrregularityCode(row)] ?? 0),
      0,
    );
    // Os que ainda estão no prazo são a fila de amanhã: nenhum deles pode ser
    // cobrado hoje, e todos entram em "liberados" assim que os 10 dias
    // vencerem. Por isso a seção mostra os três números juntos — o total da
    // fila, o que já pode faturar e o que ainda vai liberar — em vez de deixar
    // o terceiro como nota de rodapé de um card.
    const termBillableWithinDeadlineForecast =
      termBillableWithinDeadline.reduce(
        (sum, row) =>
          sum +
          (termForecastAverageByIrregularity[termIrregularityCode(row)] ?? 0),
        0,
      );
    const termAverageBilledValue = termForecastCoveredCount
      ? termDashboardBillableQueueForecast / termForecastCoveredCount
      : 0;
    const queueIrregularities = new Set(
      termBillableQueueProjections.map((item) => item.irregularity),
    );
    const termForecastReferenceCount = [...queueIrregularities].reduce(
      (sum, irregularity) =>
        sum + (termForecastReferenceCountsByIrregularity[irregularity] ?? 0),
      0,
    );
    // A fila faturável dos dois cards acima é só do mês filtrado: termCases
    // recorta pela data de APLICAÇÃO. Um termo aplicado em março e ainda
    // aguardando comparecimento continua faturável hoje, mas some da tela
    // quando o filtro está em setembro — e o total parado parece muito menor
    // do que é.
    //
    // O prazo de 10 dias não tira ninguém da fila: vencido segue faturável, só
    // fica mais urgente (por isso a legenda "fila de ação completa"). Quem sai
    // é o faturado e o isento.
    const isBillableQueueRow = (row: (typeof termCasesAllPeriods)[number]) =>
      !row.billed &&
      !row.nonBillable &&
      (row.status === "Aguardando comparecimento" ||
        row.status === "Sem Status");
    const billableQueueMetrics = (rows: typeof termCasesAllPeriods) => {
      const queue = rows.filter(isBillableQueueRow);
      return {
        count: queue.length,
        // Mesma projeção do card de previsão — média dos já faturados da mesma
        // irregularidade. Um valor calculado de outro jeito não fecharia com o
        // card ao lado, que é onde a pessoa olha logo em seguida.
        value: queue.reduce(
          (sum, row) =>
            sum +
            (termForecastAverageByIrregularity[termIrregularityCode(row)] ?? 0),
          0,
        ),
      };
    };
    // O acumulado é por mês de aplicação e ignora o filtro de dia: um dia
    // específico não recorta um ano. Com o filtro de dia em "todos" — o caso
    // normal — a linha do mês bate exatamente com o card Faturáveis.
    const billableMonthsInYear = (from: string, to: string) =>
      termCasesAllPeriods.filter((row) => {
        const applicationMonth = monthKey(row.application);
        return (
          !!applicationMonth &&
          applicationMonth >= from &&
          applicationMonth <= to
        );
      });
    const billableYearStart =
      month === "all" ? "" : `${month.slice(0, 4)}-01`;
    const billablePreviousMonth =
      month === "all"
        ? ""
        : monthKey(
            new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 2, 1),
          );
    // Janeiro não tem mês anterior dentro do próprio ano; a faixa fica vazia e
    // a tela diz isso em vez de mostrar um zero sem explicação.
    const termBillableEarlierMonths =
      month === "all" || billablePreviousMonth < billableYearStart
        ? { count: 0, value: 0 }
        : billableQueueMetrics(
            billableMonthsInYear(billableYearStart, billablePreviousMonth),
          );
    const termBillableEarlierMonthsLabel =
      month === "all" || billablePreviousMonth < billableYearStart
        ? ""
        : billablePreviousMonth === billableYearStart
          ? monthLabel(billableYearStart)
          : `${monthLabel(billableYearStart)} a ${monthLabel(billablePreviousMonth)}`;
    const termBillableCurrentMonth =
      month === "all"
        ? { count: 0, value: 0 }
        : billableQueueMetrics(billableMonthsInYear(month, month));
    const termBillableYearTotal = {
      count: termBillableEarlierMonths.count + termBillableCurrentMonth.count,
      value: termBillableEarlierMonths.value + termBillableCurrentMonth.value,
    };
    // Mês a mês, e em que situação cada faturável está hoje.
    //
    // O prazo de 10 dias só existe para "Aguardando comparecimento", e corre a
    // partir da NOTIFICAÇÃO (com a aplicação como reserva quando não há
    // notificação) — não da aplicação. Sem Status não tem relógio nenhum: a
    // O.S. não foi localizada na pasta Status Termos, então não há prazo a
    // vencer. Por isso as três colunas somam o total e nenhuma se sobrepõe.
    const termBillableYearQueue =
      month === "all"
        ? []
        : billableMonthsInYear(billableYearStart, month).filter(
            isBillableQueueRow,
          );
    const termBillableByMonth = [
      ...new Set(
        termBillableYearQueue.map((row) => monthKey(row.application)),
      ),
    ]
      .sort()
      .map((applicationMonth) => {
        const rows = termBillableYearQueue.filter(
          (row) => monthKey(row.application) === applicationMonth,
        );
        // Os reincidentes têm coluna própria e ficam fora das três situações (mesma partição dos cards:
        // no prazo + vencidos + sem status + reincidentes = total).
        const ordinary = rows.filter(
          (row) => !isHeldRecurrent(row),
        );
        return {
          month: applicationMonth,
          onTime: ordinary.filter((row) => row.range === "Aguardando no prazo")
            .length,
          expired: ordinary.filter((row) => row.range === "Aguardando vencido")
            .length,
          noStatus: ordinary.filter((row) => row.status === "Sem Status")
            .length,
          recurrent: rows.length - ordinary.length,
          count: rows.length,
          value: rows.reduce(
            (sum, row) =>
              sum +
              (termForecastAverageByIrregularity[termIrregularityCode(row)] ??
                0),
            0,
          ),
        };
      });

    const termBillingOsForSelectedFront = new Set(
      termCasesAllPeriods.map((row) => row.os),
    );
    const termBillingRowsForPeriod = scopedTermBillingRows.filter(
      (row) =>
        (month === "all" || monthKey(termBillingDate(row)) === month) &&
        (city === "all" || norm(termBillingCity(row)) === norm(city)) &&
        (front === "all" || termBillingOsForSelectedFront.has(termBillingOs(row))),
    );
    const termBillingByOs = new Map<string, { value: number; row: Row }>();
    termBillingRowsForPeriod.forEach((row, index) => {
      // A cobrança do Serviço Avulso conta por matrícula e mês: o mesmo termo cobrado em dois meses soma os dois.
      const os = row.__SERVICO_AVULSO
          ? `SA|${String(row.MATRICULA ?? "") || index}|${String(row.__SERVICO_AVULSO)}`
          : termBillingOs(row) ||
            `${String(row.__PATH ?? row.__FILE ?? "SEM ARQUIVO")}|${index}`,
        value = termBillingValue(row),
        current = termBillingByOs.get(os);
      if (!current || value > current.value)
        termBillingByOs.set(os, { value, row });
    });
    const termDashboardNegotiatedValue = [...termBillingByOs.values()].reduce(
      (sum, item) => sum + item.value,
      0,
    );
    const termDashboardBilledInPeriod = termBillingByOs.size;
    // De tudo que foi faturado no período, separa o que já tinha sido
    // aplicado num mês anterior — o faturamento de um termo costuma cair
    // depois do mês em que ele foi aplicado, então o total do mês e o total
    // "aplicado e faturado no mesmo mês" nunca batem por natureza.
    const termApplicationMonthByOs = new Map<string, string>();
    termCasesAllPeriods.forEach((row) => {
      const os = row.os,
        applicationMonth = monthKey(row.application);
      if (!os || !applicationMonth) return;
      const current = termApplicationMonthByOs.get(os);
      if (!current || applicationMonth < current)
        termApplicationMonthByOs.set(os, applicationMonth);
    });
    let termBilledAppliedSameMonth = 0,
      termBilledAppliedSameMonthValue = 0,
      termBilledAppliedEarlierMonths = 0,
      termBilledAppliedEarlierValue = 0,
      termBilledWithoutApplication = 0,
      termBilledWithoutApplicationValue = 0;
    termBillingByOs.forEach((item, os) => {
      const billingMonth = monthKey(termBillingDate(item.row)),
        applicationMonth = termApplicationMonthByOs.get(termBillingOs(item.row) || os);
      if (!applicationMonth || !billingMonth) {
        termBilledWithoutApplication += 1;
        termBilledWithoutApplicationValue += item.value;
        return;
      }
      if (applicationMonth < billingMonth) {
        termBilledAppliedEarlierMonths += 1;
        termBilledAppliedEarlierValue += item.value;
        return;
      }
      termBilledAppliedSameMonth += 1;
      termBilledAppliedSameMonthValue += item.value;
    });
    const termAppliedAndNegotiatedSameMonth = termCases.filter(
      (row) =>
        row.billed &&
        row.application &&
        row.negotiation &&
        monthKey(row.application) === monthKey(row.negotiation),
    ).length;
    // Decompõe a diferença entre "aplicados neste mês e já faturados" e
    // "aplicados e faturados neste mês": um termo aplicado no mês pode ter
    // sido faturado em outro, e há casos marcados como faturados sem data
    // de negociação registrada. Sem isso os dois números parecem o mesmo
    // indicador dando resultados diferentes.
    //
    // Este contador e termBilledAppliedEarlierMonths (card ao lado) são
    // TRANSPOSTOS, não duplicatas — é a leitura horizontal e a vertical da
    // mesma matriz:
    //
    //                        | faturado no mês | faturado em outro mês
    //   aplicado no mês      |        A        |          B   ← daqui
    //   aplicado em outro    |        C        |          —
    //                                  ↑ termBilledAppliedEarlierMonths
    //
    // B é "apliquei agora, faturou depois" (o atraso da coorte do mês); C é
    // "apliquei antes, faturou agora". Direções opostas, e os dois cards só
    // compartilham a célula A. Por isso as legendas dizem qual eixo cada card
    // fixa: sem isso, B parece uma repetição de C e alguém o remove.
    //
    // A comparação é de desigualdade, então o contador é de "outro mês" —
    // como diz o rótulo na tela — e não de "mês posterior". O nome anterior
    // (termAppliedBilledLaterMonth) prometia uma ordem que a conta não
    // garante: um faturamento anterior à aplicação também cai aqui, e isso
    // é justamente um sinal de inconsistência que vale enxergar.
    const termAppliedBilledOtherMonth = termCases.filter(
      (row) =>
        row.billed &&
        row.application &&
        row.negotiation &&
        monthKey(row.application) !== monthKey(row.negotiation),
    ).length;
    const termAppliedBilledWithoutDate = termCases.filter(
      (row) => row.billed && (!row.application || !row.negotiation),
    ).length;
    // As árvores do faturamento dos termos (aba Termos): as mesmas contagens e os mesmos
    // valores dos dois cards que elas substituem, só reunidos.
    const termBillingTrees = buildTermBillingTrees({
      appliedAndBilled: {
        count: termDashboardNegotiated.length,
        value: termDashboardAppliedBilledValue,
        sameMonth: termAppliedAndNegotiatedSameMonth,
        otherMonth: termAppliedBilledOtherMonth,
        withoutDate: termAppliedBilledWithoutDate,
      },
      billedInPeriod: {
        count: termDashboardBilledInPeriod,
        value: termDashboardNegotiatedValue,
        sameMonth: {
          count: termBilledAppliedSameMonth,
          value: termBilledAppliedSameMonthValue,
        },
        earlierMonths: {
          count: termBilledAppliedEarlierMonths,
          value: termBilledAppliedEarlierValue,
        },
        withoutApplication: {
          count: termBilledWithoutApplication,
          value: termBilledWithoutApplicationValue,
        },
      },
    });
    const termNegotiationDays = termDashboardNegotiated
      .map((row) => row.days)
      .filter((days): days is number => days !== null);
    const termAverageNegotiationDays = termNegotiationDays.length
      ? termNegotiationDays.reduce((sum, days) => sum + days, 0) /
        termNegotiationDays.length
      : 0;
    const termStatusDistribution = [
      { name: "Faturados", value: termDashboardNegotiated.length },
      { name: "Negociado sem faturamento", value: termDashboardNegotiatedNotBilled.length },
      { name: "Cancelados", value: termDashboardCancelled.length },
      { name: "Aguardando no prazo", value: termDashboardWaitingOnTime.length },
      {
        name: "Aguardando vencidos",
        value: termDashboardWaitingExpired.length,
      },
      { name: "Sem Status", value: termDashboardNoStatus.length },
      { name: "Isentos", value: termDashboardNonBillable.length },
    ];
    // A árvore dos termos (aba "Árvore"): TERMOS → Serviços e VCG → a situação de
    // cada termo. Só reúne as MESMAS listas dos cards da aba Termos (Faturado,
    // Cancelado, Isento, Aguardando no prazo, Aguardando vencido e Sem Status), por
    // frente e por cidade, então a árvore tem de bater com eles.
    // "Serviços" é tudo o que não é VCG; "Serviços sem a Recuperação" e "Recuperação de Cortados" são
    // os dois ramos que a árvore do painel separa (pedido do usuário, 04/12/2026).
    const termTreeFront = (
      target: "Serviços" | "VCG" | "Serviços sem a Recuperação" | "Recuperação de Cortados",
      inCity: (row: TermCase) => boolean = () => true,
    ): TermFrontInput => {
      const inFront = (row: TermCase) =>
        target === "VCG"
          ? row.front === "VCG"
          : target === "Serviços"
            ? row.front === "Serviços"
            : row.front === "Serviços" &&
              isRecoveryTeam(row.team) === (target === "Recuperação de Cortados");
      const count = (rows: TermCase[]) =>
        rows.filter((row) => inFront(row) && inCity(row)).length;
      return {
        total: count(termCases),
        billed: count(termDashboardNegotiated),
        negotiatedNotBilled: count(termDashboardNegotiatedNotBilled),
        waitingOnTime: count(termDashboardWaitingOnTime),
        waitingExpired: count(termDashboardWaitingExpired),
        noStatus: count(termDashboardNoStatus),
        cancelled: count(termDashboardCancelled),
        nonBillable: count(termDashboardNonBillable),
      };
    };
    const termTreeCityName = (row: TermCase) => row.city || "Sem cidade";
    const termTreeCities = [...new Set(termCases.map(termTreeCityName))];
    // A árvore da aba Termos: Serviços, Recuperação de Cortados e VCG.
    const termTree = buildTermTree({
      services: termTreeFront("Serviços sem a Recuperação"),
      recovery: termTreeFront("Recuperação de Cortados"),
      vcg: termTreeFront("VCG"),
      byCity: termTreeCities.map((city) => {
        const inCity = (row: TermCase) => termTreeCityName(row) === city;
        return {
          city,
          services: termTreeFront("Serviços sem a Recuperação", inCity),
          recovery: termTreeFront("Recuperação de Cortados", inCity),
          vcg: termTreeFront("VCG", inCity),
        };
      }),
    });
    const termNonBillableReasons = [
      "Nome Genérico",
      "Categoria Social",
      "Situação da ligação",
      COMMISSION_NON_BILLING_REASON,
    ].map((name) => ({
      name,
      value: termDashboardNonBillable.filter(
        (row) => row.nonBillableReason === name,
      ).length,
    }));
    // Matriz inteiramente dinâmica: uma O.S. consolidada por termo.
    // Status, faturamento e totais são recalculados a cada atualização.
    const termManualHistoryEnabled = false;
    const termMatrixColumns = [
      ...new Set(
        termCasesAllPeriods
          .filter((row) => row.billed && row.negotiation)
          .map((row) => monthKey(row.negotiation)),
      ),
    ].sort();
    if (
      termCasesAllPeriods.some(
        (row) => !row.billed || !row.negotiation,
      )
    )
      termMatrixColumns.push("Sem faturamento");
    const termMatrixApplicationMonths = [
      ...new Set(
        termCasesAllPeriods
          .map((row) => monthKey(row.application ?? row.notification))
          .filter(Boolean),
      ),
    ].sort();
    const termMatrixRows = termMatrixApplicationMonths.map(
      (applicationMonth) => {
        const applicationRows = termCasesAllPeriods.filter(
          (row) =>
            monthKey(row.application ?? row.notification) === applicationMonth,
        );
        const values = Object.fromEntries(
          termMatrixColumns.map((billingMonth) => [
            billingMonth,
            applicationRows.filter((row) => {
              const rowBillingMonth =
                row.billed && row.negotiation
                  ? monthKey(row.negotiation)
                  : "Sem faturamento";
              return rowBillingMonth === billingMonth;
            }).length,
          ]),
        );
        return {
          applicationMonth,
          values,
          total: applicationRows.length,
          origin:
            applicationMonth <= OFFICIAL_TERM_HISTORY_END
              ? "Termos de Janeiro a Agosto"
              : "Arquivos da pasta — set/26 em diante",
        };
      },
    );
    const termMatrixColumnTotals = Object.fromEntries(
      termMatrixColumns.map((billingMonth) => [
        billingMonth,
        termMatrixRows.reduce(
          (sum, row) => sum + Number(row.values[billingMonth] ?? 0),
          0,
        ),
      ]),
    );
    const termMatrixTotal = termMatrixRows.reduce(
      (sum, row) => sum + row.total,
      0,
    );

    // Visão gerencial do ciclo de faturamento: cada coluna representa o
    // intervalo do dia 21 do mês anterior até o dia 20 do mês indicado.
    // Ex.: fev/26 = 21/01/2026 a 20/02/2026.
    const termCycleColumns = [
      ...new Set(
        termCasesAllPeriods
          .filter((row) => row.billed && row.negotiation)
          .map((row) => billingCycleMonthKey(row.negotiation))
          .filter(Boolean),
      ),
    ].sort();
    const termCycleRows = termMatrixApplicationMonths.map(
      (applicationMonth) => {
        const applicationRows = termCasesAllPeriods.filter(
          (row) =>
            monthKey(row.application ?? row.notification) === applicationMonth,
        );
        const billedRows = applicationRows.filter(
          (row) => row.billed && row.negotiation,
        );
        const values = Object.fromEntries(
          termCycleColumns.map((cycleMonth) => [
            cycleMonth,
            billedRows.filter(
              (row) => billingCycleMonthKey(row.negotiation) === cycleMonth,
            ).length,
          ]),
        );
        // A situação atual da O.S. define uma única coluna, com faturamento
        // em primeiro lugar, cancelamento e isenção em colunas próprias e os
        // casos realmente sem status à parte. Assim, cada linha sempre fecha
        // exatamente no total aplicado.
        const cancelled = applicationRows.filter(
          (row) => termCycleBucket(row) === "cancelled",
        ).length;
        const exempt = applicationRows.filter(
          (row) => termCycleBucket(row) === "exempt",
        ).length;
        const waiting = applicationRows.filter(
          (row) => termCycleBucket(row) === "waiting",
        ).length;
        const noStatus = applicationRows.filter(
          (row) => termCycleBucket(row) === "noStatus",
        ).length;
        return {
          applicationMonth,
          values,
          billed: billedRows.length,
          cancelled,
          exempt,
          noStatus,
          waiting,
          total: applicationRows.length,
        };
      },
    );
    const termCycleColumnTotals = Object.fromEntries(
      termCycleColumns.map((cycleMonth) => [
        cycleMonth,
        termCycleRows.reduce(
          (sum, row) => sum + Number(row.values[cycleMonth] ?? 0),
          0,
        ),
      ]),
    );
    const termCycleTotals = termCycleRows.reduce(
      (totals, row) => ({
        billed: totals.billed + row.billed,
        cancelled: totals.cancelled + row.cancelled,
        exempt: totals.exempt + row.exempt,
        noStatus: totals.noStatus + row.noStatus,
        waiting: totals.waiting + row.waiting,
        total: totals.total + row.total,
      }),
      {
        billed: 0,
        cancelled: 0,
        exempt: 0,
        noStatus: 0,
        waiting: 0,
        total: 0,
      },
    );
    // A mesma tabela pelo mês de calendário inteiro (do dia 1 ao último dia),
    // em vez do ciclo 21 a 20 (pedido do usuário, 07/10/2026: "quero do mês
    // inteiro para vermos tudo dentro do mês"). Só as colunas dos meses de
    // faturamento mudam: o rateio por situação (faturado, cancelado, isento,
    // sem status, aguardando) e o total de cada linha são os mesmos do ciclo,
    // então as duas tabelas fecham nos mesmos totais (termCycleTotals).
    const termMonthColumns = [
      ...new Set(
        termCasesAllPeriods
          .filter((row) => row.billed && row.negotiation)
          .map((row) => monthKey(row.negotiation))
          .filter(Boolean),
      ),
    ].sort();
    const termMonthRows = termCycleRows.map((cycleRow) => {
      const monthBilledRows = termCasesAllPeriods.filter(
        (row) =>
          row.billed &&
          row.negotiation &&
          monthKey(row.application ?? row.notification) ===
            cycleRow.applicationMonth,
      );
      return {
        ...cycleRow,
        values: Object.fromEntries(
          termMonthColumns.map((billingMonth) => [
            billingMonth,
            monthBilledRows.filter(
              (row) => monthKey(row.negotiation) === billingMonth,
            ).length,
          ]),
        ),
      };
    });
    const termMonthColumnTotals = Object.fromEntries(
      termMonthColumns.map((billingMonth) => [
        billingMonth,
        termMonthRows.reduce(
          (sum, row) => sum + Number(row.values[billingMonth] ?? 0),
          0,
        ),
      ]),
    );
    // O card "Faturamento ocorrido no período" conta mês de calendário
    // (01 a 30/09, por exemplo) e a matriz conta o ciclo 21 a 20 (21/08 a
    // 20/09). As duas janelas só têm em comum os dias 01 a 20: tudo que foi
    // negociado do dia 21 em diante está no ciclo do mês seguinte, e num
    // faturamento que fecha no dia 20 é justamente aí que a negociação se
    // concentra. Sem mostrar as duas contas lado a lado, o mesmo faturamento
    // aparece com dois totais distintos em painéis vizinhos e parece erro.
    //
    // Os números abaixo saem da MESMA fonte da matriz (termCycleRows), e não
    // de um recorte paralelo da pasta de faturamento: um terceiro total, ainda
    // que defensável, só acrescentaria uma linha nova para conciliar.
    const termCycleBilledInPeriod = Number(termCycleColumnTotals[month] ?? 0);
    const termCycleBilledAppliedSameMonth = Number(
      termCycleRows.find((row) => row.applicationMonth === month)?.values[
        month
      ] ?? 0,
    );
    // "Outros meses", não "anteriores": a conta é o resto da coluna. Uma
    // negociação registrada antes da aplicação cairia aqui, e é inconsistência
    // de origem que vale continuar enxergando.
    const termCycleBilledAppliedOtherMonths =
      termCycleBilledInPeriod - termCycleBilledAppliedSameMonth;
    const termCycleExportRows: Record<TermCycleBucket | "total", TermCase[]> = {
      billed: termCasesAllPeriods.filter(
        (row) => termCycleBucket(row) === "billed",
      ),
      cancelled: termCasesAllPeriods.filter(
        (row) => termCycleBucket(row) === "cancelled",
      ),
      exempt: termCasesAllPeriods.filter(
        (row) => termCycleBucket(row) === "exempt",
      ),
      noStatus: termCasesAllPeriods.filter(
        (row) => termCycleBucket(row) === "noStatus",
      ),
      waiting: termCasesAllPeriods.filter(
        (row) => termCycleBucket(row) === "waiting",
      ),
      total: termCasesAllPeriods,
    };
    // Os totais permanecem derivados das bases carregadas; não há ajuste
    // histórico fixo na visão operacional.
    const adjustedAppliedEnabled = false;
    const appliedVcg = termCases.filter(
      (row) => row.front === "VCG",
    ).length;
    const appliedTotal = termCases.length;
    const termDailyProductionMap = new Map<
      string,
      { day: string; services: number; recovery: number; vcg: number }
    >();
    termCases.forEach((row) => {
      const day = dateKey(row.application ?? row.notification);
      if (!day) return;
      const current = termDailyProductionMap.get(day) ?? {
        day,
        services: 0,
        recovery: 0,
        vcg: 0,
      };
      // A Recuperação de Cortados tem linha própria na matriz (07/12/2026): Serviços fica sem ela.
      if (row.front === "VCG") current.vcg += 1;
      else if (isRecoveryTeam(row.team)) current.recovery += 1;
      else current.services += 1;
      termDailyProductionMap.set(day, current);
    });
    const termDailyProduction = [...termDailyProductionMap.values()]
      .sort((a, b) => a.day.localeCompare(b.day))
      .map((row) => ({ ...row, total: row.services + row.recovery + row.vcg }));
    // Os termos do card, abertos pela frente de serviço da equipe que os
    // aplicou: as linhas somam sempre o card "Termos aplicados".
    const { fronts: termsByServiceFront, unmappedTeams: termsUnmappedTeams } =
      groupTermsByServiceFront(termCases.map((row) => row.team));
    // Quantos casos vieram da fonte histórica oficial de jan/26 a ago/26.
    // Mostrado na Auditoria para deixar explícita a divisão de origem.
    const termCasesFromReference = termCasesAllPeriods.filter(
      (row) => row.fromReference,
    ).length;

    const evolutionMonths = [...months].sort().slice(-8);
    const monthlyEvolution = evolutionMonths.map((key) => {
      const periodActivities = scopedActivities.filter(
        (row) => monthKey(activityDate(row)) === key,
      );
      const periodForms = scopedForms.filter(
        (row) =>
          monthKey(formDate(row)) === key &&
          VCG_TEAMS.includes(formTeam(row)) &&
          (formDate(row)?.getTime() ?? 0) >= VCG_START_DATE.getTime() &&
          formType(row) === "Faturável",
      );
      const vcgSaleKeys = new Set(
        [
          ...periodActivities.filter(isVcgSale).map(activityFaturableKey),
          ...periodForms.map(formFaturableKey),
        ].filter(Boolean),
      );
      const periodTerms = allTermCases.filter(
        (row) => monthKey(row.application ?? row.notification) === key,
      );
      const salesCommercial = periodActivities.filter(isCommercialSale).length;
      const salesVcg = vcgSaleKeys.size;
      // Venda Outros Canais do mês (as O.S. do Atendimento, sem repetidas, pelo mês de encerramento);
      // entra em salesTotal, como no card Total de vendas.
      const salesOther = otherChannelRows.filter(
        (row) => attendanceClosingMonth(row) === key,
      ).length;
      const implantationServices = implantationMeasure(
        periodActivities.filter(
          (row) =>
            isImplantation(row) && activityFront(row) === "Serviços",
        ),
      );
      const implantationVcg = implantationMeasure(
        periodActivities.filter(
          (row) =>
            isImplantation(row) && activityFront(row).includes("VCG"),
        ),
      );
      // Serviços sem a Recuperação de Cortados, que tem a linha dela (04/12/2026).
      const termsRecovery = periodTerms.filter(
        (row) => row.front === "Serviços" && isRecoveryTeam(row.team),
      ).length;
      const termsServices =
        periodTerms.filter((row) => row.front === "Serviços").length - termsRecovery;
      const termsVcg = periodTerms.filter((row) => row.front === "VCG").length;
      return {
        month: key,
        salesCommercial,
        salesVcg,
        salesOther,
        salesTotal: salesCommercial + salesVcg + salesOther,
        implantationServices,
        implantationVcg,
        implantationTotal: implantationServices + implantationVcg,
        termsServices,
        termsRecovery,
        termsVcg,
        termsTotal: termsServices + termsRecovery + termsVcg,
      };
    });
    const evolutionDefinitions: EvolutionDefinition[] = [
      {
        label: "Vendas · Comercial",
        indicator: "venda",
        front: "Comercial",
        actual: "salesCommercial",
      },
      {
        label: "Vendas · VCG",
        indicator: "venda",
        front: "VCG",
        actual: "salesVcg",
      },
      {
        label: "Vendas · Outros canais",
        indicator: "venda",
        front: "Outros canais",
        actual: "salesOther",
      },
      {
        label: "Implantações · Serviços",
        indicator: "implantacao",
        front: "Serviços",
        actual: "implantationServices",
      },
      {
        label: "Implantações · VCG",
        indicator: "implantacao",
        front: "VCG",
        actual: "implantationVcg",
      },
      {
        label: "Termos · Serviços",
        indicator: "termos",
        front: "Serviços",
        actual: "termsServices",
      },
      {
        label: "Termos · Recuperação de Cortados",
        indicator: "termos",
        front: "Recuperação de Cortados",
        actual: "termsRecovery",
      },
      {
        label: "Termos · VCG",
        indicator: "termos",
        front: "VCG",
        actual: "termsVcg",
      },
    ];
    const totalEvolutionDefinitions: EvolutionDefinition[] = [
      {
        label: "Vendas · Total",
        indicator: "venda",
        front: "Total",
        actual: "salesTotal",
      },
      {
        label: "Implantações · Total",
        indicator: "implantacao",
        front: "Total",
        actual: "implantationTotal",
      },
      {
        label: "Termos · Total",
        indicator: "termos",
        front: "Total",
        actual: "termsTotal",
      },
    ];
    const effectiveEvolutionDefinitions = ["venda", "implantacao", "termos"].flatMap(
      (indicator) => {
        const typedIndicator = indicator as GoalIndicator;
        const hasSpecificGoal = goalEntries.some(
          (entry) =>
            entry.indicator === typedIndicator && entry.front !== "Total",
        );
        return hasSpecificGoal
          ? evolutionDefinitions.filter(
              (definition) => definition.indicator === typedIndicator,
            )
          : totalEvolutionDefinitions.filter(
              (definition) => definition.indicator === typedIndicator,
            );
      },
    );
    const evolutionRows = effectiveEvolutionDefinitions.map((definition) => ({
      label: definition.label,
      indicator: definition.indicator,
      front: definition.front,
      values: monthlyEvolution.map((period) => ({
        month: period.month,
        actual: Number(period[definition.actual]),
        goal:
          definition.front === "Total"
            ? goalTotalValue(goalEntries, period.month, definition.indicator)
            : goalValue(
                goalEntries,
                period.month,
                definition.indicator,
                definition.front,
              ),
      })),
    }));
    // Comparativo único de Venda x Implantação: mesma leitura mensal usada
    // nos cards de meta, para não haver dois modelos de número no painel.
    const salesImplantationTrend = monthlyEvolution.map((period) => ({
      month: period.month,
      salesGoal: goalTotalValue(goalEntries, period.month, "venda"),
      salesActual: period.salesTotal,
      implantationGoal: goalTotalValue(goalEntries, period.month, "implantacao"),
      implantationActual: period.implantationTotal,
    }));
    const byCity = [...new Set(implRows.map(activityCity).filter(Boolean))]
      .map((cityName) => {
        const rows = implRows.filter(
          (row) => norm(activityCity(row)) === norm(cityName),
        );
        return {
          city: cityName,
          implantations: implantationMeasure(rows.filter(isImplantation)),
        };
      })
      .sort((a, b) => b.implantations - a.implantations)
      .slice(0, 10);
    const teams = VCG_TEAMS.map((team) => {
        const teamVisitedRows = visitedRows.filter(
            (row) => activityTeam(row) === team,
          ),
          teamVisited = uniqueCount(teamVisitedRows, activityId),
          teamExec = uniqueCount(
            teamVisitedRows.filter(
              (row) => activityStatus(row) === "FINALIZADA",
            ),
            activityId,
          ),
          teamExoc = uniqueCount(
            teamVisitedRows.filter(
              (row) => activityStatus(row) === "ENCERRADA COM OCORRENCIA",
            ),
            activityId,
          ),
          teamResults = uniqueCount(
            validForms.filter((row) => formTeam(row) === team),
            formId,
          ),
          teamDays = uniqueCount(
            activities.filter(
              (row) =>
                activityTeam(row) === team &&
                isProgrammedVcg(row) &&
                (vcgDay === "all" ||
                  dateKey(activityDate(row)) === vcgDay),
            ),
            (row) => dateKey(activityDate(row)),
          ),
          teamFaturable = new Set([
            ...vcgDaySaleRows
              .filter((row) => activityTeam(row) === team)
              .map(activityFaturableKey),
            ...faturableForms
              .filter((row) => formTeam(row) === team)
              .map(formFaturableKey),
          ]).size;
        return {
          team,
          visited: teamVisited,
          averageDay: teamDays ? teamVisited / teamDays : 0,
          exec: teamExec,
          exoc: teamExoc,
          results: teamResults,
          faturable: teamFaturable,
          effectiveness: teamVisited ? teamResults / teamVisited : 0,
          effectivenessPct: teamVisited ? (teamResults / teamVisited) * 100 : 0,
        };
      });
    const formServices = [
      ...new Set(
        validForms
          .map(formType)
          .filter(Boolean),
      ),
    ]
      .map((name) => {
        const serviceRows = validForms.filter(
          (row) => formType(row) === name,
        );
        return {
          name,
          value: uniqueCount(serviceRows, formId),
          uniqueMatriculas:
            name === "Faturável"
              ? new Set(serviceRows.map(formFaturableKey).filter(Boolean)).size
              : null,
        };
      })
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
    // Quantas matrículas faturáveis (venda 313001 ou Forms) têm desdobro. É só um
    // número para conferir: elas CONTAM nas faturáveis, como antes.
    const faturablesWithDesdobro = new Set(
      [
        ...vcgActivities
          .filter((row) => isVcgSale(row) && isDesdobroMatricula(row))
          .map(activityFaturableKey),
        ...validForms
          .filter(
            (row) =>
              isFaturableForm(row) &&
              desdobroConnections.has(formMatricula(row)),
          )
          .map(formFaturableKey),
      ].filter(Boolean),
    ).size;
    const consistencyChecks = [
      {
        indicator: "Total de vendas",
        displayed: salesTotal,
        recalculated: commercial + vcgSales + otherInTotal,
        criterion: "Venda comercial + Faturável + Venda Outros Canais (com todas as frentes)",
      },
      {
        indicator: "Implantações",
        displayed: implantationTotal,
        recalculated: implServices + implVcg,
        criterion: "Serviços + VCG, por matrícula distinta",
      },
      {
        indicator: "Situação das implantações",
        displayed: implantationTotal,
        recalculated:
          realizedBilled +
          realizedSocial +
          realizedBacklog +
          realizedWithoutRegistration,
        criterion:
          "Faturadas + Social + Backlog + clientes sem cadastro (o serviço adicional já está no Backlog de Serviços e nos sem cadastro da VCG)",
      },
      {
        indicator: "Resultados do Forms",
        displayed: results,
        recalculated: formServices.reduce((sum, item) => sum + item.value, 0),
        criterion: "Soma dos serviços, por resposta única",
      },
      {
        indicator: "Faturáveis do Forms",
        displayed: vcgFaturableFormRecords,
        recalculated:
          formServices.find((item) => item.name === "Faturável")?.value ?? 0,
        criterion:
          "Respostas Faturável (com ou sem desdobro); matrículas repetidas ficam visíveis à parte",
      },
      {
        indicator: "Resultados por equipe",
        displayed: results,
        recalculated: teams.reduce((sum, team) => sum + team.results, 0),
        criterion: "Soma das quatro equipes VCG",
      },
      {
        indicator: "O.S. percorridas por equipe",
        displayed: visited,
        recalculated: teams.reduce((sum, team) => sum + team.visited, 0),
        criterion: "Soma das quatro equipes, por O.S. única",
      },
      {
        indicator: "Total de faturáveis VCG",
        displayed: vcgFaturable,
        recalculated:
          vcgFaturableFormKeys.size +
          vcgFaturableOsKeys.size -
          vcgFaturableOverlap,
        criterion: "Forms + Base Interior − matrículas presentes nas duas",
      },
      // Nenhum número fica solto: cada matrícula faturável, venda ou tratativa
      // cadastral, cai em exatamente uma caixinha (Faturadas, Social ou Backlog), e o
      // Backlog se abre em três etapas que o somam.
      {
        indicator: "Base Faturável: Faturadas + Social + Troca de titularidade + Backlog",
        displayed: vcgSales,
        recalculated:
          vcgSalesStatus["Faturada"] +
          vcgSalesSocial +
          vcgSalesOwnerChange +
          vcgSalesBacklog,
        criterion:
          "Card da aba Vendas: Faturadas + Social + Troca de titularidade + Backlog",
      },
      {
        indicator: "Base Faturável: etapas do Backlog",
        displayed: vcgSalesBacklog,
        recalculated:
          vcgSalesBacklogStages.pendingImplantation +
          vcgSalesBacklogStages.pendingTreatment +
          vcgSalesBacklogStages.awaitingBilling,
        criterion:
          "Card da aba Vendas: Pendente de Implantação + Pendente de Tratativa + Aguardando faturamento = Backlog",
      },
      {
        indicator: "Base Faturável: Venda + Tratativa cadastral",
        displayed: vcgSales,
        recalculated:
          vcgSalesKindBoxes.sale.total + vcgSalesKindBoxes.cadastral.total,
        criterion: "Card da aba Vendas: os dois tipos somam o número grande",
      },
      {
        indicator: "Base Faturável: caixinhas por tipo",
        displayed: vcgSales,
        recalculated: [vcgSalesKindBoxes.sale, vcgSalesKindBoxes.cadastral].reduce(
          (sum, boxes) =>
            sum + boxes.billed + boxes.social + boxes.ownerChange + boxes.backlog,
          0,
        ),
        criterion:
          "Card da aba Vendas: Faturadas + Social + Troca de titularidade + Backlog de cada tipo somam o número grande",
      },
      {
        indicator: "Base Faturável: divisão do Social",
        displayed: vcgSalesSocial,
        recalculated:
          vcgSalesSocialSplit.implantedAndSocial +
          vcgSalesSocialSplit.implantedNotSocial +
          vcgSalesSocialSplit.outside,
        criterion:
          "Card da aba Vendas: o Social = implantadas no período e Social lá + implantadas e não Social lá + fora das implantações do período",
      },
      {
        indicator: "Base Faturável (Cadastro VCG): divisão do Social",
        displayed: vcgFaturableSocial,
        recalculated:
          vcgFaturableSocialSplit.implantedAndSocial +
          vcgFaturableSocialSplit.implantedNotSocial +
          vcgFaturableSocialSplit.outside,
        criterion:
          "Card da aba Cadastro VCG: o Social = implantadas no período e Social lá + implantadas e não Social lá + fora das implantações do período",
      },
      // A ponte com as Implantações: as Faturadas da Base abertas por onde está a
      // implantação, e as situações das Implantações da VCG abertas em dentro e fora da
      // Base. Nenhum número dos cards muda; as partes somam o número deles.
      {
        indicator: "Base Faturável: Faturadas por implantação",
        displayed: vcgSalesStatus["Faturada"],
        recalculated:
          vcgSalesBilledSplit.inPeriodBilled +
          vcgSalesBilledSplit.inPeriodOther +
          vcgSalesBilledSplit.before +
          vcgSalesBilledSplit.after +
          vcgSalesBilledSplit.none,
        criterion:
          "Card da aba Vendas: as Faturadas = implantadas no período (faturadas ou não nas Implantações) + antes + depois + sem implantação finalizada",
      },
      {
        indicator: "Base Faturável (Cadastro VCG): Faturadas por implantação",
        displayed: vcgFaturableBilled,
        recalculated:
          vcgFaturableBilledSplit.inPeriodBilled +
          vcgFaturableBilledSplit.inPeriodOther +
          vcgFaturableBilledSplit.before +
          vcgFaturableBilledSplit.after +
          vcgFaturableBilledSplit.none,
        criterion:
          "Card da aba Cadastro VCG: as Faturadas = implantadas no período (faturadas ou não nas Implantações) + antes + depois + sem implantação finalizada",
      },
      {
        indicator: "Implantações VCG: dentro + fora da Base Faturável",
        displayed: implVcg,
        recalculated: [vcgInBase, vcgOutsideBase].reduce(
          (sum, counts) =>
            sum +
            counts.billed +
            counts.social +
            counts.backlog +
            counts.withoutRegistration,
          0,
        ),
        criterion:
          "Aba Implantações: Faturadas + Social + Backlog + Sem cadastro, dentro e fora da Base Faturável, somam as implantações da VCG",
      },
      {
        indicator: "Ponte: Base Faturável por situação nas Implantações da VCG",
        displayed: vcgSales,
        recalculated: BASE_BOXES.reduce(
          (sum, box) => sum + baseImplantationBridge.rows[box.key].total,
          0,
        ),
        criterion:
          "Quadro da aba Implantações: cada matrícula da Base (Faturadas + Social + Troca de titularidade + Backlog) cai numa situação das Implantações da VCG ou fora delas, e as linhas somam o card da Base",
      },
      // O faturado do período de cada frente fecha: total = neste mês + de outros meses (só num
      // mês; em "todos os meses" uma matrícula pode ter cobrança no próprio mês e em outro).
      ...(["Serviços", "VCG"] as const).map((target) => {
        const total = target === "VCG" ? billedInPeriodVcg : billedInPeriodServices,
          thisMonth = target === "VCG" ? billedThisMonthVcg : billedThisMonthServices,
          others =
            target === "VCG"
              ? billingFromOtherMonthsVcg
              : billingFromOtherMonthsServices;
        return {
          indicator: `Faturado do período ${target}: total = neste mês + outros meses`,
          displayed: total.connections,
          recalculated:
            month === "all"
              ? total.connections
              : thisMonth.connections + others.connections,
          criterion:
            "Aba Implantações: o total faturado do período = faturado de implantações do mês + faturado de implantações de outros meses (a mesma base de cobranças lançadas no período)",
        };
      }),
      // A classificação do faturado (pedido do usuário, 14/10/2026: menor que R$ 600 é Parcela, de
      // R$ 600 para cima é Implantação): as duas classes somam as matrículas de cada parte
      // (neste mês e outros meses) e o valor delas, ao centavo.
      ...(["Serviços", "VCG"] as const).flatMap((target) => {
        const parts =
          target === "VCG"
            ? [billedThisMonthVcg, billingFromOtherMonthsVcg]
            : [billedThisMonthServices, billingFromOtherMonthsServices];
        const classified = (part: (typeof parts)[number]) =>
          part.kinds.implantation.connections + part.kinds.installment.connections;
        const classifiedValue = (part: (typeof parts)[number]) =>
          part.kinds.implantation.value + part.kinds.installment.value;
        return [
          {
            indicator: `Faturado ${target}: Implantação + Parcela = matrículas`,
            displayed: parts.reduce((sum, part) => sum + part.connections, 0),
            recalculated: parts.reduce((sum, part) => sum + classified(part), 0),
            criterion:
              "Árvore do faturamento: cada matrícula é Implantação (alguma cobrança de R$ 600 ou mais) ou Parcela (todas abaixo de R$ 600), no neste mês e nos meses anteriores",
          },
          {
            indicator: `Faturado ${target}: Implantação + Parcela = valor (em centavos)`,
            displayed: Math.round(parts.reduce((sum, part) => sum + part.value, 0) * 100),
            recalculated: Math.round(
              parts.reduce((sum, part) => sum + classifiedValue(part), 0) * 100,
            ),
            criterion:
              "Árvore do faturamento: o valor de Implantação + o de Parcela fecha o valor faturado de cada parte",
          },
        ];
      }),
      // O card "Faturadas" (implantações do mês já faturadas até o mês) e a linha "faturado
      // neste mês" (cobranças lançadas no mês de implantações do mês) são duas bases e
      // devem dar o mesmo número (pedido do usuário, 09/10/2026: "Pode deixar os dois
      // iguais"). Em set/26 dão (117 e 19); se um mês divergir, esta linha mostra a diferença.
      ...(["Serviços", "VCG"] as const).map((target) => {
        const card = target === "VCG" ? realizedBillingVcg : realizedBillingServices,
          line = target === "VCG" ? billedThisMonthVcg : billedThisMonthServices;
        return {
          indicator: `Faturadas × linha "neste mês" ${target}`,
          displayed: card.billed,
          recalculated: month === "all" ? card.billed : line.connections,
          criterion:
            "Aba Implantações: o card Faturadas deve ser igual à linha 'faturado neste mês'. Se diferirem, alguma matrícula tem cobrança em referência anterior à implantação, só no Faturamento Implantação ou em outra frente",
        };
      }),
      {
        indicator: "Implantações VCG: Clientes sem cadastro por origem",
        displayed: realizedBillingVcg.withoutRegistration,
        recalculated:
          vcgWithoutRegistrationSplit.monthlyBills +
          vcgWithoutRegistrationSplit.projectVcg +
          vcgWithoutRegistrationSplit.other,
        criterion:
          "Aba Implantações: Com conta mensal já emitida + Projeto VCG aguardando tratativa + Outras origens = Clientes sem cadastro da VCG",
      },
      {
        indicator: "Base Faturável (Cadastro VCG): Faturadas + Social + Troca de titularidade + Backlog",
        displayed: vcgFaturable,
        recalculated:
          vcgFaturableBilled +
          vcgFaturableSocial +
          vcgFaturableOwnerChange +
          vcgFaturableBacklog,
        criterion:
          "Card da aba Cadastro VCG: Faturadas + Social + Troca de titularidade + Backlog",
      },
      {
        indicator: "Base Faturável (Cadastro VCG): etapas do Backlog",
        displayed: vcgFaturableBacklog,
        recalculated:
          vcgFaturableBacklogStages.pendingImplantation +
          vcgFaturableBacklogStages.pendingTreatment +
          vcgFaturableBacklogStages.awaitingBilling,
        criterion:
          "Card da aba Cadastro VCG: Pendente de Implantação + Pendente de Tratativa + Aguardando faturamento = Backlog",
      },
      {
        indicator: "Base Faturável (Cadastro VCG): caixinhas por tipo",
        displayed: vcgFaturable,
        recalculated: [
          vcgFaturableKindBoxes.sale,
          vcgFaturableKindBoxes.cadastral,
        ].reduce(
          (sum, boxes) =>
            sum + boxes.billed + boxes.social + boxes.ownerChange + boxes.backlog,
          0,
        ),
        criterion:
          "Card da aba Cadastro VCG: Faturadas + Social + Troca de titularidade + Backlog de cada tipo somam o número grande",
      },
      {
        indicator: "Faturamento de termos no período",
        displayed: termDashboardBilledInPeriod,
        recalculated:
          termBilledAppliedSameMonth +
          termBilledAppliedEarlierMonths +
          termBilledWithoutApplication,
        criterion:
          "Aplicados no próprio mês + aplicados antes + aplicação não localizada",
      },
      {
        indicator: "Termos aplicados e já faturados: mesmo mês + outro mês + sem data",
        displayed: termDashboardNegotiated.length,
        recalculated:
          termAppliedAndNegotiatedSameMonth +
          termAppliedBilledOtherMonth +
          termAppliedBilledWithoutDate,
        criterion:
          "Árvore do faturamento dos termos (aba Termos): os aplicados no período que já foram faturados, pelo mês em que saiu o faturamento",
      },
      {
        indicator: "Valor do faturamento de termos no período (em centavos)",
        displayed: Math.round(termDashboardNegotiatedValue * 100),
        recalculated: Math.round(
          (termBilledAppliedSameMonthValue +
            termBilledAppliedEarlierValue +
            termBilledWithoutApplicationValue) *
            100,
        ),
        criterion:
          "Árvore do faturamento dos termos (aba Termos): o valor faturado no período = aplicados no próprio mês + em meses anteriores + sem data de aplicação",
      },
      {
        indicator: "Situação dos termos",
        displayed: termCases.length,
        recalculated: termStatusDistribution.reduce(
          (sum, item) => sum + item.value,
          0,
        ),
        criterion:
          "Faturados + negociados sem faturamento + cancelados + aguardando + sem status + isentos, sem sobreposição",
      },
      {
        indicator: "Árvore das vendas",
        displayed: salesTotal,
        recalculated:
          salesTree.commercial.value +
          salesTree.faturable.leaves.reduce((sum, leaf) => sum + leaf.value, 0) +
          salesTree.otherChannels.value,
        criterion:
          "TOTAL DE VENDAS = Venda comercial + Base Faturável (Faturadas + Social + Troca de titularidade + Backlog, e as etapas somam o Backlog) + Venda Outros Canais",
      },
      {
        indicator: "Árvore das vendas: cidades somam o total",
        displayed: salesTotal,
        recalculated: salesTree.cities.reduce((sum, city) => sum + city.value, 0),
        criterion:
          "As cidades do TOTAL DE VENDAS (Venda comercial + Base Faturável + Venda Outros Canais) somam o número do nó; a Base Faturável não abre por cidade",
      },
      {
        indicator: "Árvore dos termos",
        displayed: appliedTotal,
        recalculated: termTree.branches.reduce(
          (sum, branch) => sum + branch.sum,
          0,
        ),
        criterion:
          "TERMOS = Serviços + Recuperação de Cortados + VCG; cada frente é a soma das suas situações (as mesmas listas dos cards da aba Termos); as cidades somam cada número",
      },
    ].map((check) => ({
      ...check,
      ok: check.displayed === check.recalculated,
      difference: check.displayed - check.recalculated,
    }));
    const termAging = [
      {
        name: "No prazo",
        value: terms.filter((row) => row.range === "Aguardando no prazo")
          .length,
      },
      { name: "Vencido", value: waitingExpired.length },
      { name: "Neg. no prazo", value: negotiatedOnTime.length },
      { name: "Neg. fora", value: negotiatedLate.length },
      { name: "Cancelado", value: cancelled.length },
    ];
    const goalReferenceMonth =
      month === "all"
        ? evolutionMonths[evolutionMonths.length - 1] ?? ""
        : month;
    const goalReferenceActuals = monthlyEvolution.find(
      (period) => period.month === goalReferenceMonth,
    );
    // Meta total (soma das frentes) do mês de referência, por indicador —
    // usada nos "cantinhos" de meta nas próprias abas de Venda, Implantação
    // e Termos, fora do Resumo Executivo.
    const goalReferenceTotals = {
      // A meta total de Vendas soma a meta de Outros canais, como o Total de vendas soma a venda dele.
      venda: goalTotalValue(goalEntries, goalReferenceMonth, "venda"),
      implantacao: goalTotalValue(goalEntries, goalReferenceMonth, "implantacao"),
      termos: goalTotalValue(goalEntries, goalReferenceMonth, "termos"),
    };
    // A meta de Vendas só das equipes de campo (Comercial + VCG, sem Outros canais): a da matriz "por dia" e a
    // do PDF, que soma Outros canais por conta própria.
    const salesFieldGoal = goalTotalValue(goalEntries, goalReferenceMonth, "venda", false);
    // Meta diária = meta do mês ÷ dias úteis do mês (segunda a sexta), uma
    // para cada frente.
    // A meta do mês de cada frente e o total, do mesmo Metas.xlsx (pedido do usuário,
    // 14/10/2026: "Separe as metas. Exemplo: Implantação: Serviços = 215 VCG = 270 Total
    // Meta: 485"): é o que as telas mostram separado, e a base da meta diária.
    const goalFronts = (indicator: GoalIndicator, servicesFront: GoalFront) => ({
      services: goalValue(
        goalEntries,
        goalReferenceMonth,
        indicator,
        servicesFront,
      ),
      vcg: goalValue(goalEntries, goalReferenceMonth, indicator, "VCG"),
      total: goalReferenceTotals[indicator],
      // A meta das vendas de outros canais (só Vendas), que já está dentro do total.
      other:
        indicator === "venda"
          ? goalValue(goalEntries, goalReferenceMonth, indicator, "Outros canais")
          : null,
      // A meta da Recuperação de Cortados (só Termos, 04/12/2026), também dentro do total.
      recovery:
        indicator === "termos"
          ? goalValue(goalEntries, goalReferenceMonth, indicator, "Recuperação de Cortados")
          : null,
    });
    const goalReferenceFronts = {
      venda: goalFronts("venda", "Comercial"),
      implantacao: goalFronts("implantacao", "Serviços"),
      termos: goalFronts("termos", "Serviços"),
    };
    const frontGoals = (indicator: GoalIndicator, servicesFront: GoalFront) =>
      frontDailyGoals(goalFronts(indicator, servicesFront), goalReferenceMonth);
    const dailyGoals = {
      venda: frontGoals("venda", "Comercial"),
      implantacao: frontGoals("implantacao", "Serviços"),
      // A Recuperação de Cortados tem a meta diária dela, na linha própria da matriz dos Termos (07/12/2026).
      termos: frontDailyGoals(goalReferenceFronts.termos, goalReferenceMonth),
    };
    // O que a matriz "por dia" de cada aba (e o PDF) lê: a produção dos dias
    // com serviço, a meta diária de cada frente e a meta do mês com os dias
    // úteis dele, para mostrar quanto é preciso entregar por dia útil.
    const dailyChart = (
      servicesLabel: string,
      vcgLabel: string,
      days: DailyMatrixInput["days"],
      goals: FrontDailyGoals,
      monthGoal: number | null,
      frontMonthGoals: { services: number | null; vcg: number | null; recovery?: number | null },
      recoveryLabel?: string,
    ): DailyMatrixInput => ({
      servicesLabel,
      vcgLabel,
      days,
      goals,
      goalMonth: goalReferenceMonth,
      goalMonthLabel: monthLabel(goalReferenceMonth),
      businessDays: businessDaysInMonth(goalReferenceMonth),
      monthGoal,
      frontMonthGoals,
      ...(recoveryLabel ? { recoveryLabel } : {}),
    });
    const dailyCharts = {
      sales: dailyChart(
        "Comercial",
        "VCG",
        salesDailyProduction,
        dailyGoals.venda,
        salesFieldGoal,
        goalReferenceFronts.venda,
      ),
      implantation: dailyChart(
        "Serviços",
        "VCG",
        implantationDailyProduction,
        dailyGoals.implantacao,
        goalReferenceTotals.implantacao,
        goalReferenceFronts.implantacao,
      ),
      terms: dailyChart(
        "Serviços",
        "VCG",
        termDailyProduction,
        dailyGoals.termos,
        goalReferenceTotals.termos,
        goalReferenceFronts.termos,
        "Recuperação de Cortados",
      ),
    };
    const selectedGoalFront =
      front === "all"
        ? null
        : front.includes("VCG")
          ? "VCG"
          : front === "Venda"
            ? "Comercial"
            : "Serviços";
    const goalCards = effectiveEvolutionDefinitions
      .filter((definition) => {
        if (!selectedGoalFront) return true;
        if (definition.front === "Total") return false;
        return definition.front === selectedGoalFront;
      })
      .map((definition) => {
        const values =
          evolutionRows.find(
            (row) =>
              row.indicator === definition.indicator &&
              row.front === definition.front,
          )?.values ?? [];
        const reference = values.find(
          (value) => value.month === goalReferenceMonth,
        );
        const actual =
          reference?.actual ??
          Number(goalReferenceActuals?.[definition.actual] ?? 0);
        const goal = reference?.goal ?? null;
        return {
          label: definition.label,
          indicator: definition.indicator,
          front: definition.front,
          actual,
          goal,
          percentage: goal ? actual / goal : null,
          values,
        };
      });
    // Cidade e dia recortam pela ATIVIDADE, como no resto do painel. O mês não
    // entra aqui: cada corte por mês vem depois, porque a aba precisa olhar ao
    // mesmo tempo o mês da implantação e o mês da cobrança.
    return {
      monthOptions,
      cityOptions,
      frontOptions,
      dayOptions,
      vcgDayOptions,
      terms,
      commercial,
      vcgSales,
      vcgFaturable,
      vcgFaturableOs: vcgFaturableOsKeys.size,
      vcgFaturableForms: vcgFaturableFormKeys.size,
      vcgFaturableFormRecords,
      vcgFaturableOverlap,
      vcgFaturableFieldOnly,
      vcgFaturableFormsOnly,
      vcgSalesStatus,
      vcgCadastralTotal: vcgCadastralRecords.length,
      vcgCadastralDone: vcgCadastralDone.length,
      vcgCadastralProven: vcgCadastralProven.length,
      vcgCadastralOwnerChange: vcgCadastralOwnerChange.length,
      vcgCadastralPending: vcgCadastralPending.length,
      vcgCadastralByTeam,
      // A régua: quanto da cidade inteira está sem cadastro.
      consultaClienteTotal,
      consultaClienteWithoutRegistration,
      vcgProvisionalSale: vcgProvisionalSaleRecords.length,
      vcgProvisionalConnection: vcgProvisionalConnectionRecords.length,
      vcgProvisionalByMonth,
      vcgProvisionalAging,
      vcgFaturableConfirmed,
      vcgFaturableSocial,
      vcgFaturableProvisional,
      vcgFaturableNoLookup,
      vcgFaturableBilled,
      vcgFaturableOwnerChange,
      vcgFaturableKindBoxes,
      vcgSalesKindBoxes,
      vcgFaturableBacklogReasons,
      vcgSalesBacklogReasons,
      vcgFaturableBacklogStages,
      vcgSalesBacklogStages,
      vcgFaturableSocialSplit,
      vcgSalesSocialSplit,
      vcgFaturableBilledSplit,
      vcgSalesBilledSplit,
      vcgWithoutRegistrationSplit,
      vcgInBase,
      vcgOutsideBase,
      baseImplantationBridge,
      vcgFaturableBacklog,
      vcgSalesBacklog,
      vcgSalesSocial,
      vcgSalesOwnerChange,
      consultaClienteCityCount,
      otherSales,
      salesTotal,
      // Há venda (Comercial, VCG ou Outros canais) ou meta de venda no período? Na Leste, sem nenhum dos dois, o painel
      // esconde o que é de Vendas (pedido do usuário, 07/12/2026: "na leste, preciso que o campo de Vendas só apareça
      // quando houver algum dado para exibir"). Na Lagos as Vendas aparecem sempre, como antes. O pendente de Outros
      // canais (só na Leste, 10/12/2026) também é dado: com ele o cartão e a linha do PDF aparecem.
      hasSalesData:
        commercial + vcgSales + otherSales + otherChannelPending.total > 0 ||
        (goalReferenceTotals.venda ?? 0) > 0,
      salesByTeam,
      salesByCity,
      salesCityFromSingleVcgCity,
      soleFaturableCity,
      implServices,
      implVcg,
      implantationTotal,
      avgImplServicesDay,
      avgImplVcgDay,
      avgSalesDay,
      termServices: appliedTotal - appliedVcg,
      // Os termos da Recuperação de Cortados (já dentro de termServices): a linha própria do quadro Resultado dos PDFs,
      // do texto do WhatsApp e do Excel (07/12/2026). É o mesmo número do ramo dela na árvore da aba Termos.
      termRecovery: termTreeFront("Recuperação de Cortados").total,
      termVcg: appliedVcg,
      termsProduced: appliedTotal,
      termDailyProduction,
      termsByServiceFront,
      termsUnmappedTeams,
      salesDailyProduction,
      implantationDailyProduction,
      dailyGoals,
      dailyCharts,
      adjustedAppliedEnabled,
      billed,
      notBilled,
      billedValue,
      billedFromOtherMonths,
      billedFromOtherMonthsValue,
      billingByImplantationMonth,
      billingFromOtherMonthsServices,
      billingFromOtherMonthsVcg,
      // O limite da parcela: R$ 600 (lib/billing-kind.ts). Exposto porque a exportação em Excel
      // roda fora do useMemo do modelo e precisa do mesmo limite usado na tela.
      serviceAvulsoInstallmentCeiling: INSTALLMENT_CEILING,
      billedValueSource: serviceAvulsoAvailableForPeriod
        ? "Serviço Avulso"
        : "Faturamento de implantações",
      serviceAvulsoSourceFiles,
      serviceAvulsoIgnoredRows,
      serviceAvulsoSelectedRows: serviceAvulsoRows.length,
      implantationTree,
      implantationSummaryTree,
      billingTree,
      salesTree,
      otherChannelPending,
      implantationDuplicates,
      faturablesWithDesdobro,
      billedInPeriodServices,
      billedInPeriodVcg,
      billedThisMonthServices,
      billedThisMonthVcg,
      billedByMonthChargeServices,
      billedByMonthChargeVcg,
      billedReconciliationServices,
      billedReconciliationVcg,
      realizedBilled,
      realizedCharged,
      realizedSocial,
      realizedBacklog,
      realizedAdditionalService,
      realizedWithoutRegistration,
      realizedBilledValue,
      realizedBillingServices,
      realizedBillingVcg,
      monthlyClosureApplied: Boolean(closedImplantationSnapshot),
      vcgUnbilledReviewRecords,
      vcgReviewConsultaLabels,
      socialImplantationsByCity,
      visited,
      results,
      avgResultsDay,
      effectiveness,
      negotiated: negotiated.length,
      cancelled: cancelled.length,
      waiting: waiting.length,
      waitingExpired: waitingExpired.length,
      negotiatedOnTime: negotiatedOnTime.length,
      negotiatedLate: negotiatedLate.length,
      negotiatedValue,
      termCases,
      termDashboardServices: termDashboardServices.length,
      termDashboardVcg: termDashboardVcg.length,
      termDashboardNegotiated: termDashboardNegotiated.length,
      termDashboardCancelled: termDashboardCancelled.length,
      termDashboardNegotiatedNotBilled: termDashboardNegotiatedNotBilled.length,
      termDashboardWaiting: termDashboardWaiting.length,
      termDashboardWaitingOnTime: termDashboardWaitingOnTime.length,
      termDashboardWaitingExpired: termDashboardWaitingExpired.length,
      termDashboardNoStatus: termDashboardNoStatus.length,
      termDashboardNonBillable: termDashboardNonBillable.length,
      termDashboardBillableQueue: termDashboardBillableQueue.length,
      termRecurrence,
      cadastroLeste,
      termCommissionSummary,
      termCommissionPlaced,
      termCommissionToBill,
      termCommissionAwaiting,
      termCommissionNoStatus,
      termBillableReleased: termBillableReleased.length,
      termBillableExpired: termBillableExpired.length,
      termBillableNoStatus: termBillableNoStatus.length,
      termBillableWithinDeadline: termBillableWithinDeadline.length,
      termBillableReleasedForecast,
      termBillableWithinDeadlineForecast,
      termAverageBilledValue,
      termDashboardBillableQueueForecast,
      termForecastAverageByIrregularity,
      termForecastReferenceCountsByIrregularity,
      termForecastReferenceCount,
      termForecastCoveredCount,
      termForecastMissingReferenceCount,
      termDashboardNegotiatedOnTime: termDashboardNegotiatedOnTime.length,
      termDashboardNegotiatedLate: termDashboardNegotiatedLate.length,
      termDashboardCritical: termDashboardCritical.length,
      termDashboardAppliedBilledValue,
      termDashboardAppliedBilledServices:
        termDashboardAppliedBilledServices.length,
      termDashboardAppliedBilledServicesValue,
      termDashboardAppliedBilledVcg: termDashboardAppliedBilledVcg.length,
      termDashboardAppliedBilledVcgValue,
      termDashboardNegotiatedValue,
      termDashboardBilledInPeriod,
      termBilledAppliedSameMonth,
      termBilledAppliedEarlierMonths,
      termBilledAppliedEarlierValue,
      termBilledWithoutApplication,
      termBillingTrees,
      termAppliedBilledOtherMonth,
      termAppliedBilledWithoutDate,
      termBillingSourceFiles,
      termBillingIgnoredRows,
      termAppliedAndNegotiatedSameMonth,
      termAverageNegotiationDays,
      termStatusDistribution,
      termTree,
      termNonBillableReasons,
      termMatrixColumns,
      termMatrixRows,
      termMatrixColumnTotals,
      termMatrixTotal,
      termCycleColumns,
      termCycleRows,
      termCycleColumnTotals,
      termCycleTotals,
      termMonthColumns,
      termMonthRows,
      termMonthColumnTotals,
      termCycleBilledInPeriod,
      termCycleBilledAppliedSameMonth,
      termCycleBilledAppliedOtherMonths,
      termBillableEarlierMonths,
      termBillableEarlierMonthsLabel,
      termBillableCurrentMonth,
      termBillableYearTotal,
      termBillableByMonth,
      termManualHistoryEnabled,
      termCasesFromReference,
      evolutionMonths,
      evolutionRows,
      salesImplantationTrend,
      byCity,
      teams,
      formServices,
      formServicesVisible: formServices
        .filter((item) => item.name !== "Ajuste de Endereço")
        .map((item) =>
          item.name === "Faturável" && item.uniqueMatriculas !== null
            ? { ...item, value: vcgFaturable, uniqueMatriculas: vcgFaturable }
            : item,
        ),
      consistencyChecks,
      termAging,
      goalCards,
      goalReferenceMonth,
      goalReferenceTotals,
      salesFieldGoal,
      goalReferenceFronts,
      goalsLoaded,
      lastActivity,
      lastForms,
      criticalInvalid,
      duplicates,
      billingReconciliationSummary,
      exportData: {
        billingReconciliation,
        activities,
        forms,
        vcgFaturableRecords: vcgFaturableRecordsWithReason,
        billingRows: serviceAvulsoAvailableForPeriod
          ? serviceAvulsoBillingRows
          : billingImplantationRows,
        serviceAvulsoBillingRows,
        consolidatedBilling,
        realizedBillingRecords,
        // Por matrícula: se está na Base Faturável do mês e as marcas da O.S. de
        // implantação (Projeto VCG, notas mensais), para o Excel.
        implantationBridgeByConnection: new Map(
          realizedBillingRecords.map((record) => [
            record.connection,
            {
              inBase: baseConnections.has(record.connection),
              marks: implantationMarksByConnection.get(record.connection),
            },
          ]),
        ),
        termCases,
        termBillableQueue: termDashboardBillableQueue,
        termRecurrenceItems,
        termRecurrenceIndex,
        termCommissionIndex,
        termBillableReleasedQueue: termBillableReleased,
        termBillableWithinDeadlineQueue: termBillableWithinDeadline,
        vcgProvisionalSaleRecords,
        vcgCadastralPendingRecords: vcgCadastralPending,
        termBillableYearQueue,
        termCycleExportRows,
        termBillingRows: [...termBillingByOs.values()].map((item) => item.row),
        otherRows,
        vcgActivities,
      },
    };
  }, [
    shownInputs.prepared,
    month,
    city,
    front,
    day,
    vcgDay,
    closedImplantationRoot,
    closedImplantationSnapshots,
    store.rootName,
  ]);
  // Na Leste, Vendas só aparece com algum dado no período (venda ou meta de venda); na Lagos, sempre (07/12/2026).
  const showSales = region !== "leste" || model.hasSalesData;
  const shownGoalCards = (
    showSales ? model.goalCards : model.goalCards.filter((card) => card.indicator !== "venda")
  )
    .filter((card) => !(region === "leste" && isEmptyLesteSalesFront(card)))
    .map((card) => (region === "leste" ? zeroMissingLesteSalesGoal(card) : card));
  // A meta total de cada indicador na tabela de metas; na Leste, a de Vendas que falta vale 0 (10/12/2026).
  const shownGoalTotals =
    region === "leste"
      ? { ...model.goalReferenceTotals, venda: model.goalReferenceTotals.venda ?? 0 }
      : model.goalReferenceTotals;

  const hasData = store.files.length > 0;
  // O que este painel oferece ao arquivo das duas regiões (o botão que a baixava saiu em 11/12/2026; no painel que está na tela).
  regionReportSources.set(region, {
    ready: hasData && !loading && !recalculating,
    month,
    data: () => summaryReportData(),
    setMonth: (value) => {
      filtersTouchedRef.current = true;
      setMonth(value);
    },
  });
  const daysRemaining = remainingBusinessDays();
  const revenueInsights = useMemo(() => {
    const averageTicket = model.realizedCharged
      ? model.realizedBilledValue / model.realizedCharged
      : 0;
    const recoverableCases =
      model.realizedBacklog + model.realizedWithoutRegistration;
    const recoverableRevenue = recoverableCases * averageTicket;
    const rankedTeams = [...model.teams]
      .filter((team) => team.visited > 0)
      .sort((a, b) => b.effectiveness - a.effectiveness);
    const bestTeam = rankedTeams[0];
    const conversionOpportunity = rankedTeams.reduce(
      (sum, team) =>
        sum +
        Math.max(
          0,
          Math.floor(team.visited * (bestTeam?.effectiveness ?? 0)) -
            team.results,
        ),
      0,
    );
    const cityAverage = model.salesByCity.length
      ? model.salesByCity.reduce((sum, item) => sum + item.value, 0) /
        model.salesByCity.length
      : 0;
    const citiesBelowAverage = model.salesByCity.filter(
      (item) => item.value < cityAverage,
    );

    return {
      averageTicket,
      recoverableCases,
      recoverableRevenue,
      conversionOpportunity,
      conversionBestTeam: bestTeam
        ? { name: bestTeam.team, effectiveness: bestTeam.effectiveness }
        : null,
      citiesBelowAverage,
      actions: [
        {
          priority: model.realizedBacklog > 0 ? "Alta" : "Monitorar",
          title: "Converter backlog em faturamento",
          finding: `${brNumber(model.realizedBacklog)} implantaç${model.realizedBacklog === 1 ? "ão" : "ões"} finalizada${model.realizedBacklog === 1 ? "" : "s"}, com cliente válido e ainda sem faturamento.`,
          action:
            "Criar uma rotina diária por matrícula, responsável e data de finalização até a confirmação do lançamento.",
          impact:
            averageTicket > 0
              ? `Potencial estimado de ${brCurrency(model.realizedBacklog * averageTicket)}, usando o ticket médio realizado de ${brCurrency(averageTicket)}.`
              : "O ganho financeiro poderá ser estimado assim que houver faturamentos com valor na seleção.",
        },
        {
          priority:
            model.realizedWithoutRegistration > 0 ? "Alta" : "Monitorar",
          title: "Eliminar bloqueios de cadastro",
          finding: `${brNumber(model.realizedWithoutRegistration)} cliente${model.realizedWithoutRegistration === 1 ? "" : "s"} sem nome válido para seguir ao faturamento.`,
          action:
            "Tratar o cadastro antes do fechamento da atividade e devolver inconsistências à equipe de origem no mesmo dia.",
          impact:
            averageTicket > 0
              ? `Receita destravável estimada em ${brCurrency(model.realizedWithoutRegistration * averageTicket)}.`
              : "Reduz retrabalho e antecipa o ciclo de faturamento.",
        },
        {
          priority: model.termDashboardCritical > 0 ? "Alta" : "Média",
          title: "Atacar termos parados",
          finding: `${brNumber(model.termDashboardCritical)} termo${model.termDashboardCritical === 1 ? "" : "s"} aguardando comparecimento há mais de 15 dias.`,
          action:
            "Separar a fila por idade, cidade e responsável; priorizar contato ativo nos casos mais antigos.",
          impact:
            "Encurta o tempo entre aplicação, negociação e faturamento e reduz perda por abandono.",
        },
        {
          priority: conversionOpportunity > 0 ? "Média" : "Monitorar",
          title: "Replicar a melhor conversão VCG",
          finding: bestTeam
            ? `${bestTeam.team} lidera a efetividade com ${brPercent(bestTeam.effectiveness)}.`
            : "Ainda não há O.S. percorridas suficientes para comparar as equipes.",
          action:
            "Comparar abordagem, roteiro e registro da equipe líder com as demais e acompanhar a evolução semanal.",
          impact:
            conversionOpportunity > 0
              ? `Até ${brNumber(conversionOpportunity)} resultado${conversionOpportunity === 1 ? " adicional" : "s adicionais"} se as equipes alcançarem a melhor taxa observada.`
              : "Mantém o padrão da equipe de melhor desempenho visível para toda a operação.",
        },
      ],
    };
  }, [model]);
  const periodLabel =
    month === "all" ? "todos os meses" : monthLabel(month);
  const activeTabLabel =
    {
      resumo: "Resumo executivo",
      insights: "Insights e oportunidades",
      vendas: "Vendas e Implantação",
      termos: "Termos",
      vcg: "Cadastro - VCG",
      "cadastro-leste": "Cadastro Comercial e VCG",
      auditoria: "Auditoria",
    }[activeTab] ?? "Resumo executivo";
  const activeFilters = [
    month !== "all",
    city !== "all",
    front !== "all",
    day !== "all",
    vcgDay !== "all",
  ].filter(
    Boolean,
  ).length;
  const clearFilters = () => {
    filtersTouchedRef.current = true;
    setFilters({ ...DEFAULT_EXECUTIVE_FILTERS });
    setFilterResetVersion((version) => version + 1);
  };

  // O texto do resumo sai dos mesmos dados do PDF (summaryReportData): os dois
  // têm os mesmos blocos e os mesmos números.
  function executiveSummaryText() {
    return buildSummaryText(summaryReportData());
  }

  async function copyExecutiveSummary() {
    activateRegion(region);
    try {
      await navigator.clipboard.writeText(executiveSummaryText());
      setMessage("Resumo copiado! É só colar no grupo.");
    } catch {
      setMessage(
        "Não foi possível copiar o resumo automaticamente. Tente de novo.",
      );
    }
  }

  // O PDF é um resumo de números: os mesmos campos da tela, uma vez cada,
  // em tabelas, sem gráficos e sem as listas de casos (essas ficam no Excel).
  function summaryReportData(): SummaryReportData {
    activateRegion(region);
    const includesFront = (name: "Serviços" | "VCG") =>
      front === "all" || (name === "VCG") === front.includes("VCG");
    return {
      generatedAt: new Date(),
      regionLabel,
      region,
      // Na Leste sem venda nem meta de venda no período, os PDFs saem sem o bloco Vendas, como a tela (07/12/2026).
      ...(showSales ? {} : { hideSales: true }),
      // Na Leste, Comercial e Outros canais sem dado não aparecem no quadro de Vendas dos PDFs (07/12/2026: "comercial não
      // precisa aparecer pois não tem nenhum dado"), como na árvore das vendas da tela.
      // E a meta de Vendas que falta vale 0, com Outros canais numa linha logo abaixo do Faturável (VCG), somando no Total
      // (10/12/2026: "Coloque outros canais em baixo de Faturável e traga as metas todas zeradas no pdf e na página inicial").
      ...(region === "leste" ? { hideEmptySalesFronts: true, zeroMissingSalesGoals: true } : {}),
      filters: [
        `Período: ${month === "all" ? "Todos os meses" : monthLabel(month)}`,
        `Cidade: ${city === "all" ? `Todas as ${INTERIOR_CITY_LABELS.length} cidades` : city}`,
        `Frente: ${front === "all" ? "Todas as frentes" : front}`,
        ...(day !== "all" ? [`Dia: ${dateLabel(parseDate(day))}`] : []),
        ...(vcgDay !== "all"
          ? [`Data VCG: ${dateLabel(parseDate(vcgDay))}`]
          : []),
      ],
      businessDaysRemaining: daysRemaining,
      // Os mesmos campos dos cards do topo da aba Resumo: o PDF não tem
      // fonte própria, para bater sempre com o painel.
      production: {
        sales: {
          services: model.commercial,
          vcg: model.vcgSales,
          // O PDF soma Outros canais por conta própria (a linha do quadro Resultado): aqui só as de campo.
          total: model.commercial + model.vcgSales,
        },
        implantation: {
          services: model.implServices,
          vcg: model.implVcg,
          total: model.implantationTotal,
        },
        // A Recuperação de Cortados tem linha própria (pedido do usuário, 07/12/2026): Serviços vai sem ela.
        terms: {
          services: model.termServices - model.termRecovery,
          recovery: model.termRecovery,
          vcg: model.termVcg,
          total: model.termsProduced,
        },
        otherChannelSales: model.otherSales,
        // A meta das vendas de outros canais (do Metas.xlsx), fora da meta total.
        otherChannelGoal: model.goalReferenceFronts.venda.other,
        // Os pendentes de Outros canais (pedido do usuário, 10/12/2026), só na Leste e sem as Exoc: só as contagens, numa
        // linha ao lado do título "Resultado" do quadro de Vendas do PDF; não entram na conta. Na Lagos são zero e o PDF
        // não tem a linha.
        otherChannelPending: {
          total: model.otherChannelPending.total,
          notScheduled: model.otherChannelPending.notScheduled,
          scheduled: model.otherChannelPending.scheduled,
        },
        goals: {
          sales: model.salesFieldGoal,
          implantation: model.goalReferenceTotals.implantacao,
          terms: model.goalReferenceTotals.termos,
        },
        // A meta de cada frente: só o texto do WhatsApp a mostra (o PDF não a lê).
        frontGoals: {
          sales: {
            services: model.goalReferenceFronts.venda.services,
            vcg: model.goalReferenceFronts.venda.vcg,
          },
          implantation: {
            services: model.goalReferenceFronts.implantacao.services,
            vcg: model.goalReferenceFronts.implantacao.vcg,
          },
          terms: {
            services: model.goalReferenceFronts.termos.services,
            recovery: model.goalReferenceFronts.termos.recovery,
            vcg: model.goalReferenceFronts.termos.vcg,
          },
        },
      },
      // As árvores dos totais das abas, que o PDF das árvores lia (lib/summary-report.ts). Desde 08/12/2026 o "Baixar
      // PDF 2" é o PDF em paisagem e nenhum botão as lê; ficam aqui para o PDF das árvores voltar sem refazer a conta.
      trees: {
        // A raiz do PDF 2 segue sem Outros canais (o quadro de metas embaixo dela é que os soma).
        sales: salesTreeForReport({
          ...(region === "leste" ? lesteSalesTree(model.salesTree) : model.salesTree),
          total: model.salesTree.total - model.salesTree.otherChannels.value,
          otherChannels: { ...model.salesTree.otherChannels, value: model.otherSales },
        }),
        implantation: treeForReport(model.implantationSummaryTree),
        // A mesma árvore da aba Termos, com o ramo da Recuperação de Cortados e, como na tela, sem as frentes e as situações
        // zeradas (pedido do usuário, 07/12/2026: "Aplica a mesma regra no PDF 2").
        terms: treeForReport(visibleTermTree(model.termTree), "TERMOS APLICADOS"),
      },
      // As mesmas matrizes "por dia" das abas: a produção dos dias com
      // serviço, a meta diária e a meta do mês com os dias úteis dele.
      daily: {
        sales: model.dailyCharts.sales,
        implantation: model.dailyCharts.implantation,
        terms: model.dailyCharts.terms,
      },
      billing: {
        implantationValue: model.billedValue,
        implantationLaunches: model.billed,
        termsValue: model.termDashboardNegotiatedValue,
        termsCount: model.termDashboardBilledInPeriod,
      },
      termsByFront: model.termsByServiceFront,
      termsUnmappedTeams: model.termsUnmappedTeams,
      implantationFronts: [
        {
          name: "Serviços" as const,
          implanted: model.implServices,
          ...model.realizedBillingServices,
        },
        {
          name: "VCG" as const,
          implanted: model.implVcg,
          ...model.realizedBillingVcg,
        },
      ]
        .filter((item) => includesFront(item.name))
        .map(
          ({ name, implanted, billed, social, withoutRegistration }) => ({
            name,
            implanted,
            billed,
            social,
            withoutRegistration,
          }),
        ),
      vcg: {
        visited: model.visited,
        results: model.results,
        effectiveness: model.effectiveness,
        faturable: model.vcgFaturable,
        billed: model.vcgFaturableBilled,
        social: model.vcgFaturableSocial,
        ownerChange: model.vcgFaturableOwnerChange,
        backlog: model.vcgFaturableBacklog,
      },
    };
  }

  // Os dados das duas regiões no mesmo mês, para os arquivos que juntam as duas (o "Baixar PDF").
  // Se a outra região está em outro mês, ela passa para o mês desta e a função espera as contas dela (até 2 minutos).
  // Devolve null (com a mensagem na tela) se a outra região não terminar de carregar a tempo.
  async function bothRegionsData() {
    const other: RegionId = region === "lagos" ? "leste" : "lagos";
    mountRegion(other);
    const targetMonth = month;
    const deadline = Date.now() + 120_000;
    let asked = false;
    for (;;) {
      const source = regionReportSources.get(other);
      if (source?.ready && source.month === targetMonth) break;
      if (source?.ready && source.month !== targetMonth && !asked) {
        source.setMonth(targetMonth);
        asked = true;
      }
      if (Date.now() > deadline) {
        setMessage(`A ${REGION_LABELS[other]} ainda não terminou de carregar. Tente de novo em instantes.`);
        return null;
      }
      await new Promise<void>((resolve) => window.setTimeout(resolve, 250));
    }
    const lagosSource = regionReportSources.get("lagos");
    const lesteSource = regionReportSources.get("leste");
    if (!lagosSource || !lesteSource) return null;
    const lagosData = lagosSource.data();
    const lesteData = lesteSource.data();
    activateRegion(region);
    return { lagosData, lesteData, period: targetMonth === "all" ? "todos_periodos" : targetMonth };
  }

  // O "Baixar PDF": o Interior na primeira folha e a Leste na segunda, com o botão que pula de uma para a outra (pedido do
  // usuário, 08/12/2026: "Faça aqui, aquele pdf com botão para mudar de interior para leste que você havia feito antes mas,
  // preserve o outro botão"; lib/summary-report.ts, buildSummaryReportBothHtml). As duas no mesmo mês.
  async function exportPdf() {
    activateRegion(region);
    if (exportingPdf) return;
    setExportingPdf(true);
    setMessage(null);
    const previousTitle = document.title;
    document.querySelectorAll(".dashboard-print-frame").forEach((frame) => frame.remove());
    try {
      const both = await bothRegionsData();
      if (!both) return;
      const title = `Resumo_Executivo_Interior_e_Leste_${todayFileStamp()}`;
      const frame = await openPrintPreview(
        buildSummaryReportBothHtml(both.lagosData, both.lesteData, title),
        () => {
          document.title = previousTitle;
        },
      );
      // O Chrome dá ao PDF o nome do título da página principal.
      document.title = title;
      frame.contentWindow?.focus();
    } catch (error) {
      document.title = previousTitle;
      setMessage(error instanceof Error ? error.message : "Não foi possível gerar o PDF. Tente novamente.");
    } finally {
      activateRegion(readRegion());
      setExportingPdf(false);
    }
  }

  async function exportExcel() {
    activateRegion(region);
    const XLSX = window.XLSX;
    if (!XLSX) {
      setMessage(
        "O gerador de Excel ainda está carregando. Aguarde alguns segundos e tente novamente.",
      );
      return;
    }
    setExportingExcel(true);
    setMessage(null);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    try {
      const workbook = XLSX.utils.book_new();
      const appendSheet = (
        name: string,
        rows: Record<string, unknown>[],
        emptyMessage = "Nenhum registro encontrado para os filtros atuais",
      ) => {
        // Uma aba grande demais vira várias (pedido do usuário, 08/12/2026: "a exportação excel não está funcionando"):
        // com "Todos os meses" a aba Atividades da Leste passava de 500 mil linhas, e a biblioteca do Excel quebrava
        // ("Too many properties to enumerate"). Cada parte tem no máximo EXCEL_SHEET_MAX_CELLS células; as linhas são
        // as mesmas, na mesma ordem, e a 2ª parte em diante se chama "<aba>_2", "<aba>_3"…
        for (const part of excelSheetParts(name, rows)) {
          const worksheet = XLSX.utils.json_to_sheet(
            part.rows.length ? part.rows : [{ Informação: emptyMessage }],
            { cellDates: true, dateNF: "dd/mm/yyyy", ...(part.header ? { header: part.header } : {}) },
          );
          XLSX.utils.book_append_sheet(workbook, worksheet, part.name);
        }
      };
      appendSheet("Resumo", [
        { Indicador: "Data da exportação", Valor: new Date() },
        { Indicador: "Aba selecionada", Valor: activeTabLabel },
        {
          Indicador: "Mês/Ano",
          Valor: month === "all" ? "Todos os períodos" : monthLabel(month),
        },
        {
          Indicador: "Cidade",
          Valor: city === "all" ? `Todas as ${INTERIOR_CITY_LABELS.length} cidades` : city,
        },
        {
          Indicador: "Frente",
          Valor: front === "all" ? "Todas as frentes" : front,
        },
        {
          Indicador: "Dia",
          Valor: day === "all" ? "Todos os dias" : dateLabel(parseDate(day)),
        },
        {
          Indicador: "Data VCG",
          Valor:
            vcgDay === "all"
              ? "Todas as datas do período"
              : dateLabel(parseDate(vcgDay)),
        },
        // Na Leste sem venda nem meta de venda no período, o Excel sai sem Vendas, como a tela, os PDFs e o Copiar Resumo
        // (pedido do usuário, 07/12/2026: "Aplica a mesma regra no Excel da Leste").
        ...(showSales
          ? [
              { Indicador: "Total de vendas", Valor: model.salesTotal },
              { Indicador: "Venda comercial", Valor: model.commercial },
              { Indicador: "Faturável VCG", Valor: model.vcgSales },
              { Indicador: "Venda Outros Canais", Valor: model.otherSales },
            ]
          : []),
        { Indicador: "Implantação Serviços", Valor: model.implServices },
        { Indicador: "Implantação VCG", Valor: model.implVcg },
        {
          Indicador:
            month === "all"
              ? "Lançamentos faturados — todos os meses"
              : "Lançamentos faturados no mês",
          Valor: model.billed,
        },
        {
          Indicador:
            month === "all"
              ? "Lançamentos não faturados — todos os meses"
              : "Lançamentos não faturados no mês",
          Valor: model.notBilled,
        },
        {
          Indicador:
            month === "all"
              ? "Total faturado — todos os meses"
              : "Total faturado no mês",
          Valor: model.billedValue,
        },
        {
          Indicador: "Implantações faturadas de outros meses",
          Valor: model.billedFromOtherMonths,
        },
        {
          Indicador: "Valor faturado de implantações de outros meses",
          Valor: model.billedFromOtherMonthsValue,
        },
        { Indicador: "Fonte do valor faturado", Valor: model.billedValueSource },
        { Indicador: "Realizadas e faturadas", Valor: model.realizedBilled },
        {
          Indicador: "Realizadas — categoria Social (inclui as que já faturaram)",
          Valor: model.realizedSocial,
        },
        { Indicador: "Backlog de implantações", Valor: model.realizedBacklog },
        {
          Indicador: "Implantações de clientes sem cadastro",
          Valor: model.realizedWithoutRegistration,
        },
        { Indicador: "Termos aplicados", Valor: model.termsProduced },
        { Indicador: "Termos aplicados — Comercial (saldo ajustado no histórico)", Valor: model.termServices - model.termRecovery },
        { Indicador: "Termos aplicados — Recuperação de Cortados", Valor: model.termRecovery },
        { Indicador: "Termos aplicados — VCG", Valor: model.termVcg },
        { Indicador: "Termos aplicados e faturados — total, todas as frentes", Valor: model.termDashboardNegotiated },
        { Indicador: "Valor dos termos aplicados e faturados — total", Valor: model.termDashboardAppliedBilledValue },
        {
          Indicador:
            "Termos faturados (Serviço Avulso; Faturamento Termos só nos meses sem ele)",
          Valor: model.termDashboardBilledInPeriod,
        },
        {
          Indicador: "Valor faturado dos termos no período",
          Valor: model.termDashboardNegotiatedValue,
        },
        {
          Indicador: "Termos faturados no ciclo 21 a 20",
          Valor: model.termCycleBilledInPeriod,
        },
        { Indicador: "O.S. percorridas VCG", Valor: model.visited },
        { Indicador: "Resultados VCG", Valor: model.results },
        { Indicador: "Faturáveis unificados VCG", Valor: model.vcgFaturable },
        {
          Indicador: "Faturáveis VCG — O.S. 313001",
          Valor: model.vcgFaturableOs,
        },
        {
          Indicador: "Faturáveis VCG — Forms (matrículas únicas)",
          Valor: model.vcgFaturableForms,
        },
        {
          Indicador: "Faturáveis VCG — Forms (registros)",
          Valor: model.vcgFaturableFormRecords,
        },
        {
          Indicador: "Faturáveis VCG — presentes nas duas fontes",
          Valor: model.vcgFaturableOverlap,
        },
        {
          Indicador: "Efetividade VCG (%)",
          Valor: model.effectiveness * 100,
        },
        {
          Indicador: "Serviço Avulso — arquivo utilizado",
          Valor: model.serviceAvulsoSourceFiles.join(", ") || "Não localizado",
        },
        {
          Indicador: "Serviço Avulso — linhas mantidas",
          Valor: model.serviceAvulsoSelectedRows,
        },
        {
          Indicador: "Serviço Avulso — linhas de cópias ignoradas",
          Valor: model.serviceAvulsoIgnoredRows,
        },
      ]);
      appendSheet("Insights", [
        {
          Seção: "Indicadores",
          Indicador: "Casos com receita destravável",
          Valor: revenueInsights.recoverableCases,
        },
        {
          Seção: "Indicadores",
          Indicador: "Potencial estimado",
          Valor: revenueInsights.recoverableRevenue,
        },
        {
          Seção: "Indicadores",
          Indicador: "Ganho possível na conversão VCG",
          Valor: revenueInsights.conversionOpportunity,
        },
        ...revenueInsights.actions.map((insight) => ({
          Seção: "Plano de ação",
          Indicador: insight.title,
          Prioridade: insight.priority,
          Diagnóstico: insight.finding,
          "Ação recomendada": insight.action,
          Impacto: insight.impact,
        })),
        ...revenueInsights.citiesBelowAverage.map((item) => ({
          Seção: "Cidades abaixo da média",
          Indicador: item.name,
          Valor: item.value,
        })),
      ]);
      // Sem Vendas (Leste sem venda nem meta), a aba fica só com a Implantação e se chama "Implantacao", como a aba do painel.
      appendSheet(showSales ? "Vendas_Implantacao" : "Implantacao", [
        ...(showSales
          ? [
              { Seção: "Vendas", Indicador: "Total de vendas", Valor: model.salesTotal },
              { Seção: "Vendas", Indicador: "Venda comercial", Valor: model.commercial },
              { Seção: "Vendas", Indicador: "Faturável", Valor: model.vcgSales },
              { Seção: "Vendas", Indicador: "Outros Canais", Valor: model.otherSales },
              ...model.salesByTeam.map((item) => ({
                Seção: "Ranking de vendas por equipe",
                Indicador: item.name,
                Valor: item.value,
              })),
              ...model.salesByCity.map((item) => ({
                Seção: "Ranking de vendas por cidade",
                Indicador: item.name,
                Valor: item.value,
              })),
            ]
          : []),
        { Seção: "Implantação", Indicador: "Total", Valor: model.implantationTotal },
        { Seção: "Implantação", Indicador: "Serviços", Valor: model.implServices },
        { Seção: "Implantação", Indicador: "VCG", Valor: model.implVcg },
        { Seção: "Implantação", Indicador: "Faturadas", Valor: model.realizedBilled },
        { Seção: "Implantação", Indicador: "Social", Valor: model.realizedSocial },
        {
          Seção: "Implantação",
          Indicador: "Backlog de faturamento",
          Valor: model.realizedBacklog,
        },
        { Seção: "Implantação", Indicador: "Com serviço adicional (já dentro do Backlog de Serviços e dos sem cadastro da VCG)", Valor: model.realizedAdditionalService },
        { Seção: "Implantação", Indicador: "Clientes sem cadastro", Valor: model.realizedWithoutRegistration },
        { Seção: "Faturamento", Indicador: "Valor faturado", Valor: model.billedValue },
      ]);
      appendSheet("Termos_Resumo", [
        { Indicador: "Termos aplicados", Valor: model.termsProduced },
        { Indicador: "Comercial", Valor: model.termServices - model.termRecovery },
        { Indicador: "Recuperação de Cortados", Valor: model.termRecovery },
        { Indicador: "VCG", Valor: model.termVcg },
        { Indicador: "Aplicados neste mês e já faturados", Valor: model.termDashboardNegotiated },
        { Indicador: "Valor destes termos", Valor: model.termDashboardAppliedBilledValue },
        { Indicador: "Termos faturados no período", Valor: model.termDashboardBilledInPeriod },
        { Indicador: "Valor faturado no período", Valor: model.termDashboardNegotiatedValue },
        { Indicador: "Aguardando no prazo", Valor: model.termDashboardWaitingOnTime },
        { Indicador: "Aguardando vencidos", Valor: model.termDashboardWaitingExpired },
        { Indicador: "Sem Status", Valor: model.termDashboardNoStatus },
        { Indicador: "Negociado sem faturamento", Valor: model.termDashboardNegotiatedNotBilled },
        { Indicador: "Cancelados", Valor: model.termDashboardCancelled },
        { Indicador: "Isentos", Valor: model.termDashboardNonBillable },
        { Indicador: "Faturáveis", Valor: model.termDashboardBillableQueue },
        { Indicador: "Previsão de faturamento", Valor: model.termDashboardBillableQueueForecast },
      ]);
      appendSheet("Cadastro_VCG", [
        { Seção: "Indicadores", Indicador: "O.S. percorridas", Valor: model.visited },
        { Seção: "Indicadores", Indicador: "Resultados do Forms", Valor: model.results },
        { Seção: "Indicadores", Indicador: "Matrículas únicas faturáveis", Valor: model.vcgFaturable },
        { Seção: "Indicadores", Indicador: "Efetividade (%)", Valor: model.effectiveness * 100 },
        ...model.formServicesVisible.map((item) => ({
          Seção: "Melhorias e faturáveis",
          Indicador: item.name,
          Valor: item.value,
        })),
        ...model.teams.map((team) => ({
          Seção: "Equipes",
          Indicador: team.team,
          "O.S. percorridas": team.visited,
          "Média de O.S./dia": team.averageDay,
          Exec: team.exec,
          Exoc: team.exoc,
          Resultados: team.results,
          Faturáveis: team.faturable,
          "Efetividade (%)": team.effectiveness * 100,
        })),
      ]);
      appendSheet(
        "Atividades",
        model.exportData.activities.map(exportableRow),
      );
      appendSheet("Forms_VCG", model.exportData.forms.map(exportableRow));
      appendSheet(
        "Faturamento_Mes",
        model.exportData.billingRows.map(exportableRow),
      );
      appendSheet(
        "Faturamento_Por_Mes_Implantacao",
        model.billingByImplantationMonth.map((item) => ({
          "Mês da implantação": item.month
            ? monthLabel(item.month)
            : "Implantação não localizada",
          "Chave do mês": item.month,
          "Do período selecionado": item.month === month ? "Sim" : "Não",
          Serviços: item.services,
          VCG: item.vcg,
          Matrículas: item.connections,
          Lançamentos: item.launches,
          Valor: item.value,
        })),
      );
      appendSheet(
        "Faturamento_Consolidado",
        model.exportData.consolidatedBilling.map((record) => ({
          Matrícula: record.connection,
          Frente: record.front,
          Situação: record.value > 0 ? "Faturada" : "Não faturada",
          Valor: record.value,
        })),
      );
      appendSheet(
        "Situacao_Implantacoes",
        model.exportData.realizedBillingRecords.map((record) => ({
          Matrícula: record.connection,
          Situação: record.status,
          "Data da implantação": activityDate(record.row),
          Cidade: activityCity(record.row),
          Frente: record.front,
          Equipe: activityTeam(record.row),
          Cliente: record.customerName,
          "Origem do nome": record.customerNameSource,
          "Nome válido": record.hasValidCustomerName ? "Sim" : "Não",
          Categoria: record.category,
          Social: record.social ? "Sim" : "Não",
          ...implantationBridgeColumns(
            record,
            model.exportData.implantationBridgeByConnection.get(
              record.connection,
            ),
          ),
          Valor: record.value,
          "Cobrança parcelada":
            record.status === "Faturada" &&
            model.serviceAvulsoInstallmentCeiling > 0 &&
            record.value > 0 &&
            record.value < model.serviceAvulsoInstallmentCeiling
              ? "Sim"
              : "Não",
          // Parcela abaixo de R$ 600, Implantação de R$ 600 para cima (só o que já foi cobrado).
          Classificação:
            record.status === "Faturada" && record.value > 0
              ? billingKindOf(record.value)
              : "",
          "Cód. Protocolo Origem": text(
            record.row,
            "Cód. Protocolo Origem",
            "Codigo Protocolo Origem",
          ),
        })),
      );
      appendSheet(
        "Termos",
        model.exportData.termCases.map(exportableTermCase),
      );
      appendSheet("Matriz_Termos", [
        ...model.termMatrixRows.map((row) => ({
          "Mês de aplicação": row.applicationMonth,
          ...Object.fromEntries(model.termMatrixColumns.map((column) => [column, row.values[column] ?? 0])),
          Total: row.total,
          Origem: row.origin,
        })),
        { "Mês de aplicação": "TOTAL", ...model.termMatrixColumnTotals, Total: model.termMatrixTotal,
          Origem: "Jan–ago/26: Termos de Janeiro a Agosto · set/26 em diante: arquivos da pasta" },
      ]);
      appendSheet("Matriz_Termos_21a20", [
        ...model.termCycleRows.map((row) => ({
          "Mês de aplicação": row.applicationMonth,
          ...Object.fromEntries(
            model.termCycleColumns.map((column) => [
              column,
              row.values[column] ?? 0,
            ]),
          ),
          "Total faturado": row.billed,
          Cancelado: row.cancelled,
          Isento: row.exempt,
          "Sem Status": row.noStatus,
          "Aguardando comparecimento": row.waiting,
          Total: row.total,
        })),
        {
          "Mês de aplicação": "TOTAL",
          ...model.termCycleColumnTotals,
          "Total faturado": model.termCycleTotals.billed,
          Cancelado: model.termCycleTotals.cancelled,
          Isento: model.termCycleTotals.exempt,
          "Sem Status": model.termCycleTotals.noStatus,
          "Aguardando comparecimento": model.termCycleTotals.waiting,
          Total: model.termCycleTotals.total,
        },
      ]);
      // A aba "Matriz_Termos_MesInteiro" (a mesma matriz pelo mês de calendário) saiu do Excel em
      // 14/10/2026, a pedido do usuário ("Pode tirar"); fica a "Matriz_Termos_21a20".
      appendSheet(
        "Faturamento_Termos",
        model.exportData.termBillingRows.map(exportableRow),
      );
      // A Venda Outros Canais também sai do Excel da Leste sem Vendas (a aba ficaria vazia).
      if (showSales)
        appendSheet(
          "Outros_Canais",
          model.exportData.otherRows.map(exportableRow),
        );
      appendSheet(
        "VCG_Atividades",
        model.exportData.vcgActivities.map(exportableRow),
      );
      appendSheet(
        "VCG_Equipes",
        model.teams.map((team) => ({
          Equipe: team.team,
          "O.S. percorridas": team.visited,
          "Média de O.S./dia": team.averageDay,
          Exec: team.exec,
          Exoc: team.exoc,
          Resultados: team.results,
          Faturáveis: team.faturable,
          "Efetividade (%)": team.effectiveness * 100,
        })),
      );
      appendSheet(
        "Conciliacao_Faturamento",
        model.exportData.billingReconciliation.map((item) => ({
          Matrícula: item.connection,
          Frente: item.front,
          "Situação no painel": item.status,
          Cidade: item.city,
          Equipe: item.team,
          "Data da implantação": item.activityDate
            ? new Date(item.activityDate)
            : "",
          Cliente: item.customerName,
          "Motivo da não conciliação": item.reason,
          "Matrícula no Faturamento": item.match,
          "Linhas encontradas": item.billingRows,
          Departamento: item.department,
          "Tipo de solicitação": item.requestType,
          "Ocorrência de encerramento": item.occurrence,
          Rubrica: item.rubrica,
          Localidade: item.locality,
          "Valor na linha encontrada": item.billingValue,
        })),
      );
      appendSheet(
        "Conferencias",
        model.consistencyChecks.map((check) => ({
          Indicador: check.indicator,
          "Valor exibido": check.displayed,
          "Valor recalculado": check.recalculated,
          Diferença: check.difference,
          Critério: check.criterion,
          Situação: check.ok ? "Coerente" : "Revisar",
        })),
      );
      appendSheet(
        "Auditoria",
        store.files.map((file) => ({
          Arquivo: file.name,
          "Tipo identificado": file.kind,
          Linhas: file.rows,
          Status: file.status,
          Observação: file.note,
        })),
      );
      const period = month === "all" ? "todos-periodos" : month;
      XLSX.writeFile(
        workbook,
        `dados_painel_executivo_${period}_${new Date().toISOString().slice(0, 10)}.xlsx`,
        { compression: true, cellDates: true },
      );
    } catch (error) {
      // O motivo vai para o console do navegador (F12), para a próxima falha não ficar escondida atrás da mensagem.
      console.error("Exportar Excel falhou:", error);
      setMessage(
        "Não foi possível gerar o Excel. Os dados do dashboard permanecem intactos; tente novamente.",
      );
    } finally {
      setExportingExcel(false);
    }
  }

  async function exportBillableTermsExcel() {
    activateRegion(region);
    const XLSX = window.XLSX;
    if (!XLSX) {
      setMessage(
        "O gerador de Excel ainda está carregando. Aguarde alguns segundos e tente novamente.",
      );
      return;
    }
    if (!model.exportData.termBillableQueue.length) {
      setMessage("Nenhum termo faturável foi encontrado para os filtros atuais.");
      return;
    }
    setExportingExcel(true);
    setMessage(null);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    try {
      const workbook = XLSX.utils.book_new();
      const summary = XLSX.utils.json_to_sheet(
        [
          { Indicador: "Data da exportação", Valor: new Date() },
          { Indicador: "Período", Valor: periodLabel },
          {
            Indicador: "Cidade",
            Valor: city === "all" ? `Todas as ${INTERIOR_CITY_LABELS.length} cidades` : city,
          },
          {
            Indicador: "Frente",
            Valor: front === "all" ? "Todas as frentes" : front,
          },
          {
            Indicador: "Dia",
            Valor: day === "all" ? "Todos os dias" : dateLabel(parseDate(day)),
          },
          {
            Indicador: "Termos faturáveis pendentes",
            Valor: model.termDashboardBillableQueue,
          },
          {
            Indicador: "Já liberados para faturar (sem os reincidentes)",
            Valor: model.termBillableReleased,
          },
          {
            Indicador: "Ainda no prazo (sem os reincidentes)",
            Valor: model.termBillableWithinDeadline,
          },
          {
            Indicador: "Reincidentes (só faturam com aval da gerência)",
            Valor: model.termRecurrence.terms,
          },
          {
            Indicador: "Ticket médio ponderado usado na estimativa",
            Valor: model.termAverageBilledValue,
          },
          {
            Indicador: "Termos já faturados usados como referência",
            Valor: model.termForecastReferenceCount,
          },
          {
            Indicador: "Faturáveis sem histórico da mesma irregularidade",
            Valor: model.termForecastMissingReferenceCount,
          },
          {
            Indicador: "Potencial estimado",
            Valor: model.termDashboardBillableQueueForecast,
          },
          {
            Indicador: "Critério",
            Valor:
              "Aguardando comparecimento ou Sem Status, ainda não faturado e sem isenção; cada termo é projetado pela média dos já faturados da mesma irregularidade. A fila se parte em liberados, ainda no prazo e reincidentes (que dependem de aval da gerência), sem sobreposição",
          },
        ],
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, summary, "Resumo");
      const detail = XLSX.utils.json_to_sheet(
        model.exportData.termBillableQueue.map((record) => {
          const irregularity = termIrregularityCode(record);
          const average =
            model.termForecastAverageByIrregularity[irregularity] ?? 0;
          return {
            ...exportableTermCase(record),
            "Reincidente (exige aval da gerência)":
              isRecurrentTerm(record, model.exportData.termRecurrenceIndex) &&
              !isCommissionReleased(record.os, model.exportData.termCommissionIndex)
                ? "Sim"
                : "Não",
            "Decisão da Comissão": commissionDecisionLabel(
              model.exportData.termCommissionIndex.get(commissionOsKey(record.os)),
            ),
            "Situação na Comissão": [
              model.exportData.termCommissionIndex.get(commissionOsKey(record.os))?.status,
              model.exportData.termCommissionIndex.get(commissionOsKey(record.os))?.motive,
            ]
              .filter(Boolean)
              .join(" · "),
            Observação: commissionObservation(
              record.os,
              model.exportData.termCommissionIndex,
              isRecurrentTerm(record, model.exportData.termRecurrenceIndex),
            ),
            "Irregularidade de referência": irregularity,
            "Termos faturados na base":
              model.termForecastReferenceCountsByIrregularity[irregularity] ??
              0,
            "Ticket médio da mesma irregularidade": average,
            "Potencial estimado do termo": average,
            "Base disponível": average > 0 ? "Sim" : "Não",
          };
        }),
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, detail, "Termos faturáveis");
      const period = month === "all" ? "todos-periodos" : month;
      XLSX.writeFile(
        workbook,
        `termos_faturaveis_${period}_${new Date().toISOString().slice(0, 10)}.xlsx`,
        { compression: true, cellDates: true },
      );
    } catch {
      setMessage("Não foi possível gerar o Excel dos termos faturáveis.");
    } finally {
      setExportingExcel(false);
    }
  }

  // Os termos que já podem ser cobrados: fora do prazo de comparecimento.
  // A coluna "Por que está liberado" é o que torna a lista acionável — vencido
  // e sem status chegam aqui por motivos diferentes, e quem trabalha a fila
  // precisa saber qual é qual antes de acionar o cliente.
  async function exportReleasedTermsExcel() {
    activateRegion(region);
    const XLSX = window.XLSX;
    if (!XLSX) {
      setMessage(
        "O gerador de Excel ainda está carregando. Aguarde alguns segundos e tente novamente.",
      );
      return;
    }
    const records = model.exportData.termBillableReleasedQueue;
    if (!records.length) {
      setMessage(
        "Nenhum termo liberado para faturar com os filtros atuais.",
      );
      return;
    }
    setExportingExcel(true);
    setMessage(null);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    try {
      const workbook = XLSX.utils.book_new();
      const summary = XLSX.utils.json_to_sheet(
        [
          { Indicador: "Data da exportação", Valor: new Date() },
          { Indicador: "Período", Valor: periodLabel },
          {
            Indicador: "Cidade",
            Valor: city === "all" ? `Todas as ${INTERIOR_CITY_LABELS.length} cidades` : city,
          },
          {
            Indicador: "Frente",
            Valor: front === "all" ? "Todas as frentes" : front,
          },
          { Indicador: "Liberados para faturar", Valor: model.termBillableReleased },
          {
            Indicador: "Vencidos (passaram dos 10 dias)",
            Valor: model.termBillableExpired,
          },
          {
            Indicador: "Sem status (sem prazo correndo)",
            Valor: model.termBillableNoStatus,
          },
          {
            Indicador: "Ainda no prazo (fora desta lista)",
            Valor: model.termBillableWithinDeadline,
          },
          {
            Indicador: "Reincidentes (fora desta lista)",
            Valor: model.termRecurrence.terms,
          },
          {
            Indicador: "Potencial estimado dos liberados",
            Valor: model.termBillableReleasedForecast,
          },
          {
            Indicador: "Critério",
            Valor:
              "Fila faturável menos quem ainda está dentro dos 10 dias de comparecimento e menos os reincidentes (termo com outra O.S. mais antiga na mesma matrícula), que só faturam com aval da gerência e têm planilha própria. Os 10 dias correm da notificação e só existem para Aguardando comparecimento; Sem Status não tem prazo a vencer, mas também não confirma que o cliente foi notificado.",
          },
        ],
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, summary, "Resumo");
      const detail = XLSX.utils.json_to_sheet(
        records.map((record) => {
          const irregularity = termIrregularityCode(record);
          const average =
            model.termForecastAverageByIrregularity[irregularity] ?? 0;
          return {
            ...exportableTermCase(record),
            "Por que está liberado":
              record.status === "Sem Status"
                ? "Sem status · sem prazo correndo"
                : "Vencido · passou dos 10 dias",
            "Decisão da Comissão": commissionDecisionLabel(
              model.exportData.termCommissionIndex.get(commissionOsKey(record.os)),
            ),
            Observação: commissionObservation(
              record.os,
              model.exportData.termCommissionIndex,
              isRecurrentTerm(record, model.exportData.termRecurrenceIndex),
            ),
            "Irregularidade de referência": irregularity,
            "Potencial estimado do termo": average,
            "Base disponível": average > 0 ? "Sim" : "Não",
          };
        }),
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, detail, "Liberados_Para_Faturar");
      const period = month === "all" ? "todos-periodos" : month;
      XLSX.writeFile(
        workbook,
        `termos_liberados_${period}_${new Date().toISOString().slice(0, 10)}.xlsx`,
        { compression: true, cellDates: true },
      );
    } catch {
      setMessage("Não foi possível gerar o Excel dos termos liberados.");
    } finally {
      setExportingExcel(false);
    }
  }

  // Excel para a Comissão: o que ela disse que vai faturar, o aguardando comparecimento e o sem status.
  async function exportCommissionRequestExcel() {
    activateRegion(region);
    const XLSX = window.XLSX;
    if (!XLSX) {
      setMessage("O gerador de Excel ainda está carregando. Aguarde alguns segundos e tente novamente.");
      return;
    }
    setExportingExcel(true);
    setMessage(null);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    try {
      const workbook = XLSX.utils.book_new();
      const groups: Array<[string, string, TermCase[]]> = [
        ["Faturar_Comissao", "Comissão disse que vai faturar", model.termCommissionToBill],
        ["Aguardando_Comparecimento", "Aguardando comparecimento há mais de 10 dias", model.termCommissionAwaiting],
        ["Sem_Status", "Sem status", model.termCommissionNoStatus],
      ];
      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.json_to_sheet(
          [
            { Indicador: "Data da exportação", Valor: new Date() },
            { Indicador: "Período", Valor: periodLabel },
            ...groups.map(([, label, list]) => ({ Indicador: label, Valor: list.length })),
            {
              Indicador: "Pedido",
              Valor:
                "Faturar o que a Comissão disse que ia faturar e dar o status dos termos aguardando comparecimento e sem status. Termos já faturados, cancelados ou isentos não entram.",
            },
          ],
          { cellDates: true, dateNF: "dd/mm/yyyy" },
        ),
        "Resumo",
      );
      groups.forEach(([sheet, label, list]) => {
        XLSX.utils.book_append_sheet(
          workbook,
          XLSX.utils.json_to_sheet(
            list.map((record) => ({
              ...exportableTermCase(record),
              "Pedido à Comissão": label,
              "Decisão da Comissão": commissionDecisionLabel(
                model.exportData.termCommissionIndex.get(commissionOsKey(record.os)),
              ),
              "Status da Comissão":
                model.exportData.termCommissionIndex.get(commissionOsKey(record.os))?.status ?? "",
              Observação: commissionObservation(
                record.os,
                model.exportData.termCommissionIndex,
                isRecurrentTerm(record, model.exportData.termRecurrenceIndex),
              ),
            })),
            { cellDates: true, dateNF: "dd/mm/yyyy" },
          ),
          sheet,
        );
      });
      XLSX.writeFile(
        workbook,
        `termos_para_comissao_${new Date().toISOString().slice(0, 10)}.xlsx`,
        { compression: true, cellDates: true },
      );
    } catch {
      setMessage("Não foi possível gerar o Excel para a Comissão.");
    } finally {
      setExportingExcel(false);
    }
  }

  // Reincidentes faturáveis: os termos da fila faturável que têm outra O.S. de termo MAIS ANTIGA na mesma
  // matrícula (só o mais novo depende do aval; o cancelado conta como ocorrência anterior). Continuam
  // faturáveis, mas só faturam com aval da gerência. A planilha traz, em cada linha, a posição do termo na
  // matrícula e as outras O.S. dela; a aba "Termos_da_Matricula" lista todas, para conferir a reincidência
  // matrícula por matrícula.
  async function exportRecurrentTermsExcel() {
    activateRegion(region);
    const XLSX = window.XLSX;
    if (!XLSX) {
      setMessage(
        "O gerador de Excel ainda está carregando. Aguarde alguns segundos e tente novamente.",
      );
      return;
    }
    const items = model.exportData.termRecurrenceItems;
    if (!items.length) {
      setMessage("Nenhum reincidente faturável com os filtros atuais.");
      return;
    }
    setExportingExcel(true);
    setMessage(null);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    try {
      const workbook = XLSX.utils.book_new();
      const recurrence = model.termRecurrence;
      const potential = items.reduce(
        (sum, { term }) =>
          sum +
          (model.termForecastAverageByIrregularity[termIrregularityCode(term)] ??
            0),
        0,
      );
      const summary = XLSX.utils.json_to_sheet(
        [
          { Indicador: "Data da exportação", Valor: new Date() },
          { Indicador: "Período", Valor: periodLabel },
          {
            Indicador: "Cidade",
            Valor: city === "all" ? `Todas as ${INTERIOR_CITY_LABELS.length} cidades` : city,
          },
          {
            Indicador: "Frente",
            Valor: front === "all" ? "Todas as frentes" : front,
          },
          {
            Indicador: "Dia",
            Valor: day === "all" ? "Todos os dias" : dateLabel(parseDate(day)),
          },
          { Indicador: "Reincidentes faturáveis (termos)", Valor: recurrence.terms },
          { Indicador: "Matrículas reincidentes", Valor: recurrence.matriculas },
          { Indicador: "Ativos (ligação ativa)", Valor: recurrence.active },
          { Indicador: "Cortados (ligação cortada ou corte pedido)", Valor: recurrence.cut },
          {
            Indicador: "Sem situação informada",
            Valor: recurrence.other,
          },
          {
            Indicador: "Fila faturável completa (liberados + no prazo + reincidentes)",
            Valor: model.termDashboardBillableQueue,
          },
          {
            Indicador: "Potencial estimado dos reincidentes",
            Valor: potential,
          },
          {
            Indicador: "Critério",
            Valor:
              "Termos da fila faturável (Aguardando comparecimento ou Sem Status, ainda não faturados e sem isenção) que têm outra O.S. de termo mais antiga na mesma matrícula, no histórico carregado, de qualquer período, cidade ou frente; só o termo mais novo depende do aval, o termo cancelado conta como ocorrência anterior e a mesma O.S. conta uma vez. Seguem como faturáveis (dentro do Total faturáveis), mas só faturam com aval da gerência e por isso ficam fora de Liberados para faturar e de Faturáveis futuros. Ativo ou cortado é a situação da ligação na O.S. mais recente da matrícula que a informa (corte pedido conta como cortado).",
          },
        ],
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, summary, "Resumo");
      const detail = XLSX.utils.json_to_sheet(
        items.map(({ term, entry, order }) => {
          const irregularity = termIrregularityCode(term);
          const average =
            model.termForecastAverageByIrregularity[irregularity] ?? 0;
          return {
            ...exportableTermCase(term),
            "Situação da matrícula": recurrenceSituationLabel(entry),
            "Termos na matrícula": entry.terms.length,
            "Ordem do termo na matrícula": `${order}º de ${entry.terms.length}`,
            "Outros termos da matrícula": entry.terms
              .filter((other) => other.os !== term.os)
              .map(
                (other) =>
                  `O.S. ${other.os} · ${dateLabel(other.application)} · ${
                    other.billed
                      ? "Faturado"
                      : other.nonBillable
                        ? `Isento (${other.nonBillableReason})`
                        : other.status
                  }`,
              )
              .join(" | "),
            "Aval da gerência": "Necessário",
            "Onde está na fila":
              term.status === "Sem Status"
                ? "Liberado · sem status"
                : term.range === "Aguardando no prazo"
                  ? "Ainda no prazo"
                  : "Liberado · vencido",
            "Irregularidade de referência": irregularity,
            "Potencial estimado do termo": average,
            "Base disponível": average > 0 ? "Sim" : "Não",
          };
        }),
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, detail, "Reincidentes_Faturaveis");
      // Quem exige o aval são os termos reincidentes da fila; o termo mais antigo da matrícula (e os já
      // faturados) aparecem na aba só para conferir a ordem.
      const avalOs = new Set(items.map(({ term }) => term.os));
      const queueOs = new Set(model.exportData.termBillableQueue.map((term) => term.os));
      const byMatricula = [
        ...new Map(items.map(({ entry }) => [entry.matricula, entry])).values(),
      ];
      const history = XLSX.utils.json_to_sheet(
        byMatricula.flatMap((entry) =>
          entry.terms.map((term, position) => ({
            Matrícula: entry.matricula,
            "Nº O.S.": term.os,
            "Ordem na matrícula": `${position + 1}º de ${entry.terms.length}`,
            "Data de aplicação": term.application,
            Frente: term.front,
            Cidade: term.city,
            "Tipo de atividade": term.activityType,
            "Situação do termo": term.status,
            Faturado: term.billed ? "Sim" : "Não",
            Valor: term.value,
            "Situação da ligação": term.connectionStatus,
            "Na fila faturável": queueOs.has(term.os) ? "Sim" : "Não",
            "Exige aval da gerência": avalOs.has(term.os) ? "Sim" : "Não",
          })),
        ),
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, history, "Termos_da_Matricula");
      const period = month === "all" ? "todos-periodos" : month;
      XLSX.writeFile(
        workbook,
        `termos_reincidentes_faturaveis_${period}_${new Date().toISOString().slice(0, 10)}.xlsx`,
        { compression: true, cellDates: true },
      );
    } catch {
      setMessage("Não foi possível gerar o Excel dos reincidentes faturáveis.");
    } finally {
      setExportingExcel(false);
    }
  }

  // O outro lado da separação: quem ainda está dentro dos 10 dias. Não é
  // trabalho parado nem cobrança atrasada — é a fila de amanhã, e quem planeja
  // a operação precisa da lista com a data em que cada termo libera.
  async function exportUpcomingTermsExcel() {
    activateRegion(region);
    const XLSX = window.XLSX;
    if (!XLSX) {
      setMessage(
        "O gerador de Excel ainda está carregando. Aguarde alguns segundos e tente novamente.",
      );
      return;
    }
    const records = model.exportData.termBillableWithinDeadlineQueue;
    if (!records.length) {
      setMessage("Nenhum termo dentro do prazo com os filtros atuais.");
      return;
    }
    setExportingExcel(true);
    setMessage(null);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    try {
      const workbook = XLSX.utils.book_new();
      const summary = XLSX.utils.json_to_sheet(
        [
          { Indicador: "Data da exportação", Valor: new Date() },
          { Indicador: "Período", Valor: periodLabel },
          {
            Indicador: "Cidade",
            Valor: city === "all" ? `Todas as ${INTERIOR_CITY_LABELS.length} cidades` : city,
          },
          {
            Indicador: "Frente",
            Valor: front === "all" ? "Todas as frentes" : front,
          },
          {
            Indicador: "Ainda no prazo",
            Valor: model.termBillableWithinDeadline,
          },
          {
            Indicador: "Já liberados (fora desta lista)",
            Valor: model.termBillableReleased,
          },
          {
            Indicador: "Reincidentes (fora desta lista)",
            Valor: model.termRecurrence.terms,
          },
          { Indicador: "Fila faturável completa", Valor: model.termDashboardBillableQueue },
          {
            Indicador: "Potencial estimado dos que ainda liberam",
            Valor: model.termBillableWithinDeadlineForecast,
          },
          {
            Indicador: "Critério",
            Valor:
              "Aguardando comparecimento com menos de 10 dias corridos desde a notificação. Nenhum deles pode ser cobrado hoje; todos entram em 'liberados para faturar' quando o prazo vencer, salvo se o cliente comparecer e negociar antes.",
          },
        ],
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, summary, "Resumo");
      const detail = XLSX.utils.json_to_sheet(
        records.map((record) => {
          const irregularity = termIrregularityCode(record);
          const average =
            model.termForecastAverageByIrregularity[irregularity] ?? 0;
          return {
            ...exportableTermCase(record),
            "Dias corridos": record.days,
            "Dias restantes do prazo":
              record.days === null ? "" : Math.max(0, 10 - record.days),
            "Irregularidade de referência": irregularity,
            "Potencial estimado do termo": average,
            "Base disponível": average > 0 ? "Sim" : "Não",
          };
        }),
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, detail, "Ainda_No_Prazo");
      const period = month === "all" ? "todos-periodos" : month;
      XLSX.writeFile(
        workbook,
        `termos_no_prazo_${period}_${new Date().toISOString().slice(0, 10)}.xlsx`,
        { compression: true, cellDates: true },
      );
    } catch {
      setMessage("Não foi possível gerar o Excel dos termos dentro do prazo.");
    } finally {
      setExportingExcel(false);
    }
  }

  // As matrículas por trás do card "Matrículas únicas faturáveis". O card dá o
  // total e a repartição por fonte; para ir atrás delas é preciso a lista, com
  // a fonte de cada uma — é a fonte que explica por que a soma de Forms e Field
  // não bate com o total.
  async function exportFaturableMatriculasExcel() {
    activateRegion(region);
    const XLSX = window.XLSX;
    if (!XLSX) {
      setMessage(
        "O gerador de Excel ainda está carregando. Aguarde alguns segundos e tente novamente.",
      );
      return;
    }
    const records = model.exportData.vcgFaturableRecords;
    if (!records.length) {
      setMessage("Nenhuma matrícula faturável com os filtros atuais.");
      return;
    }
    setExportingExcel(true);
    setMessage(null);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    try {
      const workbook = XLSX.utils.book_new();
      const summary = XLSX.utils.json_to_sheet(
        [
          { Indicador: "Data da exportação", Valor: new Date() },
          { Indicador: "Período", Valor: periodLabel },
          {
            Indicador: "Cidade",
            Valor: city === "all" ? `Todas as ${INTERIOR_CITY_LABELS.length} cidades` : city,
          },
          {
            Indicador: "Dia do Forms",
            Valor:
              vcgDay === "all" ? "Todos os dias" : dateLabel(parseDate(vcgDay)),
          },
          { Indicador: "Apuradas no Forms + Field", Valor: model.vcgFaturable },
          {
            Indicador: "Já faturada",
            Valor: model.vcgFaturableBilled,
          },
          {
            Indicador: "Social (Consulta Cliente, O.S. ou Cadastro)",
            Valor: model.vcgFaturableSocial,
          },
          {
            Indicador: `Social — ${SOCIAL_PLACE_LABEL.implantedAndSocial}`,
            Valor: model.vcgFaturableSocialSplit.implantedAndSocial,
          },
          {
            Indicador: `Social — ${SOCIAL_PLACE_LABEL.implantedNotSocial}`,
            Valor: model.vcgFaturableSocialSplit.implantedNotSocial,
          },
          {
            Indicador: `Social — ${SOCIAL_PLACE_LABEL.outside}`,
            Valor: model.vcgFaturableSocialSplit.outside,
          },
          {
            Indicador: "Troca de titularidade (hidrômetro anterior à venda e nome incluído ou modificado)",
            Valor: model.vcgFaturableOwnerChange,
          },
          ...(
            [
              "inPeriodBilled",
              "inPeriodOther",
              "before",
              "after",
              "none",
            ] as const
          ).map((place) => ({
            Indicador: `Faturadas — ${BILLED_PLACE_LABEL[place]}`,
            Valor: model.vcgFaturableBilledSplit[place],
          })),
          {
            Indicador: "Backlog",
            Valor: model.vcgFaturableBacklog,
          },
          ...BACKLOG_STAGES.map((stage) => ({
            Indicador: `Etapa do Backlog — ${stage.label}`,
            Valor: model.vcgFaturableBacklogStages[stage.key],
          })),
          { Indicador: "Faturável confirmado", Valor: model.vcgFaturableConfirmed },
          {
            Indicador: "Provisória — a tratar",
            Valor: model.vcgFaturableProvisional,
          },
          {
            Indicador: "Sem base de consulta",
            Valor: model.vcgFaturableNoLookup,
          },
          ...model.vcgFaturableBacklogReasons.map((reason) => ({
            Indicador: `Backlog — ${reason.label}`,
            Valor: reason.count,
          })),
          {
            // Quantas das faturáveis têm desdobro (contam, como antes): mostra se a
            // coluna "Serviço adicionais resposta" está vindo preenchida nos arquivos.
            Indicador: "Matrículas faturáveis com desdobro (já contadas)",
            Valor: model.faturablesWithDesdobro,
          },
          {
            Indicador: "Critério do Backlog",
            Valor:
              "O Backlog se abre em três etapas, que o somam. Pendente de Implantação: não houve implantação (O.S. de Ligação de Água finalizada, Instalação de HD executada ou ligação instalada segundo o Consulta Cliente, com a data Instalado em e o N° do Medidor preenchidos, em qualquer dos meses lidos); o motivo traz a última O.S. de implantação que não terminou (paralisada, encerrada com ocorrência ou cancelada); a ligação provisória não conta como instalada. Pendente de Tratativa: houve implantação finalizada, mas o cliente ainda está sem cadastro (nome genérico), a ligação está inativa ou provisória no Consulta Cliente ou, na VCG, a O.S. tem serviço adicional (a não ser que o Consulta Cliente mostre a ligação ativa e com titular válido). Aguardando faturamento: tudo certo para faturar, só falta a cobrança. A coluna Situação do Backlog, o Motivo e as colunas Implantação finalizada e Situação nas Implantações trazem isso por matrícula.",
          },
          {
            Indicador: "Critério da situação",
            Valor:
              "Social (a mesma regra das Implantações: sub-categoria do Consulta Cliente SOCIAL, CAD UNICO, PROJETOS, BAIXA RENDA, BAIRRO LEGAL ou IBGE, ou categoria Social da O.S. ou do Cadastro) > Já faturada (parcela no Serviço Avulso ou lançamento no Faturamento Implantação — a mesma regra da aba de Implantações) > Troca de titularidade (ver o critério dela) > Provisória de venda (matrícula que não é 9 dígitos começando em 1) > Sem base de consulta > Ligação provisória > Faturável. A matrícula Social que já tem cobrança conta só como Social. As situações são exclusivas e somam as apuradas. Faturadas + Social + Troca de titularidade + Backlog = total; o Backlog se abre em três etapas (ver o critério do Backlog).",
          },
          {
            Indicador: "Critério da Troca de titularidade",
            Valor: `Não fatura, porque a ligação já tinha hidrômetro. Entra quando (1) o Consulta Cliente mostra hidrômetro (N° do Medidor) e a data "Instalado em" é mais de ${OWNER_CHANGE_MIN_AGE_DAYS} dias anterior ao mês da venda, (2) a ligação não é provisória e o Consulta tem nome de verdade e (3) o nome mudou entre o que veio da rua e o Consulta: INCLUÍDO (a O.S. de campo trouxe nome genérico, ou a resposta do Forms foi "Lote não cadastrado", e hoje há nome) ou MODIFICADO (a rua trouxe o nome de uma pessoa e o Consulta tem o de outra). Quem já foi faturada continua Faturada e Social continua Social. As colunas "Troca de titularidade: ..." da aba de detalhe trazem a prova por matrícula.`,
          },
          {
            Indicador: "Venda",
            Valor: model.vcgFaturableKindBoxes.sale.total,
          },
          {
            Indicador: "Venda — Faturadas",
            Valor: model.vcgFaturableKindBoxes.sale.billed,
          },
          {
            Indicador: "Venda — Social",
            Valor: model.vcgFaturableKindBoxes.sale.social,
          },
          {
            Indicador: "Venda — Troca de titularidade",
            Valor: model.vcgFaturableKindBoxes.sale.ownerChange,
          },
          {
            Indicador: "Venda — Backlog",
            Valor: model.vcgFaturableKindBoxes.sale.backlog,
          },
          {
            Indicador: "Tratativa cadastral",
            Valor: model.vcgFaturableKindBoxes.cadastral.total,
          },
          {
            Indicador: "Tratativa cadastral — Faturadas",
            Valor: model.vcgFaturableKindBoxes.cadastral.billed,
          },
          {
            Indicador: "Tratativa cadastral — Social",
            Valor: model.vcgFaturableKindBoxes.cadastral.social,
          },
          {
            Indicador: "Tratativa cadastral — Troca de titularidade",
            Valor: model.vcgFaturableKindBoxes.cadastral.ownerChange,
          },
          {
            Indicador: "Tratativa cadastral — Backlog",
            Valor: model.vcgFaturableKindBoxes.cadastral.backlog,
          },
          {
            Indicador: "Critério venda × tratativa cadastral",
            Valor:
              "Venda = O.S. de venda VCG (313001) do Field ou resposta \"Venda factível\" do Forms. Tratativa cadastral = resposta \"Lote não cadastrado — novo cliente\" do Forms, sem venda em nenhuma das duas fontes; a resposta do Forms cuja matrícula não tem O.S. de venda nem de vistoria ou verificação cadastral finalizada, e está sem nome válido no Consulta Cliente, não conta no Backlog nem na Base (sem registro no Consulta Cliente, segue contando). As duas somam o total e são as mesmas da coluna Tipo na aba de detalhe. Cada matrícula cai em exatamente uma caixinha (coluna Caixinha): Faturadas + Social + Troca de titularidade + Backlog = Venda, e o mesmo para a Tratativa cadastral. ",
          },
          { Indicador: "Só no Forms", Valor: model.vcgFaturableFormsOnly },
          { Indicador: "Só no Field", Valor: model.vcgFaturableFieldOnly },
          { Indicador: "Nas duas fontes", Valor: model.vcgFaturableOverlap },
          {
            Indicador: "Critério",
            Valor:
              "Respostas Faturável do Forms somadas às O.S. de venda VCG do Field, unidas por mês + matrícula; a matrícula presente nas duas fontes conta uma vez. As três linhas acima são exclusivas entre si e somam o total — são as mesmas da coluna Fonte na aba de detalhe.",
          },
        ],
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, summary, "Resumo");
      const originalsOfReal = originalsByReal(matriculaEdits);
      const detail = XLSX.utils.json_to_sheet(
        records.map((record) => ({
          Matrícula: record.connection,
          // A 926... que foi trocada por esta matrícula na caixa de troca (vazia nas demais).
          "Matrícula original (provisória)": (
            originalsOfReal.get(record.connection) ?? []
          ).join(", "),
          Caixinha: {
            billed: "Faturada",
            social: "Social",
            ownerChange: "Troca de titularidade",
            backlog: "Backlog",
          }[record.box],
          // A etapa do Backlog (vazia nas outras caixinhas).
          "Situação do Backlog": record.reason
            ? (BACKLOG_STAGES.find((stage) => stage.key === record.reason?.stage)
                ?.label ?? "")
            : "",
          Situação: record.status,
          // No Backlog a implantação pode vir do Consulta Cliente (Instalado em + N° do Medidor), que a O.S. não traz.
          "Implantação finalizada":
            record.implantationFinalizedAt || record.reason?.implantedAt ? "Sim" : "Não",
          "Data da implantação finalizada":
            record.implantationFinalizedAt ?? record.reason?.implantedAt ?? null,
          "Prova da implantação (Backlog)": record.reason?.implantedProof ?? "",
          "Situação nas Implantações": record.implantationSituation,
          "Social: onde está": record.socialPlace
            ? SOCIAL_PLACE_LABEL[record.socialPlace]
            : "",
          "Faturada: onde está": record.billedPlace
            ? BILLED_PLACE_LABEL[record.billedPlace]
            : "",
          "Ligação instalada em (Consulta Cliente)": record.consultaInstalledAt,
          "Troca de titularidade: o que mudou": record.ownerChange?.nameChange ?? "",
          "Troca de titularidade: nome que veio da rua": record.ownerChange?.fieldName ?? "",
          "Troca de titularidade: nome no Consulta Cliente": record.ownerChange?.consultaName ?? "",
          "Motivo de ainda não ter faturado": record.reason
            ? record.reason.detail
            : record.box === "billed"
              ? `Já faturada (referência ${record.billingReference || "—"}).`
              : record.box === "ownerChange"
                ? "Troca de titularidade: a ligação já tinha hidrômetro antes da venda e o nome foi incluído ou modificado; não fatura."
                : "Social (Consulta Cliente, O.S. ou Cadastro): não entra em Faturadas.",
          "Categoria do motivo": record.reason ? record.reason.label : "",
          "Cobrança — referência": record.billingReference,
          "Cobrança — valor": record.billingValue || "",
          "Cobrança — origem": record.billingSource,
          "Outra cobrança no Serviço Avulso (não é ligação de água)":
            record.otherCharges,
          "Sub-Categoria (Consulta Cliente)": record.consultaSubCategory,
          "Situação da Ligação (Consulta Cliente)":
            record.consultaConnectionStatus,
          Tipo: record.kind,
          Fonte: record.source,
          Mês: record.month ? monthLabel(record.month) : "",
          Data: record.date,
          Cidade: record.city,
          Equipe: record.team,
          "Chave de união": record.key,
        })),
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, detail, "Matriculas_Faturaveis");
      const period = month === "all" ? "todos-periodos" : month;
      XLSX.writeFile(
        workbook,
        `matriculas_faturaveis_${period}_${new Date().toISOString().slice(0, 10)}.xlsx`,
        { compression: true, cellDates: true },
      );
    } catch {
      setMessage("Não foi possível gerar o Excel das matrículas faturáveis.");
    } finally {
      setExportingExcel(false);
    }
  }

  // As matrículas que o VCG tocou e que continuam sem cadastro na base
  // comercial. O painel dá a proporção; esta lista é o que permite voltar lá.
  async function exportCadastralPendingExcel() {
    activateRegion(region);
    const XLSX = window.XLSX;
    if (!XLSX) {
      setMessage(
        "O gerador de Excel ainda está carregando. Aguarde alguns segundos e tente novamente.",
      );
      return;
    }
    const records = model.exportData.vcgCadastralPendingRecords;
    if (!records.length) {
      setMessage("Nenhuma matrícula com cadastro pendente nos filtros atuais.");
      return;
    }
    setExportingExcel(true);
    setMessage(null);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    try {
      const workbook = XLSX.utils.book_new();
      const summary = XLSX.utils.json_to_sheet(
        [
          { Indicador: "Data da exportação", Valor: new Date() },
          { Indicador: "Período", Valor: periodLabel },
          {
            Indicador: "Cidade",
            Valor: city === "all" ? `Todas as ${INTERIOR_CITY_LABELS.length} cidades` : city,
          },
          {
            Indicador: "Matrículas tocadas e localizadas",
            Valor: model.vcgCadastralTotal,
          },
          { Indicador: "Cadastro feito", Valor: model.vcgCadastralDone },
          {
            Indicador: "Cadastro feito — com prova no Field",
            Valor: model.vcgCadastralProven,
          },
          {
            Indicador: "Titularidade trocada (já tinham nome)",
            Valor: model.vcgCadastralOwnerChange,
          },
          { Indicador: "Cadastro pendente", Valor: model.vcgCadastralPending },
          {
            Indicador: "Sem cadastro na base inteira",
            Valor: model.consultaClienteWithoutRegistration,
          },
          {
            Indicador: "Matrículas na base inteira",
            Valor: model.consultaClienteTotal,
          },
          {
            Indicador: "Critério",
            Valor:
              "Matrícula real tocada pelo VCG e localizada no Consulta Cliente, cujo Nome do Cliente ainda é genérico (LOTE NAO CADASTRADO, REALIZE SEU CADASTRO, AO CONSUMIDOR e semelhantes).",
          },
          {
            Indicador: "Troca de Titularidade",
            Valor:
              "Não se troca o titular de um lote não cadastrado: essas matrículas já tinham nome e foram apenas atualizadas, então não contam como cadastro novo.",
          },
          {
            Indicador: "Ressalva",
            Valor:
              "É o retrato de hoje, não uma medição antes e depois: alguma matrícula pode já ter nascido cadastrada. Guardar um Consulta Cliente por mês permitiria datar cada conversão.",
          },
        ],
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, summary, "Resumo");
      const detail = XLSX.utils.json_to_sheet(
        records.map((record) => ({
          Matrícula: record.connection,
          "Nome na base": record.consultaCustomerName,
          "Situação da Ligação": record.consultaConnectionStatus,
          "Sub-Categoria": record.consultaSubCategory,
          Mês: record.month ? monthLabel(record.month) : "",
          Data: record.date,
          Equipe: record.team,
          Fonte: record.source,
        })),
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, detail, "Cadastro_Pendente");
      const period = month === "all" ? "todos-periodos" : month;
      XLSX.writeFile(
        workbook,
        `cadastro_pendente_${period}_${new Date().toISOString().slice(0, 10)}.xlsx`,
        { compression: true, cellDates: true },
      );
    } catch {
      setMessage("Não foi possível gerar o Excel do cadastro pendente.");
    } finally {
      setExportingExcel(false);
    }
  }

  // A lista das provisórias de venda. O painel diz quantas e há quanto tempo;
  // para ir atrás delas é preciso o número, a equipe e a data — é com isso que
  // se cobra a tratativa de quem vendeu.
  async function exportProvisionalSalesExcel() {
    activateRegion(region);
    const XLSX = window.XLSX;
    if (!XLSX) {
      setMessage(
        "O gerador de Excel ainda está carregando. Aguarde alguns segundos e tente novamente.",
      );
      return;
    }
    const records = model.exportData.vcgProvisionalSaleRecords;
    if (!records.length) {
      setMessage("Nenhuma matrícula provisória com os filtros atuais.");
      return;
    }
    setExportingExcel(true);
    setMessage(null);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    try {
      const agora = Date.now();
      const workbook = XLSX.utils.book_new();
      const summary = XLSX.utils.json_to_sheet(
        [
          { Indicador: "Data da exportação", Valor: new Date() },
          { Indicador: "Período", Valor: periodLabel },
          {
            Indicador: "Cidade",
            Valor: city === "all" ? `Todas as ${INTERIOR_CITY_LABELS.length} cidades` : city,
          },
          { Indicador: "Provisórias de venda", Valor: model.vcgProvisionalSale },
          {
            Indicador: "Matrículas reais com ligação provisória",
            Valor: model.vcgProvisionalConnection,
          },
          ...model.vcgProvisionalAging.map((faixa) => ({
            Indicador: `Esperando ${faixa.label.toLowerCase()}`,
            Valor: faixa.count,
          })),
          {
            Indicador: "Critério",
            Valor:
              "Venda de ligação nova cuja matrícula ainda é provisória: 11 dígitos começando em 92, em vez dos 9 dígitos começando em 1 de uma matrícula real.",
          },
          {
            Indicador: "Por que não há contagem de tratadas",
            Valor:
              "Depois da tratativa a provisória vira uma matrícula real com outra numeração, e o número provisório não fica guardado em campo nenhum — nem no Forms, nem no Field, nem na base comercial. Não há como saber o destino de uma delas em particular.",
          },
        ],
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, summary, "Resumo");
      const detail = XLSX.utils.json_to_sheet(
        records.map((record) => ({
          "Matrícula provisória": record.connection,
          "Mês da venda": record.month ? monthLabel(record.month) : "",
          "Data da venda": record.date,
          "Dias esperando": record.date
            ? Math.max(
                0,
                Math.floor((agora - record.date.getTime()) / 86400000),
              )
            : "",
          Equipe: record.team,
          Cidade: record.city,
          Fonte: record.source,
        })),
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, detail, "Provisorias_De_Venda");
      const period = month === "all" ? "todos-periodos" : month;
      XLSX.writeFile(
        workbook,
        `provisorias_venda_${period}_${new Date().toISOString().slice(0, 10)}.xlsx`,
        { compression: true, cellDates: true },
      );
    } catch {
      setMessage("Não foi possível gerar o Excel das provisórias de venda.");
    } finally {
      setExportingExcel(false);
    }
  }

  // A tabela de faturáveis por mês na forma em que ela é lida, mais os termos
  // que a compõem. O botão ao lado do card Faturáveis baixa só o mês filtrado;
  // este baixa o ano inteiro, que é o que a tabela mostra.
  async function exportBillableByMonthExcel() {
    activateRegion(region);
    const XLSX = window.XLSX;
    if (!XLSX) {
      setMessage(
        "O gerador de Excel ainda está carregando. Aguarde alguns segundos e tente novamente.",
      );
      return;
    }
    if (!model.termBillableByMonth.length) {
      setMessage("Nenhum termo faturável no ano com os filtros atuais.");
      return;
    }
    setExportingExcel(true);
    setMessage(null);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    try {
      const workbook = XLSX.utils.book_new();
      // A planilha repete a tabela linha a linha, inclusive o total: quem
      // recebe o arquivo precisa conferir contra a tela sem refazer somas.
      const byMonth = XLSX.utils.json_to_sheet(
        [
          ...model.termBillableByMonth.map((item) => ({
            Mês: monthLabel(item.month),
            "Chave do mês": item.month,
            "Do período selecionado": item.month === month ? "Sim" : "Não",
            "No prazo": item.onTime,
            Vencidos: item.expired,
            "Sem status": item.noStatus,
            Reincidentes: item.recurrent,
            Total: item.count,
            "Valor projetado": item.value,
          })),
          {
            Mês: "TOTAL",
            "Chave do mês": "",
            "Do período selecionado": "",
            "No prazo": model.termBillableByMonth.reduce(
              (sum, item) => sum + item.onTime,
              0,
            ),
            Vencidos: model.termBillableByMonth.reduce(
              (sum, item) => sum + item.expired,
              0,
            ),
            "Sem status": model.termBillableByMonth.reduce(
              (sum, item) => sum + item.noStatus,
              0,
            ),
            Reincidentes: model.termBillableByMonth.reduce(
              (sum, item) => sum + item.recurrent,
              0,
            ),
            Total: model.termBillableYearTotal.count,
            "Valor projetado": model.termBillableYearTotal.value,
          },
        ],
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, byMonth, "Faturaveis_Por_Mes");
      const summary = XLSX.utils.json_to_sheet(
        [
          { Indicador: "Data da exportação", Valor: new Date() },
          { Indicador: "Ano de referência", Valor: month.slice(0, 4) },
          { Indicador: "Até o mês", Valor: monthLabel(month) },
          {
            Indicador: "Cidade",
            Valor: city === "all" ? `Todas as ${INTERIOR_CITY_LABELS.length} cidades` : city,
          },
          {
            Indicador: "Frente",
            Valor: front === "all" ? "Todas as frentes" : front,
          },
          {
            Indicador: "Critério",
            Valor:
              "Aguardando comparecimento ou Sem Status, ainda não faturado e sem isenção; agrupado pelo mês de aplicação",
          },
          {
            Indicador: "Prazo",
            Valor:
              "Os 10 dias correm da notificação (aplicação como reserva) e só existem para Aguardando comparecimento; Sem Status não tem prazo a vencer",
          },
          {
            Indicador: "Reincidentes",
            Valor:
              "O termo que tem outra O.S. mais antiga na mesma matrícula só fatura com aval da gerência; tem coluna própria e não entra em No prazo, Vencidos nem Sem status",
          },
          {
            Indicador: "Filtro de dia",
            Valor: "Não se aplica: um dia específico não recorta um ano",
          },
        ],
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, summary, "Resumo");
      const detail = XLSX.utils.json_to_sheet(
        model.exportData.termBillableYearQueue.map((record) => {
          const irregularity = termIrregularityCode(record);
          const average =
            model.termForecastAverageByIrregularity[irregularity] ?? 0;
          return {
            ...exportableTermCase(record),
            "Reincidente (exige aval da gerência)":
              isRecurrentTerm(record, model.exportData.termRecurrenceIndex) &&
              !isCommissionReleased(record.os, model.exportData.termCommissionIndex)
                ? "Sim"
                : "Não",
            "Decisão da Comissão": commissionDecisionLabel(
              model.exportData.termCommissionIndex.get(commissionOsKey(record.os)),
            ),
            "Situação na Comissão": [
              model.exportData.termCommissionIndex.get(commissionOsKey(record.os))?.status,
              model.exportData.termCommissionIndex.get(commissionOsKey(record.os))?.motive,
            ]
              .filter(Boolean)
              .join(" · "),
            Observação: commissionObservation(
              record.os,
              model.exportData.termCommissionIndex,
              isRecurrentTerm(record, model.exportData.termRecurrenceIndex),
            ),
            "Irregularidade de referência": irregularity,
            "Ticket médio da mesma irregularidade": average,
            "Potencial estimado do termo": average,
            "Base disponível": average > 0 ? "Sim" : "Não",
          };
        }),
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, detail, "Termos");
      XLSX.writeFile(
        workbook,
        `faturaveis_por_mes_${month}_${new Date().toISOString().slice(0, 10)}.xlsx`,
        { compression: true, cellDates: true },
      );
    } catch {
      setMessage("Não foi possível gerar o Excel de faturáveis por mês.");
    } finally {
      setExportingExcel(false);
    }
  }

  async function exportTermCycleExcel(
    bucket: TermCycleBucket | "total",
  ) {
    activateRegion(region);
    const XLSX = window.XLSX;
    if (!XLSX) {
      setMessage(
        "O gerador de Excel ainda está carregando. Aguarde alguns segundos e tente novamente.",
      );
      return;
    }
    const labels: Record<TermCycleBucket | "total", string> = {
      billed: "Total faturado",
      cancelled: "Cancelados",
      exempt: "Isentos",
      noStatus: "Sem status",
      waiting: "Aguardando comparecimento",
      total: "Todos os termos",
    };
    const criteria: Record<TermCycleBucket | "total", string> = {
      billed: "Termos com faturamento identificado",
      cancelled: "Termos com situação Cancelado na O.S.",
      exempt:
        "Termos isentos por nome genérico, categoria Social ou situação da ligação",
      noStatus: "Termos não faturados fora das demais situações",
      waiting: "Termos aguardando comparecimento, no prazo ou vencidos",
      total: "Todos os termos exibidos no quadro do mês de faturamento (21 a 20)",
    };
    const records = model.exportData.termCycleExportRows[bucket];
    if (!records.length) {
      setMessage(`Nenhum registro encontrado em ${labels[bucket]}.`);
      return;
    }
    setExportingExcel(true);
    setMessage(null);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    try {
      const workbook = XLSX.utils.book_new();
      const summary = XLSX.utils.json_to_sheet(
        [
          { Indicador: "Data da exportação", Valor: new Date() },
          { Indicador: "Grupo", Valor: labels[bucket] },
          { Indicador: "Quantidade", Valor: records.length },
          {
            Indicador: "Cidade",
            Valor: city === "all" ? `Todas as ${INTERIOR_CITY_LABELS.length} cidades` : city,
          },
          {
            Indicador: "Frente",
            Valor: front === "all" ? "Todas as frentes" : front,
          },
          {
            Indicador: "Dia",
            Valor: day === "all" ? "Todos os dias" : dateLabel(parseDate(day)),
          },
          { Indicador: "Critério", Valor: criteria[bucket] },
        ],
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, summary, "Resumo");
      const details = XLSX.utils.json_to_sheet(
        records.map(exportableTermCase),
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, details, "Termos");
      const fileSlug = {
        billed: "total_faturado",
        cancelled: "cancelados",
        exempt: "isentos",
        noStatus: "sem_status",
        waiting: "aguardando_comparecimento",
        total: "todos_os_termos",
      }[bucket];
      XLSX.writeFile(
        workbook,
        `termos_${fileSlug}_${new Date().toISOString().slice(0, 10)}.xlsx`,
        { compression: true, cellDates: true },
      );
    } catch {
      setMessage(`Não foi possível gerar o Excel de ${labels[bucket]}.`);
    } finally {
      setExportingExcel(false);
    }
  }

  // Baixar a lista por trás do número de Backlog e de Clientes sem cadastro.
  // Os dois cards dizem quantas implantações finalizadas ficaram sem
  // faturamento, mas quem vai atrás delas precisa das matrículas — e, mais
  // ainda, do motivo pelo qual cada uma não conciliou. Sem o motivo a
  // planilha é uma lista de matrículas sem pista do que conferir.
  async function exportImplantationStatusExcel(
    status: "Backlog" | "Clientes sem cadastro",
  ) {
    activateRegion(region);
    const XLSX = window.XLSX;
    if (!XLSX) {
      setMessage(
        "O gerador de Excel ainda está carregando. Aguarde alguns segundos e tente novamente.",
      );
      return;
    }
    const criteria = {
      Backlog:
        "Implantações finalizadas, com nome de cliente válido, fora da categoria Social e sem faturamento localizado (as com serviço adicional entram aqui em Serviços e em Clientes sem cadastro na VCG)",
      "Clientes sem cadastro":
        "Implantações finalizadas e sem faturamento localizado, cujo nome de cliente não é válido (na VCG, as com serviço adicional entram aqui)",
    }[status];
    // A lista é a MESMA que o card conta (`implantationSituationKey`): a implantação com
    // serviço adicional é Backlog em Serviços e Cliente sem cadastro na VCG, então tem de estar
    // no arquivo do card dela. Pedido do usuário, 09/10/2026: o card dizia 3 no Backlog de
    // Serviços e o arquivo trazia 2 (faltava a com serviço adicional, a 109900070).
    const situation = status === "Backlog" ? "backlog" : "withoutRegistration";
    const records = model.exportData.realizedBillingRecords
      .filter((record) => implantationSituationKey(record) === situation)
      .sort(
        (a, b) =>
          activityCity(a.row).localeCompare(activityCity(b.row)) ||
          a.connection.localeCompare(b.connection),
      );
    if (!records.length) {
      setMessage(`Nenhuma implantação em ${status} com os filtros atuais.`);
      return;
    }
    // A conciliação já responde "por que esta matrícula não consta como
    // faturada", e cobre todo registro que não é Faturada — inclusive estes
    // dois status. A chave é frente + matrícula, a mesma do cruzamento.
    const reconciliationByRecord = new Map(
      model.exportData.billingReconciliation.map((item) => [
        `${item.front}|${item.connection}`,
        item,
      ]),
    );
    setExportingExcel(true);
    setMessage(null);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    try {
      const workbook = XLSX.utils.book_new();
      const summary = XLSX.utils.json_to_sheet(
        [
          { Indicador: "Data da exportação", Valor: new Date() },
          { Indicador: "Grupo", Valor: status },
          { Indicador: "Quantidade", Valor: records.length },
          {
            Indicador: "Mês",
            Valor: month === "all" ? "Todos os meses" : monthLabel(month),
          },
          {
            Indicador: "Cidade",
            Valor: city === "all" ? `Todas as ${INTERIOR_CITY_LABELS.length} cidades` : city,
          },
          {
            Indicador: "Frente",
            Valor: front === "all" ? "Todas as frentes" : front,
          },
          {
            Indicador: "Dia",
            Valor: day === "all" ? "Todos os dias" : dateLabel(parseDate(day)),
          },
          { Indicador: "Critério", Valor: criteria },
        ],
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, summary, "Resumo");
      const details = XLSX.utils.json_to_sheet(
        records.map((record) => {
          const reconciliation = reconciliationByRecord.get(
            `${record.front}|${record.connection}`,
          );
          return {
            Matrícula: record.connection,
            Situação: record.status,
            "Data da implantação": activityDate(record.row),
            Cidade: activityCity(record.row),
            Frente: record.front,
            Equipe: activityTeam(record.row),
            Cliente: record.customerName,
            "Origem do nome": record.customerNameSource,
            "Nome válido": record.hasValidCustomerName ? "Sim" : "Não",
            Categoria: record.category,
            Social: record.social ? "Sim" : "Não",
            ...implantationBridgeColumns(
              record,
              model.exportData.implantationBridgeByConnection.get(
                record.connection,
              ),
            ),
            "Motivo da não conciliação": reconciliation?.reason ?? "",
            "Matrícula no Faturamento": reconciliation?.match ?? "",
            "Linhas encontradas": reconciliation?.billingRows ?? 0,
            "Cód. Protocolo Origem": text(
              record.row,
              "Cód. Protocolo Origem",
              "Codigo Protocolo Origem",
            ),
          };
        }),
        { cellDates: true, dateNF: "dd/mm/yyyy" },
      );
      XLSX.utils.book_append_sheet(workbook, details, "Implantacoes");
      const fileSlug =
        status === "Backlog" ? "backlog" : "clientes_sem_cadastro";
      XLSX.writeFile(
        workbook,
        `implantacoes_${fileSlug}_${new Date().toISOString().slice(0, 10)}.xlsx`,
        { compression: true, cellDates: true },
      );
    } catch {
      setMessage(`Não foi possível gerar o Excel de ${status}.`);
    } finally {
      setExportingExcel(false);
    }
  }

  function exportAudit() {
    const records = [
      ["Arquivo", "Tipo identificado", "Linhas", "Status", "Observação"],
      ...store.files.map((file) => [
        file.name,
        file.kind,
        file.rows,
        file.status,
        file.note,
      ]),
    ];
    const csv = records
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";"),
      )
      .join("\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `auditoria_painel_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main
      className={`min-h-screen w-full overflow-x-clip ${theme.page} text-[#1F2D3D]`}
    >
      {recalculating ? (
        // O aviso grande enquanto as contas do filtro novo rodam (veja useDeferredValue, acima). Fica sobre a tela, que
        // segue mostrando os números do filtro anterior por baixo, e some sozinho quando os novos ficam prontos.
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-white/70 backdrop-blur-[2px]"
          role="status"
          aria-live="polite"
          data-recalculating
          data-no-print
        >
          <div className="flex flex-col items-center gap-4 rounded-3xl border border-slate-200 bg-white px-10 py-8 text-center shadow-2xl">
            <RefreshCw className="size-12 animate-spin text-[#102840]" />
            <p className="text-3xl font-extrabold tracking-tight text-[#102840] sm:text-4xl">
              Carregando dados
            </p>
            <p className="text-sm text-slate-500">
              {filters.month === "all"
                ? "Atualizando os números de todos os meses"
                : `Atualizando os números de ${monthLabel(filters.month)}`}
            </p>
          </div>
        </div>
      ) : null}
      <header
        className={`border-b border-white/10 ${theme.header} text-white`}
        data-region-header={region}
      >
        <div className="mx-auto flex max-w-[1500px] flex-col gap-4 px-3 py-4 sm:px-5 sm:py-5 lg:px-8 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <div
              className={`flex size-10 shrink-0 items-center justify-center rounded-xl border ${theme.iconBox} sm:size-12 sm:rounded-2xl`}
            >
              <Gauge className={`size-6 ${theme.icon}`} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="inline-flex rounded-full border border-white/15 bg-white/10 p-0.5"
                  role="group"
                  aria-label="Região do painel"
                  data-region-switch
                  data-no-print
                >
                  {REGION_IDS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={item === region}
                      disabled={item !== region && (loading || exportingPdf || exportingExcel)}
                      title={
                        item !== region && (loading || exportingPdf || exportingExcel)
                          ? "Aguarde terminar a atualização para trocar de região"
                          : undefined
                      }
                      onClick={() => {
                        if (item !== region) onRegionChange(item);
                      }}
                      className={`rounded-full px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] transition disabled:cursor-not-allowed disabled:opacity-50 ${
                        item === region ? theme.switchOn : theme.switchOff
                      }`}
                      data-region={item}
                      aria-label={REGION_LABELS[item]}
                    >
                      {REGION_BUTTON_LABELS[item]}
                    </button>
                  ))}
                </div>
                <Badge className="border-white/15 bg-white/10 text-[10px] text-white hover:bg-white/10">
                  Painel Executivo
                </Badge>
              </div>
              <h1 className="mt-1 break-words text-[clamp(1.125rem,2.3vw,1.5rem)] leading-tight font-bold tracking-tight">
                {region === "leste"
                  ? `${regionLabel} · Venda, Implantação e Termos`
                  : "Venda, Implantação, Termos e VCG"}
              </h1>
              {store.newestFile ? (
                <p
                  id="dadosAtualizados"
                  className="mt-1 text-xs font-semibold text-white/85 tabular-nums"
                  title={`Arquivo mais recente carregado: ${store.newestFile.nome}`}
                >
                  {PastaDoPainel.textoData(store.newestFile.quando)}
                </p>
              ) : null}
              <p className="mt-1 break-words text-xs leading-relaxed text-white/60">
                Visão integrada para decisão operacional · dados processados no
                navegador
              </p>
            </div>
          </div>
          <div className="grid w-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:flex xl:w-auto xl:flex-wrap xl:items-center">
            <div className="mr-2 min-w-0 text-xs text-white/60">
              {store.loadedAt ? (
                <p data-last-update>
                  Atualizado em {dateTimeLabel(store.loadedAt)}
                </p>
              ) : null}
              {/* Uma linha só com a data e a hora (pedido do usuário, 04/12/2026: "a informação de atualização está
                  duplicada lá em cima"): a linha da última atualização compartilhada saiu da tela. O aviso dos colegas
                  continua sendo conferido e recarrega o painel sozinho. */}
              <p className="max-w-[280px] truncate text-[11px] text-white/45">
                {cacheStatus}
              </p>
              {autoSyncActive ? (
                <p
                  className="max-w-[280px] truncate text-[11px] text-white/75"
                  data-auto-sync
                >
                  Atualização automática ligada
                </p>
              ) : null}
              {offline ? (
                <p
                  className="max-w-[280px] truncate text-[11px] font-semibold text-amber-300"
                  data-offline
                >
                  Sem internet · usando a cópia guardada do painel
                </p>
              ) : null}
            </div>
            <Button
              className="w-full whitespace-nowrap bg-white font-semibold text-[#102840] hover:bg-[#E7F0F6] xl:w-auto"
              onClick={() => updateDashboard()}
              disabled={loading}
              data-no-print
              data-pasta-atualizar
            >
              {loading ? (
                <RefreshCw className="animate-spin" />
              ) : (
                <RefreshCw />
              )}
              {loading
                ? hasData
                  ? "Verificando atualização..."
                  : "Abrindo dados salvos..."
                : "Atualizar dashboard"}
            </Button>
            {loading ? (
              <Button variant="outline" className="w-full whitespace-nowrap border-red-300 bg-red-950/40 text-white hover:bg-red-800 xl:w-auto" onClick={interruptUpdate} data-no-print>
                Interromper atualização
              </Button>
            ) : null}
            {hasData ? (
              <>
                <Button
                  variant="outline"
                  className="w-full whitespace-nowrap border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white xl:w-auto"
                  onClick={() => void exportPdf()}
                  disabled={loading || exportingPdf}
                  data-no-print
                >
                  {exportingPdf ? (
                    <RefreshCw className="animate-spin" />
                  ) : (
                    <FileText />
                  )}
                  {exportingPdf ? "Preparando PDF..." : "Baixar PDF"}
                </Button>
                <Button
                  variant="outline"
                  className="w-full whitespace-nowrap border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white xl:w-auto"
                  onClick={() => void exportExcel()}
                  disabled={loading || exportingExcel}
                  data-no-print
                >
                  {exportingExcel ? (
                    <RefreshCw className="animate-spin" />
                  ) : (
                    <FileSpreadsheet />
                  )}
                  {exportingExcel ? "Gerando Excel..." : "Exportar Excel"}
                </Button>
                <Button
                  variant="outline"
                  className="w-full whitespace-nowrap border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white xl:w-auto"
                  onClick={() => void copyExecutiveSummary()}
                  disabled={loading}
                  data-no-print
                >
                  <Copy />
                  Copiar Resumo
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full whitespace-nowrap text-white/60 hover:bg-white/10 hover:text-white xl:w-auto"
                  onClick={() => setActiveTab("auditoria")}
                  data-no-print
                >
                  <SearchCheck />
                  Auditoria
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </header>
      {folderNotice ? (
        <div className="mx-auto max-w-[1500px] px-3 pt-4 sm:px-5 lg:px-8" data-no-print data-folder-notice={folderNotice.kind}>
          <Alert className={folderNotice.kind === "error" || folderNotice.kind === "browser" ? "border-amber-200 bg-amber-50 text-amber-950" : "border-[#DBE4EC] bg-white text-[#1F2D3D]"}>
            <FolderOpen />
            <AlertDescription className="flex flex-col gap-3 text-current sm:flex-row sm:items-center sm:justify-between">
              <span>
                {folderNotice.kind === "click"
                  ? "A pasta já está conectada na Central de links. O navegador pede um clique para liberar a leitura: escolha “Permitir em todas as visitas” e ela abre sozinha nas próximas vezes."
                  : folderNotice.text}
              </span>
              {folderNotice.kind === "click" ? (
                <Button
                  size="sm"
                  className="shrink-0 bg-[#102840] hover:bg-[#0B1E30]"
                  onClick={() => void updateDashboard()}
                  disabled={loading}
                  data-pasta-carregar
                >
                  {`▶ Carregar a pasta “${folderNotice.name}”`}
                </Button>
              ) : folderNotice.kind === "none" || folderNotice.kind === "error" ? (
                <a className="shrink-0 font-semibold text-[#176B9C] underline" href={PastaDoPainel.CENTRAL}>
                  Abrir a Central de links
                </a>
              ) : null}
            </AlertDescription>
          </Alert>
        </div>
      ) : null}
      {pendingSharedUpdate ? (
        <div className="mx-auto max-w-[1500px] px-3 pt-4 sm:px-5 lg:px-8" data-no-print>
          <Alert className="border-cyan-200 bg-cyan-50 text-cyan-950">
            <RefreshCw />
            <AlertTitle>Nova atualização disponível</AlertTitle>
            <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>
                Existem dados mais recentes, atualizados em{" "}
                <strong>
                  {new Date(pendingSharedUpdate.updatedAt).toLocaleString("pt-BR")}
                </strong>
                . Clique em Atualizar dashboard para carregar a nova versão (o
                navegador precisa da sua autorização para ler a pasta; depois
                disso a atualização passa a ser automática).
              </span>
              <Button
                size="sm"
                className="shrink-0 bg-[#102840] hover:bg-[#0B1E30]"
                onClick={() => void updateDashboard(false)}
                data-pasta-atualizar
                disabled={loading}
              >
                <RefreshCw className={loading ? "animate-spin" : ""} />
                Atualizar dashboard
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      ) : null}
      <section
        className="relative z-30 border-b border-slate-200 bg-white/95 backdrop-blur sm:sticky sm:top-0"
        data-no-print
      >
        <div className="mx-auto flex max-w-[1500px] flex-col gap-3 px-3 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Filter className="size-4 text-[#2F75B5]" /> Filtros executivos
          </div>
          <div
            key={`executive-filters-${filterResetVersion}`}
            className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:w-auto lg:flex-wrap lg:items-center"
          >
            <Select
              value={filters.month}
              onValueChange={(value) => {
                filtersTouchedRef.current = true;
                setMonth(value);
                setVcgDay("all");
              }}
              disabled={!model.monthOptions.length}
            >
              <SelectTrigger className="w-full bg-white lg:w-[140px]">
                <CalendarDays />
                <SelectValue placeholder="Escolha o mês" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os meses</SelectItem>
                {model.monthOptions.map((key) => (
                  <SelectItem key={key} value={key}>
                    {monthLabel(key)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={filters.city}
              onValueChange={(value) => {
                filtersTouchedRef.current = true;
                setCity(value);
              }}
            >
              <SelectTrigger className="w-full bg-white lg:w-[190px]">
                <MapPin />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  Todas as {INTERIOR_CITY_LABELS.length} cidades
                </SelectItem>
                {model.cityOptions.map((name) => (
                  <SelectItem key={name} value={name}>
                    {/* Cidade sem zona própria (Paquetá, distrito da zona 1 do Rio) mostra só o nome. */}
                    {interiorCityZone(name) ? `${name} · Zona ${interiorCityZone(name)}` : name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={filters.front}
              onValueChange={(value) => {
                filtersTouchedRef.current = true;
                setFront(value);
              }}
            >
              <SelectTrigger className="w-full bg-white lg:w-[190px]">
                <Building2 />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as frentes</SelectItem>
                {model.frontOptions.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={filters.day}
              onValueChange={(value) => {
                filtersTouchedRef.current = true;
                setDay(value);
              }}
              disabled={!model.dayOptions.length}
            >
              <SelectTrigger className="w-full bg-white lg:w-[170px]">
                <CalendarClock />
                <SelectValue placeholder="Escolha o dia" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os dias</SelectItem>
                {model.dayOptions.map((key) => (
                  <SelectItem key={key} value={key}>
                    {dateLabel(parseDate(key))}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {activeFilters ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full sm:w-auto"
                onClick={clearFilters}
              >
                Limpar {activeFilters} filtro{activeFilters > 1 ? "s" : ""}
              </Button>
            ) : null}
          </div>
        </div>
      </section>
      <div className="mx-auto w-full max-w-[1500px] px-3 py-4 sm:px-5 sm:py-6 lg:px-8">
        {!hasData ? (
          <Card className="overflow-hidden border-0 bg-gradient-to-br from-white to-[#E7F0F6] py-0 shadow-sm">
            <CardContent className="grid gap-8 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-[1.1fr_.9fr] lg:px-10">
              <div className="flex flex-col justify-center">
                <Badge className="mb-4 w-fit bg-[#102840] text-white hover:bg-[#102840]">
                  PRONTO PARA ATUALIZAR
                </Badge>
                <h2 className="max-w-2xl text-2xl font-bold tracking-tight text-[#102840] sm:text-3xl">
                  Um painel único para decidir o que precisa de ação agora.
                </h2>
                <p className="mt-4 max-w-xl text-sm leading-6 text-slate-600">
                  A pasta é conectada uma vez, na <strong>Central de links</strong>. Este painel acha nela a pasta{" "}
                  <strong>Dashboard Executivo Interior</strong> (ou <strong>Painel Executivo Interior</strong>) e lê só ela.{" "}
                  {region === "leste" ? (
                    <>
                      {" "}Os arquivos da Interior Leste ficam numa pasta chamada{" "}
                      <strong>Leste</strong>, dentro dela.
                    </>
                  ) : null}
                  O painel guarda uma cópia local dos últimos dados e, nas
                  próximas atualizações, processa somente arquivos novos ou
                  alterados.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Button
                    size="lg"
                    className="bg-[#102840] hover:bg-[#0B1E30]"
                    onClick={() => updateDashboard()}
                    data-pasta-atualizar
                  >
                    <UploadCloud />
                    Atualizar dashboard
                  </Button>
                  <span className="flex items-center gap-2 text-xs text-slate-500">
                    <SearchCheck className="size-4 text-emerald-600" />
                    Nenhum arquivo é enviado para a internet
                  </span>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  [
                    TrendingUp,
                    "Venda & Implantação",
                    "Realizado, cidade e faturamento",
                  ],
                  [
                    ClipboardCheck,
                    "Termos",
                    "Produção, situação e prazo por O.S.",
                  ],
                  [
                    Users,
                    "Produtividade VCG",
                    "O.S. percorridas, resultados e faturáveis",
                  ],
                  [
                    AlertTriangle,
                    "Ações prioritárias",
                    "SLA, vencidos e não faturados",
                  ],
                ].map(([Icon, title, desc]) => {
                  const I = Icon as typeof Activity;
                  return (
                    <div
                      key={String(title)}
                      className="rounded-2xl border border-slate-200 bg-white p-5"
                    >
                      <I className="size-5 text-[#176B9C]" />
                      <p className="mt-4 text-sm font-bold text-[#102840]">
                        {String(title)}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-slate-500">
                        {String(desc)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        ) : null}
        {message ? (
          <Alert className="mb-5 border-amber-200 bg-amber-50">
            <AlertTriangle className="text-amber-700" />
            <AlertTitle>Atenção na atualização</AlertTitle>
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        ) : null}
        {hasData ? (
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="gap-5"
          >
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-3">
              <TabsList
                aria-label="Seções do dashboard"
                className={
                  region === "leste"
                    ? "dashboard-navigation grid h-auto w-full grid-cols-2 gap-2 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 p-2 shadow-[0_10px_30px_-20px_rgba(16,40,64,0.55)] backdrop-blur-sm group-data-[orientation=horizontal]/tabs:h-auto sm:grid-cols-3 lg:grid-cols-5"
                    : "dashboard-navigation grid h-auto w-full grid-cols-2 gap-2 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 p-2 shadow-[0_10px_30px_-20px_rgba(16,40,64,0.55)] backdrop-blur-sm group-data-[orientation=horizontal]/tabs:h-auto sm:grid-cols-3 lg:grid-cols-5"
                }
              >
                <TabsTrigger
                  value="resumo"
                  className={DASHBOARD_TAB_CLASS}
                >
                  <Gauge />
                  Resumo executivo
                </TabsTrigger>
                <TabsTrigger
                  value="vendas"
                  className={DASHBOARD_TAB_CLASS}
                >
                  <TrendingUp />
                  {showSales ? "Vendas e Implantação" : "Implantação"}
                </TabsTrigger>
                <TabsTrigger
                  value="termos"
                  className={DASHBOARD_TAB_CLASS}
                >
                  <ClipboardCheck />
                  Termos
                </TabsTrigger>
                {region === "leste" ? (
                <TabsTrigger
                  value="cadastro-leste"
                  className={DASHBOARD_TAB_CLASS}
                >
                  <Users />
                  Cadastro Comercial e VCG
                </TabsTrigger>
                ) : null}
                {region !== "leste" ? (
                <TabsTrigger
                  value="vcg"
                  className={DASHBOARD_TAB_CLASS}
                >
                  <Users />
                  Cadastro - VCG
                </TabsTrigger>
                ) : null}
                <TabsTrigger
                  value="insights"
                  className={DASHBOARD_TAB_CLASS}
                >
                  <Lightbulb />
                  Insights
                </TabsTrigger>
              </TabsList>
              <span
                className="inline-flex w-fit shrink-0 items-center gap-1.5 self-start rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold whitespace-nowrap text-amber-800 lg:self-auto"
                data-no-print
                title="Dias úteis após hoje + 1 · considera segunda a sexta"
              >
                <CalendarDays className="size-3.5" />
                {brNumber(daysRemaining)} dias úteis restantes
              </span>
            </div>
            <TabsContent
              value="resumo"
              className="space-y-5"
              data-print-section
              data-print-first
              data-print-title="1. Resumo Executivo"
            >
              <div className="grid gap-3">
                {/* Os dois cards de faturamento ficam numa faixa própria
                    embaixo: os três indicadores de produção dividem a
                    largura toda em cima, e os dois valores em reais dividem
                    a de baixo. */}
                <div className="dashboard-kpi-grid grid gap-3" data-cards={showSales ? "3" : "2"}>
                  {showSales ? (
                    <KpiCard
                      label="Total de vendas"
                      value={brNumber(model.salesTotal)}
                      icon={TrendingUp}
                    />
                  ) : null}
                  <KpiCard
                    label="Implantações"
                    value={brNumber(model.implantationTotal)}
                    icon={Building2}
                    tone="green"
                  />
                  <KpiCard
                    label="Termos aplicados"
                    value={brNumber(model.termsProduced)}
                    icon={ClipboardCheck}
                  />
                </div>
                <div className="dashboard-kpi-grid grid gap-3" data-cards="2">
                  <KpiCard
                    label="Implantações Faturadas no Mês"
                    value={brCurrency(model.billedValue)}
                    note={`${brNumber(model.billed)} lançamentos · ${model.billedValueSource}`}
                    icon={CircleDollarSign}
                    tone="green"
                  />
                  <KpiCard
                    label={
                      month === "all"
                        ? "Total faturado de termos"
                        : "Termos faturados no mês"
                    }
                    value={brCurrency(model.termDashboardNegotiatedValue)}
                    note={`${brNumber(model.termDashboardBilledInPeriod)} cobranças de termo no período`}
                    icon={FileCheck2}
                    tone="green"
                  />
                </div>
              </div>
              <div className="grid gap-5">
                <Panel
                  title={`Metas e realizado por frente · ${
                    model.goalReferenceMonth
                      ? monthLabel(model.goalReferenceMonth)
                      : "período atual"
                  }`}
                  subtitle="A tabela mostra a meta, o realizado e o que falta de cada frente e o total; o gráfico e a evolução mês a mês vêm logo abaixo."
                >
                  {!model.goalsLoaded ? (
                    <Alert className="mb-4 border-amber-200 bg-amber-50/70">
                      <Target />
                      <AlertTitle>Metas.xlsx ainda não foi localizado</AlertTitle>
                      <AlertDescription>
                        Mantenha o arquivo Metas.xlsx dentro da pasta Metas e clique em Atualizar dashboard.
                      </AlertDescription>
                    </Alert>
                  ) : null}
                  {shownGoalCards.length ? (
                    <div
                      className="mb-5 overflow-x-auto rounded-2xl border border-slate-200 bg-white"
                      data-goal-table
                    >
                      <table className="w-full min-w-[620px] text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-[11px] uppercase tracking-[0.05em] text-slate-500">
                            <th className="px-4 py-2.5 font-bold">Frente</th>
                            <th className="px-3 py-2.5 text-right font-bold">Realizado</th>
                            <th className="px-3 py-2.5 text-right font-bold">Meta</th>
                            <th className="px-3 py-2.5 text-right font-bold">A realizar</th>
                            <th className="w-[28%] px-4 py-2.5 font-bold">% da meta</th>
                          </tr>
                        </thead>
                        <tbody>
                          {goalTableRows(
                            shownGoalCards,
                            shownGoalTotals,
                            front === "all",
                          ).map((card, index, cards) => {
                            const isTotal = card.isTotal;
                            const newGroup =
                              index === 0 || cards[index - 1].indicator !== card.indicator;
                            const group = goalGroupStyle(card.indicator);
                            const reached = card.goal !== null && card.actual >= card.goal;
                            const pct = card.percentage;
                            return (
                              <Fragment key={`${card.indicator}-${card.front}`}>
                                {newGroup ? (
                                  <tr
                                    data-goal-group={card.indicator}
                                    className={`${index > 0 ? "border-t-8 border-t-white" : ""} ${group.band}`}
                                  >
                                    <th
                                      colSpan={5}
                                      className="px-4 py-1.5 text-left text-[11px] font-bold uppercase tracking-[0.08em]"
                                    >
                                      {group.title}
                                    </th>
                                  </tr>
                                ) : null}
                                <tr
                                  data-goal-row={card.indicator}
                                  data-total-row={isTotal ? "" : undefined}
                                  className={`border-b border-slate-100 border-l-4 last:border-b-0 ${group.accent} ${
                                    isTotal ? "bg-slate-50/70 font-bold" : ""
                                  }`}
                                >
                                  <td className="px-4 py-2 text-[#102840]">{goalRowLabel(card.label)}</td>
                                  <td className="px-3 py-2 text-right tabular-nums">{brNumber(card.actual)}</td>
                                  <td className="px-3 py-2 text-right tabular-nums">
                                    {card.goal === null ? "Sem meta" : brNumber(card.goal)}
                                  </td>
                                  <td className="px-3 py-2 text-right tabular-nums">
                                    {card.goal === null
                                      ? "—"
                                      : reached
                                        ? "Meta atingida"
                                        : brNumber(card.goal - card.actual)}
                                  </td>
                                  <td className="px-4 py-2">
                                    {pct === null ? (
                                      <span className="text-slate-400">—</span>
                                    ) : (
                                      <div className="flex items-center gap-2">
                                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                                          <div
                                            className={`h-full rounded-full ${pct >= 1 ? "bg-emerald-600" : "bg-teal-600"}`}
                                            style={{ width: `${Math.min(pct * 100, 100)}%` }}
                                          />
                                        </div>
                                        <span className="w-14 text-right text-xs tabular-nums text-slate-600">
                                          {brGoalPercent(pct)}
                                        </span>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              </Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                  {model.salesImplantationTrend.length ? (
                    <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-[#102840]">
                              Vendas × Implantações
                            </p>
                            <Badge className="shrink-0 bg-indigo-100 text-indigo-700 hover:bg-indigo-100">
                              Totais
                            </Badge>
                          </div>
                          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">
                            Meta e realizado <strong className="text-slate-600">totais</strong> das
                            duas frentes (soma de todas as subfrentes) no mesmo
                            gráfico, mês a mês. Cada frente usa sua própria escala
                            (eixo azul para Vendas, eixo verde para Implantações)
                            para que o tamanho das barras reflita o desempenho
                            contra a própria meta — compare a altura das barras
                            de Meta e Realizado de cada cor, não as duas cores
                            entre si.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                          <span
                            className="rounded-full bg-sky-50 px-2 py-1 ring-1 ring-sky-200"
                            style={{ color: COLORS.blue2 }}
                          >
                            ● eixo esquerdo: Vendas
                          </span>
                          <span
                            className="rounded-full bg-emerald-50 px-2 py-1 ring-1 ring-emerald-200"
                            style={{ color: COLORS.green }}
                          >
                            ● eixo direito: Implantações
                          </span>
                        </div>
                      </div>
                      <div className="mt-4 h-[300px] min-w-0 sm:h-[340px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart
                            data={model.salesImplantationTrend}
                            margin={{ top: 24, right: 16, left: -4, bottom: 0 }}
                            barGap={4}
                          >
                            <CartesianGrid
                              strokeDasharray="3 3"
                              vertical={false}
                              stroke="#dbe5ef"
                            />
                            <XAxis
                              dataKey="month"
                              tickFormatter={trendMonthLabel}
                              interval={0}
                              minTickGap={4}
                              tick={{ fontSize: 11, fill: "#475569" }}
                              tickMargin={8}
                            />
                            <YAxis
                              yAxisId="sales"
                              allowDecimals={false}
                              width={44}
                              tick={{ fontSize: 10, fill: COLORS.blue2 }}
                              axisLine={{ stroke: COLORS.blue2 }}
                              tickLine={{ stroke: COLORS.blue2 }}
                            />
                            <YAxis
                              yAxisId="implantacao"
                              orientation="right"
                              allowDecimals={false}
                              width={44}
                              tick={{ fontSize: 10, fill: COLORS.green }}
                              axisLine={{ stroke: COLORS.green }}
                              tickLine={{ stroke: COLORS.green }}
                            />
                            {model.salesImplantationTrend.some((item) => item.month === currentMonthKey()) ? (
                              <ReferenceLine
                                yAxisId="sales"
                                x={currentMonthKey()}
                                stroke="#94a3b8"
                                strokeDasharray="3 3"
                              />
                            ) : null}
                            <Tooltip content={<ChartTip />} />
                            <Legend
                              verticalAlign="top"
                              align="right"
                              wrapperStyle={{ fontSize: 11, paddingBottom: 8 }}
                            />
                            <Bar
                              yAxisId="sales"
                              isAnimationActive={false}
                              dataKey="salesActual"
                              name="Vendas · Realizado"
                              fill={COLORS.blue2}
                              radius={[5, 5, 0, 0]}
                              maxBarSize={26}
                            >
                              <LabelList
                                dataKey="salesActual"
                                position="top"
                                className="text-[9px] font-semibold"
                                style={{ fill: COLORS.blue2 }}
                              />
                            </Bar>
                            <Bar
                              yAxisId="implantacao"
                              isAnimationActive={false}
                              dataKey="implantationActual"
                              name="Implantações · Realizado"
                              fill={COLORS.green}
                              radius={[5, 5, 0, 0]}
                              maxBarSize={26}
                            >
                              <LabelList
                                dataKey="implantationActual"
                                position="top"
                                className="text-[9px] font-semibold"
                                style={{ fill: COLORS.green }}
                              />
                            </Bar>
                            <Line
                              yAxisId="sales"
                              isAnimationActive={false}
                              type="linear"
                              dataKey="salesGoal"
                              name="Vendas · Meta"
                              stroke="#F2B134"
                              strokeWidth={2}
                              strokeDasharray="6 3"
                              dot={{ r: 3 }}
                              connectNulls
                            />
                            <Line
                              yAxisId="implantacao"
                              isAnimationActive={false}
                              type="linear"
                              dataKey="implantationGoal"
                              name="Implantações · Meta"
                              stroke="#8E44AD"
                              strokeWidth={2}
                              strokeDasharray="2 2"
                              dot={{ r: 3, fill: "#8E44AD" }}
                              connectNulls
                            />
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  ) : null}
                  {shownGoalCards.length ? (
                    <details className="group rounded-2xl border border-slate-200 bg-white" data-goal-evolution>
                      <summary className="cursor-pointer select-none px-4 py-3 text-sm font-bold text-[#102840]">
                        Evolução mês a mês por frente
                        <span className="ml-2 text-xs font-normal text-slate-500">
                          {shownGoalCards.length} gráficos · clique para abrir
                        </span>
                      </summary>
                    <div className="grid gap-4 p-4 xl:grid-cols-2">
                      {shownGoalCards.map(
                        ({
                          label,
                          indicator,
                          front: goalFrontName,
                          actual,
                          goal,
                          percentage,
                          values,
                        }) => (
                          <Card
                            key={`${indicator}-${goalFrontName}`}
                            className="min-w-0 gap-0 overflow-hidden border-slate-200 py-0 shadow-sm xl:col-span-2"
                          >
                            <CardHeader className="border-b border-slate-100 bg-slate-50/70 px-4 py-3 sm:px-5">
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-2">
                                  <CardTitle className="text-sm font-bold text-[#102840]">
                                    {label}
                                  </CardTitle>
                                  <Badge
                                    className={
                                      goalFrontName === "Total"
                                        ? "shrink-0 bg-indigo-100 text-indigo-700 hover:bg-indigo-100"
                                        : "shrink-0 bg-slate-100 text-slate-600 hover:bg-slate-100"
                                    }
                                  >
                                    {goalFrontName === "Total"
                                      ? "Meta total"
                                      : "Meta desta frente"}
                                  </Badge>
                                </div>
                                <Badge
                                  variant="outline"
                                  className="shrink-0 border-sky-200 bg-sky-50 text-[#102840]"
                                >
                                  {model.goalReferenceMonth
                                    ? monthLabel(model.goalReferenceMonth)
                                    : "—"}
                                </Badge>
                              </div>
                            </CardHeader>
                            <CardContent className="px-4 py-4 sm:px-5">
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                                  <p className="text-xs font-semibold text-amber-800">
                                    Meta
                                  </p>
                                  <strong className="mt-1 block text-xl text-amber-950 tabular-nums">
                                    {goal === null ? "—" : brNumber(goal)}
                                  </strong>
                                </div>
                                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3">
                                  <p className="text-xs font-semibold text-sky-800">
                                    Realizado
                                  </p>
                                  <strong className="mt-1 block text-xl text-[#102840] tabular-nums">
                                    {brNumber(actual)}
                                  </strong>
                                </div>
                                <div
                                  className={`rounded-xl border p-3 ${
                                    percentage === null
                                      ? "border-slate-200 bg-slate-50"
                                      : percentage >= 1
                                        ? "border-emerald-200 bg-emerald-50/80"
                                        : "border-teal-200 bg-teal-50/80"
                                  }`}
                                >
                                  <p className="text-xs font-semibold text-slate-600">
                                    Atingimento da meta
                                  </p>
                                  <strong
                                    className={`mt-1 block text-xl tabular-nums ${
                                      percentage === null
                                        ? "text-slate-500"
                                        : percentage >= 1
                                          ? "text-emerald-800"
                                          : "text-teal-800"
                                    }`}
                                  >
                                    {percentage === null
                                      ? "—"
                                      : brGoalPercent(percentage)}
                                  </strong>
                                </div>
                              </div>
                              <Progress
                                value={
                                  percentage === null
                                    ? 0
                                    : Math.min(percentage * 100, 100)
                                }
                                className={`mt-3 h-2 ${
                                  percentage !== null && percentage >= 1
                                    ? "[&_[data-slot=progress-indicator]]:bg-emerald-600"
                                    : "[&_[data-slot=progress-indicator]]:bg-teal-600"
                                }`}
                              />
                              <p className="mt-2 text-xs text-slate-500">
                                {goal === null
                                  ? "Meta não localizada no Metas.xlsx para esta frente e mês."
                                  : actual >= goal
                                    ? `Meta superada em ${brNumber(actual - goal)}.`
                                    : `A realizar: ${brNumber(goal - actual)} para atingir a meta.`}
                              </p>
                              {(indicator === "venda" || indicator === "implantacao") &&
                              goalFrontName === "Total" ? (
                                <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs text-slate-500">
                                  A evolução mês a mês desta frente está no
                                  gráfico único <strong className="text-slate-600">Vendas × Implantações</strong>,
                                  logo acima desta lista.
                                </p>
                              ) : (
                                (() => {
                                  const accent = goalCardAccent(indicator);
                                  const gradientId = `goalGrad-${indicator}-${goalFrontName}`;
                                  return (
                                    <div className="mt-4 h-[320px] min-w-0 sm:h-[380px]">
                                      <ResponsiveContainer width="100%" height="100%">
                                        <ComposedChart
                                          data={values}
                                          margin={{ top: 24, right: 16, left: -4, bottom: 0 }}
                                        >
                                          <defs>
                                            <linearGradient
                                              id={gradientId}
                                              x1="0"
                                              y1="0"
                                              x2="0"
                                              y2="1"
                                            >
                                              <stop
                                                offset="5%"
                                                stopColor={accent}
                                                stopOpacity={0.35}
                                              />
                                              <stop
                                                offset="95%"
                                                stopColor={accent}
                                                stopOpacity={0.03}
                                              />
                                            </linearGradient>
                                          </defs>
                                          <CartesianGrid
                                            strokeDasharray="3 3"
                                            vertical={false}
                                            stroke="#dbe5ef"
                                          />
                                          <XAxis
                                            dataKey="month"
                                            tickFormatter={trendMonthLabel}
                                            interval={0}
                                            minTickGap={4}
                                            tick={{ fontSize: 11, fill: "#475569" }}
                                            tickMargin={8}
                                          />
                                          {values.some((item) => item.month === currentMonthKey()) ? (
                                            <ReferenceLine
                                              x={currentMonthKey()}
                                              stroke="#94a3b8"
                                              strokeDasharray="3 3"
                                            />
                                          ) : null}
                                          <YAxis
                                            allowDecimals={false}
                                            width={46}
                                            tick={{ fontSize: 11, fill: "#64748b" }}
                                          />
                                          <Tooltip content={<ChartTip />} />
                                          <Legend
                                            verticalAlign="top"
                                            align="right"
                                            wrapperStyle={{ fontSize: 11, paddingBottom: 8 }}
                                          />
                                          <Area
                                            isAnimationActive={false}
                                            type="linear"
                                            dataKey="actual"
                                            name="Realizado"
                                            stroke={accent}
                                            strokeWidth={2.5}
                                            fill={`url(#${gradientId})`}
                                            dot={{ r: 3, fill: accent, strokeWidth: 0 }}
                                            activeDot={{ r: 5 }}
                                          >
                                            <LabelList
                                              dataKey="actual"
                                              position="top"
                                              className="text-[10px] font-semibold"
                                              style={{ fill: accent }}
                                            />
                                          </Area>
                                          <Line
                                            isAnimationActive={false}
                                            type="linear"
                                            dataKey="goal"
                                            name="Meta"
                                            stroke="#C77D1E"
                                            strokeWidth={2}
                                            strokeDasharray="6 3"
                                            dot={{ r: 3, fill: "#C77D1E" }}
                                            connectNulls
                                          >
                                            <LabelList
                                              dataKey="goal"
                                              position="top"
                                              className="fill-amber-800 text-[10px] font-semibold"
                                            />
                                          </Line>
                                        </ComposedChart>
                                      </ResponsiveContainer>
                                    </div>
                                  );
                                })()
                              )}
                            </CardContent>
                          </Card>
                        ),
                      )}
                    </div>
                    </details>
                  ) : (
                    <p className="py-8 text-center text-sm text-slate-500">
                      Nenhum mês reconhecido nas bases carregadas.
                    </p>
                  )}
                </Panel>
                <Panel
                  title="Situação de faturamento das implantações"
                  subtitle="Somente implantações Finalizadas no período selecionado"
                >
                  <div className="space-y-2">
                    {[
                      {
                        label: "Backlog de faturamento",
                        value: model.realizedBacklog,
                        services: model.realizedBillingServices.backlog,
                        vcg: model.realizedBillingVcg.backlog,
                        action:
                          "Finalizada, cliente válido, não Social e sem faturamento (em Serviços, inclui as com serviço adicional)",
                        color: COLORS.red,
                      },
                      {
                        label: "Clientes sem cadastro",
                        value: model.realizedWithoutRegistration,
                        services:
                          model.realizedBillingServices.withoutRegistration,
                        vcg: model.realizedBillingVcg.withoutRegistration,
                        action: "Regularizar o nome do cliente antes de faturar",
                        color: COLORS.gray,
                      },
                      {
                        label: "Implantações — categoria Social",
                        value: model.realizedSocial,
                        services: model.realizedBillingServices.social,
                        vcg: model.realizedBillingVcg.social,
                        action:
                          "Isentas de cobrança pela categoria (inclui as que já faturaram)",
                        color: COLORS.yellow,
                      },
                    ].map(({ label, value, services, vcg, action, color }) => (
                      <div
                        key={label}
                        className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className="size-2.5 rounded-full"
                            style={{ background: color }}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold break-words">
                              {label}
                            </p>
                            <p className="text-xs text-slate-500">
                              {action}
                            </p>
                            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                              <span className="rounded-full bg-sky-50 px-2 py-1 text-[#102840] ring-1 ring-sky-200">
                                Serviços {brNumber(services)}
                              </span>
                              <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-800 ring-1 ring-emerald-200">
                                VCG {brNumber(vcg)}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center justify-end gap-2 self-end sm:self-auto">
                          <strong className="text-lg">
                            {brNumber(value)}
                          </strong>
                          <ChevronRight className="size-4 text-slate-400" />
                        </div>
                      </div>
                    ))}
                  </div>
                </Panel>
              </div>
            </TabsContent>
            <TabsContent
              value="insights"
              className="space-y-5"
              data-print-section
              data-print-title="2. Insights e oportunidades"
            >
              <div className="grid gap-3 md:grid-cols-3">
                <KpiCard
                  label="Casos com receita destravável"
                  value={brNumber(revenueInsights.recoverableCases)}
                  note={`${brNumber(model.realizedBacklog)} no backlog · ${brNumber(model.realizedWithoutRegistration)} sem cadastro`}
                  icon={CircleDollarSign}
                  tone="green"
                />
                <KpiCard
                  label="Potencial estimado"
                  value={
                    revenueInsights.averageTicket > 0
                      ? brCurrency(revenueInsights.recoverableRevenue)
                      : "Aguardando base"
                  }
                  note="Estimativa: casos recuperáveis × ticket médio faturado"
                  icon={TrendingUp}
                />
                <KpiCard
                  label="Resultados adicionais estimados — VCG"
                  value={`+${brNumber(revenueInsights.conversionOpportunity)}`}
                  note={
                    revenueInsights.conversionBestTeam
                      ? `Com as mesmas O.S. percorridas, se todas as equipes chegarem à efetividade da melhor (${revenueInsights.conversionBestTeam.name} · ${brPercent(revenueInsights.conversionBestTeam.effectiveness)})`
                      : "Potencial se todas as equipes atingirem a efetividade da equipe líder"
                  }
                  icon={Target}
                />
              </div>

              <Alert className="border-sky-200 bg-sky-50">
                <Lightbulb className="text-[#102840]" />
                <AlertTitle>Como interpretar</AlertTitle>
                <AlertDescription>
                  Os valores são diagnósticos calculados com a seleção atual. Estimativas usam o ticket médio efetivamente faturado e não substituem previsão contábil.
                </AlertDescription>
              </Alert>

              <Panel
                title="Plano de ação priorizado"
                subtitle="Causa observada, ação recomendada e impacto esperado"
              >
                <div className="grid gap-4 xl:grid-cols-2">
                  {revenueInsights.actions.map((insight) => (
                    <article
                      key={insight.title}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="rounded-xl bg-[#E7F0F6] p-2.5 text-[#102840]">
                            <Wrench className="size-5" />
                          </span>
                          <h3 className="text-base font-bold text-[#102840]">
                            {insight.title}
                          </h3>
                        </div>
                        <Badge
                          className={
                            insight.priority === "Alta"
                              ? "bg-red-100 text-red-800 hover:bg-red-100"
                              : insight.priority === "Média"
                                ? "bg-amber-100 text-amber-800 hover:bg-amber-100"
                                : "bg-slate-100 text-slate-700 hover:bg-slate-100"
                          }
                        >
                          {insight.priority}
                        </Badge>
                      </div>
                      <div className="mt-4 space-y-3 text-sm leading-6">
                        <div>
                          <p className="font-semibold text-slate-700">O que os dados mostram</p>
                          <p className="text-slate-600">{insight.finding}</p>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-700">Ação recomendada</p>
                          <p className="text-slate-600">{insight.action}</p>
                        </div>
                        <div className="rounded-xl bg-emerald-50 px-3 py-2.5 text-emerald-900">
                          <strong>Impacto: </strong>{insight.impact}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </Panel>

              <Panel
                title="Cidades abaixo da média de vendas"
                subtitle="Sinal para revisar cobertura, abordagem e geração de oportunidades"
              >
                {revenueInsights.citiesBelowAverage.length ? (
                  <div className="flex flex-wrap gap-2">
                    {revenueInsights.citiesBelowAverage.map((item) => (
                      <Badge
                        key={item.name}
                        variant="outline"
                        className="px-3 py-2 text-sm"
                      >
                        {item.name}: {brNumber(item.value)}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-600">
                    Não há cidades abaixo da média na seleção atual.
                  </p>
                )}
              </Panel>
            </TabsContent>
            <TabsContent
              value="vendas"
              className="space-y-5"
              data-print-section
              data-print-title="3. Vendas e Implantação"
            >
              {/* Na Leste, a seção de Vendas só aparece com venda ou meta de venda no período (07/12/2026). */}
              {showSales ? (
              <section
                className="space-y-5 rounded-3xl border border-sky-100 bg-sky-50/30 p-3 sm:p-5"
                aria-labelledby="sales-section-title"
                data-sales-section
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-3">
                  <div className="flex items-center gap-3">
                    <span className="rounded-xl bg-sky-100 p-2.5 text-[#102840]">
                      <TrendingUp className="size-5" />
                    </span>
                    <div>
                      <h2
                        id="sales-section-title"
                        className="text-base font-bold text-[#102840]"
                      >
                        Vendas
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Comercial, Faturável e Outros Canais no período
                      </p>
                    </div>
                  </div>
                  <GoalSplitBadge
                    name="Venda"
                    monthText={monthLabel(model.goalReferenceMonth)}
                    goals={model.goalReferenceFronts.venda}
                    labels={["Comercial", "VCG"]}
                    tone="sky"
                    other={model.goalReferenceFronts.venda.other}
                  />
                </div>
              <div
                className="min-w-0 rounded-2xl border border-sky-200 bg-white p-4 shadow-sm"
                data-sales-tree-card
              >
                {/* O número grande da Base Faturável é o mesmo que o Total de vendas
                    soma: a venda existe assim que é apurada, independente de já poder
                    ser cobrada. Quanto disso vira cobrança é a abertura em Faturadas,
                    Social e Backlog (e as etapas do Backlog): as partes somam o número
                    de cima. Os detalhes de cada caixinha ficam logo abaixo da árvore. */}
                <SalesTreeView
                  tree={region === "leste" ? lesteSalesTree(model.salesTree) : model.salesTree}
                  otherGoal={model.goalReferenceFronts.venda.other}
                  hideEmptyFronts={region === "leste"}
                  otherPending={model.otherChannelPending}
                />
                {model.salesTree.consistent ? null : (
                  <p className="mt-3 text-xs font-medium text-red-700">
                    Atenção: as partes ou as cidades não fecham com o total de vendas.
                    Avise quem mantém o painel.
                  </p>
                )}
                <div
                  className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs"
                  data-sales-tree-detail
                >
                  <SocialSplitNote
                    split={model.vcgSalesSocialSplit}
                    periodLabel={periodLabel}
                  />
                  <BilledSplitNote
                    split={model.vcgSalesBilledSplit}
                    periodLabel={periodLabel}
                  />
                  <FaturableKinds kinds={model.vcgSalesKindBoxes} />
                  <FaturableBacklogReasons reasons={model.vcgSalesBacklogReasons} />
                </div>
              </div>
              <Panel
                title="Vendas por dia"
                subtitle="Venda Comercial + VCG realizada em cada dia · meta diária de cada frente (meta do mês ÷ dias úteis)"
              >
                <DailyGoalMatrix chart={model.dailyCharts.sales} />
              </Panel>

              <div className="grid gap-5 xl:grid-cols-2">
                <Panel
                  title="Ranking de vendas por equipe"
                  subtitle="Venda Comercial e Faturável · Outros Canais não possui equipe operacional"
                >
                  <div className="h-[300px] sm:h-[340px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={model.salesByTeam}
                        layout="vertical"
                        margin={{ left: 28, right: 42 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                        <XAxis type="number" allowDecimals={false} />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={145}
                          tick={{ fontSize: 10 }}
                        />
                        <Tooltip content={<ChartTip />} />
                        <Bar isAnimationActive={false} dataKey="value" name="Vendas" fill={COLORS.blue2} radius={[0, 6, 6, 0]}>
                          <LabelList dataKey="value" position="right" className="fill-slate-700 text-[10px]" />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>

                <Panel
                  title="Ranking de vendas por cidade"
                  subtitle={
                    // Uma cidade deduzida que não se anuncia é uma cidade
                    // inventada. Quando a dedução acontece, o rodapé diz
                    // quantas linhas foram e de onde veio a regra.
                    model.salesCityFromSingleVcgCity
                      ? `Venda Comercial + Faturável · Outros Canais não entram · top 10 cidades · ${brNumber(model.salesCityFromSingleVcgCity)} faturáveis sem cidade na base foram atribuídas a ${model.soleFaturableCity}, a única cidade em que o VCG aparece no período`
                      : "Venda Comercial + Faturável · Outros Canais não entram · top 10 cidades"
                  }
                >
                  <div className="h-[300px] sm:h-[340px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={model.salesByCity}
                        layout="vertical"
                        margin={{ left: 28, right: 42 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                        <XAxis type="number" allowDecimals={false} />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={145}
                          tick={{ fontSize: 10 }}
                        />
                        <Tooltip content={<ChartTip />} />
                        <Bar isAnimationActive={false} dataKey="value" name="Vendas" fill={COLORS.cyan} radius={[0, 6, 6, 0]}>
                          <LabelList dataKey="value" position="right" className="fill-slate-700 text-[10px]" />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
              </div>
              </section>
              ) : null}

              <section
                className="space-y-5 rounded-3xl border border-emerald-100 bg-emerald-50/25 p-3 sm:p-5"
                aria-labelledby="implantation-section-title"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 pb-3">
                  <div className="flex items-center gap-3">
                    <span className="rounded-xl bg-emerald-100 p-2.5 text-emerald-700">
                      <Building2 className="size-5" />
                    </span>
                    <div>
                      <h2
                        id="implantation-section-title"
                        className="text-base font-bold text-emerald-900"
                      >
                        Implantação e faturamento
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Realizadas, cobrança e cidades · meses encerrados mantêm a coorte fechada
                      </p>
                    </div>
                  </div>
                  <GoalSplitBadge
                    name="Implantação"
                    monthText={monthLabel(model.goalReferenceMonth)}
                    goals={model.goalReferenceFronts.implantacao}
                    labels={["Serviços", "VCG"]}
                    tone="emerald"
                  />
                </div>
              <div className="dashboard-kpi-grid-quad grid gap-3">
                <div
                  className="col-span-full min-w-0 rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm"
                  data-implantation-summary-tree
                >
                  <TreeView
                    tree={model.implantationSummaryTree}
                    ariaLabel="Mini árvore das implantações"
                    noCitiesText="Nenhuma implantação por cidade."
                    idPrefix="resumo-"
                  />
                  {model.implantationSummaryTree.consistent ? null : (
                    <p className="mt-3 text-xs font-medium text-red-700">
                      Atenção: as situações não fecham com o total de implantações.
                      Avise quem mantém o painel.
                    </p>
                  )}
                  {/* A nota que estava na aba Árvore (retirada em 14/10/2026): só quando há
                      matrícula repetida no período, para dizer quantas foram desconsideradas. */}
                  {hasRepeatedImplantations(model.implantationDuplicates) ? (
                    <p
                      className="mt-3 text-[11px] leading-snug text-slate-500"
                      data-tree-duplicates
                    >
                      {duplicateImplantationsNote(model.implantationDuplicates)}
                    </p>
                  ) : null}
                </div>
                <KpiCard
                  label="Faturadas"
                  value={brNumber(model.realizedBilled)}
                  icon={CheckCircle2}
                  tone="green"
                  detail={
                    <>
                      <FrontSplit
                        services={model.realizedBillingServices.billed}
                        vcg={model.realizedBillingVcg.billed}
                      />
                      <BaseBridgeNote
                        inBase={model.vcgInBase.billed}
                        outside={model.vcgOutsideBase.billed}
                      />
                      <BilledByMonthChargeNote
                        services={model.billedByMonthChargeServices}
                        vcg={model.billedByMonthChargeVcg}
                        periodLabel={periodLabel}
                        allMonths={month === "all"}
                      />
                    </>
                  }
                />
                <KpiCard
                  label="Social"
                  value={brNumber(model.realizedSocial)}
                  note="Categoria Social, Cad Único, Projetos, Baixa Renda, Bairro Legal ou IBGE · só aqui, mesmo se já faturou"
                  icon={FileCheck2}
                  tone="yellow"
                  detail={
                    <>
                      <FrontSplit
                        services={model.realizedBillingServices.social}
                        vcg={model.realizedBillingVcg.social}
                      />
                      <BaseBridgeNote
                        inBase={model.vcgInBase.social}
                        outside={model.vcgOutsideBase.social}
                      />
                      {month !== "all" ? (
                        <SocialBaseSentence
                          inBase={model.vcgInBase.social}
                          outside={model.vcgOutsideBase.social}
                          periodLabel={periodLabel}
                        />
                      ) : null}
                    </>
                  }
                />
                <KpiCard
                  label="Backlog de faturamento"
                  value={brNumber(model.realizedBacklog)}
                  note={
                    model.monthlyClosureApplied
                      ? "Mês fechado · diminui com o faturamento · arquivos novos completam o mês"
                      : "Finalizadas · cliente válido · não Social · sem faturamento"
                  }
                  icon={AlertTriangle}
                  tone="red"
                  detail={
                    <>
                      <FrontSplit
                        services={model.realizedBillingServices.backlog}
                        vcg={model.realizedBillingVcg.backlog}
                      />
                      <BaseBridgeNote
                        inBase={model.vcgInBase.backlog}
                        outside={model.vcgOutsideBase.backlog}
                      />
                    </>
                  }
                  action={
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 w-full border-red-200 bg-red-50 text-xs text-red-800 hover:bg-red-100"
                      onClick={() => void exportImplantationStatusExcel("Backlog")}
                      disabled={exportingExcel || !model.realizedBacklog}
                      aria-label="Baixar Excel do Backlog"
                    >
                      <FileSpreadsheet />
                      Baixar Excel
                    </Button>
                  }
                />
                <KpiCard
                  label="Clientes sem cadastro"
                  value={brNumber(model.realizedWithoutRegistration)}
                  note="Finalizadas sem faturamento e sem nome válido"
                  icon={Users}
                  tone="yellow"
                  detail={
                    <>
                      <FrontSplit
                        services={model.realizedBillingServices.withoutRegistration}
                        vcg={model.realizedBillingVcg.withoutRegistration}
                      />
                      <BaseBridgeNote
                        inBase={model.vcgInBase.withoutRegistration}
                        outside={model.vcgOutsideBase.withoutRegistration}
                      />
                      <WithoutRegistrationOrigins
                        split={model.vcgWithoutRegistrationSplit}
                      />
                    </>
                  }
                  action={
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 w-full border-amber-200 bg-amber-50 text-xs text-amber-800 hover:bg-amber-100"
                      onClick={() =>
                        void exportImplantationStatusExcel(
                          "Clientes sem cadastro",
                        )
                      }
                      disabled={
                        exportingExcel || !model.realizedWithoutRegistration
                      }
                      aria-label="Baixar Excel de clientes sem cadastro"
                    >
                      <FileSpreadsheet />
                      Baixar Excel
                    </Button>
                  }
                />
              </div>
              <Panel
                title="Implantações por dia"
                subtitle="Matrícula distinta implantada em cada dia, Serviços + VCG · meta diária de cada frente (meta do mês ÷ dias úteis)"
              >
                <DailyGoalMatrix chart={model.dailyCharts.implantation} />
              </Panel>
              <div className="grid gap-5">
                <Panel
                  step="O que foi implantado"
                  title="Situação das implantações finalizadas"
                  subtitle={`Implantações finalizadas em ${periodLabel} · cruzamento pela matrícula e pela frente. A árvore no topo da aba traz a contagem em Serviços e VCG — aqui entra só o faturamento de cada frente: neste mês e em meses anteriores, com o valor.`}
                >
                  {/* O destaque é o faturamento TOTAL do período (pedido do usuário, 14/10/2026:
                      "o faturamento total deve estar em destaque"): o valor, a quantidade de
                      lançamentos e, embaixo e menor, o valor da coorte. O valor da coorte conta só
                      as implantações realizadas no período; o total inclui a cobrança de
                      implantações anteriores que saiu agora — dois números diferentes que a mesma
                      pessoa precisa, lado a lado em vez de em abas distintas. */}
                  <div
                    className="min-w-0 rounded-2xl border border-sky-200 bg-gradient-to-br from-[#E7F0F6] to-white p-4 shadow-sm"
                    data-billed-highlight
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-xs font-bold uppercase text-[#2F75B5]">
                        Implantações Faturadas no Mês
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Total faturado no período, incluindo implantações de
                        outros meses
                      </p>
                    </div>
                    <p className="mt-2 break-words text-3xl leading-tight font-bold text-[#102840] tabular-nums sm:text-4xl">
                      {brCurrency(model.billedValue)}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-600 tabular-nums">
                      {brNumber(model.billed)} lançamentos
                    </p>
                    <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-sky-200 pt-3">
                      <p className="text-xs text-slate-600">
                        {month === "all"
                          ? "Faturamento das realizadas"
                          : "Faturamento deste mês"}
                        <span className="ml-1 text-[11px] text-slate-500">
                          · implantações realizadas no período selecionado
                        </span>
                      </p>
                      <p className="text-lg font-bold text-[#102840] tabular-nums">
                        {brCurrency(model.realizedBilledValue)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4" data-billing-trees-section>
                    <BillingTreeView tree={model.billingTree} />
                    <p
                      className={`mt-4 text-xs font-medium ${
                        model.billingTree.consistent
                          ? "text-emerald-700"
                          : "text-red-700"
                      }`}
                      data-billing-tree-check
                    >
                      {model.billingTree.consistent
                        ? month === "all"
                          ? "Em todos os meses uma matrícula pode ter cobrança no próprio mês e em outro, por isso as partes não precisam somar o total."
                          : "Neste mês + meses anteriores = total faturado de cada frente, em quantidade e em valor."
                        : "Atenção: neste mês + meses anteriores não fecham com o total faturado. Avise quem mantém o painel."}
                    </p>
                  </div>
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <div className="mb-3">
                      <p className="text-sm font-bold text-[#102840]">
                        Percentual faturado por frente
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Faturadas, Social, Backlog e clientes sem cadastro
                      </p>
                    </div>
                    <div className="front-status-layout grid gap-3">
                      {[
                        {
                          label: "Serviços",
                          metrics: model.realizedBillingServices,
                          surface: "border-sky-200 bg-sky-50/60",
                          title: "text-[#102840]",
                        },
                        {
                          label: "VCG",
                          metrics: model.realizedBillingVcg,
                          surface: "border-emerald-200 bg-emerald-50/60",
                          title: "text-emerald-800",
                        },
                      ].map(({ label, metrics, surface, title }) => {
                        const total =
                          metrics.billed +
                          metrics.social +
                          metrics.backlog +
                          metrics.withoutRegistration;
                        const billedRate = total ? metrics.billed / total : 0;
                        const socialRate = total ? metrics.social / total : 0;
                        const backlogRate = total ? metrics.backlog / total : 0;
                        const withoutRegistrationRate = total
                          ? metrics.withoutRegistration / total
                          : 0;

                        return (
                          <div
                            key={label}
                            className={`front-status-card min-w-0 overflow-hidden rounded-2xl border p-4 ${surface}`}
                          >
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <strong className={`text-sm ${title}`}>
                                {label}
                              </strong>
                              <span className="text-[11px] text-slate-500">
                                {brNumber(total)} finalizadas
                              </span>
                            </div>
                            <div className="front-status-metrics mt-3 grid gap-2">
                              <div className="front-status-metric min-w-0 rounded-xl border border-emerald-200 bg-white/80 p-3">
                                <span className="flex min-w-0 items-center gap-1.5 text-sm leading-snug text-slate-600">
                                  <span className="size-2 shrink-0 rounded-full bg-emerald-600" />
                                  <span>Faturadas</span>
                                </span>
                                <p className="mt-1 whitespace-nowrap font-bold text-emerald-800 tabular-nums">
                                  {brPercent(billedRate)} · {brNumber(metrics.billed)}
                                </p>
                              </div>
                              <div className="front-status-metric min-w-0 rounded-xl border border-amber-200 bg-white/80 p-3">
                                <span className="flex min-w-0 items-center gap-1.5 text-sm leading-snug text-slate-600">
                                  <span className="size-2 shrink-0 rounded-full bg-amber-400" />
                                  <span>Social</span>
                                </span>
                                <p className="mt-1 whitespace-nowrap font-bold text-amber-800 tabular-nums">
                                  {brPercent(socialRate)} · {brNumber(metrics.social)}
                                </p>
                                <span className="mt-0.5 block text-xs leading-snug text-slate-500">
                                  Não faturada
                                </span>
                              </div>
                              <div className="front-status-metric min-w-0 rounded-xl border border-red-200 bg-white/80 p-3">
                                <span className="flex min-w-0 items-center gap-1.5 text-sm leading-snug text-slate-600">
                                  <span className="size-2 shrink-0 rounded-full bg-red-600" />
                                  <span>Backlog de faturamento</span>
                                </span>
                                <p className="mt-1 whitespace-nowrap font-bold text-red-800 tabular-nums">
                                  {brPercent(backlogRate)} · {brNumber(metrics.backlog)}
                                </p>
                              </div>
                              <div className="front-status-metric min-w-0 rounded-xl border border-slate-300 bg-white/80 p-3">
                                <span className="flex min-w-0 items-center gap-1.5 text-sm leading-snug text-slate-600">
                                  <span className="size-2 shrink-0 rounded-full bg-slate-500" />
                                  <span>Sem cadastro</span>
                                </span>
                                <p className="mt-1 whitespace-nowrap font-bold text-slate-800 tabular-nums">
                                  {brPercent(withoutRegistrationRate)} · {brNumber(metrics.withoutRegistration)}
                                </p>
                              </div>
                            </div>
                            <div
                              className="mt-3 flex h-3 overflow-hidden rounded-full bg-slate-200"
                              aria-label={`${label}: ${brPercent(billedRate)} faturadas, ${brPercent(socialRate)} Social, ${brPercent(backlogRate)} Backlog e ${brPercent(withoutRegistrationRate)} clientes sem cadastro`}
                            >
                              <span
                                className="h-full bg-emerald-600"
                                style={{ width: `${billedRate * 100}%` }}
                              />
                              <span
                                className="h-full bg-amber-400"
                                style={{ width: `${socialRate * 100}%` }}
                              />
                              <span
                                className="h-full bg-red-600"
                                style={{ width: `${backlogRate * 100}%` }}
                              />
                              <span
                                className="h-full bg-slate-500"
                                style={{
                                  width: `${withoutRegistrationRate * 100}%`,
                                }}
                              />
                            </div>
                            {label === "VCG" ? (
                              <p className="mt-3 rounded-xl border border-emerald-200/80 bg-white/75 px-3 py-2 text-sm leading-relaxed text-emerald-950">
                                {metrics.backlog > 0
                                  ? `${brNumber(metrics.backlog)} implantaç${metrics.backlog === 1 ? "ão" : "ões"} VCG com nome válido, não Social e sem faturamento.`
                                  : "Nenhuma implantação VCG não Social e sem faturamento possui nome de cliente válido nas fontes carregadas."}
                              </p>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-[11px] text-slate-500">
                      Backlog = finalizadas, não Social, com nome válido e sem faturamento (em Serviços inclui as com serviço adicional). Clientes sem cadastro = demais finalizadas não Social sem nome válido (na VCG inclui as com serviço adicional).{" "}
                      <strong>Faturadas</strong> e o valor logo abaixo contam
                      somente implantações finalizadas{" "}
                      {month === "all"
                        ? "cuja cobrança saiu na referência do próprio mês"
                        : `em ${periodLabel}`}
                      ; o faturamento de implantações anteriores, cuja cobrança
                      só saiu agora, fica na última linha de cada frente e não
                      entra nesses quatro contadores.
                    </p>
                  </div>
                </Panel>
              </div>
              <Panel
                step="Quando a cobrança saiu"
                title="Faturamento do período por mês de implantação"
                subtitle={`Faturamento de ${periodLabel} · a cobrança sai pela referência de leitura, então um mês de faturamento mistura implantações do próprio mês com implantações anteriores cuja cobrança só saiu agora`}
              >
                {model.billingByImplantationMonth.length ? (
                  <>
                    <div className="overflow-x-auto">
                      <Table className="min-w-[760px]">
                        <TableHeader>
                          <TableRow>
                            <TableHead>Mês da implantação</TableHead>
                            <TableHead className="text-right">
                              Serviços
                            </TableHead>
                            <TableHead className="text-right">VCG</TableHead>
                            <TableHead className="text-right">
                              Matrículas
                            </TableHead>
                            <TableHead
                              className="text-right"
                              title="Matrículas com cobrança de R$ 600 ou mais"
                            >
                              Implantação
                            </TableHead>
                            <TableHead
                              className="text-right"
                              title="Matrículas só com cobrança abaixo de R$ 600"
                            >
                              Parcela
                            </TableHead>
                            <TableHead className="text-right">
                              Lançamentos
                            </TableHead>
                            <TableHead className="text-right">Valor</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {model.billingByImplantationMonth.map((item) => {
                            const current = Boolean(
                              item.month && item.month === month,
                            );
                            return (
                              <TableRow
                                key={item.month || "sem-implantacao"}
                                className={current ? "bg-sky-50" : undefined}
                              >
                                <TableCell className="font-semibold whitespace-nowrap">
                                  {item.month
                                    ? monthLabel(item.month)
                                    : "Implantação não localizada"}
                                  {current ? (
                                    <span className="ml-2 text-[10px] font-bold tracking-wide text-sky-700 uppercase">
                                      deste mês
                                    </span>
                                  ) : null}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {brNumber(item.services)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {brNumber(item.vcg)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {brNumber(item.connections)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {brNumber(item.implantations)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {brNumber(item.installments)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {brNumber(item.launches)}
                                </TableCell>
                                <TableCell className="text-right font-semibold tabular-nums">
                                  {brCurrency(item.value)}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                          <TableRow className="border-t-2 border-slate-300 font-bold" data-total-row>
                            <TableCell>Total</TableCell>
                            <TableCell className="text-right tabular-nums">
                              {brNumber(
                                model.billingByImplantationMonth.reduce(
                                  (sum, item) => sum + item.services,
                                  0,
                                ),
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {brNumber(
                                model.billingByImplantationMonth.reduce(
                                  (sum, item) => sum + item.vcg,
                                  0,
                                ),
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {brNumber(
                                model.billingByImplantationMonth.reduce(
                                  (sum, item) => sum + item.connections,
                                  0,
                                ),
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {brNumber(
                                model.billingByImplantationMonth.reduce(
                                  (sum, item) => sum + item.implantations,
                                  0,
                                ),
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {brNumber(
                                model.billingByImplantationMonth.reduce(
                                  (sum, item) => sum + item.installments,
                                  0,
                                ),
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {brNumber(
                                model.billingByImplantationMonth.reduce(
                                  (sum, item) => sum + item.launches,
                                  0,
                                ),
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {brCurrency(
                                model.billingByImplantationMonth.reduce(
                                  (sum, item) => sum + item.value,
                                  0,
                                ),
                              )}
                            </TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                    </div>
                    <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                      Uma matrícula conta na linha do mês em que foi
                      implantada, não no mês em que a cobrança saiu. A linha
                      destacada é a do período selecionado; as demais são
                      implantações anteriores faturadas agora.{" "}
                      <strong>Implantação não localizada</strong> são cobranças
                      cuja matrícula não tem implantação nos arquivos
                      carregados — normalmente de meses ainda não importados.
                    </p>
                    {model.billedReconciliationServices &&
                    model.billedReconciliationVcg ? (
                      <div
                        className="mt-3 space-y-1 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-[11px] leading-relaxed text-slate-600"
                        data-billed-reconciliation
                      >
                        <p className="font-semibold text-slate-700">
                          Como a linha de {periodLabel} fecha com as Faturadas
                        </p>
                        <p>
                          <strong className="text-[#102840]">Serviços:</strong>{" "}
                          {billedReconciliationText(
                            model.billedReconciliationServices,
                          )}
                        </p>
                        <p>
                          <strong className="text-emerald-800">VCG:</strong>{" "}
                          {billedReconciliationText(model.billedReconciliationVcg)}
                        </p>
                        <p className="text-slate-500">
                          A tabela traz só a cobrança da referência de{" "}
                          {periodLabel}; as Faturadas contam as implantações do
                          mês já cobradas em qualquer referência, e a Social que
                          faturou conta em Social.
                        </p>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <p className="text-xs text-slate-500">
                    Nenhum faturamento de implantação no período selecionado.
                  </p>
                )}
              </Panel>
              <Panel
                step="Onde as implantações acontecem"
                title="Ranking de implantações por cidade"
                subtitle={`Implantações finalizadas em ${periodLabel} · top 10 cidades${model.monthlyClosureApplied ? " · mês fechado" : ""}`}
              >
                <div className="h-[300px] sm:h-[350px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={model.byCity}
                      margin={{ top: 28, right: 12, bottom: 76, left: 4 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#E2E8F0"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="city"
                        type="category"
                        interval={0}
                        angle={-38}
                        textAnchor="end"
                        height={92}
                        tickMargin={8}
                        tick={{ fontSize: 10, fill: "#475569" }}
                        tickFormatter={compactCityChartLabel}
                      />
                      <YAxis
                        type="number"
                        allowDecimals={false}
                        width={42}
                        tick={{ fontSize: 10 }}
                      />
                      <Tooltip content={<ChartTip />} />
                      <Bar isAnimationActive={false}
                        dataKey="implantations"
                        name="Implantações"
                        fill={COLORS.green}
                        radius={[8, 8, 0, 0]}
                        maxBarSize={76}
                      >
                        <LabelList
                          dataKey="implantations"
                          position="top"
                          className="fill-slate-700 text-[10px] font-semibold"
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Panel>
              <Panel
                step="Onde não há o que faturar"
                title="Implantações Social por cidade"
                subtitle={`Implantações finalizadas na categoria Social em ${periodLabel} · Serviços e VCG`}
              >
                <div className="overflow-x-auto pb-2">
                  <div className="h-[340px] min-w-[780px] sm:h-[390px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={model.socialImplantationsByCity}
                        margin={{ top: 28, right: 18, bottom: 58, left: -10 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="city"
                          type="category"
                          interval={0}
                          angle={-28}
                          textAnchor="end"
                          height={88}
                          tick={{ fontSize: 10 }}
                        />
                        <YAxis type="number" allowDecimals={false} width={38} />
                        <Tooltip content={<ChartTip />} />
                        <Legend
                          verticalAlign="top"
                          align="right"
                          wrapperStyle={{ fontSize: 11, top: 0 }}
                        />
                        <Bar isAnimationActive={false}
                          dataKey="services"
                          name="Serviços"
                          fill={COLORS.blue2}
                          radius={[6, 6, 0, 0]}
                        >
                          <LabelList
                            dataKey="services"
                            position="top"
                            className="fill-slate-700 text-[10px]"
                          />
                        </Bar>
                        <Bar isAnimationActive={false}
                          dataKey="vcg"
                          name="VCG"
                          fill={COLORS.green}
                          radius={[6, 6, 0, 0]}
                        >
                          <LabelList
                            dataKey="vcg"
                            position="top"
                            className="fill-slate-700 text-[10px]"
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </Panel>
              {model.vcgUnbilledReviewRecords.length ? (
                <Panel
                  step="Por que o restante não faturou"
                  title="Revisão dos casos VCG sem faturamento"
                  subtitle={`${brNumber(model.vcgUnbilledReviewRecords.length)} implantações finalizadas · classificação pelo nome e pela categoria`}
                >
                  <div
                    className={
                      vcgReviewExpanded
                        ? "max-h-[560px] overflow-y-auto pr-1"
                        : ""
                    }
                  >
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                      {model.vcgUnbilledReviewRecords
                        .slice(0, vcgReviewExpanded ? undefined : 12)
                        .map((record) => (
                          <div
                            key={`${record.front}|${record.connection}`}
                            className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50/60 p-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="text-[10px] font-bold tracking-[0.06em] text-slate-500 uppercase">
                                  Matrícula
                                </p>
                                <p className="mt-1 text-lg font-bold text-[#102840] tabular-nums">
                                  {record.connection}
                                </p>
                              </div>
                              <span
                                className={
                                  record.status === "Backlog"
                                    ? "rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700 ring-1 ring-red-200"
                                    : "rounded-full bg-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700 ring-1 ring-slate-300"
                                }
                              >
                                {implantationStatusLabel(record.status)}
                              </span>
                            </div>
                            <p className="mt-3 break-words text-sm font-semibold text-slate-900">
                              {record.customerName}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {activityCity(record.row) || "Cidade não informada"}
                              {record.category ? ` · ${record.category}` : ""}
                            </p>
                            <p className="mt-3 border-t border-slate-200 pt-2 text-[11px] text-slate-500">
                              O.S. {text(
                                record.row,
                                "Cód. Protocolo Origem",
                                "Codigo Protocolo Origem",
                              ) || "não informada"} · nome em {record.customerNameSource}
                              {" · "}Consulta Cliente:{" "}
                              {model.vcgReviewConsultaLabels.get(
                                record.connection,
                              ) ?? "sem registro"}
                            </p>
                          </div>
                        ))}
                    </div>
                  </div>
                  {model.vcgUnbilledReviewRecords.length > 12 ? (
                    <div
                      className="mt-3 flex flex-wrap items-center justify-between gap-2"
                      data-no-print
                    >
                      <p className="text-xs text-slate-500">
                        {vcgReviewExpanded
                          ? `Exibindo os ${brNumber(model.vcgUnbilledReviewRecords.length)} casos · role a lista para ver todos.`
                          : `Exibindo 12 de ${brNumber(model.vcgUnbilledReviewRecords.length)} casos.`}{" "}
                        O Excel exportado contém a lista completa.
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setVcgReviewExpanded((value) => !value)}
                      >
                        {vcgReviewExpanded
                          ? "Mostrar menos"
                          : `Mostrar todos os ${brNumber(model.vcgUnbilledReviewRecords.length)} casos`}
                      </Button>
                    </div>
                  ) : null}
                </Panel>
              ) : null}
              {model.vcgProvisionalSale ? (
                <Panel
                  step="O que ainda espera tratativa"
                  title="Matrículas provisórias de venda"
                  subtitle={`${brNumber(model.vcgProvisionalSale)} vendas de ligação nova esperando tratativa · a matrícula definitiva ainda não existe`}
                >
                  <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-4 text-xs leading-relaxed text-amber-900">
                    <strong className="block text-sm">
                      Por que não existe uma contagem de “tratadas”
                    </strong>
                    <p className="mt-1.5">
                      A venda de ligação nova nasce com um número provisório de
                      11 dígitos começando em <strong>92</strong>. Depois da
                      tratativa ela vira uma matrícula real de 9 dígitos, com
                      outra numeração — e o número provisório não fica guardado
                      em campo nenhum, nem no Forms, nem no Field, nem na base
                      comercial. Não há como saber o destino de uma delas em
                      particular.
                    </p>
                    <p className="mt-1.5">
                      O que esta tabela mostra é o que se sabe com certeza:{" "}
                      <strong>quantas entraram e há quanto tempo esperam</strong>
                      . Uma provisória de três meses parada não está esperando —
                      ou a tratativa emperrou, ou a venda se perdeu.
                    </p>
                  </div>
                  <div className="dashboard-kpi-grid-quad mb-4 grid gap-3">
                    {model.vcgProvisionalAging.map((faixa) => (
                      <div
                        key={faixa.label}
                        className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-sm"
                      >
                        <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-slate-500">
                          {faixa.label}
                        </p>
                        <p
                          className={`mt-1 text-2xl font-bold tabular-nums ${
                            faixa.min >= 91
                              ? "text-red-700"
                              : faixa.min >= 61
                                ? "text-amber-700"
                                : "text-[#102840]"
                          }`}
                        >
                          {brNumber(faixa.count)}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[420px] text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-[0.04em] text-slate-500">
                          <th className="py-2 pr-3 font-bold">Mês da venda</th>
                          <th className="py-2 pr-3 text-right font-bold">
                            Entraram
                          </th>
                          <th className="py-2 text-right font-bold">
                            Mais antiga
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {model.vcgProvisionalByMonth.map((item) => (
                          <tr
                            key={item.month}
                            className="border-b border-slate-100 last:border-0"
                          >
                            <td className="py-2 pr-3 font-medium text-slate-700">
                              {item.month ? monthLabel(item.month) : "Sem mês"}
                            </td>
                            <td className="py-2 pr-3 text-right font-bold tabular-nums text-[#102840]">
                              {brNumber(item.count)}
                            </td>
                            <td className="py-2 text-right tabular-nums text-slate-600">
                              {brNumber(item.oldestDays)} dias
                            </td>
                          </tr>
                        ))}
                        <tr className="border-t-2 border-slate-300" data-total-row>
                          <td className="py-2 pr-3 font-bold text-slate-700">
                            Estoque hoje
                          </td>
                          <td className="py-2 pr-3 text-right font-bold tabular-nums text-[#102840]">
                            {brNumber(model.vcgProvisionalSale)}
                          </td>
                          <td className="py-2 text-right text-xs text-slate-500">
                            {model.vcgProvisionalConnection
                              ? `+ ${brNumber(model.vcgProvisionalConnection)} com ligação provisória`
                              : ""}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-4" data-no-print>
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
                      onClick={() => void exportProvisionalSalesExcel()}
                      disabled={exportingExcel}
                      aria-label="Baixar Excel das matrículas provisórias de venda"
                    >
                      {exportingExcel ? (
                        <RefreshCw className="animate-spin" />
                      ) : (
                        <FileSpreadsheet />
                      )}
                      {exportingExcel ? "Gerando Excel..." : "Baixar Excel"}
                    </Button>
                  </div>
                </Panel>
              ) : null}
              </section>

              <aside
                className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/80 px-4 py-3 sm:px-5"
                aria-labelledby="supervisor-metrics-title"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p
                      id="supervisor-metrics-title"
                      className="text-xs font-bold uppercase tracking-[0.08em] text-slate-600"
                    >
                      Indicadores do supervisor
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Médias diárias de apoio, fora dos indicadores principais
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {[
                      ["Vendas / dia", model.avgSalesDay],
                      ["Implantação Serviços / dia", model.avgImplServicesDay],
                      ["Implantação VCG / dia", model.avgImplVcgDay],
                    ].map(([label, value]) => (
                      <div
                        key={String(label)}
                        className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2"
                      >
                        <p className="text-[10px] leading-tight text-slate-500">
                          {String(label)}
                        </p>
                        <p className="mt-1 text-base font-bold text-[#102840] tabular-nums">
                          {brDecimal(Number(value))}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </aside>
            </TabsContent>
            <TabsContent
              value="termos"
              className="space-y-5"
              data-print-section
              data-print-title="4. Termos Aplicados"
            >
              <section className="space-y-3" aria-labelledby="terms-production-title">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2
                      id="terms-production-title"
                      className="text-base font-bold text-[#102840]"
                    >
                      Produção do período
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Termos aplicados em {periodLabel}, separados por frente
                    </p>
                    <p className="mt-1 text-xs font-medium text-sky-700">
                      Jan–ago/26: Termos de Janeiro a Agosto · Set/26 em diante:
                      demais arquivos da pasta
                    </p>
                  </div>
                  <GoalSplitBadge
                    name="Termos"
                    monthText={monthLabel(model.goalReferenceMonth)}
                    goals={model.goalReferenceFronts.termos}
                    labels={["Serviços", "VCG"]}
                    recovery={model.goalReferenceFronts.termos.recovery}
                    tone="sky"
                  />
                </div>
                <div
                  className="min-w-0 rounded-2xl border border-sky-200 bg-white p-4 shadow-sm"
                  data-terms-tree-card
                >
                  <TermTreeView
                    tree={model.termTree}
                    label="TERMOS APLICADOS"
                  />
                  {model.termTree.consistent &&
                  model.termTree.total === model.termsProduced ? null : (
                    <p
                      className="mt-3 text-xs font-medium text-red-700"
                      data-term-tree-check
                    >
                      Atenção: as situações ou as cidades não fecham com os Termos
                      aplicados. Avise quem mantém o painel.
                    </p>
                  )}
                </div>
                <Panel
                  title="Produção diária por frente"
                  subtitle="Termos aplicados em cada dia do período · meta diária de cada frente (meta do mês ÷ dias úteis)"
                >
                  <DailyGoalMatrix chart={model.dailyCharts.terms} />
                </Panel>
                <Panel
                  title="Termos aplicados por frente de serviço"
                  subtitle="Frente da equipe que aplicou o termo (prefixo do Recurso) · as linhas somam os Termos aplicados do período"
                >
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full min-w-[300px] border-collapse text-sm">
                      <thead>
                        <tr className="bg-slate-50 text-xs font-semibold text-slate-600">
                          <th className="px-2 py-2 text-left sm:px-3">Frente</th>
                          <th className="px-2 py-2 text-right sm:px-3">Termos</th>
                          <th className="px-2 py-2 text-right sm:px-3">% do total</th>
                          <th
                            className="hidden w-[34%] px-3 py-2 sm:table-cell"
                            aria-hidden="true"
                          />
                        </tr>
                      </thead>
                      <tbody>
                        {model.termsByServiceFront.map((item) => (
                          <tr key={item.name} className="border-t border-slate-100">
                            <td className="px-2 py-1.5 sm:px-3 text-left text-slate-800">
                              {item.name}
                            </td>
                            <td className="px-2 py-1.5 sm:px-3 text-right font-semibold text-[#102840] tabular-nums">
                              {brNumber(item.count)}
                            </td>
                            <td className="px-2 py-1.5 sm:px-3 text-right text-slate-600 tabular-nums">
                              {model.termsProduced
                                ? `${brDecimal((item.count / model.termsProduced) * 100)}%`
                                : "—"}
                            </td>
                            <td
                              className="hidden px-3 py-1.5 sm:table-cell"
                              aria-hidden="true"
                            >
                              <div className="h-2 rounded-full bg-slate-100">
                                <div
                                  className="h-2 rounded-full bg-[#102840]"
                                  style={{
                                    width: `${
                                      model.termsProduced
                                        ? (item.count / model.termsProduced) * 100
                                        : 0
                                    }%`,
                                  }}
                                />
                              </div>
                            </td>
                          </tr>
                        ))}
                        {model.termsByServiceFront.length ? null : (
                          <tr className="border-t border-slate-100">
                            <td
                              colSpan={4}
                              className="px-2 py-4 text-center text-sm text-slate-500 sm:px-3"
                            >
                              Sem termos aplicados no período.
                            </td>
                          </tr>
                        )}
                        <tr className="border-t-2 border-slate-300 bg-slate-50/70 font-bold" data-total-row>
                          <td className="px-2 py-1.5 sm:px-3 text-left">Total</td>
                          <td className="px-2 py-1.5 sm:px-3 text-right text-[#102840] tabular-nums">
                            {brNumber(model.termsProduced)}
                          </td>
                          <td className="px-2 py-1.5 sm:px-3 text-right tabular-nums">
                            {model.termsProduced ? "100,0%" : "—"}
                          </td>
                          <td className="hidden sm:table-cell" />
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  {model.termsUnmappedTeams.length ? (
                    <p className="mt-2 text-xs leading-relaxed text-slate-500">
                      Equipes sem frente cadastrada (ficam em “Não mapeada”):{" "}
                      {model.termsUnmappedTeams.join(", ")}.
                    </p>
                  ) : null}
                </Panel>
              </section>

              <Panel
                title="Faturamento dos termos"
                subtitle={`Termos aplicados em ${periodLabel} · valores do Serviço Avulso`}
              >
                {/* O total faturado juntando tudo (pedido do usuário, 14/10/2026): os aplicados no
                    próprio mês e os de meses anteriores, no topo, antes das duas árvores. */}
                <div className="mb-6" data-term-billed-total>
                  <TermBilledTotalCard
                    tree={model.termBillingTrees.billedInPeriod}
                    periodText={periodLabel}
                  />
                </div>
                {/* A árvore "Aplicados no período e já faturados" saiu da tela (pedido do usuário,
                    14/10/2026: "Retire esse aplicados no periodo e já faturados pois já temos a
                    informação na árvore de baixo"): a conta (termBillingTrees.appliedAndBilled) e a
                    verificação da aba Conferências continuam. */}
                <div className="grid gap-6" data-term-billing-trees>
                  <div>
                    <p className="text-sm font-bold text-blue-800">
                      Faturamento ocorrido no período
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      {month === "all"
                        ? "Faturado no período · de que mês veio a aplicação"
                        : `Faturado em ${periodLabel} · de que mês veio a aplicação`}
                    </p>
                    <p className="mb-3 mt-1 text-xs leading-relaxed text-slate-500">
                      Cobranças do Serviço Avulso nas rubricas de termo
                      {month === "all"
                        ? null
                        : " · mês de calendário, do dia 1 ao último"}
                    </p>
                    <TermBillingTreeView
                      tree={model.termBillingTrees.billedInPeriod}
                    />
                    {month === "all" ? null : (
                      <div className="mt-4 rounded-xl border border-blue-200 bg-white/70 p-3">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="text-xs font-semibold leading-snug text-blue-900">
                            No ciclo 21 a 20 ·{" "}
                            <span className="font-normal text-slate-600">
                              {billingCycleRangeLabel(month)}
                            </span>
                          </p>
                          <p className="shrink-0 text-lg font-bold text-[#102840] tabular-nums">
                            {brNumber(model.termCycleBilledInPeriod)}
                          </p>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-500">
                          Mesma conta da matriz por ciclo, mais abaixo nesta aba
                          · {brNumber(model.termCycleBilledAppliedSameMonth)}{" "}
                          aplicados no próprio mês e{" "}
                          {brNumber(model.termCycleBilledAppliedOtherMonths)} em
                          outros meses. O número grande acima é mês de
                          calendário; do dia 21 em diante a negociação já conta
                          para o ciclo seguinte.
                        </p>
                      </div>
                    )}
                    <p
                      className={`mt-4 text-xs font-medium ${
                        model.termBillingTrees.consistent
                          ? "text-emerald-700"
                          : "text-red-700"
                      }`}
                      data-term-billing-tree-check
                    >
                      {model.termBillingTrees.consistent
                        ? "As partes da árvore somam o total, em quantidade e em valor."
                        : "Atenção: as partes da árvore não fecham com o total. Avise quem mantém o painel."}
                    </p>
                  </div>
                </div>
              </Panel>

              <section className="space-y-3" aria-labelledby="terms-status-title">
                <div>
                  <h2
                    id="terms-status-title"
                    className="text-base font-bold text-[#102840]"
                  >
                    Situação e prazos
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Cada termo aparece em uma única situação · Faturado, depois Cancelado, depois Isento, depois o prazo
                  </p>
                </div>
                <div
                  className="dashboard-kpi-grid grid gap-3"
                  data-cards={model.termDashboardNegotiatedNotBilled ? "6" : "5"}
                >
                  {model.termDashboardNegotiatedNotBilled > 0 && (
                    <KpiCard
                      label="Negociado sem faturamento"
                      value={brNumber(model.termDashboardNegotiatedNotBilled)}
                      note="Negociado no Status Termos, sem cobrança no Serviço Avulso"
                      icon={FileQuestion}
                      tone="yellow"
                    />
                  )}
                  <KpiCard
                    label="Aguardando no prazo"
                    value={brNumber(model.termDashboardWaitingOnTime)}
                    note="Até 10 dias da notificação"
                    icon={CalendarDays}
                    tone="yellow"
                  />
                  <KpiCard
                    label="Aguardando vencidos"
                    value={brNumber(model.termDashboardWaitingExpired)}
                    note="11 dias ou mais · ação prioritária"
                    icon={AlertTriangle}
                    tone="red"
                  />
                  <KpiCard
                    label="Sem Status"
                    value={brNumber(model.termDashboardNoStatus)}
                    note="O.S. não localizada na pasta Status Termos"
                    icon={FileQuestion}
                    tone="yellow"
                  />
                  <KpiCard
                    label="Cancelados"
                    value={brNumber(model.termDashboardCancelled)}
                    note="Situação final da pasta Status Termos"
                    icon={XCircle}
                    tone="red"
                  />
                  <KpiCard
                    label="Isentos"
                    value={brNumber(model.termDashboardNonBillable)}
                    note="Nome Genérico, Social ou situação da ligação · não voltam a ser cobráveis por vencer o prazo"
                    icon={FileQuestion}
                    tone="red"
                  />
                </div>
                <div className="grid gap-5 xl:grid-cols-[1.15fr_.85fr]">
                  <Panel
                    title="Situação dos termos aplicados"
                    subtitle="Status pela pasta Status Termos; faturados pelo Serviço Avulso"
                  >
                    <div className="h-[280px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={model.termStatusDistribution}
                          layout="vertical"
                          margin={{ top: 8, right: 38, left: 12, bottom: 8 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            horizontal={false}
                          />
                          <XAxis type="number" allowDecimals={false} />
                          <YAxis
                            type="category"
                            dataKey="name"
                            width={138}
                            tick={{ fontSize: 11 }}
                          />
                          <Tooltip content={<ChartTip />} />
                          <Bar isAnimationActive={false}
                            dataKey="value"
                            name="Termos"
                            radius={[0, 6, 6, 0]}
                          >
                            {model.termStatusDistribution.map((entry, index) => (
                              <Cell
                                key={entry.name}
                                fill={
                                  [
                                    COLORS.green,
                                    "#7C3AED",
                                    COLORS.yellow,
                                    COLORS.gray,
                                    COLORS.red,
                                    COLORS.blue2,
                                    COLORS.blue,
                                    COLORS.red,
                                  ][index]
                                }
                              />
                            ))}
                            <LabelList
                              dataKey="value"
                              position="right"
                              className="fill-slate-700 text-[11px]"
                            />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </Panel>
                  <Panel
                    title="Tempo até o faturamento"
                    subtitle="Notificação do Status Termos até a data do faturamento (só meses sem Serviço Avulso)"
                  >
                    <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-1 2xl:grid-cols-3">
                      <div className="rounded-xl bg-[#E7F0F6] p-4">
                        <p className="text-xs font-semibold text-slate-500">
                          Média de dias
                        </p>
                        <p className="mt-2 text-3xl font-bold text-[#102840]">
                          {brDecimal(model.termAverageNegotiationDays)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-emerald-50 p-4">
                        <p className="text-xs font-semibold text-emerald-700">
                          Em até 10 dias
                        </p>
                        <p className="mt-2 text-3xl font-bold text-emerald-900">
                          {brNumber(model.termDashboardNegotiatedOnTime)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-red-50 p-4">
                        <p className="text-xs font-semibold text-red-700">
                          Após 10 dias
                        </p>
                        <p className="mt-2 text-3xl font-bold text-red-900">
                          {brNumber(model.termDashboardNegotiatedLate)}
                        </p>
                      </div>
                    </div>
                    <div className="mt-5">
                      <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                        <span>Faturamentos dentro do prazo</span>
                        <strong>
                          {brPercent(
                            model.termDashboardNegotiated
                              ? model.termDashboardNegotiatedOnTime /
                                  model.termDashboardNegotiated
                              : 0,
                          )}
                        </strong>
                      </div>
                      <Progress
                        value={
                          model.termDashboardNegotiated
                            ? (model.termDashboardNegotiatedOnTime /
                                model.termDashboardNegotiated) *
                              100
                            : 0
                        }
                        className="h-3 [&_[data-slot=progress-indicator]]:bg-emerald-600"
                      />
                    </div>
                  </Panel>
                </div>
              </section>

              {model.termCommissionSummary.total > 0 ? (
                <section
                  className="space-y-3 rounded-lg border border-[#102840]/15 bg-[#E7F0F6]/50 p-4"
                  aria-labelledby="terms-commission-title"
                  data-commission-forecast
                >
                  <div>
                    <h2 id="terms-commission-title" className="text-base font-bold text-[#102840]">
                      Previsão da Comissão
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Decisão semanal da Comissão (arquivo DIM PREVISTO) · é uma previsão do que ela vai fazer, sem valores
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    {[
                      ["Termos no arquivo", model.termCommissionSummary.total, "text-[#102840]"],
                      ["Faturar", model.termCommissionSummary.faturar, "text-emerald-700"],
                      ["Não faturar", model.termCommissionSummary.naoFaturar, "text-red-700"],
                      ["Cancelados", model.termCommissionSummary.cancelados, "text-slate-700"],
                      ["Reincidentes", model.termCommissionSummary.reincidentes, "text-amber-700"],
                    ].map(([label, value, tone]) => (
                      <div key={String(label)} className="rounded-md border border-slate-200 bg-white p-3" data-commission-card>
                        <p className="text-xs font-semibold text-slate-500">{label}</p>
                        <p className={`text-2xl font-bold tabular-nums ${tone}`}>{brNumber(Number(value))}</p>
                      </div>
                    ))}
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-md border border-slate-200 bg-white p-3 text-xs">
                      <p className="mb-1.5 font-semibold text-slate-600">Status da Comissão</p>
                      {model.termCommissionSummary.porStatus.map((item) => (
                        <div key={item.status} className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-600">{item.status}</span>
                          <span className="font-bold tabular-nums text-[#102840]">{brNumber(item.total)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="rounded-md border border-slate-200 bg-white p-3 text-xs">
                      <p className="mb-1.5 font-semibold text-slate-600">Motivos de não faturar</p>
                      {model.termCommissionSummary.porMotivo.slice(0, 8).map((item) => (
                        <div key={item.motive} className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-600">{item.motive}</span>
                          <span className="font-bold tabular-nums text-[#102840]">{brNumber(item.total)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3" data-commission-request>
                    {[
                      ["Para faturar (Comissão disse que vai)", model.termCommissionToBill.length, "text-emerald-700"],
                      ["Aguardando comparecimento (+10 dias)", model.termCommissionAwaiting.length, "text-amber-700"],
                      ["Sem status", model.termCommissionNoStatus.length, "text-slate-700"],
                    ].map(([label, value, tone]) => (
                      <div key={String(label)} className="rounded-md border border-slate-200 bg-white p-3">
                        <p className="text-xs font-semibold text-slate-500">{label}</p>
                        <p className={`text-2xl font-bold tabular-nums ${tone}`}>{brNumber(Number(value))}</p>
                      </div>
                    ))}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 border-[#102840]/20 bg-white text-xs text-[#102840] hover:bg-[#DBE4EC]"
                    onClick={() => void exportCommissionRequestExcel()}
                    disabled={exportingExcel}
                    aria-label="Baixar Excel para enviar à Comissão"
                    data-commission-excel
                  >
                    {exportingExcel ? <RefreshCw className="animate-spin" /> : <FileSpreadsheet />}
                    {exportingExcel ? "Gerando Excel..." : "Baixar Excel para a Comissão"}
                  </Button>
                  <p className="text-xs text-slate-500" data-commission-placed>
                    No painel (período e filtros atuais), a Comissão colocou em caixinha termos que estavam sem status ou
                    aguardando: {brNumber(model.termCommissionPlaced.awaiting)} em aguardando comparecimento,{" "}
                    {brNumber(model.termCommissionPlaced.cancelled)} cancelados e{" "}
                    {brNumber(model.termCommissionPlaced.notBilling)} que não faturam. Termo já faturado não muda.
                  </p>
                </section>
              ) : null}

              <section className="space-y-3" aria-labelledby="terms-billable-title">
                <div>
                  <h2
                    id="terms-billable-title"
                    className="text-base font-bold text-[#102840]"
                  >
                    Fila faturável e previsão
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Termos ainda não faturados e sem isenção · vencer o prazo de
                    10 dias não tira o termo da fila, só torna a ação mais urgente
                  </p>
                </div>
                <div
                  className="dashboard-kpi-grid grid gap-3"
                  data-cards={month === "all" ? "5" : "6"}
                >
                  <KpiCard
                    label="Total faturáveis"
                    value={brNumber(model.termDashboardBillableQueue)}
                    note="Aguardando ou Sem Status, sem isenção · fila de ação completa"
                    icon={CircleDollarSign}
                    tone="green"
                    detail={
                      <div className="space-y-1.5 text-xs">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-600">
                            Já liberados para faturar
                          </span>
                          <span className="shrink-0 font-bold text-emerald-700 tabular-nums">
                            {brNumber(model.termBillableReleased)}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-600">
                            Ainda no prazo · liberam depois
                          </span>
                          <span className="shrink-0 font-bold text-[#102840] tabular-nums">
                            {brNumber(model.termBillableWithinDeadline)}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-600">
                            Reincidentes · só com aval da gerência
                          </span>
                          <span
                            className="shrink-0 font-bold text-amber-700 tabular-nums"
                            data-total-recurrent
                          >
                            {brNumber(model.termRecurrence.terms)}
                          </span>
                        </div>
                        <p className="border-t border-slate-200/80 pt-1.5 leading-relaxed text-slate-500">
                          Os três cards ao lado somam este total
                        </p>
                      </div>
                    }
                    action={
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 w-full border-emerald-200 bg-emerald-50 text-xs text-emerald-800 hover:bg-emerald-100"
                        onClick={() => void exportBillableTermsExcel()}
                        disabled={
                          exportingExcel || !model.termDashboardBillableQueue
                        }
                        aria-label="Baixar Excel da fila faturável completa"
                      >
                        {exportingExcel ? (
                          <RefreshCw className="animate-spin" />
                        ) : (
                          <FileSpreadsheet />
                        )}
                        {exportingExcel ? "Gerando Excel..." : "Baixar Excel"}
                      </Button>
                    }
                  />
                  <KpiCard
                    label="Faturáveis futuros"
                    value={brNumber(model.termBillableWithinDeadline)}
                    note={`Ainda no prazo de comparecimento · ${brCurrency(model.termBillableWithinDeadlineForecast)} projetados`}
                    icon={Hourglass}
                    tone="blue"
                    detail={
                      <div className="space-y-1.5 text-xs">
                        <p className="leading-relaxed text-slate-600">
                          Nenhum deles pode ser cobrado hoje. Entram em
                          “Liberados para faturar” quando os 10 dias vencerem,
                          salvo se o cliente comparecer e negociar antes.
                        </p>
                      </div>
                    }
                    action={
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 w-full border-[#102840]/20 bg-[#E7F0F6] text-xs text-[#102840] hover:bg-[#DBE4EC]"
                        onClick={() => void exportUpcomingTermsExcel()}
                        disabled={
                          exportingExcel || !model.termBillableWithinDeadline
                        }
                        aria-label="Baixar Excel dos termos ainda no prazo"
                      >
                        {exportingExcel ? (
                          <RefreshCw className="animate-spin" />
                        ) : (
                          <FileSpreadsheet />
                        )}
                        {exportingExcel ? "Gerando Excel..." : "Baixar Excel"}
                      </Button>
                    }
                  />
                  <KpiCard
                    label="Liberados para faturar"
                    value={brNumber(model.termBillableReleased)}
                    note={`Fora do prazo de comparecimento · ${brCurrency(model.termBillableReleasedForecast)} projetados`}
                    icon={CheckCircle2}
                    tone="green"
                    detail={
                      <div className="space-y-1.5 text-xs">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-600">
                            Vencidos · passaram dos 10 dias
                          </span>
                          <span className="shrink-0 font-bold text-red-700 tabular-nums">
                            {brNumber(model.termBillableExpired)}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-600">
                            Sem status · sem prazo correndo
                          </span>
                          <span className="shrink-0 font-bold text-amber-700 tabular-nums">
                            {brNumber(model.termBillableNoStatus)}
                          </span>
                        </div>
                        <p className="border-t border-slate-200/80 pt-1.5 leading-relaxed text-slate-500">
                          Sem os reincidentes, que dependem de aval
                        </p>
                      </div>
                    }
                    action={
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 w-full border-emerald-200 bg-emerald-50 text-xs text-emerald-800 hover:bg-emerald-100"
                        onClick={() => void exportReleasedTermsExcel()}
                        disabled={exportingExcel || !model.termBillableReleased}
                        aria-label="Baixar Excel dos termos liberados para faturar"
                      >
                        {exportingExcel ? (
                          <RefreshCw className="animate-spin" />
                        ) : (
                          <FileSpreadsheet />
                        )}
                        {exportingExcel ? "Gerando Excel..." : "Baixar Excel"}
                      </Button>
                    }
                  />
                  <KpiCard
                    label="Reincidentes faturáveis"
                    value={brNumber(model.termRecurrence.terms)}
                    icon={ShieldAlert}
                    tone="yellow"
                    detail={
                      <div className="space-y-1.5 text-xs" data-recurrence-detail>
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-600">Ativos</span>
                          <span
                            className="shrink-0 font-bold text-emerald-700 tabular-nums"
                            data-recurrence-active
                          >
                            {brNumber(model.termRecurrence.active)}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-600">Cortados</span>
                          <span
                            className="shrink-0 font-bold text-red-700 tabular-nums"
                            data-recurrence-cut
                          >
                            {brNumber(model.termRecurrence.cut)}
                          </span>
                        </div>
                        {model.termRecurrence.other ? (
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="text-slate-600">
                              Sem situação informada
                            </span>
                            <span
                              className="shrink-0 font-bold text-amber-700 tabular-nums"
                              data-recurrence-other
                            >
                              {brNumber(model.termRecurrence.other)}
                            </span>
                          </div>
                        ) : null}
                        <p className="border-t border-slate-200/80 pt-1.5 leading-relaxed text-slate-500">
                          {brNumber(model.termRecurrence.matriculas)} matrículas
                          · fora dos Liberados e dos Futuros
                        </p>
                      </div>
                    }
                    action={
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 w-full border-amber-200 bg-amber-50 text-xs text-amber-800 hover:bg-amber-100"
                        onClick={() => void exportRecurrentTermsExcel()}
                        disabled={exportingExcel || !model.termRecurrence.terms}
                        aria-label="Baixar Excel dos reincidentes faturáveis"
                      >
                        {exportingExcel ? (
                          <RefreshCw className="animate-spin" />
                        ) : (
                          <FileSpreadsheet />
                        )}
                        {exportingExcel ? "Gerando Excel..." : "Baixar Excel"}
                      </Button>
                    }
                  />
                  <KpiCard
                    label="Previsão de faturamento"
                    value={
                      model.termForecastCoveredCount
                        ? brCurrency(model.termDashboardBillableQueueForecast)
                        : "Sem base"
                    }
                    note="Cada faturável é projetado pela média dos já faturados da mesma irregularidade"
                    icon={TrendingUp}
                    tone="green"
                    detail={
                      <div className="space-y-1 text-xs text-slate-600">
                        <p>
                          {brNumber(model.termForecastCoveredCount)} faturáveis com referência
                          {model.termForecastMissingReferenceCount
                            ? ` · ${brNumber(model.termForecastMissingReferenceCount)} sem histórico comparável`
                            : ""}
                        </p>
                      </div>
                    }
                  />
                  {month === "all" ? null : (
                    <KpiCard
                      label="Faturáveis acumulados no ano"
                      value={brCurrency(model.termBillableYearTotal.value)}
                      note={`${brNumber(model.termBillableYearTotal.count)} termos por mês de aplicação · não usa o filtro de dia`}
                      icon={Gauge}
                      tone="green"
                      detail={
                        <div className="space-y-2 text-xs">
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="text-slate-600">
                              {model.termBillableEarlierMonthsLabel ||
                                "Nenhum mês anterior neste ano"}
                            </span>
                            <span className="shrink-0 font-bold text-[#102840] tabular-nums">
                              {brNumber(model.termBillableEarlierMonths.count)} ·{" "}
                              {brCurrency(model.termBillableEarlierMonths.value)}
                            </span>
                          </div>
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="text-slate-600">
                              {periodLabel}
                            </span>
                            <span className="shrink-0 font-bold text-[#102840] tabular-nums">
                              {brNumber(model.termBillableCurrentMonth.count)} ·{" "}
                              {brCurrency(model.termBillableCurrentMonth.value)}
                            </span>
                          </div>
                        </div>
                      }
                    />
                  )}
                </div>
                {model.termBillableByMonth.length ? (
                  <Panel
                    title="Faturáveis por mês de aplicação"
                    subtitle="Em que situação cada um está hoje · o prazo de 10 dias corre da notificação e só existe para Aguardando comparecimento; Sem Status não tem prazo a vencer"
                  >
                    <div className="mb-4 flex flex-wrap gap-2" data-no-print>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                        onClick={() => void exportBillableByMonthExcel()}
                        disabled={exportingExcel}
                        aria-label="Baixar Excel dos faturáveis por mês"
                      >
                        {exportingExcel ? (
                          <RefreshCw className="animate-spin" />
                        ) : (
                          <FileSpreadsheet />
                        )}
                        {exportingExcel
                          ? "Gerando Excel..."
                          : `Baixar Excel · ${brNumber(model.termBillableYearTotal.count)} termos`}
                      </Button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[620px] table-fixed border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-left text-xs font-bold uppercase tracking-[0.04em] text-slate-500">
                            <th className="w-[16%] py-2 pr-3">Mês</th>
                            <th className="py-2 pr-3 text-right">No prazo</th>
                            <th className="py-2 pr-3 text-right">Vencidos</th>
                            <th className="py-2 pr-3 text-right">Sem status</th>
                            <th className="py-2 pr-3 text-right">Reincidentes</th>
                            <th className="py-2 pr-3 text-right">Total</th>
                            <th className="py-2 text-right">Valor projetado</th>
                          </tr>
                        </thead>
                        <tbody>
                          {model.termBillableByMonth.map((item) => (
                            <tr
                              key={item.month}
                              className="border-b border-slate-100 tabular-nums"
                              data-current={item.month === month}
                            >
                              <td className="py-2 pr-3 font-bold text-[#102840]">
                                {monthLabel(item.month)}
                              </td>
                              <td className="py-2 pr-3 text-right text-slate-600">
                                {item.onTime ? brNumber(item.onTime) : "—"}
                              </td>
                              <td className="py-2 pr-3 text-right font-bold text-red-700">
                                {item.expired ? brNumber(item.expired) : "—"}
                              </td>
                              <td className="py-2 pr-3 text-right text-amber-700">
                                {item.noStatus ? brNumber(item.noStatus) : "—"}
                              </td>
                              <td className="py-2 pr-3 text-right text-slate-600">
                                {item.recurrent ? brNumber(item.recurrent) : "—"}
                              </td>
                              <td className="py-2 pr-3 text-right font-bold text-[#102840]">
                                {brNumber(item.count)}
                              </td>
                              <td className="py-2 text-right text-slate-600">
                                {brCurrency(item.value)}
                              </td>
                            </tr>
                          ))}
                          <tr className="tabular-nums" data-total-row>
                            <td className="py-2 pr-3 text-xs font-bold uppercase tracking-[0.04em] text-slate-500">
                              Total
                            </td>
                            <td className="py-2 pr-3 text-right font-bold text-slate-700">
                              {brNumber(
                                model.termBillableByMonth.reduce(
                                  (sum, item) => sum + item.onTime,
                                  0,
                                ),
                              )}
                            </td>
                            <td className="py-2 pr-3 text-right font-bold text-red-700">
                              {brNumber(
                                model.termBillableByMonth.reduce(
                                  (sum, item) => sum + item.expired,
                                  0,
                                ),
                              )}
                            </td>
                            <td className="py-2 pr-3 text-right font-bold text-amber-700">
                              {brNumber(
                                model.termBillableByMonth.reduce(
                                  (sum, item) => sum + item.noStatus,
                                  0,
                                ),
                              )}
                            </td>
                            <td className="py-2 pr-3 text-right font-bold text-slate-700">
                              {brNumber(
                                model.termBillableByMonth.reduce(
                                  (sum, item) => sum + item.recurrent,
                                  0,
                                ),
                              )}
                            </td>
                            <td className="py-2 pr-3 text-right font-bold text-[#102840]">
                              {brNumber(model.termBillableYearTotal.count)}
                            </td>
                            <td className="py-2 text-right font-bold text-[#102840]">
                              {brCurrency(model.termBillableYearTotal.value)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </Panel>
                ) : null}
              </section>
              <TermBillingMatrixPanel
                title="Mês de aplicação × mês de faturamento (21 a 20)"
                subtitle="Visão complementar: cada mês de faturamento considera do dia 21 do mês anterior ao dia 20 do mês indicado, respeitando os 10 dias para comparecimento do cliente"
                heading="Mês de aplicação / mês de faturamento — de 21 a 20"
                example="Exemplo: fev/26 considera faturamentos de 21/01/2026 a 20/02/2026."
                matrix={{
                  columns: model.termCycleColumns,
                  rows: model.termCycleRows,
                  columnTotals: model.termCycleColumnTotals,
                  totals: model.termCycleTotals,
                }}
                exporting={exportingExcel}
                onExport={(bucket) => void exportTermCycleExcel(bucket)}
              />
              <div className="grid gap-5">
                <Panel
                  title="Motivos de Isenção"
                  subtitle="Uma O.S. por motivo principal; Nome Genérico, Social, situação da ligação e os termos que a comissão já respondeu que não faturam não se duplicam"
                >
                  <div className="h-[210px] sm:h-[230px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={model.termNonBillableReasons}
                        margin={{ top: 26, right: 18, left: -12, bottom: 4 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="name"
                          interval={0}
                          height={52}
                          tick={{ fontSize: 11 }}
                          tickLine={false}
                        />
                        <YAxis allowDecimals={false} />
                        <Tooltip content={<ChartTip />} />
                        <Bar isAnimationActive={false}
                          dataKey="value"
                          name="O.S."
                          fill={COLORS.red}
                          radius={[6, 6, 0, 0]}
                          maxBarSize={86}
                        >
                          <LabelList
                            dataKey="value"
                            position="top"
                            className="fill-slate-700 text-[11px]"
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-500">
                    Inclui Nome Genérico, categoria com variação de
                    Social, ligação Desativada, Inativa ou Provisória e os
                    termos que a comissão já respondeu que não faturam
                    (lista fixa do painel).
                  </p>
                </Panel>
                <Panel
                  title="Fila de ação dos termos"
                  subtitle="Aguardando vencidos primeiro, depois Sem Status e maiores prazos · mostra até 15 O.S.; o card Faturáveis conta a fila completa"
                >
                  <div className="overflow-hidden rounded-xl border border-slate-200 [&_[data-slot=table-container]]:overflow-x-hidden">
                  <Table className="table-fixed text-[12px] sm:text-[13px]">
                    <TableHeader className="bg-slate-50/90">
                      <TableRow>
                        <TableHead className="w-[17%] whitespace-normal text-[10px] font-bold uppercase tracking-[0.06em] text-[#102840]">
                          O.S. / matrícula
                        </TableHead>
                        <TableHead className="w-[17%] whitespace-normal text-[10px] font-bold uppercase tracking-[0.06em] text-[#102840]">
                          Cidade
                        </TableHead>
                        <TableHead className="w-[10%] whitespace-normal text-[10px] font-bold uppercase tracking-[0.06em] text-[#102840]">
                          Frente
                        </TableHead>
                        <TableHead className="w-[26%] whitespace-normal text-[10px] font-bold uppercase tracking-[0.06em] text-[#102840]">
                          Datas do processo
                        </TableHead>
                        <TableHead className="w-[22%] whitespace-normal text-[10px] font-bold uppercase tracking-[0.06em] text-[#102840]">
                          Situação e cobrança
                        </TableHead>
                        <TableHead className="w-[8%] text-center text-[10px] font-bold uppercase tracking-[0.06em] text-[#102840]">
                          Dias
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {model.termCases
                        .filter(
                          (row) =>
                            row.status === "Aguardando comparecimento" ||
                            row.status === "Sem Status",
                        )
                        .slice()
                        .sort(
                          (a, b) =>
                            Number(b.range === "Aguardando vencido") -
                              Number(a.range === "Aguardando vencido") ||
                            Number(b.status === "Sem Status") -
                              Number(a.status === "Sem Status") ||
                            (b.days ?? 0) - (a.days ?? 0),
                        )
                        .slice(0, 15)
                        .map((row) => (
                          <TableRow
                            key={row.key}
                            className="align-top even:bg-slate-50/45"
                          >
                            <TableCell className="whitespace-normal align-top">
                              <p className="font-bold text-[#102840]">
                                {row.os}
                              </p>
                              <p className="mt-1 break-all text-[11px] text-slate-500 tabular-nums">
                                {row.matricula || "Matrícula não informada"}
                              </p>
                            </TableCell>
                            <TableCell className="whitespace-normal align-top font-medium leading-snug text-slate-700">
                              {interiorCityLabel(row.city) || "—"}
                            </TableCell>
                            <TableCell className="whitespace-normal align-top">
                              <span className="inline-flex rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#102840] ring-1 ring-sky-100">
                                {row.front}
                              </span>
                            </TableCell>
                            <TableCell className="whitespace-normal align-top">
                              <div className="space-y-1 text-[11px] leading-tight text-slate-600">
                                <p>
                                  <span className="mr-1 font-semibold text-slate-400">
                                    Aplicação
                                  </span>
                                  {dateLabel(row.application)}
                                </p>
                                <p>
                                  <span className="mr-1 font-semibold text-slate-400">
                                    Notificação
                                  </span>
                                  {dateLabel(row.notification)}
                                </p>
                                <p>
                                  <span className="mr-1 font-semibold text-slate-400">
                                    Faturamento
                                  </span>
                                  {dateLabel(row.negotiation)}
                                </p>
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-normal align-top">
                              <div className="flex flex-col items-start gap-1.5">
                              <Badge
                                variant="outline"
                                className={`whitespace-normal text-center text-[10px] leading-tight ${
                                  row.range === "Aguardando vencido"
                                    ? "border-red-200 bg-red-50 text-red-700"
                                    : row.status === "Sem Status"
                                      ? "border-amber-200 bg-amber-50 text-amber-700"
                                      : "border-emerald-200 bg-emerald-50 text-emerald-700"
                                }`}
                              >
                                {row.range}
                              </Badge>
                              {row.nonBillable ? (
                                <Badge className="whitespace-normal bg-red-100 text-center text-[10px] leading-tight text-red-700 hover:bg-red-100">
                                  Isento · {row.nonBillableReason}
                                </Badge>
                              ) : (
                                <Badge className="whitespace-normal bg-emerald-100 text-center text-[10px] leading-tight text-emerald-700 hover:bg-emerald-100">
                                  Faturável
                                </Badge>
                              )}
                              </div>
                            </TableCell>
                            <TableCell className="text-center align-top text-base font-bold text-slate-900 tabular-nums">
                              {row.days ?? "—"}
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                  </div>
                  {!model.termCases.length ? (
                    <p className="py-10 text-center text-sm text-slate-500">
                      Nenhuma O.S. com os códigos 110013, 210013 ou 310013 foi
                      carregada para os filtros atuais.
                    </p>
                  ) : null}
                </Panel>
              </div>
            </TabsContent>
            {region === "leste" ? (
              <TabsContent value="cadastro-leste" className="space-y-5" data-no-print>
                <CadastroLestePanel groups={model.cadastroLeste} periodText={periodLabel} />
              </TabsContent>
            ) : null}
            {/* A Interior Leste não tem o Cadastro - VCG (Forms e equipes VCG de Rio Bonito). */}
            {region !== "leste" ? (
            <TabsContent
              value="vcg"
              className="space-y-5"
              data-print-section
              data-print-title="5. Cadastro e Venda VCG"
            >
              <div className="flex flex-col gap-4 rounded-2xl bg-[linear-gradient(135deg,#102840_0%,#176B9C_100%)] px-4 py-4 text-white sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div>
                  <h2 className="text-base font-bold sm:text-lg">
                    Painel de Produtividade e Resultados — VCG
                  </h2>
                  <p className="mt-1 text-xs text-white/75">
                    {month === "all"
                      ? "Todas as O.S. percorridas e todos os resultados desde 01/07/2026"
                      : `Somente O.S. percorridas e resultados de ${monthLabel(month)}`}
                  </p>
                </div>
                <div className="w-full sm:w-[190px]">
                  <p className="mb-1 text-[11px] font-semibold text-white/80">
                    Data
                  </p>
                  <Select
                    value={filters.vcgDay}
                    onValueChange={(value) => {
                      filtersTouchedRef.current = true;
                      setVcgDay(value);
                    }}
                  >
                    <SelectTrigger className="w-full border-white/25 bg-white text-slate-900">
                      <CalendarDays />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os dias</SelectItem>
                      {model.vcgDayOptions.map((day) => (
                        <SelectItem key={day} value={day}>
                          {dateLabel(parseDate(day))}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)]" data-vcg-top>
                <div className="grid content-start gap-3">
                  <KpiCard
                    label="O.S. percorridas"
                    value={brNumber(model.visited)}
                    note={`Finalizadas ou encerradas com ocorrência · ${month === "all" ? "todos os meses" : monthLabel(month)}`}
                    icon={ClipboardCheck}
                  />
                  <KpiCard
                    label="Resultados do Forms"
                    value={brNumber(model.results)}
                    note={`${brNumber(model.results)} respostas únicas pela Hora de conclusão · ${periodLabel}`}
                    icon={Target}
                    tone="green"
                  />
                  <KpiCard
                    label="Efetividade"
                    value={brPercent(model.effectiveness)}
                    note="Resultados do Forms / O.S. percorridas"
                    icon={Gauge}
                    tone="green"
                  />
                </div>
                  {/* Mesma leitura do card da aba de Vendas: o número grande é o
                      que entra no Total de vendas, e o detalhe o abre em
                      Faturadas + Social + Backlog e em Venda + Tratativa
                      cadastral, cada uma com a sua caixinha. */}
                  <KpiCard
                    label="Base Faturável"
                    value={brNumber(model.vcgFaturable)}
                    note={`apuradas no Forms + Field · ${periodLabel} · entra inteiro no Total de vendas`}
                    icon={CircleDollarSign}
                    tone="green"
                    detail={
                      <div className="space-y-1.5 text-xs">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-600">Faturadas</span>
                          <span className="shrink-0 font-bold text-emerald-700 tabular-nums">
                            {brNumber(model.vcgFaturableBilled)}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-600">Social</span>
                          <span className="shrink-0 font-bold text-amber-700 tabular-nums">
                            {brNumber(model.vcgFaturableSocial)}
                          </span>
                        </div>
                        {/* A troca de titularidade (27/10/2026) só aparece quando existe: a matrícula já tinha
                            hidrômetro antes da O.S. e o nome foi incluído ou modificado; não vai faturar. */}
                        {model.vcgFaturableOwnerChange ? (
                          <div
                            className="flex items-baseline justify-between gap-3"
                            data-owner-change-box
                          >
                            <span className="text-slate-600">Troca de titularidade</span>
                            <span className="shrink-0 font-bold text-slate-700 tabular-nums">
                              {brNumber(model.vcgFaturableOwnerChange)}
                            </span>
                          </div>
                        ) : null}
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-600">Backlog</span>
                          <span className="shrink-0 font-bold text-[#102840] tabular-nums">
                            {brNumber(model.vcgFaturableBacklog)}
                          </span>
                        </div>
                        <BacklogStages stages={model.vcgFaturableBacklogStages} />
                        <SocialSplitNote
                          split={model.vcgFaturableSocialSplit}
                          periodLabel={periodLabel}
                        />
                        <BilledSplitNote
                          split={model.vcgFaturableBilledSplit}
                          periodLabel={periodLabel}
                        />
                        <FaturableKinds kinds={model.vcgFaturableKindBoxes} />
                        <FaturableBacklogReasons
                          reasons={model.vcgFaturableBacklogReasons}
                        />
                      </div>
                    }
                    action={
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 w-full border-emerald-200 bg-emerald-50 text-xs text-emerald-800 hover:bg-emerald-100"
                        onClick={() => void exportFaturableMatriculasExcel()}
                        disabled={exportingExcel || !model.vcgFaturable}
                        aria-label="Baixar Excel das matrículas únicas faturáveis"
                      >
                        {exportingExcel ? (
                          <RefreshCw className="animate-spin" />
                        ) : (
                          <FileSpreadsheet />
                        )}
                        {exportingExcel ? "Gerando Excel..." : "Baixar Excel"}
                      </Button>
                    }
                  />
              </div>
              {provisionalEditor.pending.length ||
              provisionalEditor.edited.length ||
              provisionalEditor.unused.length ? (
                <div data-no-print>
                  <Panel
                    step="Venda faturável VCG"
                    title="Trocar a matrícula provisória pela real"
                    subtitle="As vendas VCG do Forms e do Field que ainda estão com matrícula 926… · a troca vale para todo mundo, em todas as abas"
                  >
                    <ProvisionalMatriculaEditor
                      pending={provisionalEditor.pending}
                      edited={provisionalEditor.edited}
                      unused={provisionalEditor.unused}
                      realSources={provisionalSales.realSources}
                      realOriginals={provisionalEditor.realOriginals}
                      message={matriculaEditMessage}
                      onSave={saveMatriculaEdit}
                      onUndo={undoMatriculaEdit}
                    />
                  </Panel>
                </div>
              ) : null}
              <div className="grid gap-5 xl:grid-cols-[1.35fr_.65fr]">
                <Panel
                  title="Produtividade e efetividade por equipe"
                  subtitle={
                    month === "all"
                      ? "Todos os meses desde 01/07/2026"
                      : `Somente ${monthLabel(month)}`
                  }
                >
                  <div className="h-[280px] sm:h-[320px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={model.teams}
                        margin={{ top: 28, right: 8, left: -20 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis
                          dataKey="team"
                          tick={{ fontSize: 10 }}
                          tickFormatter={(value) =>
                            value.replace(/^RIOVCGVENIN[ -]/, "Equipe ")
                          }
                        />
                        <YAxis yAxisId="count" tick={{ fontSize: 10 }} />
                        <YAxis
                          yAxisId="percent"
                          orientation="right"
                          domain={[0, 100]}
                          hide
                        />
                        <Tooltip content={<ChartTip />} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar isAnimationActive={false}
                          yAxisId="count"
                          dataKey="visited"
                          name="O.S. percorridas"
                          fill="#3B5A9A"
                        >
                          <LabelList
                            dataKey="visited"
                            position="top"
                            className="fill-slate-700 text-[10px]"
                          />
                        </Bar>
                        <Bar isAnimationActive={false}
                          yAxisId="count"
                          dataKey="results"
                          name="Resultados"
                          fill="#2A6B3D"
                        >
                          <LabelList
                            dataKey="results"
                            position="top"
                            className="fill-slate-700 text-[10px]"
                          />
                        </Bar>
                        <Line isAnimationActive={false}
                          yAxisId="percent"
                          type="linear"
                          dataKey="effectivenessPct"
                          name="Efetividade"
                          stroke="#E86C2C"
                          strokeWidth={2.5}
                          dot={{ r: 4, fill: "#E86C2C" }}
                        >
                          <LabelList
                            dataKey="effectivenessPct"
                            position="top"
                            formatter={(value) =>
                              `${brDecimal(Number(value ?? 0))}%`
                            }
                            className="fill-[#B94D1A] text-[10px]"
                          />
                        </Line>
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
                <Panel
                  title="Melhorias e faturáveis consolidados"
                  subtitle={
                    vcgDay === "all"
                      ? month === "all"
                        ? "Todos os meses · melhorias do Forms; faturáveis do Forms + Field"
                        : `${monthLabel(month)} · melhorias do Forms; faturáveis do Forms + Field`
                      : `${dateLabel(parseDate(vcgDay))} · melhorias do Forms; faturáveis do Forms + Field`
                  }
                >
                  {model.formServicesVisible.length ? (
                    <div className="space-y-4">
                      {groupFreeTextFormServices(model.formServicesVisible).map((item, _index, grouped) => {
                        const max = Math.max(
                          ...grouped.map((row) => row.value),
                          1,
                        );
                        return (
                          <div key={item.name}>
                            <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                              <span className="min-w-0 font-medium text-slate-700">
                                <span className="block">{item.name}</span>
                                {item.name === "Faturável" &&
                                item.uniqueMatriculas !== null ? (
                                  <span className="mt-0.5 block text-[10px] font-normal text-slate-500">
                                    {brNumber(model.vcgFaturableBilled)} faturadas · {brNumber(model.vcgFaturableSocial)} social ·{" "}
                                    {model.vcgFaturableOwnerChange
                                      ? `${brNumber(model.vcgFaturableOwnerChange)} troca de titularidade · `
                                      : ""}
                                    {brNumber(model.vcgFaturableBacklog)} backlog
                                  </span>
                                ) : null}
                              </span>
                              <strong className="text-sm text-slate-950">
                                {brNumber(item.value)}
                              </strong>
                            </div>
                            <Progress
                              value={(item.value / max) * 100}
                              className={`h-2.5 bg-slate-200 ${item.name === "Faturável" ? "[&_[data-slot=progress-indicator]]:bg-[#17A897]" : "[&_[data-slot=progress-indicator]]:bg-[#2E8B57]"}`}
                            />
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">
                      Nenhuma melhoria informada no Forms para o período.
                    </p>
                  )}
                </Panel>
              </div>
              {model.vcgCadastralTotal ? (
                <Panel
                  step="O que o time já converteu"
                  title="Verificação cadastral do VCG"
                  subtitle={`${brNumber(model.vcgCadastralTotal)} matrículas tocadas pelo VCG e localizadas na base comercial · retrato de hoje`}
                >
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                    <div className="min-w-0 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/80 to-white p-4 shadow-sm">
                      <p className="text-xs font-bold uppercase tracking-[0.04em] text-emerald-800">
                        Cadastro feito
                      </p>
                      <p className="mt-2 text-3xl font-bold tabular-nums text-emerald-700">
                        {brNumber(model.vcgCadastralDone)}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        {model.vcgCadastralTotal
                          ? `${((model.vcgCadastralDone / model.vcgCadastralTotal) * 100).toFixed(0)}% das tocadas`
                          : ""}
                      </p>
                      {model.vcgCadastralProven ? (
                        <p className="mt-2 border-t border-emerald-200/70 pt-2 text-xs leading-relaxed text-emerald-800">
                          <strong>
                            {brNumber(model.vcgCadastralProven)} com prova
                          </strong>{" "}
                          — o Field registrou nome genérico na visita e hoje
                          têm nome de verdade
                        </p>
                      ) : null}
                    </div>
                    <div className="min-w-0 rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50/80 to-white p-4 shadow-sm">
                      <p className="text-xs font-bold uppercase tracking-[0.04em] text-[#102840]">
                        Titularidade trocada
                      </p>
                      <p className="mt-2 text-3xl font-bold tabular-nums text-[#102840]">
                        {brNumber(model.vcgCadastralOwnerChange)}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        já tinham nome · só atualizadas
                      </p>
                    </div>
                    <div className="min-w-0 rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/80 to-white p-4 shadow-sm">
                      <p className="text-xs font-bold uppercase tracking-[0.04em] text-amber-800">
                        Cadastro pendente
                      </p>
                      <p className="mt-2 text-3xl font-bold tabular-nums text-amber-700">
                        {brNumber(model.vcgCadastralPending)}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        ainda com nome genérico
                      </p>
                    </div>
                    <div className="min-w-0 rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-4 shadow-sm">
                      <p className="text-xs font-bold uppercase tracking-[0.04em] text-slate-600">
                        A cidade, para comparar
                      </p>
                      <p className="mt-2 text-3xl font-bold tabular-nums text-slate-700">
                        {model.consultaClienteTotal
                          ? `${((model.consultaClienteWithoutRegistration / model.consultaClienteTotal) * 100).toFixed(0)}%`
                          : "—"}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        das {brNumber(model.consultaClienteTotal)} matrículas da
                        base estão sem cadastro
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-600">
                    A equipe só visita matrícula que precisa de cadastro, então
                    o toque do VCG serve de marcador: se a matrícula que ele
                    tocou hoje tem nome de cliente de verdade, o cadastro foi
                    feito. A troca de titularidade fica à parte: não se troca o
                    titular de um lote não cadastrado, então essas já tinham
                    nome e foram apenas atualizadas — contá-las como cadastro
                    novo inflaria a conversão. É a diferença entre “cadastro
                    feito” e a régua da cidade que mostra o efeito do trabalho.{" "}
                    Onde o Field registrou o nome na hora da visita, a
                    comparação deixa de ser inferência:{" "}
                    <strong>
                      nome genérico na O.S. e nome de verdade hoje é conversão
                      comprovada
                    </strong>
                    . Para o resto vale o retrato de hoje — a matrícula pode já
                    ter nascido cadastrada. Guardar um Consulta Cliente por mês
                    na pasta daria a data de cada conversão, inclusive das que
                    o Field não registrou.
                  </p>
                  {model.vcgCadastralByTeam.length > 1 ? (
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full min-w-[420px] text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-[0.04em] text-slate-500">
                            <th className="py-2 pr-3 font-bold">Equipe</th>
                            <th className="py-2 pr-3 text-right font-bold">
                              Tocadas
                            </th>
                            <th className="py-2 pr-3 text-right font-bold">
                              Com cadastro
                            </th>
                            <th className="py-2 text-right font-bold">%</th>
                          </tr>
                        </thead>
                        <tbody>
                          {model.vcgCadastralByTeam.map((item) => (
                            <tr
                              key={item.team}
                              className="border-b border-slate-100 last:border-0"
                            >
                              <td className="py-2 pr-3 font-medium text-slate-700">
                                {item.team}
                              </td>
                              <td className="py-2 pr-3 text-right tabular-nums text-slate-600">
                                {brNumber(item.total)}
                              </td>
                              <td className="py-2 pr-3 text-right font-bold tabular-nums text-emerald-700">
                                {brNumber(item.done)}
                              </td>
                              <td className="py-2 text-right tabular-nums text-slate-600">
                                {((item.done / item.total) * 100).toFixed(0)}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                  {model.vcgCadastralPending ? (
                    <div className="mt-4" data-no-print>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
                        onClick={() => void exportCadastralPendingExcel()}
                        disabled={exportingExcel}
                        aria-label="Baixar Excel das matrículas com cadastro pendente"
                      >
                        {exportingExcel ? (
                          <RefreshCw className="animate-spin" />
                        ) : (
                          <FileSpreadsheet />
                        )}
                        {exportingExcel
                          ? "Gerando Excel..."
                          : "Baixar as pendentes"}
                      </Button>
                    </div>
                  ) : null}
                </Panel>
              ) : null}
              <Panel
                title="Desempenho e efetividade por equipe"
                subtitle="O.S. percorridas, Exec, Exoc, resultados e efetividade"
              >
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Equipe</TableHead>
                      <TableHead className="text-right">O.S. percorridas</TableHead>
                      <TableHead className="text-right">Média O.S./dia</TableHead>
                      <TableHead className="text-right">Exec</TableHead>
                      <TableHead className="text-right">Exoc</TableHead>
                      <TableHead className="text-right">Resultados</TableHead>
                      <TableHead className="text-right">Efetividade</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {model.teams.map((row) => (
                      <TableRow key={row.team}>
                        <TableCell className="font-semibold text-[#102840]">
                          {row.team}
                        </TableCell>
                        <TableCell className="text-right">
                          {brNumber(row.visited)}
                        </TableCell>
                        <TableCell className="text-right">
                          {brNumber(row.averageDay)}
                        </TableCell>
                        <TableCell className="text-right">
                          {brNumber(row.exec)}
                        </TableCell>
                        <TableCell className="text-right">
                          {brNumber(row.exoc)}
                        </TableCell>
                        <TableCell className="text-right">
                          {brNumber(row.results)}
                        </TableCell>
                        <TableCell className="text-right">
                          {brPercent(row.effectiveness)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Panel>
            </TabsContent>
            ) : null}
            <TabsContent
              value="auditoria"
              className="space-y-5"
              data-print-exclude
            >
              <div className="dashboard-kpi-grid grid gap-3">
                <KpiCard
                  label="Arquivos lidos"
                  value={brNumber(store.files.length)}
                  note={`${brNumber(store.files.filter((file) => file.status === "ok").length)} reconhecidos`}
                  icon={FileCheck2}
                  tone="green"
                />
                <KpiCard
                  label="Linhas de atividades"
                  value={brNumber(store.activities.length)}
                  note={dateLabel(model.lastActivity)}
                  icon={Activity}
                />
                <KpiCard
                  label="Duplicidades de atividades"
                  value={brNumber(model.duplicates)}
                  note="Ignoradas pela chave da atividade/protocolo"
                  icon={FileQuestion}
                  tone="yellow"
                />
                <KpiCard
                  label="Faturáveis com desdobro"
                  value={brNumber(model.faturablesWithDesdobro)}
                  note="Coluna Serviço adicionais resposta preenchida · já contadas nas faturáveis e nas implantações"
                  icon={FileQuestion}
                  tone="green"
                />
                <KpiCard
                  label="Registros críticos inválidos"
                  value={brNumber(model.criticalInvalid)}
                  note="Data, recurso, status ou tipo ausente"
                  icon={AlertTriangle}
                  tone={model.criticalInvalid ? "red" : "green"}
                />
                <KpiCard
                  label="Faturamento Termos"
                  value={brNumber(store.termBilling.length)}
                  note="Usado só nos meses sem Serviço Avulso"
                  icon={CircleDollarSign}
                  tone="green"
                />
                <KpiCard
                  label="Status Termos"
                  value={brNumber(store.termStatus.length)}
                  note="Situações e notificações"
                  icon={ClipboardCheck}
                />
                <KpiCard
                  label="Comissão Termos"
                  value={brNumber(store.termCommission.length)}
                  note="Decisão semanal da Comissão"
                  icon={ClipboardCheck}
                />
                <KpiCard
                  label="Histórico Jan–Ago"
                  value={brNumber(model.termCasesFromReference)}
                  note={
                    model.termCasesFromReference
                      ? "Fonte: Termos de Janeiro a Agosto"
                      : "Arquivo Termos de Janeiro a Agosto não carregado"
                  }
                  icon={FileCheck2}
                  tone={model.termCasesFromReference ? "green" : undefined}
                />
              </div>
              <Panel
                title="Por que uma implantação não consta como faturada"
                subtitle={`${periodLabel} · cada implantação finalizada sem faturamento é procurada na base bruta de faturamento, sem nenhum filtro`}
              >
                {model.billingReconciliationSummary.length ? (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Frente</TableHead>
                          <TableHead>Motivo</TableHead>
                          <TableHead className="text-right">
                            Implantações
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {model.billingReconciliationSummary.map((item) => (
                          <TableRow key={`${item.front}|${item.reason}`}>
                            <TableCell className="font-semibold whitespace-nowrap">
                              {item.front}
                            </TableCell>
                            <TableCell>{item.reason}</TableCell>
                            <TableCell className="text-right tabular-nums">
                              {brNumber(item.count)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Todas as implantações finalizadas do período estão
                    conciliadas com o faturamento.
                  </p>
                )}
                <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                  A lista matrícula por matrícula, com departamento, tipo de
                  solicitação, ocorrência e rubrica da linha encontrada, está na
                  aba <strong>Conciliacao_Faturamento</strong> do Excel.
                </p>
              </Panel>
              <Panel
                title="Conferência de coerência"
                subtitle={`${periodLabel} · valores exibidos comparados com a soma de seus componentes`}
              >
                <div className="mb-4 grid gap-3 lg:grid-cols-[auto_1fr] lg:items-center">
                  <Badge
                    className={
                      model.consistencyChecks.every((check) => check.ok)
                        ? "w-fit bg-emerald-100 text-emerald-800 hover:bg-emerald-100"
                        : "w-fit bg-red-100 text-red-800 hover:bg-red-100"
                    }
                  >
                    {model.consistencyChecks.every((check) => check.ok) ? (
                      <CheckCircle2 />
                    ) : (
                      <AlertTriangle />
                    )}
                    {model.consistencyChecks.every((check) => check.ok)
                      ? "Todos os fechamentos conferem"
                      : "Há indicadores para revisar"}
                  </Badge>
                  <p className="text-xs leading-relaxed text-slate-500 lg:text-right">
                    Serviço Avulso: <strong>{model.serviceAvulsoSourceFiles.join(", ") || "não localizado"}</strong>
                    {` · ${brNumber(model.serviceAvulsoSelectedRows)} linhas mantidas`}
                    {model.serviceAvulsoIgnoredRows
                      ? ` · ${brNumber(model.serviceAvulsoIgnoredRows)} linhas de cópias/snapshots ignoradas`
                      : " · nenhuma cópia sobreposta"}
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Indicador</TableHead>
                        <TableHead className="text-right">Exibido</TableHead>
                        <TableHead className="text-right">Recalculado</TableHead>
                        <TableHead>Critério</TableHead>
                        <TableHead>Situação</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {model.consistencyChecks.map((check) => (
                        <TableRow key={check.indicator}>
                          <TableCell className="font-semibold text-[#102840]">
                            {check.indicator}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {brNumber(check.displayed)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {brNumber(check.recalculated)}
                          </TableCell>
                          <TableCell className="min-w-[280px] text-slate-500">
                            {check.criterion}
                          </TableCell>
                          <TableCell>
                            <Badge
                              className={
                                check.ok
                                  ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100"
                                  : "bg-red-100 text-red-800 hover:bg-red-100"
                              }
                            >
                              {check.ok ? <CheckCircle2 /> : <XCircle />}
                              {check.ok ? "Coerente" : `Diferença ${brNumber(check.difference)}`}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </Panel>
              <Panel
                title="Auditoria da atualização"
                subtitle="Classificação automática pela estrutura das colunas"
              >
                <div className="mb-4 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                  <p className="text-xs text-slate-500">
                    Última atividade:{" "}
                    <strong>{dateLabel(model.lastActivity)}</strong> · Último
                    Forms: <strong>{dateLabel(model.lastForms)}</strong>
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full sm:w-auto"
                    onClick={exportAudit}
                  >
                    <Download />
                    Exportar auditoria
                  </Button>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Arquivo</TableHead>
                      <TableHead>Base identificada</TableHead>
                      <TableHead className="text-right">Linhas</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Observação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {store.files.map((file, index) => (
                      <TableRow key={`${file.name}-${index}`}>
                        <TableCell
                          className="max-w-[380px] truncate font-medium"
                          title={file.name}
                        >
                          {file.name}
                        </TableCell>
                        <TableCell>{file.kind}</TableCell>
                        <TableCell className="text-right">
                          {brNumber(file.rows)}
                        </TableCell>
                        <TableCell>
                          {file.status === "ok" ? (
                            <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                              <CheckCircle2 />
                              Reconhecido
                            </Badge>
                          ) : file.status === "warning" ? (
                            <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">
                              <AlertTriangle />
                              Revisar
                            </Badge>
                          ) : (
                            <Badge className="bg-red-100 text-red-800 hover:bg-red-100">
                              <XCircle />
                              Erro
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-slate-500">
                          {file.note}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Panel>
            </TabsContent>
          </Tabs>
        ) : null}
      </div>
      {showBackToTop ? (
        <Button
          type="button"
          size="icon"
          className="fixed right-4 bottom-4 z-50 size-11 rounded-full bg-[#102840] text-white shadow-lg hover:bg-[#0B1E30] sm:right-6 sm:bottom-6"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Voltar ao topo"
          title="Voltar ao topo"
          data-no-print
        >
          <ArrowUp className="size-5" />
        </Button>
      ) : null}
      <footer className="border-t border-slate-200 bg-white px-3 py-4 text-center text-xs text-slate-500 sm:px-5">
        <p>
          Painel Executivo {regionLabel} · atualização local por Excel/CSV ·
          critérios consolidados dos três dashboards Power BI
        </p>
        <p className="mt-1 font-semibold text-slate-400">
          Desenvolvido por AnalistaFJP
        </p>
      </footer>
    </main>
  );
}

// O painel de cada região só renderiza de novo por conta própria (estado dele ou ao aparecer/sumir): trocar de região
// não refaz as contas do painel que já estava pronto.
const MemoRegionDashboard = memo(RegionDashboard);
