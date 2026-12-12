export type StageKey = "tambir" | "ct1" | "kurutma" | "eritme";

export type CardStatusFilter = "COMPLETED" | "ACTIVE" | "ANOMALY";

export const CARD_STATUS_LABELS: Record<CardStatusFilter, string> = {
  COMPLETED: "Tamamlanan (4/4)",
  ACTIVE: "Aktif / Açık",
  ANOMALY: "Hatalı / Eksik",
};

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

export interface StageConfig {
  id: string;
  key: StageKey;
  label: string;
  headerBg: string;
  subHeaderBg: string;
  cellBg: string;
  accentText: string;
  borderColor: string;
  barBg: string;
  barBorder: string;
  barText: string;
  chipBg: string;
  dotBg: string;
  buttonSelected: string;
  buttonIdle: string;
}

export const STAGES: StageConfig[] = [
  {
    id: "1",
    key: "tambir",
    label: "Tambır",
    headerBg: "bg-orange-100 dark:bg-orange-950 text-orange-900 dark:text-orange-200",
    subHeaderBg: "bg-orange-50 dark:bg-[#2b1508] text-orange-800 dark:text-orange-300",
    cellBg: "bg-orange-50/40 dark:bg-orange-950/15",
    accentText: "text-orange-600 dark:text-orange-400",
    borderColor: "border-orange-200/80 dark:border-orange-800/40",
    barBg: "bg-orange-500/95 dark:bg-orange-500/85",
    barBorder: "border-orange-700/60 dark:border-orange-300/40",
    barText: "text-white",
    chipBg: "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30",
    dotBg: "bg-orange-500",
    buttonSelected:
      "bg-orange-500 text-white border-orange-600 shadow-md shadow-orange-500/25 scale-[1.02] xl:scale-[1.03]",
    buttonIdle:
      "bg-orange-500/10 border-orange-500/30 text-orange-800 dark:text-orange-300 hover:bg-orange-500/20",
  },
  {
    id: "2",
    key: "ct1",
    label: "Çt1",
    headerBg: "bg-sky-100 dark:bg-sky-950 text-sky-900 dark:text-sky-200",
    subHeaderBg: "bg-sky-50 dark:bg-[#082032] text-sky-800 dark:text-sky-300",
    cellBg: "bg-sky-50/40 dark:bg-sky-950/15",
    accentText: "text-sky-600 dark:text-sky-400",
    borderColor: "border-sky-200/80 dark:border-sky-800/40",
    barBg: "bg-sky-600/95 dark:bg-sky-500/85",
    barBorder: "border-sky-800/60 dark:border-sky-300/40",
    barText: "text-white",
    chipBg: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
    dotBg: "bg-sky-500",
    buttonSelected:
      "bg-sky-600 text-white border-sky-700 shadow-md shadow-sky-600/25 scale-[1.02] xl:scale-[1.03]",
    buttonIdle:
      "bg-sky-500/10 border-sky-500/30 text-sky-800 dark:text-sky-300 hover:bg-sky-500/20",
  },
  {
    id: "3",
    key: "kurutma",
    label: "Kurutma",
    headerBg: "bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200",
    subHeaderBg: "bg-emerald-50 dark:bg-[#06261c] text-emerald-800 dark:text-emerald-300",
    cellBg: "bg-emerald-50/40 dark:bg-emerald-950/15",
    accentText: "text-emerald-600 dark:text-emerald-400",
    borderColor: "border-emerald-200/80 dark:border-emerald-800/40",
    barBg: "bg-emerald-600/95 dark:bg-emerald-500/85",
    barBorder: "border-emerald-800/60 dark:border-emerald-300/40",
    barText: "text-white",
    chipBg: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    dotBg: "bg-emerald-500",
    buttonSelected:
      "bg-emerald-600 text-white border-emerald-700 shadow-md shadow-emerald-600/25 scale-[1.02] xl:scale-[1.03]",
    buttonIdle:
      "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/20",
  },
  {
    id: "4",
    key: "eritme",
    label: "Eritme",
    headerBg: "bg-rose-100 dark:bg-rose-950 text-rose-900 dark:text-rose-200",
    subHeaderBg: "bg-rose-50 dark:bg-[#2d0c16] text-rose-800 dark:text-rose-300",
    cellBg: "bg-rose-50/40 dark:bg-rose-950/15",
    accentText: "text-rose-600 dark:text-rose-400",
    borderColor: "border-rose-200/80 dark:border-rose-800/40",
    barBg: "bg-rose-600/95 dark:bg-rose-500/85",
    barBorder: "border-rose-800/60 dark:border-rose-300/40",
    barText: "text-white",
    chipBg: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
    dotBg: "bg-rose-500",
    buttonSelected:
      "bg-rose-600 text-white border-rose-700 shadow-md shadow-rose-600/25 scale-[1.02] xl:scale-[1.03]",
    buttonIdle:
      "bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-300 hover:bg-rose-500/20",
  },
];

export const getStageById = (islemId: string | number | null | undefined): StageConfig | undefined => {
  if (islemId === null || islemId === undefined) return undefined;
  return STAGES.find((s) => s.id === String(islemId).trim());
};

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

// Saniyesiz saat -> "16:48" (TR saati)
export const formatTimeHM = (iso: string | null): string => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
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

// Saniye -> HH:MM (saniyesiz, 24 saatten büyükse toplam saati doğru gösterir)
export const formatDurationHM = (totalSeconds: number | null | undefined): string => {
  if (totalSeconds === null || totalSeconds === undefined || totalSeconds < 0) return "";
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
};

export const formatShortDuration = (totalSeconds: number): string => {
  if (!totalSeconds || totalSeconds <= 0) return "—";
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  if (hrs > 0) return `${hrs}s ${mins}dk`;
  return `${mins}dk`;
};
