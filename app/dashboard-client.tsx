"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUp,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FileQuestion,
  Filter,
  FolderOpen,
  Gauge,
  Lightbulb,
  MapPin,
  RefreshCw,
  SearchCheck,
  Target,
  TrendingUp,
  UploadCloud,
  Users,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Legend,
  Line,
  LineChart,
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
    showDirectoryPicker?: () => Promise<LocalDirectoryHandle>;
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
  | "Acompanhamento Termos"
  | "Atendimento"
  | "Cadastro"
  | "Termos Referência"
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
  attendance: Row[];
  cadastro: Row[];
  termReference: Row[];
  files: FileAudit[];
  loadedAt: Date | null;
  rootName: string;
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
  attendance: Row[];
  cadastro: Row[];
  termReference: Row[];
  files: FileAudit[];
};
type CacheMeta = {
  loadedAt: Date;
  rootName: string;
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
  connectionStatus: string;
  status: TermCaseStatus;
  billed: boolean;
  days: number | null;
  range: string;
  value: number;
  nonBillable: boolean;
  nonBillableReason: string;
  // true quando nenhum export diário de Atividades continha esta O.S. e o
  // caso só existe porque a planilha "Total de Termos" carregada preencheu
  // a lacuna — ver buildTermCases.
  fromReference: boolean;
};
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
  value: number;
};
type ClosedImplantationRecord = Omit<RealizedImplantationRecord, "row">;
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
  attendance: [],
  cadastro: [],
  termReference: [],
  files: [],
  loadedAt: null,
  rootName: "",
};
const COLORS = {
  blue: "#0B3B66",
  blue2: "#2F75B5",
  cyan: "#17C7B5",
  green: "#2E8B57",
  yellow: "#F2B134",
  red: "#C0392B",
  gray: "#94A3B8",
};
const DASHBOARD_TAB_CLASS =
  "dashboard-navigation-item min-h-12 w-full whitespace-normal rounded-xl px-2 py-2.5 text-xs leading-tight font-semibold text-slate-600 sm:px-4 sm:text-sm hover:-translate-y-0.5 hover:bg-slate-50 hover:text-[#0B3B66] data-[state=active]:-translate-y-px data-[state=active]:border-[#0B3B66]/10 data-[state=active]:bg-gradient-to-r data-[state=active]:from-[#0B3B66] data-[state=active]:to-[#146B88] data-[state=active]:text-white data-[state=active]:shadow-[0_8px_20px_-10px_rgba(11,59,102,0.9)] [&_svg]:box-content [&_svg]:size-4 [&_svg]:rounded-lg [&_svg]:bg-slate-100 [&_svg]:p-1.5 data-[state=active]:[&_svg]:bg-white/15";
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
const METAS: Record<
  string,
  { venda: number; implantacao: number; termos: number }
> = {
  "2026-08": { venda: 234, implantacao: 422, termos: 430 },
};
const OTHER_CHANNEL_SERVICES = new Set(
  [
    '117002 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - ASFALTO',
    "117081 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA SOCIAL - BLOCO/PARALELO",
    "117076 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA SOCIAL - TERRA",
    '117045 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - BLOCO/PARALELO',
    "117006 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA - MEDIÇÃO INDIVIDUALIZADA",
  ].map(norm),
);
const OTHER_CHANNEL_SERVICE_CODES = new Set([
  "117002",
  "117081",
  "117076",
  "117045",
  "117006",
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
] as const;
const INTERIOR_CITY_LABELS = INTERIOR_CITY_ZONES.map(({ city }) => city);
const EXCLUDED_ATTENDANCE_USERS = [
  "ELBA SILVA GREGORIO",
  "BEATRIZ TAVARES MAGALHAES",
  "YANDRA DA SILVA FLOR",
];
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
  vcgDay: "all",
};

