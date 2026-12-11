export type StageKey = "tambir" | "ct1" | "kurutma" | "eritme";

export type PartiStatusFilter = "ALL" | "COMPLETED" | "IN_PROGRESS" | "ANOMALY";

export type PartiSortOption = "LATEST" | "PARTI_DESC" | "PARTI_ASC";

export interface RawLogEntry {
  id: number;
  action_type: number;
  action_label: string;
  operator_id: string;
  operator_name: string | null;
  record_date: string;
}

export interface StageCell {
  islemId: string;
  label: string;
  startAt: string | null;
  endAt: string | null;
  durationSeconds: number | null;
  startOperator: string | null;
  endOperator: string | null;
  status: "COMPLETED" | "IN_PROGRESS" | "MISSING_START" | "EMPTY";
  logCount: number;
  hasAnomaly: boolean;
  anomalyReason: string | null;
  logs: RawLogEntry[];
}

export interface PartiReportRow {
  parti_no: string;
  alt_parti: string;
  stages: Record<StageKey, StageCell>;
  completedStages: number;
  inProgressStages: number;
  hasAnomaly: boolean;
  totalDurationSeconds: number;
  firstActivityAt: string;
  lastActivityAt: string;
}

export interface StageStat {
  key: StageKey;
  id: string;
  label: string;
  completedCount: number;
  inProgressCount: number;
  missingStartCount: number;
  avgSeconds: number;
  medianSeconds: number;
}

export interface PartiReportResponse {
  summary: {
    totalParties: number;
    totalSubParties: number;
    fullyCompletedSubParties: number;
    activeInProgressRows: number;
    anomalyRows: number;
  };
  stageStats: StageStat[];
  availableOperators: Array<{ id: string; name: string }>;
  rows: PartiReportRow[];
}

export const STAGES: Array<{
  key: StageKey;
  label: string;
  headerBg: string;
  subHeaderBg: string;
  cellBg: string;
  accentText: string;
  borderColor: string;
}> = [
  {
    key: "tambir",
    label: "Tambır",
    headerBg: "bg-orange-100 dark:bg-orange-950 text-orange-900 dark:text-orange-200",
    subHeaderBg: "bg-orange-50 dark:bg-[#2b1508] text-orange-800 dark:text-orange-300",
    cellBg: "bg-orange-50/40 dark:bg-orange-950/15",
    accentText: "text-orange-600 dark:text-orange-400",
    borderColor: "border-orange-200/80 dark:border-orange-800/40",
  },
  {
    key: "ct1",
    label: "Çt1",
    headerBg: "bg-sky-100 dark:bg-sky-950 text-sky-900 dark:text-sky-200",
    subHeaderBg: "bg-sky-50 dark:bg-[#082032] text-sky-800 dark:text-sky-300",
    cellBg: "bg-sky-50/40 dark:bg-sky-950/15",
    accentText: "text-sky-600 dark:text-sky-400",
    borderColor: "border-sky-200/80 dark:border-sky-800/40",
  },
  {
    key: "kurutma",
    label: "Kurutma",
    headerBg: "bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200",
    subHeaderBg: "bg-emerald-50 dark:bg-[#06261c] text-emerald-800 dark:text-emerald-300",
    cellBg: "bg-emerald-50/40 dark:bg-emerald-950/15",
    accentText: "text-emerald-600 dark:text-emerald-400",
    borderColor: "border-emerald-200/80 dark:border-emerald-800/40",
  },
  {
    key: "eritme",
    label: "Eritme",
    headerBg: "bg-rose-100 dark:bg-rose-950 text-rose-900 dark:text-rose-200",
    subHeaderBg: "bg-rose-50 dark:bg-[#2d0c16] text-rose-800 dark:text-rose-300",
    cellBg: "bg-rose-50/40 dark:bg-rose-950/15",
    accentText: "text-rose-600 dark:text-rose-400",
    borderColor: "border-rose-200/80 dark:border-rose-800/40",
  },
];

// Tarih -> "7.12.2026" ve Saat -> "16:48:35" (TR saati)
export const formatDatePart = (iso: string | null): string => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "numeric",
    year: "numeric",
    timeZone: "Europe/Istanbul",
  });
};

export const formatTimePart = (iso: string | null): string => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Europe/Istanbul",
  });
};

// Saniye -> HH:MM:SS (24 saatten büyükse toplam saati doğru gösterir)
export const formatDurationHMS = (totalSeconds: number | null | undefined): string => {
  if (totalSeconds === null || totalSeconds === undefined || totalSeconds < 0) return "";
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
};

export const formatShortDuration = (totalSeconds: number): string => {
  if (!totalSeconds || totalSeconds <= 0) return "—";
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  if (hrs > 0) return `${hrs}s ${mins}dk`;
  return `${mins}dk`;
};
