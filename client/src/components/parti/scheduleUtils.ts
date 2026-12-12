import {
  STAGES,
  type PartiReportRow,
  type StageCell,
  type StageKey,
} from "./types";

const TR_OFFSET_MS = 3 * 60 * 60 * 1000; // Türkiye sabit UTC+3
export const DAY_MS = 24 * 60 * 60 * 1000;
const STALE_OPEN_THRESHOLD_MS = 24 * 60 * 60 * 1000;

export type ScheduleViewMode = "GANTT" | "DAILY";
export type ScheduleDaySpan = 3 | 7 | 14;
export type ScheduleColorMode = "PROCESS" | "PARTY";

export interface BlockColorTheme {
  barBg: string;
  barBorder: string;
  barText: string;
  chipBg: string;
}

const PARTY_COLOR_PALETTE: BlockColorTheme[] = [
  {
    barBg: "bg-indigo-500/90 dark:bg-indigo-500/85",
    barBorder: "border-indigo-700/60 dark:border-indigo-300/40",
    barText: "text-white",
    chipBg: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
  },
  {
    barBg: "bg-amber-500/90 dark:bg-amber-500/85",
    barBorder: "border-amber-700/60 dark:border-amber-300/40",
    barText: "text-white",
    chipBg: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  {
    barBg: "bg-emerald-600/90 dark:bg-emerald-500/85",
    barBorder: "border-emerald-800/60 dark:border-emerald-300/40",
    barText: "text-white",
    chipBg: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
  {
    barBg: "bg-sky-600/90 dark:bg-sky-500/85",
    barBorder: "border-sky-800/60 dark:border-sky-300/40",
    barText: "text-white",
    chipBg: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  },
  {
    barBg: "bg-rose-600/90 dark:bg-rose-500/85",
    barBorder: "border-rose-800/60 dark:border-rose-300/40",
    barText: "text-white",
    chipBg: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  },
  {
    barBg: "bg-violet-600/90 dark:bg-violet-500/85",
    barBorder: "border-violet-800/60 dark:border-violet-300/40",
    barText: "text-white",
    chipBg: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
  },
  {
    barBg: "bg-teal-600/90 dark:bg-teal-500/85",
    barBorder: "border-teal-800/60 dark:border-teal-300/40",
    barText: "text-white",
    chipBg: "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30",
  },
  {
    barBg: "bg-fuchsia-600/90 dark:bg-fuchsia-500/85",
    barBorder: "border-fuchsia-800/60 dark:border-fuchsia-300/40",
    barText: "text-white",
    chipBg: "bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/30",
  },
];

export const getPartyColor = (partiNo: string): BlockColorTheme => {
  const num = parseInt(partiNo, 10);
  if (!isNaN(num)) {
    return PARTY_COLOR_PALETTE[Math.abs(num) % PARTY_COLOR_PALETTE.length];
  }
  let hash = 0;
  for (let i = 0; i < partiNo.length; i++) {
    hash = (hash * 31 + partiNo.charCodeAt(i)) | 0;
  }
  return PARTY_COLOR_PALETTE[Math.abs(hash) % PARTY_COLOR_PALETTE.length];
};

/**
 * Verilen timestamp (ms) için Türkiye (UTC+3) saatine göre o günün 00:00:00.000 UTC epoch ms değerini döner.
 */
export const getTrDayStartMs = (timestampMs: number): number => {
  const shifted = timestampMs + TR_OFFSET_MS;
  const dayStartShifted = Math.floor(shifted / DAY_MS) * DAY_MS;
  return dayStartShifted - TR_OFFSET_MS;
};

export interface ScheduleDayColumn {
  key: string; // YYYY-MM-DD (TR)
  startMs: number;
  endMs: number;
  dayNumber: string; // "11"
  monthShort: string; // "Ara"
  weekdayShort: string; // "Cum"
  fullLabel: string; // "11 Ara Cum"
  isToday: boolean;
  isWeekend: boolean;
}

const TR_MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const TR_WEEKDAYS = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];

export const buildDayColumns = (
  windowStartMs: number,
  daySpan: number,
  nowMs: number
): ScheduleDayColumn[] => {
  const todayStartMs = getTrDayStartMs(nowMs);
  const cols: ScheduleDayColumn[] = [];

  for (let i = 0; i < daySpan; i++) {
    const startMs = windowStartMs + i * DAY_MS;
    const endMs = startMs + DAY_MS;
    const trDate = new Date(startMs + TR_OFFSET_MS);
    const y = trDate.getUTCFullYear();
    const m = trDate.getUTCMonth();
    const d = trDate.getUTCDate();
    const wd = trDate.getUTCDay();

    const key = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const dayNumber = String(d).padStart(2, "0");
    const monthShort = TR_MONTHS[m];
    const weekdayShort = TR_WEEKDAYS[wd];

    cols.push({
      key,
      startMs,
      endMs,
      dayNumber,
      monthShort,
      weekdayShort,
      fullLabel: `${dayNumber} ${monthShort} ${weekdayShort}`,
      isToday: startMs === todayStartMs,
      isWeekend: wd === 0 || wd === 6,
    });
  }

  return cols;
};

export interface ScheduleBlock {
  id: string;
  stageKey: StageKey;
  stageLabel: string;
  partiNo: string;
  altParti: string;
  startMs: number;
  endMs: number;
  kind: "COMPLETED" | "ONGOING" | "STALE_OPEN" | "MISSING_START";
  durationSeconds: number | null;
  hasAnomaly: boolean;
  anomalyReason: string | null;
  operatorLabel: string | null;
  stageColor: BlockColorTheme;
  partyColor: BlockColorTheme;
  lane: number;
  cell: StageCell;
  row: PartiReportRow;
}

export interface StageScheduleData {
  stageKey: StageKey;
  blocks: ScheduleBlock[];
  laneCount: number;
  totalDurationSecondsInWindow: number;
  visibleCount: number;
}

/**
 * Rapor satırlarından seçili pencere [windowStartMs, windowEndMs] ile kesişen
 * proses bloklarını üretir ve çakışmaları engellemek için otomatik şeritlere (lane) dizer.
 */
export const buildStageSchedules = (
  rows: PartiReportRow[],
  windowStartMs: number,
  windowEndMs: number,
  nowMs: number
): Record<StageKey, StageScheduleData> => {
  const result = {} as Record<StageKey, StageScheduleData>;

  for (const st of STAGES) {
    const rawBlocks: Omit<ScheduleBlock, "lane">[] = [];

    for (const row of rows) {
      const cell = row.stages[st.key];
      if (!cell || cell.status === "EMPTY") continue;

      const startMs = cell.startAt ? new Date(cell.startAt).getTime() : null;
      const endMs = cell.endAt ? new Date(cell.endAt).getTime() : null;
      const partyColor = getPartyColor(row.parti_no);
      const stageColor: BlockColorTheme = {
        barBg: st.barBg,
        barBorder: st.barBorder,
        barText: st.barText,
        chipBg: st.chipBg,
      };
      const operatorLabel =
        cell.startOperator && cell.endOperator && cell.startOperator !== cell.endOperator
          ? `${cell.startOperator} → ${cell.endOperator}`
          : cell.startOperator || cell.endOperator || null;

      let blockStart = 0;
      let blockEnd = 0;
      let kind: ScheduleBlock["kind"] = "COMPLETED";

      if (cell.status === "COMPLETED" && startMs !== null && endMs !== null) {
        blockStart = startMs;
        blockEnd = Math.max(endMs, startMs + 60_000);
        kind = "COMPLETED";
      } else if (cell.status === "IN_PROGRESS" && startMs !== null) {
        const elapsed = nowMs - startMs;
        if (elapsed >= 0 && elapsed <= STALE_OPEN_THRESHOLD_MS) {
          blockStart = startMs;
          blockEnd = Math.max(nowMs, startMs + 10 * 60_000);
          kind = "ONGOING";
        } else {
          // Eski unutulmuş açık kayıt: grafiği boydan boya bozmamak için işaretçi olarak bırak
          blockStart = startMs;
          blockEnd = startMs + 45 * 60_000;
          kind = "STALE_OPEN";
        }
      } else if (cell.status === "MISSING_START" && endMs !== null) {
        blockStart = endMs - 45 * 60_000;
        blockEnd = endMs;
        kind = "MISSING_START";
      } else {
        continue;
      }

      // Seçili zaman penceresi ile kesişiyor mu?
      if (blockEnd <= windowStartMs || blockStart >= windowEndMs) {
        continue;
      }

      rawBlocks.push({
        id: `${row.parti_no}-${row.alt_parti}-${st.key}`,
        stageKey: st.key,
        stageLabel: st.label,
        partiNo: row.parti_no,
        altParti: row.alt_parti,
        startMs: blockStart,
        endMs: blockEnd,
        kind,
        durationSeconds:
          kind === "ONGOING"
            ? Math.max(0, Math.round((nowMs - blockStart) / 1000))
            : cell.durationSeconds,
        hasAnomaly: cell.hasAnomaly || kind === "STALE_OPEN",
        anomalyReason:
          kind === "STALE_OPEN"
            ? "24 saatten uzun süredir açık (BİTİR basılmamış olabilir)"
            : cell.anomalyReason,
        operatorLabel,
        stageColor,
        partyColor,
        cell,
        row,
      });
    }

    // Başlangıç saatine göre sırala ve çakışmayan şeritlere (lane) yerleştir
    rawBlocks.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);

    const laneEndTimes: number[] = [];
    const packed: ScheduleBlock[] = [];
    const visualGapMs = 5 * 60_000; // 5 dk görsel tampon

    for (const blk of rawBlocks) {
      let assignedLane = -1;
      for (let i = 0; i < laneEndTimes.length; i++) {
        if (laneEndTimes[i] + visualGapMs <= blk.startMs) {
          assignedLane = i;
          break;
        }
      }
      if (assignedLane === -1) {
        assignedLane = laneEndTimes.length;
        laneEndTimes.push(blk.endMs);
      } else {
        laneEndTimes[assignedLane] = blk.endMs;
      }
      packed.push({ ...blk, lane: assignedLane });
    }

    const totalDurationSecondsInWindow = packed.reduce((acc, b) => {
      if (b.kind === "COMPLETED" && b.durationSeconds) {
        return acc + b.durationSeconds;
      }
      return acc;
    }, 0);

    result[st.key] = {
      stageKey: st.key,
      blocks: packed,
      laneCount: Math.max(1, laneEndTimes.length),
      totalDurationSecondsInWindow,
      visibleCount: packed.length,
    };
  }

  return result;
};