function norm(value: unknown) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .toUpperCase();
}
function standardSalesCategory(value: unknown): SalesCategory {
  const category = norm(value);
  if (!category) return "Categoria não definida";
  if (category.includes("SOCIAL")) return "Social";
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
  "ATUALIZACAO REALIZADA", "CATEGORIA", "CATEGORIA ATUAL",
  "CATEGORIA DA LIGACAO", "CATEGORIA LIGACAO", "CHAVE ATIVIDADE", "CIDADE",
  "CLIENTE", "COD PROTOCOLO ORIGEM", "COD ZONA", "CODIGO DA ZONA",
  "CODIGO DESCRICAO", "CODIGO PROTOCOLO ORIGEM", "D CADASTRO CIDADE",
  "DAT NEGOCIACAO", "DAT NOTIFICACAO", "DATA", "DATA DA NEGOCIACAO",
  "DATA DA NOTIFICACAO", "DATA DE ENCERRAMENTO", "DATA ENCERRAMENTO",
  "DATA ENCERRAMENTO DATA", "DATA FORMULARIO", "DATA NEGOCIACAO",
  "DATA NOTIFICACAO", "DEPARTAMENTO", "DESC SITUACAO",
  "DESCRICAO DO SERVICO", "DT ENCERRAMENTO", "EQUIPE", "HORA CONCLUSAO",
  "HORA DA CONCLUSAO", "HORA DE CONCLUSAO", "ID", "ID ATIVIDADE",
  "ID DA ATIVIDADE", "LOCALIDADE", "MATRICULA", "MELHORIA REALIZADA",
  "N DA LIGACAO", "N DA SOLICITACAO", "N LIGACAO", "N O S", "NOM CLIENTE",
  "NOME CLIENTE", "NOME DA LOCALIDADE", "NOME DEPARTAMENTO",
  "NOME DO CLIENTE", "NOME DO INQUILINO", "NOME DO PROPRIETARIO",
  "NOME DO PROPRIETARIO OU INQUILINO", "NOME DO SOLICITANTE", "NUM LIGACAO",
  "NUMERO", "NUMERO DA SOLICITACAO", "NUMERO LIGACAO", "NUMERO OS",
  "OCORRENCIA ENCERRAMENTO", "RECURSO", "REFERENCIA DE LEITURA", "RESULTADO",
  "RUBRICA", "SERVICO", "SERVICO ADICIONAIS RESPOSTA", "SERVICO REALIZADO",
  "SERVICOS ADICIONAIS RESPOSTA", "SIT TERMO", "SITUACAO",
  "RESPOSTA ADICIONAL POSTERIOR JSON", "BODY ADICIONAL EXECUTADO",
  "SITUACAO DO TERMO", "SITUACAO LIGACAO", "STATUS", "STATUS DA ATIVIDADE",
  "TIPO", "TIPO DE ATIVIDADE", "TIPO DE MUDANCA", "TIPO DE SOLICITACAO",
  "TIPO SITUACAO", "TOTAL", "USUARIO EMITIU O S", "VAL TOTAL", "VALOR",
  "VALOR DO SERVICO", "VALOR PARCELA", "VALOR SERVICO", "VALOR SERVICO NUM",
  "VALOR TOTAL", "ZONA",
]);
// As colunas que carregam o código do termo (ver termServiceResponse) são,
// em duas delas, blobs inteiros de JSON ou XML com o histórico da
// atividade — guardá-las por completo em cada linha custaria mais memória
// do que todo o resto da base junta. Só três regras leem essas colunas
// (appliedTermFront, isTermService e isTermVcg) e todas procuram apenas
// estes marcadores, então é só isso que fica guardado. Uma coluna sem
// nenhum deles vira null, o que também faz val() pular direto para a
// próxima quando a linha traz o código em outra coluna.
const TERM_SERVICE_COLUMN_KEYS = new Set([
  "SERVICO ADICIONAIS RESPOSTA",
  "SERVICOS ADICIONAIS RESPOSTA",
  "RESPOSTA ADICIONAL POSTERIOR JSON",
  "BODY ADICIONAL EXECUTADO",
]);
const TERM_SERVICE_MARKERS = /110013|210013|310013|RIOVCGEXTIN/g;
function termServiceMarkers(value: unknown) {
  const found = norm(value).match(TERM_SERVICE_MARKERS);
  return found ? [...new Set(found)].join(" ") : null;
}
function normalizedRow(
  row: Record<string, unknown>,
  file: string,
  sheet: string,
  path: string,
  fileModified: number,
): Row {
  const output: Row = {
    __FILE: file,
    __SHEET: sheet,
    __PATH: path,
    __FILE_MODIFIED: fileModified,
  };
  Object.entries(row).forEach(([key, value]) => {
    const normalizedKey = norm(key);
    if (!NORMALIZED_ROW_KEEP_KEYS.has(normalizedKey)) return;
    output[normalizedKey] = TERM_SERVICE_COLUMN_KEYS.has(normalizedKey)
      ? termServiceMarkers(value)
      : value;
  });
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
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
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
function monthStartLabel(key: string) {
  const [year, month] = key.split("-").map(Number);
  return month && year
    ? new Date(year, month - 1, 1).toLocaleDateString("pt-BR")
    : key;
}
function dateLabel(date: Date | null) {
  return date ? date.toLocaleDateString("pt-BR") : "—";
}
const CLOSED_IMPLANTATION_STORAGE_VERSION = 1;
const CLOSED_IMPLANTATION_STORAGE_PREFIX =
  "painel-executivo-interior:implantacoes-fechadas";
function isClosedMonth(value: string, now = new Date()) {
  return /^\d{4}-\d{2}$/.test(value) && value < monthKey(now);
}
function closedImplantationStorageKey(rootName: string) {
  return `${CLOSED_IMPLANTATION_STORAGE_PREFIX}:${norm(rootName) || "PASTA"}`;
}
function loadClosedImplantationSnapshots(rootName: string) {
  if (typeof window === "undefined" || !rootName)
    return {} as ClosedImplantationSnapshots;
  try {
    const raw = window.localStorage.getItem(
      closedImplantationStorageKey(rootName),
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
function saveClosedImplantationSnapshots(
  rootName: string,
  snapshots: ClosedImplantationSnapshots,
) {
  if (typeof window === "undefined" || !rootName) return;
  try {
    window.localStorage.setItem(
      closedImplantationStorageKey(rootName),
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
): ImplantationBillingStatus {
  if (saved === "Faturada" || current === "Faturada") return "Faturada";
  if (saved === "Backlog" && current && current !== "Backlog") return current;
  return saved;
}
function mergeClosedImplantationSnapshot(
  snapshot: ClosedImplantationSnapshot,
  currentRecords: ClosedImplantationRecord[],
): ClosedImplantationSnapshot {
  const currentByKey = new Map(
    currentRecords.map((record) => [record.key, record]),
  );
  let changed = false;
  const records = snapshot.records.map((saved) => {
    const current = currentByKey.get(saved.key),
      status = closedImplantationStatus(saved.status, current?.status),
      value =
        status === "Faturada"
          ? current?.status === "Faturada"
            ? current.value
            : saved.value
          : 0;
    if (status === saved.status && value === saved.value) return saved;
    changed = true;
    return { ...saved, status, value };
  });
  return changed
    ? { ...snapshot, updatedAt: new Date().toISOString(), records }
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
  if (has("NUM_LIGACAO") && has("CIDADE")) return "Cadastro";
  return "Não reconhecido";
}

function resolveTermSourceKind(rows: Row[], path: string): SourceKind {
  const folders = path.split("/").slice(0, -1).map(norm);
  if (folders.some((folder) => folder === "FATURAMENTO TERMOS"))
    return "Faturamento Termos";
  if (folders.some((folder) => folder === "STATUS TERMOS"))
    return "Status Termos";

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
const PARSER_VERSION = 12;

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
    attendance: [],
    cadastro: [],
    termReference: [],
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
  const service = norm(val(row, "DESCRIÇÃO DO SERVIÇO")),
    location = norm(val(row, "LOCALIDADE")),
    user = norm(val(row, "USUÁRIO EMITIU O.S.")),
    serviceCode = service.match(/^\d{6}/)?.[0] ?? "";
  return (
    norm(val(row, "OCORRENCIA_ENCERRAMENTO", "Ocorrência Encerramento")) ===
      "0 EXECUTADO" &&
    text(row, "Nº LIGAÇÃO", "Numero Ligacao", "NUM_LIGACAO") !== "" &&
    (OTHER_CHANNEL_SERVICES.has(service) ||
      OTHER_CHANNEL_SERVICE_CODES.has(serviceCode)) &&
    isInteriorCity(location) &&
    !EXCLUDED_ATTENDANCE_USERS.includes(user)
  );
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

async function parseSelectedFile(
  input: SelectedFile,
  XLSX: NonNullable<Window["XLSX"]>,
): Promise<CachedFileData> {
  const parsed = emptyCachedFile(input);
  const file = input.file;
  const normalizedFileName = norm(file.name);
  // Um export "Total de Termos" é uma planilha de Atividades como qualquer
  // outra pelas colunas — "Tipo de Atividade", "Status da Atividade",
  // "Recurso" — mas é uma curadoria manual, feita fora do fluxo diário, que
  // cobre um ano inteiro de termos de uma vez. Tratada como Atividades
  // normal ela inflaria Venda/Implantação/SLA com 2 mil e tantas linhas
  // repetidas; por isso o nome do arquivo tira essa planilha do caminho de
  // classificação por colunas antes de chegar em classifyRows, e suas
  // linhas seguem só para store.termReference — usadas exclusivamente para
  // completar, em buildTermCases, os termos que os exports diários (em
  // formatos antigos) não capturam. Ver a seção sobre isso no README.
  const isTermReferenceFile = normalizedFileName.startsWith("TOTAL DE TERMOS");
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
    const wb = XLSX.read(await file.arrayBuffer(), {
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
    });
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
      for (let headerRow = 0; headerRow <= 30; headerRow += 1) {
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
            ? isOtherChannelAttendanceRow
            : undefined,
        );
        selectedRows = read.rows;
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
      if (selectedKind !== "Não reconhecido" && !recognized.has(selectedKind))
        recognized.set(selectedKind, {
          sheetName,
          rows: selectedRows,
          total: selectedRowsRead,
        });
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
      // Already narrowed to isOtherChannelAttendanceRow during the read
      // above, so nothing is filtered a second time here.
      if (kind === "Atendimento") appendRows(parsed.attendance, rows);
      if (kind === "Cadastro") appendRows(parsed.cadastro, rows);
      if (kind === "Termos Referência")
        appendRows(parsed.termReference, rows);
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
    attendance: [],
    cadastro: [],
    termReference: [],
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
    appendRows(next.attendance, cached.attendance);
    appendRows(next.cadastro, cached.cadastro);
    appendRows(next.termReference, cached.termReference ?? []);
    appendRows(next.files, cached.files);
  });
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
    !activityTeam(row).includes("VCG")
  )
    return "Serviços";
  return null;
}
// Só para linhas de "Termos Referência": o usuário já validou manualmente
// que toda linha dessa planilha é um termo de verdade, então aqui não se
// decide *se* é um termo (appliedTermFront faz isso para os exports diários,
// e não deve mudar — já validado mês a mês contra dados reais) — só *qual*
// frente. Isso importa porque, de 2.459 linhas de referência, 4 não
// passavam por appliedTermFront: 2 tinham "Paralisada" como status (não
// "Finalizada"/"Encerrada com Ocorrência") e outras 2 tinham o código
// 110013 aplicado por uma equipe "RIOVCGEXTIN" — barradas pelo
// `!activityTeam(row).includes("VCG")` acima, que existe para não
// classificar como Serviços um caso que já é VCG por outro motivo, mas que
// aqui descartava um 110013 genuinamente aplicado por uma equipe VCG.
function isInteriorTermReferenceRow(row: Row) {
  return isInteriorCity(activityCity(row));
}
function referenceTermFront(row: Row): "Serviços" | "VCG" {
  const extra = termServiceResponse(row);
  if (extra.includes("310013")) return "VCG";
  if (extra.includes("110013") || extra.includes("210013")) return "Serviços";
  // As duas linhas "Paralisada" não tinham nenhum dos códigos acima —
  // "Resposta Adicional Posterior JSON" veio vazio e o marcador procurado
  // em "Body Adicional Executado" não é um dos quatro reconhecidos — mas a
  // equipe (RIOVCGEXTIN) já denuncia a frente sem precisar do código.
  return activityTeam(row).includes("VCG") ? "VCG" : "Serviços";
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
function buildRealizedImplantationRecords(
  rows: Row[],
  billingByFrontConnection: Map<string, ImplantationBillingMatch>,
  serviceAvulsoByConnection: Map<string, number>,
  customerCandidatesByConnection: Map<string, CustomerNameCandidate[]>,
  cadastroCategoryByConnection: Map<string, string>,
  cadastroCityByConnection: Map<string, string>,
) {
  const realized = new Map<
    string,
    { row: Row; front: "Serviços" | "VCG"; connection: string }
  >();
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
  });
  return [...realized.entries()].map(([key, record]) => {
    const billing = billingByFrontConnection.get(key),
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
      social = norm(category).includes("SOCIAL"),
      customerCandidates =
        customerCandidatesByConnection.get(record.connection) ?? [],
      validCustomer = customerCandidates.find((item) =>
        isValidImplantationCustomerName(item.name),
      ),
      customer = validCustomer ?? customerCandidates[0] ?? {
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
            : validCustomer
              ? "Backlog"
              : "Clientes sem cadastro";
    return {
      key,
      period: monthKey(activityDate(record.row)),
      ...record,
      sourceFront: activityFront(record.row),
      city:
        activityCity(record.row) ||
        cadastroCityByConnection.get(record.connection) ||
        "Cidade não informada",
      team: activityTeam(record.row),
      activityDate: activityDate(record.row)?.toISOString() ?? "",
      category,
      customerName: customer.name,
      customerNameSource: customer.source,
      hasValidCustomerName: Boolean(validCustomer),
      status,
      value: billedByServiceAvulso
        ? (serviceAvulsoValue ?? 0)
        : billedByLegacy
          ? (billing?.value ?? 0)
          : 0,
    } satisfies RealizedImplantationRecord;
  });
}
function isNonBillableConnection(value: unknown) {
  const status = norm(value);
  return ["DESATIVADA", "INATIVA", "PROVISORIA"].some((pattern) =>
    status.includes(pattern),
  );
}
function buildTermCases(
  activities: Row[],
  statusRows: Row[],
  billingRows: Row[],
  // Uma planilha "Total de Termos" carregada pelo usuário: uma curadoria
  // manual que cobre um ano inteiro de termos de uma vez, usada só para
  // completar os casos que os exports diários (em formatos antigos, sem o
  // código do termo em nenhuma das colunas lidas) nunca capturaram. Ver
  // "Termos: preenchendo o que os arquivos antigos não têm" no README.
  referenceRows: Row[] = [],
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
    // referenceTermFront só decide qual frente, nunca recusa a linha.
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
  const sourceCoverageKey = (
    item: (typeof appliedCases)[number],
  ) => {
    const dates = item.appliedRows
      .map(activityDate)
      .filter(Boolean) as Date[];
    const applicationDate = dates.length
      ? new Date(Math.min(...dates.map(Number)))
      : null;
    return `${item.os}|${monthKey(applicationDate) || item.key}`;
  };

  // A referência histórica é autoritativa nos meses e O.S. que cobre.
  // Mantemos todas as aplicações distintas dela; o arquivo diário só
  // acrescenta uma O.S. quando aquele protocolo ainda não consta naquele
  // mês. Assim diferenças de dia entre exports não duplicam o histórico,
  // e meses novos continuam crescendo normalmente.
  const referenceCoverageKeys = new Set<string>();
  referenceRows.forEach((row, index) => {
    const item = toAppliedCase(row, index, true);
    if (!item) return;
    referenceCoverageKeys.add(sourceCoverageKey(item));
    appliedCases.push(item);
  });

  activities.forEach((row, index) => {
    const item = toAppliedCase(row, index, false);
    if (!item) return;
    if (referenceCoverageKeys.has(sourceCoverageKey(item))) return;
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

  const statusValue = (row: Row) =>
    norm(
      val(
        row,
        "Situação",
        "Situação do Termo",
        "Status",
        "TIPO_SITUACAO",
        "DESC_SITUACAO",
      ),
    );
  const statusPriority = (row: Row) => {
    const value = statusValue(row);
    if (value.includes("NEGOCI")) return 3;
    if (value.includes("CANCEL")) return 2;
    if (value.includes("AGUARD")) return 1;
    return 0;
  };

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
    const selectedStatus = statusItems.length
      ? statusItems
          .slice()
          .sort(
            (a, b) =>
              statusPriority(b) - statusPriority(a) ||
              Number(parseDate(val(b, "Data Negociação", "DAT_NEGOCIACAO"))) -
                Number(parseDate(val(a, "Data Negociação", "DAT_NEGOCIACAO"))),
          )[0]
      : null;
    const priority = selectedStatus ? statusPriority(selectedStatus) : 0;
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
    const front: "Serviços" | "VCG" = appliedRows.some(
      (row) =>
        (fromReference ? referenceTermFront(row) : appliedTermFront(row)) ===
        "VCG",
    )
      ? "VCG"
      : "Serviços";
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
      statusItems.find((row) =>
        isNonBillableConnection(val(row, "Situação Ligação")),
      ) ??
      selectedStatus ??
      statusItems[0];
    const connectionStatus = text(connectionRow, "Situação Ligação");
    const genericRequester = isGenericTermRequester(requester);
    const socialCategory = norm(category).includes("SOCIAL");
    const invalidConnection = isNonBillableConnection(connectionStatus);
    const nonBillableReason = genericRequester
      ? "Nome Genérico"
      : socialCategory
        ? "Categoria Social"
        : invalidConnection
          ? "Situação da ligação"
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
      connectionStatus,
      status,
      billed,
      days,
      range,
      value: negotiatedValues.length ? Math.max(...negotiatedValues) : 0,
      nonBillable: Boolean(nonBillableReason),
      nonBillableReason,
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
function deduplicateActivities(rows: Row[]) {
  const unique = new Map<string, Row>();
  rows.forEach((row) => unique.set(activityDedupKey(row), row));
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
    (regularCommercial || vcgSaleOnCommercialCode)
  );
}
function isVcgSale(row: Row) {
  const team = activityTeam(row),
    code = activityCode(row);
  return (
    VCG_TEAMS.includes(team) &&
    code === "313001" &&
    activityStatus(row) === "FINALIZADA"
  );
}
function isImplantation(row: Row) {
  return (
    activityType(row) === "LIGACAO DE AGUA" &&
    activityStatus(row) === "FINALIZADA" &&
    Boolean(connectionKey(implantationMatricula(row)))
  );
}
function implantationMatricula(row: Row) {
  return connectionKey(val(row, "Matrícula", "Matricula"));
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
// em ambas — ler apenas a primeira delas perdia 64 termos do ano. As três
// são consultadas e concatenadas, porque uma linha pode ter código em mais
// de uma sem que sejam os mesmos.
function termServiceResponse(row: Row) {
  return [
    norm(
      val(row, "Serviço adicionais resposta", "Servicos adicionais resposta"),
    ),
    norm(val(row, "Resposta Adicional Posterior JSON")),
    norm(val(row, "Body Adicional Executado")),
  ]
    .filter(Boolean)
    .join(" ");
}
function isTermService(row: Row) {
  const extra = termServiceResponse(row);
  return (
    isExecuted(row) &&
    (extra.includes("110013") || extra.includes("210013")) &&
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
  if (["14", "18"].includes(id) || ["103283264", "103283261"].includes(matricula))
    return "Ajuste de Endereço";
  if (!value) return "";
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
function termRecords(rows: Row[]): TermRecord[] {
  const grouped = new Map<string, Row[]>();
  rows.forEach((row) => {
    const os = termOsKey(
      val(row, "Nº O.S", "NUMERO_OS", "Número OS", "Numero OS"),
    );
    if (os) grouped.set(os, [...(grouped.get(os) ?? []), row]);
  });
  return [...grouped.entries()].map(([os, items]) => {
    const statusValue = (row: Row) =>
      norm(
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
    const priority = (row: Row) =>
      statusValue(row).includes("NEGOCI")
        ? 3
        : statusValue(row).includes("CANCEL")
          ? 2
          : statusValue(row).includes("AGUARD")
            ? 1
            : 0;
    const top = Math.max(...items.map(priority));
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
      matricula: text(items[0], "MATRICULA", "Matrícula", "NUM_LIGACAO"),
      notification,
      city: interiorCityFromRow(
        items.find((row) =>
          val(row, "CIDADE", "d_ Cadastro.CIDADE", "Localidade", "Zona"),
        ) ?? items[0],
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

function exportableRow(row: Row): Record<string, unknown> {
  const { __FILE, __SHEET, __PATH, __FILE_MODIFIED, ...data } = row;
  void __FILE_MODIFIED;
  return {
    "Arquivo de origem": __FILE ?? "",
    "Aba de origem": __SHEET ?? "",
    "Caminho de origem": __PATH ?? "",
    ...data,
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
function openFolderDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(FOLDER_DB, 2);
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
async function saveDirectoryHandle(handle: LocalDirectoryHandle) {
  const db = await openFolderDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(FOLDER_STORE, "readwrite");
    transaction.objectStore(FOLDER_STORE).put(handle, "dashboard-root");
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  db.close();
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
async function getCachedDashboard() {
  const db = await openFolderDb();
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
async function syncDashboardCache({
  write,
  remove,
  meta,
  clear = false,
}: {
  write: CachedFileData[];
  remove: string[];
  meta: CacheMeta;
  clear?: boolean;
}) {
  const db = await openFolderDb();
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
async function collectDirectoryFiles(
  directory: LocalDirectoryHandle,
  parentPath = "",
): Promise<SelectedFile[]> {
  const files: SelectedFile[] = [];
  for await (const entry of directory.values()) {
    const path = parentPath ? `${parentPath}/${entry.name}` : entry.name;
    if (entry.kind === "file")
      files.push({ file: await entry.getFile(), path });
    else files.push(...(await collectDirectoryFiles(entry, path)));
  }
  return files;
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

function KpiCard({
  label,
  value,
  note,
  detail,
  icon: Icon,
  tone = "blue",
  surface = "default",
}: {
  label: string;
  value: string;
  note: string;
  detail?: React.ReactNode;
  icon: typeof Activity;
  tone?: "blue" | "green" | "yellow" | "red";
  surface?: "default" | "services" | "vcg";
}) {
  const toneClass = {
    blue: "bg-[#EAF2F8] text-[#0B3B66]",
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
          <p className="dashboard-kpi-note mt-1 break-words text-xs leading-[1.45] text-slate-500">
            {note}
          </p>
          {detail ? (
            <div className="mt-4 border-t border-slate-200/80 pt-3">
              {detail}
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
function Panel({
  title,
  subtitle,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card
      className={`min-w-0 gap-4 overflow-hidden border-slate-200 py-0 shadow-none ${className}`}
    >
      <CardHeader className="min-w-0 border-b border-slate-100 px-4 py-4 sm:px-5">
        <CardTitle className="break-words text-sm leading-snug font-bold text-[#0B3B66]">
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
  return (
    <div className="rounded-lg border bg-white px-3 py-2 text-xs shadow-xl">
      <p className="mb-1 font-bold">{label}</p>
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

export default function DashboardClient() {
  const inputRef = useRef<HTMLInputElement>(null);
  const resetCacheOnInputRef = useRef(false);
  const filtersTouchedRef = useRef(false);
  const latestKnownMonthRef = useRef("");
  const [store, setStore] = useState<DataStore>(EMPTY);
  const [filters, setFilters] = useState(DEFAULT_EXECUTIVE_FILTERS);
  const [filterResetVersion, setFilterResetVersion] = useState(0);
  const { month, city, front, vcgDay } = filters;
  const setMonth = (value: string) =>
    setFilters((current) => ({ ...current, month: value }));
  const setCity = (value: string) =>
    setFilters((current) => ({ ...current, city: value }));
  const setFront = (value: string) =>
    setFilters((current) => ({ ...current, front: value }));
  const setVcgDay = (value: string) =>
    setFilters((current) => ({ ...current, vcgDay: value }));
  const [activeTab, setActiveTab] = useState("resumo");
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [savedFolder, setSavedFolder] = useState(false);
  const [cacheStatus, setCacheStatus] = useState("Abrindo dados salvos...");
  const [closedImplantationSnapshots, setClosedImplantationSnapshots] =
    useState<ClosedImplantationSnapshots>({});
  const [closedImplantationRoot, setClosedImplantationRoot] = useState("");
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    const updateBackToTopVisibility = () =>
      setShowBackToTop(window.scrollY > 480);

    updateBackToTopVisibility();
    window.addEventListener("scroll", updateBackToTopVisibility, {
      passive: true,
    });
    return () =>
      window.removeEventListener("scroll", updateBackToTopVisibility);
  }, []);

  function applyDataStore(next: DataStore) {
    setStore(next);
    setClosedImplantationSnapshots(
      loadClosedImplantationSnapshots(next.rootName),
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
  }

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [cached, handle] = await Promise.all([
          getCachedDashboard(),
          window.showDirectoryPicker
            ? getSavedDirectoryHandle()
            : Promise.resolve(null),
        ]);
        if (!active) return;
        if (cached.files.length) {
          const loadedAt =
            parseDate(cached.meta?.loadedAt) ?? new Date(Date.now());
          applyDataStore(
            combineCachedFiles(
              cached.files,
              loadedAt,
              cached.meta?.rootName ?? "Pasta selecionada",
            ),
          );
          setCacheStatus("Dados salvos abertos neste computador");
        } else {
          setCacheStatus("Pronto para conectar a pasta");
        }
        setSavedFolder(Boolean(handle));
        if (handle) {
          const permission = await handle.queryPermission?.({ mode: "read" });
          if (permission === "granted" && window.XLSX) {
            setCacheStatus("Verificando arquivos novos ou alterados...");
            await loadFiles(await collectDirectoryFiles(handle), {
              rootName: handle.name,
              background: true,
              existingCache: cached,
            });
            return;
          }
          if (cached.files.length)
            setCacheStatus("Dados salvos · clique em Atualizar para sincronizar");
        }
      } catch {
        if (active) setCacheStatus("Pronto para conectar a pasta");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // A restauração deve acontecer somente na montagem. loadFiles usa o
    // snapshot persistido obtido por este mesmo efeito.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
  ) {
    const XLSX = window.XLSX;
    if (!XLSX) {
      setMessage(
        "O leitor de Excel ainda está carregando. Aguarde alguns segundos e tente novamente.",
      );
      return;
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
      .filter(
        ({ file }) =>
          /\.(xlsx|xls|xlsm|csv|txt)$/i.test(file.name) &&
          !file.name.startsWith("~$"),
      );
    if (!selected.length) {
      setMessage("Nenhum Excel ou CSV válido foi encontrado na seleção.");
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const existing = options.resetCache
        ? { files: [] as CachedFileData[], meta: null, staleDropped: false }
        : (options.existingCache ?? (await getCachedDashboard()));
      const existingByPath = new Map(
        existing.files.map((cached) => [cached.path, cached]),
      );
      const rootName =
        options.rootName || existing.meta?.rootName || "Pasta selecionada";
      const loadedAt = new Date();
      let cacheWriteFailed = false;
      async function flushCacheBatch(
        write: CachedFileData[],
        remove: string[],
        clear = false,
      ) {
        try {
          await syncDashboardCache({
            write,
            remove,
            clear,
            meta: { loadedAt, rootName },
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
      const nextFiles: CachedFileData[] = [];
      let pendingWrite: CachedFileData[] = [];
      let reused = 0;
      let processed = 0;
      for (const [index, input] of selected.entries()) {
        const cached = existingByPath.get(input.path);
        const unchanged =
          cached &&
          cached.parserVersion === PARSER_VERSION &&
          cached.size === input.file.size &&
          cached.lastModified === input.file.lastModified;
        if (unchanged) {
          nextFiles.push(cached);
          reused += 1;
          continue;
        }
        // Shown during the automatic startup sync too, not just manual
        // updates. It used to sit on "Verificando arquivos novos ou
        // alterados..." for the whole run, so when a browser gave up
        // mid-way there was no way — for the user or for anyone reading a
        // screenshot of it — to tell which file it had reached.
        setCacheStatus(
          `Processando arquivo ${index + 1} de ${selected.length} · ${input.file.name}`,
        );
        const parsed = await parseSelectedFile(input, XLSX);
        nextFiles.push(parsed);
        pendingWrite.push(parsed);
        processed += 1;
        if (pendingWrite.length >= CACHE_WRITE_BATCH_SIZE) {
          await flushCacheBatch(pendingWrite, []);
          pendingWrite = [];
        }
      }
      const activePaths = new Set(nextFiles.map((cached) => cached.path));
      const removed = existing.files
        .filter((cached) => !activePaths.has(cached.path))
        .map((cached) => cached.path);
      await flushCacheBatch(pendingWrite, removed);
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
      const nothingChanged = processed === 0 && removed.length === 0;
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
    } catch {
      setMessage(
        "Não foi possível concluir a atualização. Os últimos dados salvos continuam disponíveis.",
      );
      setCacheStatus("Últimos dados salvos mantidos");
    } finally {
      setLoading(false);
    }
  }

  async function updateDashboard(changeFolder = false) {
    if (changeFolder) filtersTouchedRef.current = false;
    if (!window.showDirectoryPicker) {
      resetCacheOnInputRef.current = changeFolder;
      inputRef.current?.click();
      return;
    }
    try {
      let handle = changeFolder ? null : await getSavedDirectoryHandle();
      let selectedNewFolder = changeFolder;
      if (handle) {
        let permission = await handle.queryPermission?.({ mode: "read" });
        if (permission !== "granted")
          permission = await handle.requestPermission?.({ mode: "read" });
        if (permission !== "granted") {
          handle = null;
          selectedNewFolder = true;
        }
      }
      if (!handle) {
        handle = await window.showDirectoryPicker();
        await saveDirectoryHandle(handle);
        setSavedFolder(true);
        selectedNewFolder = true;
      }
      await loadFiles(await collectDirectoryFiles(handle), {
        resetCache: selectedNewFolder,
        rootName: handle.name,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setLoading(false);
      setMessage(
        "Não foi possível acessar a pasta gravada. Clique em Trocar pasta e autorize novamente.",
      );
    }
  }

  // O preparo das fontes depende somente dos arquivos carregados. Mantê-lo
  // separado impede que cada clique em mês, cidade, frente ou dia refaça os
  // cruzamentos mais pesados do painel.
  const prepared = useMemo(() => {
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
    const scopedActivities = deduplicateActivities(
      store.activities.filter((row) => isInteriorCity(activityCity(row))),
    );
    const scopedForms = deduplicateForms(store.forms);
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
    const namedServiceAvulsoRows = serviceAvulsoCandidates.filter((row) =>
      norm(row.__FILE).includes("SERVICO AVULSO"),
    );
    const serviceAvulsoPool = namedServiceAvulsoRows.length
      ? namedServiceAvulsoRows
      : serviceAvulsoCandidates;
    const latestServiceAvulsoFileByPeriod = new Map<
      string,
      { file: string; modified: number }
    >();
    serviceAvulsoPool.forEach((row) => {
      const period =
          referenceMonthKey(val(row, "Referencia de Leitura")) ||
          "SEM PERIODO",
        file = String(row.__FILE ?? "SEM ARQUIVO"),
        modified = numeric(row.__FILE_MODIFIED),
        current = latestServiceAvulsoFileByPeriod.get(period);
      if (
        !current ||
        modified > current.modified ||
        (modified === current.modified && file.localeCompare(current.file) > 0)
      )
        latestServiceAvulsoFileByPeriod.set(period, { file, modified });
    });
    const serviceAvulsoRows = serviceAvulsoPool.filter((row) => {
      const period =
          referenceMonthKey(val(row, "Referencia de Leitura")) ||
          "SEM PERIODO",
        selected = latestServiceAvulsoFileByPeriod.get(period);
      return selected?.file === String(row.__FILE ?? "SEM ARQUIVO");
    });
    const serviceAvulsoSourceFiles = [
      ...new Set(serviceAvulsoRows.map((row) => String(row.__FILE ?? ""))),
    ].filter(Boolean);
    const serviceAvulsoIgnoredRows = Math.max(
      0,
      serviceAvulsoCandidates.length - serviceAvulsoRows.length,
    );
    // store.attendance is already narrowed to this exact criteria at parse
    // time (see isOtherChannelAttendanceRow), so this filter is normally a
    // no-op pass over an already-tiny array — kept here anyway so a cache
    // entry saved by an older version of the parser (before that filter
    // existed) still produces the correct result instead of silently
    // including rows it never should have.
    const otherChannelRows = uniqueRows(
      store.attendance.filter(isOtherChannelAttendanceRow),
      attendanceKey,
    );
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
    implantationRowsByMonth.forEach((rows, period) => {
      closedImplantationCandidates.set(
        period,
        buildRealizedImplantationRecords(
          rows,
          billingByFrontConnection,
          serviceAvulsoByConnection,
          customerCandidatesByConnection,
          cadastroCategoryByConnection,
          cadastroCityByConnection,
        ).map(toClosedImplantationRecord),
      );
    });
    const allTermCases = buildTermCases(
      scopedActivities,
      store.termStatus,
      store.termBilling,
      store.termReference,
    );
    const termBillingCandidates = store.termBilling.filter(
      (row) => termBillingDate(row) && isInteriorCity(termBillingCity(row)),
    );
    const latestTermBillingSourceByPeriod = new Map<
      string,
      { source: string; modified: number }
    >();
    termBillingCandidates.forEach((row) => {
      const period = monthKey(termBillingDate(row)) || "SEM PERIODO",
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
    const scopedTermBillingRows = termBillingCandidates.filter((row) => {
      const period = monthKey(termBillingDate(row)) || "SEM PERIODO",
        selected = latestTermBillingSourceByPeriod.get(period),
        source = String(row.__PATH ?? row.__FILE ?? "SEM ARQUIVO");
      return selected?.source === source;
    });
    const termBillingSourceFiles = [
      ...new Set(scopedTermBillingRows.map((row) => String(row.__FILE ?? ""))),
    ].filter(Boolean);
    const termBillingIgnoredRows = Math.max(
      0,
      termBillingCandidates.length - scopedTermBillingRows.length,
    );
    const scopedTermsAll = termRecords(store.termStatus)
      .map((row) => ({
        ...row,
        city:
          row.city ||
          cadastroCityByConnection.get(connectionKey(row.matricula)) ||
          "",
      }))
      .filter((row) => !row.city || isInteriorCity(row.city));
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
      store.activities
        .map(activityDate)
        .filter(Boolean)
        .sort((a, b) => Number(b) - Number(a))[0] ?? null;
    const lastForms =
      scopedForms
        .map(formDate)
        .filter(Boolean)
        .sort((a, b) => Number(b) - Number(a))[0] ?? null;
    const criticalInvalid = store.activities.filter(
      (row) =>
        !activityDate(row) ||
        !activityTeam(row) ||
        !activityStatus(row) ||
        !activityType(row),
    ).length;
    const duplicates = Math.max(
      0,
      store.activities.length - deduplicateActivities(store.activities).length,
    );
    return {
      cadastroCityByConnection,
      cadastroCategoryByConnection,
      customerCandidatesByConnection,
      scopedActivities,
      scopedForms,
      implantationFrontsByConnection,
      implantationDatesByFrontConnection,
      serviceAvulsoRows,
      serviceAvulsoSourceFiles,
      serviceAvulsoIgnoredRows,
      otherChannelRows,
      eligibleBillingRows,
      billingByFrontConnection,
      serviceAvulsoByConnection,
      closedImplantationCandidates,
      allTermCases,
      scopedTermBillingRows,
      termBillingSourceFiles,
      termBillingIgnoredRows,
      scopedTermsAll,
      months,
      monthOptions,
      cityOptions,
      frontOptions,
      lastActivity,
      lastForms,
      criticalInvalid,
      duplicates,
    };
  }, [store]);

  useEffect(() => {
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
      );
      if (merged !== existing) {
        next[key] = merged;
        changed = true;
      }
    });
    if (!changed) return;
    saveClosedImplantationSnapshots(store.rootName, next);
    const updateTimer = window.setTimeout(
      () => setClosedImplantationSnapshots(next),
      0,
    );
    return () => window.clearTimeout(updateTimer);
  }, [
    closedImplantationRoot,
    closedImplantationSnapshots,
    prepared,
    store.rootName,
  ]);

  const model = useMemo(() => {
    const {
      cadastroCityByConnection,
      cadastroCategoryByConnection,
      customerCandidatesByConnection,
      scopedActivities,
      scopedForms,
      implantationFrontsByConnection,
      implantationDatesByFrontConnection,
      serviceAvulsoRows,
      serviceAvulsoSourceFiles,
      serviceAvulsoIgnoredRows,
      otherChannelRows,
      eligibleBillingRows,
      billingByFrontConnection,
      serviceAvulsoByConnection,
      allTermCases,
      scopedTermBillingRows,
      termBillingSourceFiles,
      termBillingIgnoredRows,
      scopedTermsAll,
      months,
      monthOptions,
      cityOptions,
      frontOptions,
      lastActivity,
      lastForms,
      criticalInvalid,
      duplicates,
    } = prepared;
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
          (front === "all" || record.sourceFront === front),
      ) ?? [];
    const activities = scopedActivities.filter(
      (row) =>
        (month === "all" || monthKey(activityDate(row)) === month) &&
        (city === "all" || norm(activityCity(row)) === norm(city)) &&
        (front === "all" || activityFront(row) === front),
    );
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
    const generalForms = scopedForms.filter(
      (row) =>
        (month === "all" || monthKey(formDate(row)) === month) &&
        (city === "all" || norm(resolvedFormCity(row)) === norm(city)) &&
        (front === "all" || front.includes("VCG")) &&
        VCG_TEAMS.includes(formTeam(row)) &&
        (formDate(row)?.getTime() ?? 0) >= VCG_START_DATE.getTime(),
    );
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
    const terms = scopedTermsAll.filter(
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
    const termCases = termCasesAllPeriods.filter(
      (row) => month === "all" || monthKey(row.application) === month,
    );

    const commercialRows = activities.filter(isCommercialSale),
      vcgSaleRows = activities.filter(isVcgSale),
      vcgDaySaleRows = vcgActivities.filter(isVcgSale);
    const commercial = commercialRows.length;
    const generalValidForms = generalForms.filter((row) => formType(row));
    const generalFaturableForms = generalValidForms.filter(
      (row) => formType(row) === "Faturável",
    );
    const validForms = forms.filter((row) => formType(row));
    const faturableForms = validForms.filter(
      (row) => formType(row) === "Faturável",
    );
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
    const vcgFaturable = new Set([
      ...vcgFaturableOsKeys,
      ...vcgFaturableFormKeys,
    ]).size;
    const otherRows = otherChannelRows.filter((row) => {
      const key = monthKey(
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
      const location = norm(val(row, "LOCALIDADE"));
      return (
        (month === "all" || key === month) &&
        (city === "all" || location === norm(city))
      );
    });
    const otherSales = otherRows.length;
    const salesTotal = commercial + vcgSales;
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
    const commercialSalesRecords: SalesRecord[] = commercialRows.map(
      (row, index) => {
        const connection = connectionKey(
          val(row, "Matrícula", "Matricula", "NUM_LIGACAO", "Nº Ligação"),
        );
        return {
          key: `COMERCIAL|${activityId(row) || index}`,
          channel: "Venda comercial",
          team: activityTeam(row) || "Equipe não informada",
          city:
            activityCity(row) ||
            cadastroCityByConnection.get(connection) ||
            "Cidade não informada",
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
        city:
          text(item.row, "Cidade", "CIDADE", "Localidade", "LOCALIDADE") ||
          cadastroCityByConnection.get(connection) ||
          "Cidade não informada",
        category: rowCategory(item.row, connection),
      };
    });
    const otherSalesRecords: SalesRecord[] = otherRows.map((row, index) => {
      const connection = connectionKey(
        val(row, "Nº LIGAÇÃO", "Numero Ligacao", "NUM_LIGACAO"),
      );
      return {
        key: `OUTROS|${attendanceKey(row) || index}`,
        channel: "Outros canais",
        team: "Outros canais",
        city:
          text(row, "LOCALIDADE", "Localidade", "CIDADE", "Cidade") ||
          cadastroCityByConnection.get(connection) ||
          "Cidade não informada",
        category: rowCategory(row, connection),
      };
    });
    const countedSalesRecords = [
      ...commercialSalesRecords,
      ...faturableSalesRecords,
    ];
    const salesRecords = [
      ...countedSalesRecords,
      ...otherSalesRecords,
    ];
    const rankedSales = (
      records: SalesRecord[],
      field: "team" | "city" | "channel",
    ) => {
      const totals = new Map<string, number>();
      records.forEach((record) => {
        const label = record[field];
        totals.set(label, (totals.get(label) ?? 0) + 1);
      });
      return [...totals.entries()]
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
    };
    const salesByTeam = rankedSales(countedSalesRecords, "team").slice(0, 10);
    const salesByCity = rankedSales(countedSalesRecords, "city").slice(0, 10);
    const salesByFront = rankedSales(salesRecords, "channel");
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
    const avgSalesDay = finalizedDays ? salesTotal / finalizedDays : 0;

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
    const billingServices = billingMetrics(
      consolidatedBilling.filter((record) => record.front === "Serviços"),
    );
    const billingVcg = billingMetrics(
      consolidatedBilling.filter((record) => record.front === "VCG"),
    );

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
      return (
        selectedFronts
          .flatMap(
            (item) =>
              implantationDatesByFrontConnection.get(
                `${item}|${connection}`,
              ) ?? [],
          )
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

    // A coorte de um mês encerrado fica fixa. Registros acrescentados depois
    // do fechamento não entram; um caso já fechado só pode sair do Backlog ou
    // se tornar Faturada, nunca voltar a aumentar o Backlog daquele mês.
    const currentRealizedBillingRecords = buildRealizedImplantationRecords(
        currentImplRows,
        billingByFrontConnection,
        serviceAvulsoByConnection,
        customerCandidatesByConnection,
        cadastroCategoryByConnection,
        cadastroCityByConnection,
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
              };
            })
          : currentRealizedBillingRecords,
      realizedBillingMetrics = (records: typeof realizedBillingRecords) => ({
        billed: records.filter((record) => record.status === "Faturada").length,
        social: records.filter(
          (record) => record.status === "Não faturada — Social",
        ).length,
        backlog: records.filter(
          (record) => record.status === "Backlog",
        ).length,
        withoutRegistration: records.filter(
          (record) => record.status === "Clientes sem cadastro",
        ).length,
        value: records.reduce(
          (sum, record) =>
            sum + (record.status === "Faturada" ? record.value : 0),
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
      realizedSocial = realizedBillingTotal.social,
      realizedBacklog = realizedBillingTotal.backlog,
      realizedWithoutRegistration = realizedBillingTotal.withoutRegistration,
      realizedBilledValue = realizedBillingTotal.value,
      vcgUnbilledReviewRecords = realizedBillingRecords
        .filter(
          (record) =>
            record.front === "VCG" &&
            ["Backlog", "Clientes sem cadastro"].includes(record.status),
        )
        .sort(
          (a, b) =>
            a.status.localeCompare(b.status) ||
            activityCity(a.row).localeCompare(activityCity(b.row)) ||
            a.connection.localeCompare(b.connection),
        );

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
      termDashboardNegotiatedWithoutBilling = termCases.filter(
        (row) => !row.billed && row.status === "Negociado",
      ),
      termDashboardCancelled = termCases.filter(
        (row) => !row.billed && row.status === "Cancelado",
      ),
      termDashboardWaiting = termCases.filter(
        (row) => !row.billed && row.status === "Aguardando comparecimento",
      ),
      termDashboardWaitingOnTime = termDashboardWaiting.filter(
        (row) => row.range === "Aguardando no prazo",
      ),
      termDashboardWaitingExpired = termDashboardWaiting.filter(
        (row) => row.range === "Aguardando vencido",
      ),
      termDashboardNoStatus = termCases.filter(
        (row) => !row.billed && row.status === "Sem Status",
      ),
      termDashboardNonBillable = termCases.filter(
        (row) => !row.billed && row.nonBillable,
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
    const termAverageBilledValue = termDashboardNegotiated.length
      ? termDashboardAppliedBilledValue / termDashboardNegotiated.length
      : 0;
    const termDashboardBillableQueueForecast =
      termDashboardBillableQueue.length * termAverageBilledValue;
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
      const os =
          termBillingOs(row) ||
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
      termBilledAppliedEarlierMonths = 0,
      termBilledAppliedEarlierValue = 0,
      termBilledWithoutApplication = 0;
    termBillingByOs.forEach((item, os) => {
      const billingMonth = monthKey(termBillingDate(item.row)),
        applicationMonth = termApplicationMonthByOs.get(os);
      if (!applicationMonth || !billingMonth) {
        termBilledWithoutApplication += 1;
        return;
      }
      if (applicationMonth < billingMonth) {
        termBilledAppliedEarlierMonths += 1;
        termBilledAppliedEarlierValue += item.value;
        return;
      }
      termBilledAppliedSameMonth += 1;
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
    // sido faturado só depois, e há casos marcados como faturados sem data
    // de negociação registrada. Sem isso os dois números parecem o mesmo
    // indicador dando resultados diferentes.
    const termAppliedBilledLaterMonth = termCases.filter(
      (row) =>
        row.billed &&
        row.application &&
        row.negotiation &&
        monthKey(row.application) !== monthKey(row.negotiation),
    ).length;
    const termAppliedBilledWithoutDate = termCases.filter(
      (row) => row.billed && (!row.application || !row.negotiation),
    ).length;
    const termNegotiationDays = termDashboardNegotiated
      .map((row) => row.days)
      .filter((days): days is number => days !== null);
    const termAverageNegotiationDays = termNegotiationDays.length
      ? termNegotiationDays.reduce((sum, days) => sum + days, 0) /
        termNegotiationDays.length
      : 0;
    const termStatusDistribution = [
      { name: "Faturados", value: termDashboardNegotiated.length },
      {
        name: "Negociados sem faturamento",
        value: termDashboardNegotiatedWithoutBilling.length,
      },
      { name: "Cancelados", value: termDashboardCancelled.length },
      { name: "Aguardando no prazo", value: termDashboardWaitingOnTime.length },
      {
        name: "Aguardando vencidos",
        value: termDashboardWaitingExpired.length,
      },
      { name: "Sem Status", value: termDashboardNoStatus.length },
    ];
    const termNonBillableReasons = [
      "Nome Genérico",
      "Categoria Social",
      "Situação da ligação",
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
          origin: "Dados reais — atualização dinâmica",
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
        // A situação atual da O.S. define uma única coluna. Casos
        // genéricos, sociais ou com ligação inativa continuam sinalizados
        // como isentos nos indicadores próprios, mas não podem esconder uma
        // mudança posterior para Sem Status, Aguardando ou Faturado.
        const cancelledOrExempt = applicationRows.filter(
          (row) => !row.billed && row.status === "Cancelado",
        ).length;
        const waiting = applicationRows.filter(
          (row) =>
            !row.billed &&
            row.status === "Aguardando comparecimento",
        ).length;
        const noStatus =
          applicationRows.length -
          billedRows.length -
          cancelledOrExempt -
          waiting;
        return {
          applicationMonth,
          values,
          billed: billedRows.length,
          cancelledOrExempt,
          noStatus: Math.max(0, noStatus),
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
        cancelledOrExempt:
          totals.cancelledOrExempt + row.cancelledOrExempt,
        noStatus: totals.noStatus + row.noStatus,
        waiting: totals.waiting + row.waiting,
        total: totals.total + row.total,
      }),
      {
        billed: 0,
        cancelledOrExempt: 0,
        noStatus: 0,
        waiting: 0,
        total: 0,
      },
    );
    // Os totais permanecem derivados das bases carregadas; não há ajuste
    // histórico fixo na visão operacional.
    const adjustedAppliedEnabled = false;
    const appliedVcg = termCases.filter(
      (row) => row.front === "VCG",
    ).length;
    const appliedTotal = termCases.length;
    // Quantos dos casos acima só existem porque a planilha "Total de Termos"
    // preencheu uma O.S. que nenhum export diário de Atividades capturou —
    // ver buildTermCases. Mostrado na Auditoria para deixar claro que parte
    // do total não vem dos arquivos mensais.
    const termCasesFromReference = termCasesAllPeriods.filter(
      (row) => row.fromReference,
    ).length;

    const trend = [...months]
      .sort()
      .slice(-8)
      .map((key) => {
        const rows = scopedActivities.filter(
          (row) => monthKey(activityDate(row)) === key,
        );
        return {
          month: monthLabel(key),
          Vendas:
            rows.filter(isCommercialSale).length +
            rows.filter(isVcgSale).length,
          Implantações:
            implantationMeasure(
              rows.filter(
                (row) =>
                  isImplantation(row) && activityFront(row) === "Serviços",
              ),
            ) +
            implantationMeasure(
              rows.filter(
                (row) =>
                  isImplantation(row) && activityFront(row).includes("VCG"),
              ),
            ),
          Termos:
            rows.filter(isTermService).length + rows.filter(isTermVcg).length,
        };
      });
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
    const consistencyChecks = [
      {
        indicator: "Total de vendas",
        displayed: salesTotal,
        recalculated: commercial + vcgSales,
        criterion: "Venda comercial + Faturável; Outros Canais fica fora",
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
        criterion: "Faturadas + Social + Backlog + clientes sem cadastro",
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
        criterion: "Respostas Faturável; matrículas repetidas ficam visíveis à parte",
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
      {
        indicator: "Situação dos termos",
        displayed: termCases.length,
        recalculated: termStatusDistribution.reduce(
          (sum, item) => sum + item.value,
          0,
        ),
        criterion:
          "Faturados + negociados sem faturamento + cancelados + aguardando + sem status",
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
    const goals = month === "all" ? null : (METAS[month] ?? null);
    return {
      monthOptions,
      cityOptions,
      frontOptions,
      vcgDayOptions,
      terms,
      commercial,
      vcgSales,
      vcgFaturable,
      vcgFaturableOs: vcgFaturableOsKeys.size,
      vcgFaturableForms: vcgFaturableFormKeys.size,
      vcgFaturableFormRecords,
      vcgFaturableOverlap,
      otherSales,
      salesTotal,
      salesByTeam,
      salesByCity,
      salesByFront,
      implServices,
      implVcg,
      implantationTotal,
      avgImplServicesDay,
      avgImplVcgDay,
      avgSalesDay,
      termServices: appliedTotal - appliedVcg,
      termVcg: appliedVcg,
      termsProduced: appliedTotal,
      adjustedAppliedEnabled,
      billed,
      notBilled,
      billedValue,
      billedFromOtherMonths,
      billedFromOtherMonthsValue,
      billedValueSource: serviceAvulsoAvailableForPeriod
        ? "Serviço Avulso"
        : "Faturamento de implantações",
      serviceAvulsoSourceFiles,
      serviceAvulsoIgnoredRows,
      serviceAvulsoSelectedRows: serviceAvulsoRows.length,
      billingServices,
      billingVcg,
      realizedBilled,
      realizedSocial,
      realizedBacklog,
      realizedWithoutRegistration,
      realizedBilledValue,
      realizedBillingServices,
      realizedBillingVcg,
      monthlyClosureApplied: Boolean(closedImplantationSnapshot),
      vcgUnbilledReviewRecords,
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
      termDashboardWaiting: termDashboardWaiting.length,
      termDashboardWaitingOnTime: termDashboardWaitingOnTime.length,
      termDashboardWaitingExpired: termDashboardWaitingExpired.length,
      termDashboardNoStatus: termDashboardNoStatus.length,
      termDashboardNonBillable: termDashboardNonBillable.length,
      termDashboardBillableQueue: termDashboardBillableQueue.length,
      termDashboardBillableQueueForecast,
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
      termAppliedBilledLaterMonth,
      termAppliedBilledWithoutDate,
      termBillingSourceFiles,
      termBillingIgnoredRows,
      termAppliedAndNegotiatedSameMonth,
      termAverageNegotiationDays,
      termStatusDistribution,
      termNonBillableReasons,
      termMatrixColumns,
      termMatrixRows,
      termMatrixColumnTotals,
      termMatrixTotal,
      termCycleColumns,
      termCycleRows,
      termCycleColumnTotals,
      termCycleTotals,
      termManualHistoryEnabled,
      termCasesFromReference,
      trend,
      byCity,
      teams,
      formServices,
      formServicesVisible: formServices
        .filter((item) => item.name !== "Ajuste de Endereço")
        .map((item) =>
          item.name === "Faturável" && item.uniqueMatriculas !== null
            ? { ...item, value: item.uniqueMatriculas }
            : item,
        ),
      consistencyChecks,
      termAging,
      goals,
      lastActivity,
      lastForms,
      criticalInvalid,
      duplicates,
      exportData: {
        activities,
        forms,
        billingRows: serviceAvulsoAvailableForPeriod
          ? serviceAvulsoBillingRows
          : billingImplantationRows,
        serviceAvulsoBillingRows,
        consolidatedBilling,
        realizedBillingRecords,
        termCases,
        termBillingRows: [...termBillingByOs.values()].map((item) => item.row),
        otherRows,
        vcgActivities,
      },
    };
  }, [
    prepared,
    month,
    city,
    front,
    vcgDay,
    closedImplantationRoot,
    closedImplantationSnapshots,
    store.rootName,
  ]);

  const hasData = store.files.length > 0;
  const revenueInsights = useMemo(() => {
    const averageTicket = model.realizedBilled
      ? model.realizedBilledValue / model.realizedBilled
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
      citiesBelowAverage,
      actions: [
        {
          priority: model.realizedBacklog > 0 ? "Alta" : "Monitorar",
          title: "Converter backlog em faturamento",
          finding: `${brNumber(model.realizedBacklog)} implantação${model.realizedBacklog === 1 ? "" : "ões"} finalizada${model.realizedBacklog === 1 ? "" : "s"}, com cliente válido e ainda sem faturamento.`,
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
      auditoria: "Auditoria",
    }[activeTab] ?? "Resumo executivo";
  const activeFilters = [
    month !== "all",
    city !== "all",
    front !== "all",
    vcgDay !== "all",
  ].filter(
    Boolean,
  ).length;
  const clearFilters = () => {
    filtersTouchedRef.current = true;
    setFilters({ ...DEFAULT_EXECUTIVE_FILTERS });
    setFilterResetVersion((version) => version + 1);
  };

  async function exportPdf() {
    if (exportingPdf) return;
    setExportingPdf(true);
    const previousTitle = document.title;
    const period = month === "all" ? "todos_periodos" : month;
    document.title = `Painel_Executivo_Completo_${period}`;
    let restored = false;
    const chartSnapshots: HTMLImageElement[] = [];
    const chartSnapshotUrls: string[] = [];
    const finishExport = () => {
      if (restored) return;
      restored = true;
      chartSnapshots.forEach((image) => image.remove());
      chartSnapshotUrls.forEach((url) => URL.revokeObjectURL(url));
      document.title = previousTitle;
      setExportingPdf(false);
      window.removeEventListener("afterprint", finishExport);
    };
    window.addEventListener("afterprint", finishExport, { once: true });
    await document.fonts.ready;
    await new Promise<void>((resolve) =>
      window.requestAnimationFrame(() =>
        window.requestAnimationFrame(() => resolve()),
      ),
    );
    window.dispatchEvent(new Event("resize"));
    // Aguarda os ResponsiveContainer recalcularem todas as abas montadas.
    await new Promise<void>((resolve) => window.setTimeout(resolve, 1000));

    // O Chrome pode omitir os SVGs do Recharts ao montar o documento de
    // impressão. Antes de imprimir, converte cada SVG já calculado em uma
    // imagem estática; a legenda HTML continua no lugar e somente o PDF usa
    // a imagem. Assim os gráficos impressos reproduzem o que está na tela.
    const chartWrappers = Array.from(
      document.querySelectorAll<HTMLElement>(".recharts-wrapper"),
    );
    await Promise.all(
      chartWrappers.map(async (wrapper) => {
        const svg = wrapper.querySelector<SVGSVGElement>("svg");
        if (!svg) return;
        const bounds = wrapper.getBoundingClientRect();
        const clone = svg.cloneNode(true) as SVGSVGElement;
        clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        clone.setAttribute("width", String(Math.max(1, Math.round(bounds.width))));
        clone.setAttribute("height", String(Math.max(1, Math.round(bounds.height))));
        const blob = new Blob([new XMLSerializer().serializeToString(clone)], {
          type: "image/svg+xml;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const image = document.createElement("img");
        image.className = "print-chart-snapshot";
        image.alt = "Gráfico do dashboard";
        image.src = url;
        svg.insertAdjacentElement("afterend", image);
        chartSnapshots.push(image);
        chartSnapshotUrls.push(url);
        try {
          await image.decode();
        } catch {
          // Se um SVG isolado não puder ser decodificado, o gráfico original
          // permanece disponível como fallback na impressão.
          image.remove();
        }
      }),
    );
    window.print();
    window.setTimeout(finishExport, 250);
  }

  async function exportExcel() {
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
        const worksheet = XLSX.utils.json_to_sheet(
          rows.length ? rows : [{ Informação: emptyMessage }],
          { cellDates: true, dateNF: "dd/mm/yyyy" },
        );
        XLSX.utils.book_append_sheet(workbook, worksheet, name);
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
          Valor: city === "all" ? "Todas as 12 cidades" : city,
        },
        {
          Indicador: "Frente",
          Valor: front === "all" ? "Todas as frentes" : front,
        },
        {
          Indicador: "Data VCG",
          Valor:
            vcgDay === "all"
              ? "Todas as datas do período"
              : dateLabel(parseDate(vcgDay)),
        },
        { Indicador: "Total de vendas", Valor: model.salesTotal },
        { Indicador: "Venda comercial", Valor: model.commercial },
        { Indicador: "Faturável VCG", Valor: model.vcgSales },
        { Indicador: "Venda Outros Canais", Valor: model.otherSales },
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
          Indicador: "Realizadas não faturadas — categoria Social",
          Valor: model.realizedSocial,
        },
        { Indicador: "Backlog de implantações", Valor: model.realizedBacklog },
        {
          Indicador: "Implantações de clientes sem cadastro",
          Valor: model.realizedWithoutRegistration,
        },
        { Indicador: "Termos aplicados", Valor: model.termsProduced },
        { Indicador: "Termos aplicados — Comercial (saldo ajustado no histórico)", Valor: model.termServices },
        { Indicador: "Termos aplicados — VCG", Valor: model.termVcg },
        { Indicador: "Termos aplicados e faturados — total, todas as frentes", Valor: model.termDashboardNegotiated },
        { Indicador: "Valor dos termos aplicados e faturados — total", Valor: model.termDashboardAppliedBilledValue },
        {
          Indicador: "Termos faturados na pasta Faturamento Termos",
          Valor: model.termDashboardBilledInPeriod,
        },
        {
          Indicador: "Valor faturado dos termos no período",
          Valor: model.termDashboardNegotiatedValue,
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
      appendSheet("Vendas_Implantacao", [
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
        { Seção: "Implantação", Indicador: "Total", Valor: model.implantationTotal },
        { Seção: "Implantação", Indicador: "Serviços", Valor: model.implServices },
        { Seção: "Implantação", Indicador: "VCG", Valor: model.implVcg },
        { Seção: "Implantação", Indicador: "Faturadas", Valor: model.realizedBilled },
        { Seção: "Implantação", Indicador: "Não faturadas - Social", Valor: model.realizedSocial },
        { Seção: "Implantação", Indicador: "Backlog", Valor: model.realizedBacklog },
        { Seção: "Implantação", Indicador: "Clientes sem cadastro", Valor: model.realizedWithoutRegistration },
        { Seção: "Faturamento", Indicador: "Valor faturado", Valor: model.billedValue },
      ]);
      appendSheet("Termos_Resumo", [
        { Indicador: "Termos aplicados", Valor: model.termsProduced },
        { Indicador: "Comercial", Valor: model.termServices },
        { Indicador: "VCG", Valor: model.termVcg },
        { Indicador: "Aplicados neste mês e já faturados", Valor: model.termDashboardNegotiated },
        { Indicador: "Valor destes termos", Valor: model.termDashboardAppliedBilledValue },
        { Indicador: "Termos faturados no período", Valor: model.termDashboardBilledInPeriod },
        { Indicador: "Valor faturado no período", Valor: model.termDashboardNegotiatedValue },
        { Indicador: "Aguardando no prazo", Valor: model.termDashboardWaitingOnTime },
        { Indicador: "Aguardando vencidos", Valor: model.termDashboardWaitingExpired },
        { Indicador: "Sem Status", Valor: model.termDashboardNoStatus },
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
          Valor: record.value,
          "Cód. Protocolo Origem": text(
            record.row,
            "Cód. Protocolo Origem",
            "Codigo Protocolo Origem",
          ),
        })),
      );
      appendSheet(
        "Termos",
        model.exportData.termCases.map((record) => ({
          "Nº O.S.": record.os,
          Matrícula: record.matricula,
          "Data de aplicação": record.application,
          "Data de notificação": record.notification,
          "Data de negociação": record.negotiation,
          Cidade: record.city,
          Zona: interiorCityZone(record.city),
          Frente: record.front,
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
          Origem: record.fromReference ? "Referência" : "Ao vivo",
        })),
      );
      appendSheet("Matriz_Termos", [
        ...model.termMatrixRows.map((row) => ({
          "Mês de aplicação": row.applicationMonth,
          ...Object.fromEntries(model.termMatrixColumns.map((column) => [column, row.values[column] ?? 0])),
          Total: row.total,
          Origem: row.origin,
        })),
        { "Mês de aplicação": "TOTAL", ...model.termMatrixColumnTotals, Total: model.termMatrixTotal,
          Origem: model.termManualHistoryEnabled ? "Ajuste manual fictício jan-set/2026 conforme print; demais meses reais" : "Dados reais filtrados" },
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
          "Cancelado/Isento": row.cancelledOrExempt,
          "Sem Status": row.noStatus,
          "Aguardando comparecimento": row.waiting,
          Total: row.total,
        })),
        {
          "Mês de aplicação": "TOTAL",
          ...model.termCycleColumnTotals,
          "Total faturado": model.termCycleTotals.billed,
          "Cancelado/Isento": model.termCycleTotals.cancelledOrExempt,
          "Sem Status": model.termCycleTotals.noStatus,
          "Aguardando comparecimento": model.termCycleTotals.waiting,
          Total: model.termCycleTotals.total,
        },
      ]);
      appendSheet(
        "Faturamento_Termos",
        model.exportData.termBillingRows.map(exportableRow),
      );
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
    } catch {
      setMessage(
        "Não foi possível gerar o Excel. Os dados do dashboard permanecem intactos; tente novamente.",
      );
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
    <main className="min-h-screen w-full overflow-x-clip bg-[#F4F7FA] text-slate-950">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".xlsx,.xls,.xlsm,.csv,.txt"
        className="hidden"
        onChange={(event) => {
          if (event.target.files) {
            if (resetCacheOnInputRef.current)
              filtersTouchedRef.current = false;
            void loadFiles(event.target.files, {
              resetCache: resetCacheOnInputRef.current,
              rootName: "Pasta selecionada",
            });
          }
          resetCacheOnInputRef.current = false;
          event.target.value = "";
        }}
        {...({
          webkitdirectory: "",
          directory: "",
        } as React.InputHTMLAttributes<HTMLInputElement>)}
      />
      <header className="border-b border-white/10 bg-gradient-to-r from-[#071F38] via-[#0B3B66] to-[#0D4B73] text-white">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-4 px-3 py-4 sm:px-5 sm:py-5 lg:px-8 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#17C7B5]/40 bg-[#17C7B5]/15 sm:size-12 sm:rounded-2xl">
              <Gauge className="size-6 text-[#52E0D1]" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#52E0D1]">
                  Interior Lagos
                </p>
                <Badge className="border-white/15 bg-white/10 text-[10px] text-white hover:bg-white/10">
                  Painel Executivo
                </Badge>
              </div>
              <h1 className="mt-1 break-words text-[clamp(1.125rem,2.3vw,1.5rem)] leading-tight font-bold tracking-tight">
                Venda, Implantação, Termos e VCG
              </h1>
              <p className="mt-1 break-words text-xs leading-relaxed text-white/60">
                Visão integrada para decisão operacional · dados processados no
                navegador
              </p>
            </div>
          </div>
          <div className="grid w-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:flex xl:w-auto xl:flex-wrap xl:items-center">
            <div className="mr-2 min-w-0 text-xs text-white/60">
              {store.loadedAt ? (
                <p>
                  Atualizado às{" "}
                  {store.loadedAt.toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              ) : null}
              <p className="max-w-[280px] truncate text-[11px] text-white/45">
                {cacheStatus}
              </p>
            </div>
            <Button
              className="w-full whitespace-nowrap bg-[#17C7B5] text-[#062A3D] hover:bg-[#52E0D1] xl:w-auto"
              onClick={() => updateDashboard(false)}
              disabled={loading}
              data-no-print
            >
              {loading ? (
                <RefreshCw className="animate-spin" />
              ) : savedFolder || hasData ? (
                <RefreshCw />
              ) : (
                <FolderOpen />
              )}
              {loading
                ? hasData
                  ? "Verificando atualização..."
                  : "Abrindo dados salvos..."
                : savedFolder || hasData
                  ? "Atualizar dashboard"
                  : "Conectar pasta"}
            </Button>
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
            {savedFolder || hasData ? (
              <Button
                variant="outline"
                className="w-full whitespace-nowrap border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white xl:w-auto"
                onClick={() => updateDashboard(true)}
                disabled={loading}
                data-no-print
              >
                Trocar pasta
              </Button>
            ) : null}
          </div>
        </div>
      </header>
      {hasData ? (
        <div className="print-report-heading">
          <p className="print-report-brand">Interior Lagos · Painel Executivo</p>
          <h1>Relatório completo · Resumo, Vendas, Implantação, Termos e VCG</h1>
          <p>
            Período: {month === "all" ? "Todos" : monthLabel(month)} · Cidade:{" "}
            {city === "all" ? "Todas as 12 cidades" : city} · Frente:{" "}
            {front === "all" ? "Todas as frentes" : front}
            {activeTab === "vcg" && vcgDay !== "all"
              ? ` · Data VCG: ${dateLabel(parseDate(vcgDay))}`
              : ""}
          </p>
          <p>Gerado em {new Date().toLocaleString("pt-BR")}</p>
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
              value={month}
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
              value={city}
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
                <SelectItem value="all">Todas as 12 cidades</SelectItem>
                {model.cityOptions.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name} · Zona {interiorCityZone(name)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={front}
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
          <Card className="overflow-hidden border-0 bg-gradient-to-br from-white to-[#EAF2F8] py-0 shadow-sm">
            <CardContent className="grid gap-8 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-[1.1fr_.9fr] lg:px-10">
              <div className="flex flex-col justify-center">
                <Badge className="mb-4 w-fit bg-[#0B3B66] text-white hover:bg-[#0B3B66]">
                  PRONTO PARA ATUALIZAR
                </Badge>
                <h2 className="max-w-2xl text-2xl font-bold tracking-tight text-[#071F38] sm:text-3xl">
                  Um painel único para decidir o que precisa de ação agora.
                </h2>
                <p className="mt-4 max-w-xl text-sm leading-6 text-slate-600">
                  Conecte uma vez a pasta <strong>DashBoard - Interior</strong>.
                  O painel guarda uma cópia local dos últimos dados e, nas
                  próximas atualizações, processa somente arquivos novos ou
                  alterados.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Button
                    size="lg"
                    className="bg-[#0B3B66] hover:bg-[#082F52]"
                    onClick={() => updateDashboard(false)}
                  >
                    <UploadCloud />
                    {savedFolder
                      ? "Atualizar dashboard"
                      : "Conectar pasta de atualização"}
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
                      <I className="size-5 text-[#17A897]" />
                      <p className="mt-4 text-sm font-bold text-[#0B3B66]">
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
            className={`gap-5 ${exportingPdf ? "pdf-export-preparing" : ""}`}
          >
            <TabsList
              aria-label="Seções do dashboard"
              className="dashboard-navigation grid h-auto w-full grid-cols-2 gap-2 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 p-2 shadow-[0_10px_30px_-20px_rgba(11,59,102,0.55)] backdrop-blur-sm group-data-[orientation=horizontal]/tabs:h-auto sm:grid-cols-3 lg:grid-cols-5"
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
                Vendas e Implantação
              </TabsTrigger>
              <TabsTrigger
                value="termos"
                className={DASHBOARD_TAB_CLASS}
              >
                <ClipboardCheck />
                Termos
              </TabsTrigger>
              <TabsTrigger
                value="vcg"
                className={DASHBOARD_TAB_CLASS}
              >
                <Users />
                Cadastro - VCG
              </TabsTrigger>
              <TabsTrigger
                value="insights"
                className={DASHBOARD_TAB_CLASS}
              >
                <Lightbulb />
                Insights
              </TabsTrigger>
            </TabsList>
            <TabsContent
              forceMount={exportingPdf ? true : undefined}
              value="resumo"
              className="space-y-5"
              data-print-section
              data-print-first
              data-print-title="1. Resumo Executivo"
            >
              <div className="dashboard-kpi-grid grid gap-3">
                <KpiCard
                  label="Total de vendas"
                  value={brNumber(model.salesTotal)}
                  note={`${periodLabel} · ${brNumber(model.commercial)} Comercial + ${brNumber(model.vcgSales)} Faturável · Outros ${brNumber(model.otherSales)} fora do total`}
                  icon={TrendingUp}
                />
                <KpiCard
                  label="Implantações"
                  value={brNumber(model.implantationTotal)}
                  note={`${brNumber(model.implServices)} serviços · ${brNumber(model.implVcg)} VCG`}
                  icon={Building2}
                  tone="green"
                />
                <KpiCard
                  label="Termos aplicados"
                  value={brNumber(model.termsProduced)}
                  note={`${brNumber(model.termServices)} Comercial · ${brNumber(model.termVcg)} VCG${model.adjustedAppliedEnabled ? " · histórico ajustado" : ""}`}
                  icon={ClipboardCheck}
                />
                <KpiCard
                  label={
                    month === "all" ? "Total faturado" : "Total faturado no mês"
                  }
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
                  note={`${brNumber(model.termDashboardBilledInPeriod)} O.S. da pasta Faturamento Termos`}
                  icon={FileCheck2}
                  tone="green"
                />
              </div>
              {model.goals ? (
                <Panel
                  title={`Atingimento das metas · ${monthLabel(month)}`}
                  subtitle="Metas vigentes cadastradas para o período"
                >
                  <div className="grid gap-5 md:grid-cols-3">
                    {[
                      ["Venda comercial", model.commercial, model.goals.venda],
                      [
                        "Implantação total",
                        model.implantationTotal,
                        model.goals.implantacao,
                      ],
                      [
                        "Termos aplicados",
                        model.termsProduced,
                        model.goals.termos,
                      ],
                    ].map(([label, actual, goal]) => {
                      const percentage = Number(goal)
                        ? Number(actual) / Number(goal)
                        : 0;
                      return (
                        <div key={String(label)}>
                          <div className="mb-2 flex items-end justify-between">
                            <div>
                              <p className="text-xs font-semibold text-slate-600">
                                {String(label)}
                              </p>
                              <p className="mt-1 text-lg font-bold text-[#0B3B66]">
                                {brNumber(Number(actual))}{" "}
                                <span className="text-xs font-medium text-slate-400">
                                  / {brNumber(Number(goal))}
                                </span>
                              </p>
                            </div>
                            <strong
                              className={
                                percentage >= 1
                                  ? "text-emerald-700"
                                  : "text-amber-700"
                              }
                            >
                              {brPercent(percentage)}
                            </strong>
                          </div>
                          <Progress
                            value={Math.min(percentage * 100, 100)}
                            className={
                              percentage >= 1
                                ? "[&_[data-slot=progress-indicator]]:bg-emerald-600"
                                : "[&_[data-slot=progress-indicator]]:bg-[#F2B134]"
                            }
                          />
                          <p className="mt-1.5 text-[11px] text-slate-500">
                            Faltam{" "}
                            {brNumber(
                              Math.max(0, Number(goal) - Number(actual)),
                            )}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </Panel>
              ) : (
                <Alert className="border-slate-200 bg-white">
                  <Target />
                  <AlertTitle>Meta não cadastrada para este período</AlertTitle>
                  <AlertDescription>
                    Os realizados continuam válidos. Cadastre a meta mensal
                    antes de avaliar atingimento.
                  </AlertDescription>
                </Alert>
              )}
              <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
                <Panel
                  title="Evolução dos indicadores"
                  subtitle="Últimos oito meses reconhecidos nas bases"
                >
                  <div className="h-[260px] sm:h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={model.trend}
                        margin={{ top: 15, right: 10, left: -20 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip content={<ChartTip />} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Line isAnimationActive={false}
                          type="monotone"
                          dataKey="Vendas"
                          stroke={COLORS.blue2}
                          strokeWidth={3}
                        />
                        <Line isAnimationActive={false}
                          type="monotone"
                          dataKey="Implantações"
                          stroke={COLORS.green}
                          strokeWidth={3}
                        />
                        <Line isAnimationActive={false}
                          type="monotone"
                          dataKey="Termos"
                          stroke={COLORS.cyan}
                          strokeWidth={3}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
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
                        action: "Finalizada, cliente válido e não Social",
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
                        label: "Implantações não faturadas — categoria Social",
                        value: model.realizedSocial,
                        services: model.realizedBillingServices.social,
                        vcg: model.realizedBillingVcg.social,
                        action: "Isentas de cobrança pela categoria",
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
                              <span className="rounded-full bg-sky-50 px-2 py-1 text-[#0B3B66] ring-1 ring-sky-200">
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
              forceMount={exportingPdf ? true : undefined}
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
                  label="Ganho possível na conversão VCG"
                  value={brNumber(revenueInsights.conversionOpportunity)}
                  note="Resultados adicionais ao alcançar a melhor taxa observada"
                  icon={Target}
                />
              </div>

              <Alert className="border-sky-200 bg-sky-50">
                <Lightbulb className="text-[#0B3B66]" />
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
                          <span className="rounded-xl bg-[#EAF2F8] p-2.5 text-[#0B3B66]">
                            <Wrench className="size-5" />
                          </span>
                          <h3 className="text-base font-bold text-[#071F38]">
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
              forceMount={exportingPdf ? true : undefined}
              value="vendas"
              className="space-y-5"
              data-print-section
              data-print-title="3. Vendas e Implantação"
            >
              <section
                className="space-y-5 rounded-3xl border border-sky-100 bg-sky-50/30 p-3 sm:p-5"
                aria-labelledby="sales-section-title"
              >
                <div className="flex items-center gap-3 border-b border-sky-100 pb-3">
                  <span className="rounded-xl bg-sky-100 p-2.5 text-[#0B3B66]">
                    <TrendingUp className="size-5" />
                  </span>
                  <div>
                    <h2
                      id="sales-section-title"
                      className="text-base font-bold text-[#0B3B66]"
                    >
                      Vendas
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Comercial e Faturável no período; Outros Canais permanece separado
                    </p>
                  </div>
                </div>
              <div className="dashboard-kpi-grid grid gap-3">
                <KpiCard
                  label="Total de vendas"
                  value={brNumber(model.salesTotal)}
                  note="Venda comercial + Faturável"
                  icon={Target}
                />
                <KpiCard
                  label="Venda comercial"
                  value={brNumber(model.commercial)}
                  note={`${periodLabel} · Finalizada`}
                  icon={TrendingUp}
                />
                <KpiCard
                  label="Faturável"
                  value={brNumber(model.vcgSales)}
                  note={`${periodLabel} · 313001 + Forms · matrícula única`}
                  icon={Users}
                />
                <KpiCard
                  label="Venda Outros Canais"
                  value={brNumber(model.otherSales)}
                  note={`${periodLabel} · separado do Total de vendas`}
                  icon={Target}
                />
              </div>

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
                  subtitle="Venda Comercial + Faturável · Outros Canais não entram · top 10 cidades"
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

              <div className="grid gap-5">
                <Panel
                  title="Vendas por origem"
                  subtitle="Comercial e Faturável compõem o total; Outros Canais aparece separado"
                >
                  <div className="h-[280px] sm:h-[320px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={model.salesByFront}
                        margin={{ top: 28, right: 18, bottom: 12, left: -10 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="name"
                          type="category"
                          interval={0}
                          tick={{ fontSize: 12, fill: "#475569" }}
                        />
                        <YAxis type="number" allowDecimals={false} width={40} />
                        <Tooltip content={<ChartTip />} />
                        <Bar isAnimationActive={false}
                          dataKey="value"
                          name="Vendas"
                          radius={[8, 8, 0, 0]}
                          maxBarSize={130}
                        >
                          {model.salesByFront.map((item, index) => (
                            <Cell
                              key={item.name}
                              fill={
                                [COLORS.blue, COLORS.cyan, COLORS.gray][
                                  index % 3
                                ]
                              }
                            />
                          ))}
                          <LabelList
                            dataKey="value"
                            position="top"
                            className="fill-slate-700 text-[11px] font-semibold"
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
              </div>
              </section>

              <section
                className="space-y-5 rounded-3xl border border-emerald-100 bg-emerald-50/25 p-3 sm:p-5"
                aria-labelledby="implantation-section-title"
              >
                <div className="flex items-center gap-3 border-b border-emerald-100 pb-3">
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
              <div className="implantation-kpi-grid grid gap-3">
                <KpiCard
                  label="Implantações"
                  value={brNumber(model.implantationTotal)}
                  note={`${brNumber(model.implServices)} Serviços · ${brNumber(model.implVcg)} VCG`}
                  icon={Building2}
                  tone="green"
                />
                <KpiCard
                  label="Implantação Serviços"
                  value={brNumber(model.implServices)}
                  note="Matrícula distinta"
                  icon={Building2}
                  tone="green"
                  surface="services"
                />
                <KpiCard
                  label="Implantação VCG"
                  value={brNumber(model.implVcg)}
                  note="Matrícula distinta"
                  icon={Gauge}
                  tone="green"
                  surface="vcg"
                />
                <KpiCard
                  label="Faturadas"
                  value={brNumber(model.realizedBilled)}
                  note="Finalizadas e localizadas com valor"
                  icon={CheckCircle2}
                  tone="green"
                />
                <KpiCard
                  label="Não faturadas — Social"
                  value={brNumber(model.realizedSocial)}
                  note="Categoria com variação de Social"
                  icon={FileCheck2}
                  tone="yellow"
                />
                <KpiCard
                  label="Backlog"
                  value={brNumber(model.realizedBacklog)}
                  note={
                    model.monthlyClosureApplied
                      ? "Mês fechado · só diminui quando houver faturamento"
                      : "Finalizadas · cliente válido · não Social"
                  }
                  icon={AlertTriangle}
                  tone="red"
                />
                <KpiCard
                  label="Clientes sem cadastro"
                  value={brNumber(model.realizedWithoutRegistration)}
                  note="Finalizadas sem faturamento e sem nome válido"
                  icon={Users}
                  tone="yellow"
                />
                <KpiCard
                  label={
                    month === "all" ? "Total faturado" : "Total faturado no mês"
                  }
                  value={brCurrency(model.billedValue)}
                  note={
                    month === "all"
                      ? `${brNumber(model.billed)} lançamentos · todas as referências carregadas`
                      : `${brNumber(model.billed)} lançamentos · inclui abertas em outros meses`
                  }
                  detail={
                    <div>
                      <p className="text-[10px] font-bold tracking-[0.06em] text-slate-500 uppercase">
                        Implantações de outros meses
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-3">
                        <div>
                          <strong className="block text-lg text-[#0B3B66] tabular-nums">
                            {brNumber(model.billedFromOtherMonths)}
                          </strong>
                          <span className="text-[11px] text-slate-500">
                            matrículas
                          </span>
                        </div>
                        <div className="min-w-0 border-l border-slate-200 pl-3">
                          <strong className="block break-words text-sm leading-tight text-[#0B3B66] tabular-nums">
                            {brCurrency(model.billedFromOtherMonthsValue)}
                          </strong>
                          <span className="text-[11px] text-slate-500">
                            valor
                          </span>
                        </div>
                      </div>
                    </div>
                  }
                  icon={CircleDollarSign}
                />
              </div>
              <div className="grid gap-5">
                <Panel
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
                  title="Situação das implantações finalizadas"
                  subtitle={`Implantações finalizadas em ${periodLabel} · cruzamento pela matrícula e pela frente`}
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="min-w-0 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4 shadow-sm">
                      <p className="text-xs font-bold uppercase text-emerald-700">
                        Faturadas
                      </p>
                      <p className="mt-2 text-3xl font-bold text-emerald-900 tabular-nums">
                        {brNumber(model.realizedBilled)}
                      </p>
                    </div>
                    <div className="min-w-0 rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-4 shadow-sm">
                      <p className="text-xs font-bold uppercase text-amber-700">
                        Não faturadas — Social
                      </p>
                      <p className="mt-2 text-3xl font-bold text-amber-900 tabular-nums">
                        {brNumber(model.realizedSocial)}
                      </p>
                    </div>
                    <div className="min-w-0 rounded-2xl border border-red-200 bg-gradient-to-br from-red-50 to-white p-4 shadow-sm">
                      <p className="text-xs font-bold uppercase text-red-700">
                        Backlog
                      </p>
                      <p className="mt-2 text-3xl font-bold text-red-900 tabular-nums">
                        {brNumber(model.realizedBacklog)}
                      </p>
                    </div>
                    <div className="min-w-0 rounded-2xl border border-slate-300 bg-gradient-to-br from-slate-100 to-white p-4 shadow-sm">
                      <p className="text-xs font-bold uppercase text-slate-600">
                        Clientes sem cadastro
                      </p>
                      <p className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
                        {brNumber(model.realizedWithoutRegistration)}
                      </p>
                    </div>
                    <div className="min-w-0 rounded-2xl border border-sky-200 bg-gradient-to-br from-[#EAF2F8] to-white p-4 shadow-sm">
                      <p className="text-xs font-bold uppercase text-[#2F75B5]">
                        {month === "all"
                          ? "Faturamento das realizadas"
                          : "Faturamento deste mês"}
                      </p>
                      <p className="mt-2 break-words text-lg leading-tight font-bold text-[#0B3B66] tabular-nums sm:text-xl">
                        {brCurrency(model.realizedBilledValue)}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Implantações realizadas no período selecionado
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    <div className="min-w-0 rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50/80 to-white p-4 shadow-sm">
                      <p className="text-xs font-bold uppercase text-[#0B3B66]">
                        Serviços
                      </p>
                      <div className="implantation-summary-metrics mt-3 grid gap-3 text-sm">
                        <span>
                          <strong className="block text-lg">
                            {brNumber(model.realizedBillingServices.billed)}
                          </strong>
                          Faturadas
                        </span>
                        <span>
                          <strong className="block text-lg">
                            {brNumber(model.realizedBillingServices.social)}
                          </strong>
                          Social
                        </span>
                        <span>
                          <strong className="block text-lg">
                            {brNumber(model.realizedBillingServices.backlog)}
                          </strong>
                          Backlog
                        </span>
                        <span>
                          <strong className="block text-lg">
                            {brNumber(
                              model.realizedBillingServices.withoutRegistration,
                            )}
                          </strong>
                          Sem cadastro
                        </span>
                        <span className="col-span-full min-w-0 border-t border-sky-100 pt-3">
                          <strong className="block max-w-full break-words text-base leading-tight tabular-nums sm:text-lg">
                            {brCurrency(model.realizedBillingServices.value)}
                          </strong>
                          Valor
                        </span>
                      </div>
                    </div>
                    <div className="min-w-0 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/80 to-white p-4 shadow-sm">
                      <p className="text-xs font-bold uppercase text-emerald-800">
                        VCG
                      </p>
                      <div className="implantation-summary-metrics mt-3 grid gap-3 text-sm">
                        <span>
                          <strong className="block text-lg">
                            {brNumber(model.realizedBillingVcg.billed)}
                          </strong>
                          Faturadas
                        </span>
                        <span>
                          <strong className="block text-lg">
                            {brNumber(model.realizedBillingVcg.social)}
                          </strong>
                          Social
                        </span>
                        <span>
                          <strong className="block text-lg">
                            {brNumber(model.realizedBillingVcg.backlog)}
                          </strong>
                          Backlog
                        </span>
                        <span>
                          <strong className="block text-lg">
                            {brNumber(
                              model.realizedBillingVcg.withoutRegistration,
                            )}
                          </strong>
                          Sem cadastro
                        </span>
                        <span className="col-span-full min-w-0 border-t border-emerald-100 pt-3">
                          <strong className="block max-w-full break-words text-base leading-tight tabular-nums sm:text-lg">
                            {brCurrency(model.realizedBillingVcg.value)}
                          </strong>
                          Valor
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <div className="mb-3">
                      <p className="text-sm font-bold text-[#0B3B66]">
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
                          title: "text-[#0B3B66]",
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
                                  <span>Backlog</span>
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
                                  ? `${brNumber(metrics.backlog)} implantação${metrics.backlog === 1 ? "" : "ões"} VCG com nome válido, não Social e sem faturamento.`
                                  : "Nenhuma implantação VCG não Social e sem faturamento possui nome de cliente válido nas fontes carregadas."}
                              </p>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-[11px] text-slate-500">
                      Backlog = finalizadas, não Social, com nome válido e sem faturamento. Clientes sem cadastro = demais finalizadas não Social sem nome válido.
                    </p>
                  </div>
                </Panel>
              </div>
              {model.vcgUnbilledReviewRecords.length ? (
                <Panel
                  title="Revisão dos casos VCG sem faturamento"
                  subtitle={`${brNumber(model.vcgUnbilledReviewRecords.length)} implantações finalizadas · classificação pelo nome e pela categoria`}
                >
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {model.vcgUnbilledReviewRecords
                      .slice(0, 12)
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
                              <p className="mt-1 text-lg font-bold text-[#0B3B66] tabular-nums">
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
                              {record.status}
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
                          </p>
                        </div>
                      ))}
                  </div>
                  {model.vcgUnbilledReviewRecords.length > 12 ? (
                    <p className="mt-3 text-xs text-slate-500">
                      Exibindo 12 de {brNumber(model.vcgUnbilledReviewRecords.length)} casos. O Excel exportado contém a lista completa.
                    </p>
                  ) : null}
                </Panel>
              ) : null}
              <Panel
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
                        <p className="mt-1 text-base font-bold text-[#0B3B66] tabular-nums">
                          {brDecimal(Number(value))}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </aside>
            </TabsContent>
            <TabsContent
              forceMount={exportingPdf ? true : undefined}
              value="termos"
              className="space-y-5"
              data-print-section
              data-print-title="4. Termos Aplicados"
            >
              <section className="space-y-3" aria-labelledby="terms-production-title">
                <div>
                  <h2
                    id="terms-production-title"
                    className="text-base font-bold text-[#0B3B66]"
                  >
                    Produção do período
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Termos aplicados em {periodLabel}, separados por frente
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <KpiCard
                    label="Termos aplicados"
                    value={brNumber(model.termsProduced)}
                    note={model.adjustedAppliedEnabled ? "Histórico ajustado: Comercial por saldo; VCG conferido por O.S." : "Serviços 110013/210013 · VCG 310013"}
                    icon={ClipboardCheck}
                  />
                  <KpiCard
                    label="Comercial"
                    value={brNumber(model.termServices)}
                    note={model.adjustedAppliedEnabled ? "Total ajustado menos VCG confirmado" : "Códigos 110013 ou 210013"}
                    icon={Building2}
                    surface="services"
                  />
                  <KpiCard
                    label="VCG"
                    value={brNumber(model.termVcg)}
                    note="Código 310013"
                    icon={Users}
                    tone="green"
                    surface="vcg"
                  />
                </div>
              </section>

              <Panel
                title="Faturamento dos termos"
                subtitle={`Termos aplicados em ${periodLabel} · valores da pasta Faturamento Termos`}
              >
                <div className="grid gap-3 xl:grid-cols-[minmax(0,.82fr)_minmax(0,1.18fr)]">
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold uppercase tracking-[0.08em] text-emerald-800">
                          Aplicados neste mês e já faturados
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-emerald-800/80">
                          Faturados em qualquer mês, inclusive depois
                        </p>
                        <p className="mt-2 text-3xl font-bold leading-none text-[#072F55] sm:text-4xl">
                          {brNumber(model.termDashboardNegotiated)}
                        </p>
                      </div>
                      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-emerald-700 shadow-sm">
                        <CheckCircle2 className="size-6" />
                      </span>
                    </div>
                    <div className="mt-5 border-t border-emerald-200 pt-4">
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
                        <p className="text-sm text-emerald-900">
                          Aplicados e faturados neste mês
                        </p>
                        <p className="text-2xl font-bold text-emerald-800">
                          {brNumber(model.termAppliedAndNegotiatedSameMonth)}
                        </p>
                      </div>
                      {model.termAppliedBilledLaterMonth ||
                      model.termAppliedBilledWithoutDate ? (
                        <p className="mt-2 text-xs leading-relaxed text-emerald-900/80">
                          Diferença para o número acima:{" "}
                          {model.termAppliedBilledLaterMonth
                            ? `${brNumber(model.termAppliedBilledLaterMonth)} faturado${model.termAppliedBilledLaterMonth === 1 ? "" : "s"} em outro mês`
                            : ""}
                          {model.termAppliedBilledLaterMonth &&
                          model.termAppliedBilledWithoutDate
                            ? " · "
                            : ""}
                          {model.termAppliedBilledWithoutDate
                            ? `${brNumber(model.termAppliedBilledWithoutDate)} sem data de negociação registrada`
                            : ""}
                          .
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                      <p className="text-xs font-bold uppercase tracking-[0.08em] text-slate-600">
                        Valor destes termos
                      </p>
                      <p className="mt-2 break-words text-2xl font-bold leading-tight text-[#072F55] sm:text-3xl">
                        {brCurrency(model.termDashboardAppliedBilledValue)}
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-slate-500">
                        Aplicados neste mês e faturados até agora
                      </p>
                    </div>
                    <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 sm:p-5">
                      <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-800">
                        Valor faturado neste mês
                      </p>
                      <p className="mt-2 break-words text-2xl font-bold leading-tight text-[#072F55] sm:text-3xl">
                        {brCurrency(model.termDashboardNegotiatedValue)}
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-slate-500">
                        {brNumber(model.termDashboardBilledInPeriod)} O.S. da pasta Faturamento Termos
                      </p>
                      <div className="mt-4 space-y-2 border-t border-blue-200 pt-3">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="text-xs leading-snug text-slate-600">
                            Aplicados no próprio mês
                          </p>
                          <p className="shrink-0 text-lg font-bold text-[#072F55] tabular-nums">
                            {brNumber(model.termBilledAppliedSameMonth)}
                          </p>
                        </div>
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="text-xs leading-snug text-slate-600">
                            Aplicados em meses anteriores
                          </p>
                          <p className="shrink-0 text-lg font-bold text-[#072F55] tabular-nums">
                            {brNumber(model.termBilledAppliedEarlierMonths)}
                          </p>
                        </div>
                        {model.termBilledAppliedEarlierMonths ? (
                          <p className="text-xs leading-relaxed text-slate-500">
                            {brCurrency(model.termBilledAppliedEarlierValue)} vindos
                            de meses anteriores
                          </p>
                        ) : null}
                        {model.termBilledWithoutApplication ? (
                          <p className="text-xs leading-relaxed text-slate-500">
                            {brNumber(model.termBilledWithoutApplication)} sem data
                            de aplicação localizada
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 border-t border-slate-200 pt-4">
                  <p className="mb-3 text-sm font-semibold text-slate-700">
                    Total dos termos faturados
                  </p>
                  <div>
                    <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4">
                      <p className="text-sm font-bold text-[#0B3B66]">
                        Todas as frentes
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <div>
                          <p className="text-2xl font-bold text-[#072F55]">
                            {brNumber(model.termDashboardNegotiated)}
                          </p>
                          <p className="text-xs text-slate-500">faturados</p>
                        </div>
                        <div className="min-w-0 border-l border-sky-200 pl-3">
                          <p className="break-words text-lg font-bold leading-tight text-[#072F55]">
                            {brCurrency(model.termDashboardAppliedBilledValue)}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">valor</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </Panel>

              <section className="space-y-3" aria-labelledby="terms-status-title">
                <div>
                  <h2
                    id="terms-status-title"
                    className="text-base font-bold text-[#0B3B66]"
                  >
                    Situação e prazos
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Situações lidas exclusivamente da pasta Status Termos
                  </p>
                </div>
                <div className="dashboard-kpi-grid grid gap-3">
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
                    note="Nome Genérico, Social ou situação da ligação"
                    icon={FileQuestion}
                    tone="red"
                  />
                  <KpiCard
                    label="Faturáveis"
                    value={brNumber(model.termDashboardBillableQueue)}
                    note="Aguardando ou Sem Status, sem isenção · fila de ação completa"
                    icon={CircleDollarSign}
                    tone="green"
                  />
                  <KpiCard
                    label="Previsão de faturamento"
                    value={brCurrency(model.termDashboardBillableQueueForecast)}
                    note="Estimativa: faturáveis pendentes × valor médio faturado por termo"
                    icon={TrendingUp}
                    tone="green"
                  />
                </div>
              </section>
              <div className="grid gap-5 xl:grid-cols-[1.15fr_.85fr]">
                <Panel
                  title="Situação dos termos aplicados"
                  subtitle="Status pela pasta Status Termos; faturados pela pasta Faturamento Termos"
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
                                  COLORS.yellow,
                                  COLORS.gray,
                                  COLORS.red,
                                  COLORS.blue2,
                                  COLORS.blue,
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
                  subtitle="Notificação do Status Termos até a data do Faturamento Termos"
                >
                  <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-1 2xl:grid-cols-3">
                    <div className="rounded-xl bg-[#EAF2F8] p-4">
                      <p className="text-xs font-semibold text-slate-500">
                        Média de dias
                      </p>
                      <p className="mt-2 text-3xl font-bold text-[#0B3B66]">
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
              <Panel
                title="Mês de aplicação × mês de faturamento"
                subtitle="Aplicação pela Data do Interior (ou Data Notificação do Status Termos, quando a primeira faltar) × data do Faturamento Termos"
              >
                <p className="mb-3 text-sm text-amber-800">
                  Exibindo dados reais consolidados por O.S. Os status,
                  faturamentos e totais são recalculados sempre que a base é
                  atualizada.
                </p>
                {model.termMatrixRows.length &&
                model.termMatrixColumns.length ? (
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <div className="bg-slate-100 px-4 py-2 text-center text-[11px] font-bold uppercase tracking-[0.08em] text-[#0B3B66]">
                      Mês de aplicação / mês de faturamento
                    </div>
                  <Table className="table-fixed text-xs sm:text-sm">
                    <TableHeader className="bg-[#123F69] text-white">
                      <TableRow className="border-[#123F69] hover:bg-[#123F69]">
                        <TableHead className="w-[19%] whitespace-normal font-bold text-white">
                          Mês de aplicação
                        </TableHead>
                        {model.termMatrixColumns.map((column) => (
                          <TableHead
                            key={column}
                            className="whitespace-normal text-center font-bold text-white"
                          >
                            {column === "Sem faturamento"
                              ? column
                              : monthLabel(column)}
                          </TableHead>
                        ))}
                        <TableHead className="w-[12%] text-center font-bold text-white">
                          Total
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {model.termMatrixRows.map((row) => (
                        <TableRow
                          key={row.applicationMonth}
                          className="even:bg-slate-50/70"
                        >
                          <TableCell className="font-semibold whitespace-normal text-[#0B3B66]">
                            {monthStartLabel(row.applicationMonth)}
                          </TableCell>
                          {model.termMatrixColumns.map((column) => (
                            <TableCell
                              key={column}
                              className="text-center tabular-nums"
                            >
                              {Number(row.values[column] ?? 0)
                                ? brNumber(Number(row.values[column]))
                                : ""}
                            </TableCell>
                          ))}
                          <TableCell className="text-center font-bold tabular-nums">
                            {brNumber(row.total)}
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow className="border-[#123F69] bg-[#123F69] font-bold text-white hover:bg-[#123F69]">
                        <TableCell className="text-center text-white">
                          Total
                        </TableCell>
                        {model.termMatrixColumns.map((column) => (
                          <TableCell
                            key={column}
                            className="text-center text-white tabular-nums"
                          >
                            {brNumber(
                              Number(model.termMatrixColumnTotals[column] ?? 0),
                            )}
                          </TableCell>
                        ))}
                        <TableCell className="text-center text-white tabular-nums">
                          {brNumber(model.termMatrixTotal)}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                  </div>
                ) : (
                  <p className="py-10 text-center text-sm text-slate-500">
                    Nenhum termo aplicado foi encontrado para os filtros atuais.
                  </p>
                )}
                {model.termCasesFromReference ? (
                  <p className="mt-3 text-xs text-slate-500">
                    Inclui {brNumber(model.termCasesFromReference)} O.S. que
                    nenhum export diário de Atividades continha — completadas
                    pela planilha de referência carregada (ver aba Auditoria).
                  </p>
                ) : null}
              </Panel>
              <Panel
                title="Mês de aplicação × ciclo de faturamento (21 a 20)"
                subtitle="Visão complementar: cada mês de faturamento considera do dia 21 do mês anterior ao dia 20 do mês indicado, respeitando os 10 dias para comparecimento do cliente"
              >
                {model.termCycleRows.length &&
                model.termCycleColumns.length ? (
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <div className="bg-slate-100 px-3 py-2 text-center text-[10px] font-bold uppercase tracking-[0.06em] text-[#0B3B66] sm:text-[11px]">
                      Mês de aplicação / ciclo de faturamento — de 21 a 20
                    </div>
                    <Table className="hidden w-full table-fixed text-[9px] 2xl:text-[11px] xl:table">
                      <TableHeader className="bg-[#123F69] text-white">
                        <TableRow className="border-[#123F69] hover:bg-[#123F69]">
                          <TableHead className="w-[10%] whitespace-normal px-1.5 font-bold text-white">
                            Mês de aplicação
                          </TableHead>
                          {model.termCycleColumns.map((column) => (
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
                          <TableHead className="w-[7%] px-1 text-center font-bold text-white">
                            Canc./Isento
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
                        {model.termCycleRows.map((row) => (
                          <TableRow
                            key={row.applicationMonth}
                            className="even:bg-slate-50/70"
                          >
                            <TableCell className="font-semibold text-[#0B3B66]">
                              {monthStartLabel(row.applicationMonth)}
                            </TableCell>
                            {model.termCycleColumns.map((column) => (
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
                              {brNumber(row.cancelledOrExempt)}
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
                        <TableRow className="border-[#123F69] bg-[#123F69] font-bold text-white hover:bg-[#123F69]">
                          <TableCell className="text-center text-white">
                            Total
                          </TableCell>
                          {model.termCycleColumns.map((column) => (
                            <TableCell
                              key={column}
                              className="text-center text-white tabular-nums"
                            >
                              {brNumber(
                                Number(
                                  model.termCycleColumnTotals[column] ?? 0,
                                ),
                              )}
                            </TableCell>
                          ))}
                          <TableCell className="bg-emerald-600 text-center text-white tabular-nums">
                            {brNumber(model.termCycleTotals.billed)}
                          </TableCell>
                          <TableCell className="text-center text-white tabular-nums">
                            {brNumber(model.termCycleTotals.cancelledOrExempt)}
                          </TableCell>
                          <TableCell className="text-center text-white tabular-nums">
                            {brNumber(model.termCycleTotals.noStatus)}
                          </TableCell>
                          <TableCell className="text-center text-white tabular-nums">
                            {brNumber(model.termCycleTotals.waiting)}
                          </TableCell>
                          <TableCell className="text-center text-white tabular-nums">
                            {brNumber(model.termCycleTotals.total)}
                          </TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                    <div className="divide-y divide-slate-200 xl:hidden">
                      {model.termCycleRows.map((row) => {
                        const activeCycles = model.termCycleColumns.filter(
                          (column) => Number(row.values[column] ?? 0) > 0,
                        );
                        return (
                          <section
                            key={`mobile-cycle-${row.applicationMonth}`}
                            className="space-y-3 p-3 sm:p-4"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <strong className="text-sm text-[#0B3B66]">
                                {monthStartLabel(row.applicationMonth)}
                              </strong>
                              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                                Total {brNumber(row.total)}
                              </span>
                            </div>
                            <div>
                              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.06em] text-slate-500">
                                Faturamento por ciclo
                              </p>
                              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                                {activeCycles.length ? (
                                  activeCycles.map((column) => (
                                    <div
                                      key={column}
                                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                                    >
                                      <span className="text-slate-500">
                                        {monthLabel(column)}
                                      </span>
                                      <strong className="text-[#0B3B66]">
                                        {brNumber(
                                          Number(row.values[column] ?? 0),
                                        )}
                                      </strong>
                                    </div>
                                  ))
                                ) : (
                                  <p className="col-span-full text-xs text-slate-400">
                                    Sem faturamento no período.
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                              <div className="rounded-lg bg-emerald-50 p-2.5">
                                <p className="text-[10px] text-emerald-700">
                                  Total faturado
                                </p>
                                <strong className="text-sm text-emerald-800">
                                  {brNumber(row.billed)}
                                </strong>
                              </div>
                              <div className="rounded-lg bg-red-50 p-2.5">
                                <p className="text-[10px] text-red-700">
                                  Canc./Isento
                                </p>
                                <strong className="text-sm text-red-800">
                                  {brNumber(row.cancelledOrExempt)}
                                </strong>
                              </div>
                              <div className="rounded-lg bg-amber-50 p-2.5">
                                <p className="text-[10px] text-amber-700">
                                  Sem Status
                                </p>
                                <strong className="text-sm text-amber-800">
                                  {brNumber(row.noStatus)}
                                </strong>
                              </div>
                              <div className="rounded-lg bg-sky-50 p-2.5">
                                <p className="text-[10px] text-sky-700">
                                  Aguardando
                                </p>
                                <strong className="text-sm text-sky-800">
                                  {brNumber(row.waiting)}
                                </strong>
                              </div>
                            </div>
                          </section>
                        );
                      })}
                      <div className="grid grid-cols-2 gap-2 bg-[#123F69] p-3 text-white sm:grid-cols-5">
                        <div>
                          <p className="text-[10px] text-white/70">Faturado</p>
                          <strong>{brNumber(model.termCycleTotals.billed)}</strong>
                        </div>
                        <div>
                          <p className="text-[10px] text-white/70">Canc./Isento</p>
                          <strong>
                            {brNumber(model.termCycleTotals.cancelledOrExempt)}
                          </strong>
                        </div>
                        <div>
                          <p className="text-[10px] text-white/70">Sem Status</p>
                          <strong>{brNumber(model.termCycleTotals.noStatus)}</strong>
                        </div>
                        <div>
                          <p className="text-[10px] text-white/70">Aguardando</p>
                          <strong>{brNumber(model.termCycleTotals.waiting)}</strong>
                        </div>
                        <div className="rounded-lg bg-white/10 px-2 py-1">
                          <p className="text-[10px] text-white/70">Total geral</p>
                          <strong>{brNumber(model.termCycleTotals.total)}</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="py-10 text-center text-sm text-slate-500">
                    Nenhum termo com data de faturamento foi encontrado.
                  </p>
                )}
                <p className="mt-3 text-xs leading-relaxed text-slate-500">
                  Exemplo: fev/26 considera faturamentos de 21/01/2026 a
                  20/02/2026. O total da linha soma faturados, cancelados ou
                  isentos, sem status e aguardando comparecimento.
                  Atualização totalmente dinâmica, sem valores fixos.
                </p>
              </Panel>
              <div className="grid gap-5">
                <Panel
                  title="Motivos de Isenção"
                  subtitle="Uma O.S. por motivo principal; Nome Genérico, Social e situação da ligação não se duplicam"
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
                    Social e ligação Desativada, Inativa ou Provisória.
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
                        <TableHead className="w-[17%] whitespace-normal text-[10px] font-bold uppercase tracking-[0.06em] text-[#0B3B66]">
                          O.S. / matrícula
                        </TableHead>
                        <TableHead className="w-[17%] whitespace-normal text-[10px] font-bold uppercase tracking-[0.06em] text-[#0B3B66]">
                          Cidade
                        </TableHead>
                        <TableHead className="w-[10%] whitespace-normal text-[10px] font-bold uppercase tracking-[0.06em] text-[#0B3B66]">
                          Frente
                        </TableHead>
                        <TableHead className="w-[26%] whitespace-normal text-[10px] font-bold uppercase tracking-[0.06em] text-[#0B3B66]">
                          Datas do processo
                        </TableHead>
                        <TableHead className="w-[22%] whitespace-normal text-[10px] font-bold uppercase tracking-[0.06em] text-[#0B3B66]">
                          Situação e cobrança
                        </TableHead>
                        <TableHead className="w-[8%] text-center text-[10px] font-bold uppercase tracking-[0.06em] text-[#0B3B66]">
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
                              <p className="font-bold text-[#0B3B66]">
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
                              <span className="inline-flex rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#0B3B66] ring-1 ring-sky-100">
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
            <TabsContent
              forceMount={exportingPdf ? true : undefined}
              value="vcg"
              className="space-y-5"
              data-print-section
              data-print-title="5. Cadastro e Venda VCG"
            >
              <div className="flex flex-col gap-4 rounded-2xl bg-[#35558D] px-4 py-4 text-white sm:flex-row sm:items-center sm:justify-between sm:px-6">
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
                    value={vcgDay}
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
              <div className="dashboard-kpi-grid grid gap-3">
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
                  label="Matrículas únicas faturáveis"
                  value={brNumber(model.vcgFaturable)}
                  note={`Forms e base Field consolidados, sem duplicidades · ${periodLabel}`}
                  icon={CircleDollarSign}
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
                          type="monotone"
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
                        ? "Todos os meses · origem: Forms"
                        : `${monthLabel(month)} · origem: Forms`
                      : `${dateLabel(parseDate(vcgDay))} · origem: Forms`
                  }
                >
                  {model.formServicesVisible.length ? (
                    <div className="space-y-4">
                      {model.formServicesVisible.map((item) => {
                        const max = Math.max(
                          ...model.formServicesVisible.map((row) => row.value),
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
                                    {brNumber(item.uniqueMatriculas)} matrículas únicas no consolidado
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
                        <TableCell className="font-semibold text-[#0B3B66]">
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
                  label="Registros críticos inválidos"
                  value={brNumber(model.criticalInvalid)}
                  note="Data, recurso, status ou tipo ausente"
                  icon={AlertTriangle}
                  tone={model.criticalInvalid ? "red" : "green"}
                />
                <KpiCard
                  label="Faturamento Termos"
                  value={brNumber(store.termBilling.length)}
                  note="Datas de negociação e valores"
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
                  label="Termos de referência"
                  value={brNumber(store.termReference.length)}
                  note={
                    model.termCasesFromReference
                      ? `${brNumber(model.termCasesFromReference)} O.S. completadas por não estar em nenhum export diário`
                      : "Planilha de referência não carregada"
                  }
                  icon={FileCheck2}
                  tone={store.termReference.length ? "green" : undefined}
                />
              </div>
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
                          <TableCell className="font-semibold text-[#0B3B66]">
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
          className="fixed right-4 bottom-4 z-50 size-11 rounded-full bg-[#0B3B66] text-white shadow-lg hover:bg-[#082F52] sm:right-6 sm:bottom-6"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Voltar ao topo"
          title="Voltar ao topo"
          data-no-print
        >
          <ArrowUp className="size-5" />
        </Button>
      ) : null}
      <footer className="border-t border-slate-200 bg-white px-3 py-4 text-center text-xs text-slate-500 sm:px-5">
        Painel Executivo Interior Lagos · atualização local por Excel/CSV ·
        critérios consolidados dos três dashboards Power BI
      </footer>
    </main>
  );
}
