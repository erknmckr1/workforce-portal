import { useState, useMemo, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  X,
  Search,
  AlertTriangle,
  LayoutGrid,
  GanttChart,
  Clock,
  User,
  Sparkles,
  Palette,
  Filter,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  STAGES,
  formatDatePart,
  formatTimeHM,
  formatDurationHM,
  formatShortDuration,
  type PartiReportRow,
} from "./types";
import {
  DAY_MS,
  buildDayColumns,
  buildStageSchedules,
  getTrDayStartMs,
  type ScheduleBlock,
  type ScheduleColorMode,
  type ScheduleDaySpan,
  type ScheduleViewMode,
} from "./scheduleUtils";

interface PartiScheduleModalProps {
  open: boolean;
  onClose: () => void;
  disableEscapeClose?: boolean;
  rows: PartiReportRow[];
  activeExternalFilters?: string[];
  onClearExternalFilters?: () => void;
  onRowClick: (row: PartiReportRow) => void;
}

const LANE_HEIGHT_PX = 34;
const ROW_PADDING_Y_PX = 14;
const LEFT_COL_PX = 160;
const MIN_TIME_ZOOM = 0.5;
const MAX_TIME_ZOOM = 6;
const ZOOM_STEP_FACTOR = 1.2;

const clampZoom = (z: number) =>
  Math.round(Math.min(MAX_TIME_ZOOM, Math.max(MIN_TIME_ZOOM, z)) * 100) / 100;

const matchesPartiSearch = (row: PartiReportRow, rawQuery: string): boolean => {
  const q = rawQuery.trim().replace(/^#/, "").trim().toLowerCase();
  if (!q) return true;
  const p = row.parti_no.trim().toLowerCase();
  const a = row.alt_parti.trim().toLowerCase();
  if (q.includes("/")) {
    const [rawParti, rawAlt] = q.split("/");
    const partiPart = (rawParti || "").trim();
    const altPart = (rawAlt || "").trim();
    if (partiPart && altPart) return p === partiPart && a === altPart;
    if (partiPart) return p === partiPart;
    if (altPart) return a === altPart;
    return true;
  }
  return p.includes(q);
};

interface DailyConnector {
  id: string;
  partiNo: string;
  altParti: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  c1x: number;
  c2x: number;
  textColorClass: string;
}

const extractTextColorClasses = (chipBg: string): string =>
  chipBg
    .split(/\s+/)
    .filter((cls) => cls.startsWith("text-") || cls.includes(":text-"))
    .join(" ");

export function PartiScheduleModal({
  open,
  onClose,
  disableEscapeClose = false,
  rows,
  activeExternalFilters = [],
  onClearExternalFilters,
  onRowClick,
}: PartiScheduleModalProps) {
  const [viewMode, setViewMode] = useState<ScheduleViewMode>("GANTT");
  const [colorMode, setColorMode] = useState<ScheduleColorMode>("PROCESS");
  const [daySpan, setDaySpan] = useState<ScheduleDaySpan>(7);
  const [timeZoom, setTimeZoom] = useState<number>(1);
  // Pencere bitiş günü: null ise otomatik olarak bugünü (TR) baz alır
  const [anchorEndDayMs, setAnchorEndDayMs] = useState<number | null>(null);
  const [partyFilter, setPartyFilter] = useState("");
  const [hoveredBlock, setHoveredBlock] = useState<ScheduleBlock | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(
    () => typeof document !== "undefined" && !!document.fullscreenElement
  );
  const enteredFullscreenHereRef = useRef(false);

  const toggleBrowserFullscreen = useCallback(() => {
    if (typeof document === "undefined") return;
    if (document.fullscreenElement) {
      enteredFullscreenHereRef.current = false;
      document.exitFullscreen().catch(() => {});
    } else if (typeof document.documentElement.requestFullscreen === "function") {
      document.documentElement
        .requestFullscreen()
        .then(() => {
          enteredFullscreenHereRef.current = true;
        })
        .catch(() => {});
    }
  }, []);

  const handleCloseModal = useCallback(() => {
    if (
      typeof document !== "undefined" &&
      document.fullscreenElement &&
      enteredFullscreenHereRef.current
    ) {
      enteredFullscreenHereRef.current = false;
      document.exitFullscreen().catch(() => {});
    }
    onClose();
  }, [onClose]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const active = !!document.fullscreenElement;
      setIsBrowserFullscreen(active);
      if (!active) {
        enteredFullscreenHereRef.current = false;
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    if (
      !open &&
      typeof document !== "undefined" &&
      document.fullscreenElement &&
      enteredFullscreenHereRef.current
    ) {
      enteredFullscreenHereRef.current = false;
      document.exitFullscreen().catch(() => {});
    }
  }, [open]);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollAnchorRef = useRef<{ ratio: number; pointerOffsetX: number } | null>(null);
  const dailyMatrixRef = useRef<HTMLDivElement | null>(null);
  const dailyCardElsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [dailyOverlay, setDailyOverlay] = useState<{
    width: number;
    height: number;
    items: DailyConnector[];
  }>({ width: 0, height: 0, items: [] });

  const applyTimeZoom = useCallback(
    (nextZoomRaw: number, clientX?: number) => {
      const container = scrollContainerRef.current;
      const nextZoom = clampZoom(nextZoomRaw);

      setTimeZoom((prevZoom) => {
        if (nextZoom === prevZoom) return prevZoom;

        if (container) {
          const rect = container.getBoundingClientRect();
          const timelineViewportWidth = Math.max(1, rect.width - LEFT_COL_PX);
          const pointerOffsetX =
            clientX !== undefined
              ? Math.max(0, Math.min(timelineViewportWidth, clientX - rect.left - LEFT_COL_PX))
              : timelineViewportWidth / 2;
          const currentTimelineWidth = Math.max(1, container.scrollWidth - LEFT_COL_PX);
          const ratio = (container.scrollLeft + pointerOffsetX) / currentTimelineWidth;
          pendingScrollAnchorRef.current = { ratio, pointerOffsetX };
        }

        return nextZoom;
      });
    },
    []
  );

  // Zoom sonrası imleç altındaki zaman noktasını koru (titreşimsiz senkron ayar)
  useLayoutEffect(() => {
    const anchor = pendingScrollAnchorRef.current;
    const container = scrollContainerRef.current;
    if (!anchor || !container) return;
    pendingScrollAnchorRef.current = null;

    const newTimelineWidth = Math.max(1, container.scrollWidth - LEFT_COL_PX);
    const targetScrollLeft = anchor.ratio * newTimelineWidth - anchor.pointerOffsetX;
    container.scrollLeft = Math.max(0, targetScrollLeft);
  }, [timeZoom, daySpan]);

  // Ctrl + Scroll (ve trackpad pinch) ile zaman eksenini yakınlaştır / daralt
  useEffect(() => {
    if (!open || viewMode !== "GANTT") return;
    const container = scrollContainerRef.current;
    if (!container) return;

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();

      // Trackpad pinch küçük deltaY, fare tekeri daha büyük deltaY üretir
      const zoomFactor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      setTimeZoom((prevZoom) => {
        const nextZoom = clampZoom(prevZoom * zoomFactor);
        if (nextZoom === prevZoom) return prevZoom;

        const rect = container.getBoundingClientRect();
        const timelineViewportWidth = Math.max(1, rect.width - LEFT_COL_PX);
        const pointerOffsetX = Math.max(
          0,
          Math.min(timelineViewportWidth, e.clientX - rect.left - LEFT_COL_PX)
        );
        const currentTimelineWidth = Math.max(1, container.scrollWidth - LEFT_COL_PX);
        const ratio = (container.scrollLeft + pointerOffsetX) / currentTimelineWidth;
        pendingScrollAnchorRef.current = { ratio, pointerOffsetX };

        return nextZoom;
      });
    };

    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleWheel);
  }, [open, viewMode]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [open]);

  useEffect(() => {
    if (!open || disableEscapeClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector('[data-slot="dialog-content"]')) return;
      onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, disableEscapeClose, onClose]);

  const todayStartMs = useMemo(() => getTrDayStartMs(nowMs), [nowMs]);

  // Varsayılan bitiş günü: bugünün başlangıcı (böylece [bugün - (daySpan-1), bugün + 1 gün) aralığı görünür)
  const effectiveEndDayStartMs = anchorEndDayMs ?? todayStartMs;
  const windowStartMs = effectiveEndDayStartMs - (daySpan - 1) * DAY_MS;
  const windowEndMs = effectiveEndDayStartMs + DAY_MS;
  const totalWindowMs = daySpan * DAY_MS;

  const dayColumns = useMemo(
    () => (open ? buildDayColumns(windowStartMs, daySpan, nowMs) : []),
    [open, windowStartMs, daySpan, nowMs]
  );

  // Parti / Alt Parti filtresi (örn: 149, 149/2, /2)
  const filteredRows = useMemo(() => {
    if (!partyFilter.trim()) return rows;
    return rows.filter((r) => matchesPartiSearch(r, partyFilter));
  }, [rows, partyFilter]);

  const stageSchedules = useMemo(
    () =>
      open
        ? buildStageSchedules(filteredRows, windowStartMs, windowEndMs, nowMs)
        : null,
    [open, filteredRows, windowStartMs, windowEndMs, nowMs]
  );

  // Aktif vurgulanan parti ve alt parti (hover edilen bar)
  const highlightedParty = hoveredBlock?.partiNo || null;
  const highlightedSubPartyKey = hoveredBlock
    ? `${hoveredBlock.partiNo}::${hoveredBlock.altParti}`
    : null;

  // "Şimdi" dikey çizgisinin yüzdelik konumu
  const nowPercent = useMemo(() => {
    if (!open || nowMs < windowStartMs || nowMs > windowEndMs) return null;
    return ((nowMs - windowStartMs) / totalWindowMs) * 100;
  }, [open, nowMs, windowStartMs, windowEndMs, totalWindowMs]);

  const handleShiftWindow = (deltaDays: number) => {
    const base = anchorEndDayMs ?? todayStartMs;
    setAnchorEndDayMs(base + deltaDays * DAY_MS);
  };

  const handleJumpToday = () => {
    setAnchorEndDayMs(null);
  };

  // Parti araması yapıldığında eşleşen kayıt mevcut tarih aralığının dışındaysa otomatik o tarihe atla
  const handlePartyFilterChange = (val: string) => {
    setPartyFilter(val);
    const q = val.trim().toLowerCase();
    if (!q) {
      setAnchorEndDayMs(null);
      return;
    }

    const matched = rows.filter((r) => matchesPartiSearch(r, val));
    if (matched.length === 0) return;

    const hasAnyInCurrentWindow = matched.some((r) => {
      const firstMs = new Date(r.firstActivityAt).getTime();
      const lastMs = new Date(r.lastActivityAt).getTime();
      return lastMs >= windowStartMs && firstMs < windowEndMs;
    });

    if (!hasAnyInCurrentWindow) {
      let maxMs = 0;
      for (const r of matched) {
        const t = new Date(r.lastActivityAt).getTime();
        if (t > maxMs) maxMs = t;
      }
      if (maxMs > 0) {
        setAnchorEndDayMs(getTrDayStartMs(maxMs));
      }
    }
  };

  // En son kaydın olduğu güne hızlı gitme (aktif filtreye göre hesaplanır)
  const latestActivityDayMs = useMemo(() => {
    const targetRows = filteredRows.length > 0 ? filteredRows : rows;
    if (targetRows.length === 0) return null;
    let maxMs = 0;
    for (const r of targetRows) {
      const t = new Date(r.lastActivityAt).getTime();
      if (t > maxMs) maxMs = t;
    }
    return maxMs > 0 ? getTrDayStartMs(maxMs) : null;
  }, [filteredRows, rows]);

  // Günlük Kartlar görünümünde aynı proses içinde ertesi güne sarkan işlemler için yumuşak SVG okları ölç
  useEffect(() => {
    if (!open || viewMode !== "DAILY" || !stageSchedules) return;
    const wrapper = dailyMatrixRef.current;
    if (!wrapper) return;

    const measure = () => {
      const wrapRect = wrapper.getBoundingClientRect();
      const width = wrapper.scrollWidth;
      const height = wrapper.scrollHeight;
      const items: DailyConnector[] = [];

      for (const st of STAGES) {
        const blocks = stageSchedules[st.key].blocks;
        for (let i = 0; i < dayColumns.length - 1; i++) {
          const day = dayColumns[i];
          const nextDay = dayColumns[i + 1];

          // Sadece aynı proses satırında day -> nextDay sınırını aşan aynı işlemi eşle
          const crossing = blocks.filter(
            (b) =>
              b.startMs < day.endMs &&
              b.endMs > day.endMs &&
              b.startMs < nextDay.endMs &&
              b.endMs > nextDay.startMs
          );

          crossing.forEach((blk, idx) => {
            const fromEl = dailyCardElsRef.current.get(`${st.key}::${blk.id}::${day.key}`);
            const toEl = dailyCardElsRef.current.get(`${st.key}::${blk.id}::${nextDay.key}`);
            if (!fromEl || !toEl) return;

            const fromRect = fromEl.getBoundingClientRect();
            const toRect = toEl.getBoundingClientRect();

            const x1 = fromRect.right - wrapRect.left;
            const y1 = fromRect.top + fromRect.height / 2 - wrapRect.top;
            const x2 = toRect.left - wrapRect.left - 2.5;
            const y2 = toRect.top + toRect.height / 2 - wrapRect.top;
            const dx = Math.max(6, x2 - x1);

            // Aynı gün sınırından birden fazla işlem geçiyorsa çizgileri hafifçe ayır
            const spread =
              crossing.length > 1
                ? Math.max(-6, Math.min(6, (idx - (crossing.length - 1) / 2) * 4))
                : 0;

            const c1x = x1 + dx * 0.62 + spread;
            const c2x = x2 - dx * 0.62 + spread;
            const activeColor = colorMode === "PROCESS" ? blk.stageColor : blk.partyColor;

            items.push({
              id: `${st.key}::${blk.id}::${day.key}->${nextDay.key}`,
              partiNo: blk.partiNo,
              altParti: blk.altParti,
              x1,
              y1,
              x2,
              y2,
              c1x,
              c2x,
              textColorClass: extractTextColorClasses(activeColor.chipBg),
            });
          });
        }
      }

      setDailyOverlay({ width, height, items });
    };

    const rafId = window.requestAnimationFrame(measure);
    const observer = new ResizeObserver(() => {
      window.requestAnimationFrame(measure);
    });
    observer.observe(wrapper);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [open, viewMode, stageSchedules, dayColumns, colorMode]);

  if (!open || !stageSchedules) return null;

  const totalVisibleBlocks = STAGES.reduce(
    (acc, st) => acc + stageSchedules[st.key].visibleCount,
    0
  );

  const rangeLabel =
    dayColumns.length > 0
      ? `${dayColumns[0].dayNumber} ${dayColumns[0].monthShort} – ${dayColumns[dayColumns.length - 1].dayNumber} ${dayColumns[dayColumns.length - 1].monthShort}`
      : "";

  // Gantt kolon genişliği (gün aralığı + Ctrl+Scroll saat ölçeğine göre dinamik)
  const baseDayMinPx = daySpan === 3 ? 340 : daySpan === 7 ? 190 : 120;
  const ganttDayMinPx = Math.max(64, Math.round(baseDayMinPx * timeZoom));
  const ganttTimelineMinWidth = daySpan * ganttDayMinPx;

  // Yakınlaştırma seviyesine göre dinamik saat ölçeği (12s / 8s / 4s / 2s / 1s)
  const hourStep =
    ganttDayMinPx >= 1050
      ? 1
      : ganttDayMinPx >= 640
      ? 2
      : ganttDayMinPx >= 340
      ? 4
      : ganttDayMinPx >= 150
      ? 8
      : 12;

  const hourTicks = Array.from({ length: 24 / hourStep }, (_, idx) => idx * hourStep);
  const zoomPercent = Math.round(timeZoom * 100);

  return (
    <div
      className={cn(
        "fixed inset-0 z-60 flex flex-col animate-in fade-in duration-150",
        isBrowserFullscreen
          ? "bg-background p-0"
          : "bg-background/95 backdrop-blur-md p-2 sm:p-3.5"
      )}
    >
      <div
        className={cn(
          "bg-card overflow-hidden flex flex-col flex-1 min-h-0",
          !isBrowserFullscreen && "border border-border rounded-2xl shadow-2xl"
        )}
      >
        {/* ========================================================= */}
        {/* 1. ÜST ARAÇ ÇUBUĞU                                         */}
        {/* ========================================================= */}
        <div className="shrink-0 px-3.5 sm:px-4 py-2.5 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
              <CalendarRange size={16} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xs sm:text-sm font-black uppercase tracking-tight text-foreground">
                  Parti Proses Çizelgesi
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-secondary border border-border font-mono text-[10px] font-black text-foreground">
                  {rangeLabel}
                </span>
              </div>
              <p className="text-[10px] text-muted-foreground font-medium hidden sm:block">
                Sol: Prosesler (Tambır, Çt1, Kurutma, Eritme) • Üst: Tarihler • Detay için bara tıklayın
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Görünüm Anahtarı: Gantt vs Günlük Kartlar */}
            <div className="inline-flex items-center p-0.5 rounded-lg bg-secondary border border-border">
              <button
                type="button"
                onClick={() => setViewMode("GANTT")}
                className={cn(
                  "flex items-center gap-1 px-2.5 h-6.5 rounded-md text-[11px] font-bold transition-all cursor-pointer",
                  viewMode === "GANTT"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <GanttChart size={13} />
                <span>Zaman Çizelgesi</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("DAILY")}
                className={cn(
                  "flex items-center gap-1 px-2.5 h-6.5 rounded-md text-[11px] font-bold transition-all cursor-pointer",
                  viewMode === "DAILY"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <LayoutGrid size={13} />
                <span>Günlük Kartlar</span>
              </button>
            </div>

            {/* Renklendirme Modu: Proses Rengi vs Parti Rengi */}
            <div
              className="inline-flex items-center p-0.5 rounded-lg bg-secondary border border-border"
              title="Bar renklendirme modu"
            >
              <Palette size={12} className="text-muted-foreground ml-1.5 mr-1 hidden sm:block" />
              <button
                type="button"
                onClick={() => setColorMode("PROCESS")}
                className={cn(
                  "px-2 h-6.5 rounded-md text-[11px] font-bold transition-all cursor-pointer",
                  colorMode === "PROCESS"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Proses
              </button>
              <button
                type="button"
                onClick={() => setColorMode("PARTY")}
                className={cn(
                  "px-2 h-6.5 rounded-md text-[11px] font-bold transition-all cursor-pointer",
                  colorMode === "PARTY"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Parti
              </button>
            </div>

            {/* Gün Aralığı (Zoom): 3G / 7G / 14G */}
            <div className="inline-flex items-center p-0.5 rounded-lg bg-secondary border border-border">
              {([3, 7, 14] as ScheduleDaySpan[]).map((span) => (
                <button
                  key={span}
                  type="button"
                  onClick={() => {
                    setDaySpan(span);
                    setTimeZoom(1);
                  }}
                  className={cn(
                    "px-2 h-6.5 rounded-md text-[11px] font-mono font-black transition-all cursor-pointer",
                    daySpan === span
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {span}G
                </button>
              ))}
            </div>

            {/* Saat Ölçeği Yakınlaştırma (Ctrl + Scroll ile de çalışır) */}
            {viewMode === "GANTT" && (
              <div
                className="inline-flex items-center p-0.5 rounded-lg bg-secondary border border-border"
                title="Saat aralığını daralt / genişlet (Ctrl + Scroll)"
              >
                <button
                  type="button"
                  onClick={() => applyTimeZoom(timeZoom / ZOOM_STEP_FACTOR)}
                  disabled={timeZoom <= MIN_TIME_ZOOM}
                  className="h-6.5 w-6 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-card/80 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  title="Saat ölçeğini daralt (Ctrl + Aşağı Kaydır)"
                >
                  <ZoomOut size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => applyTimeZoom(1)}
                  className={cn(
                    "px-1.5 h-6.5 rounded-md text-[10px] font-mono font-black transition-colors cursor-pointer min-w-10 text-center",
                    timeZoom !== 1
                      ? "text-indigo-600 dark:text-indigo-400 hover:bg-card/80"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  title="Saat ölçeğini sıfırla (%100)"
                >
                  %{zoomPercent}
                </button>
                <button
                  type="button"
                  onClick={() => applyTimeZoom(timeZoom * ZOOM_STEP_FACTOR)}
                  disabled={timeZoom >= MAX_TIME_ZOOM}
                  className="h-6.5 w-6 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-card/80 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  title="Saat ölçeğini genişlet (Ctrl + Yukarı Kaydır)"
                >
                  <ZoomIn size={12} />
                </button>
              </div>
            )}

            {/* Tarih Kaydırma */}
            <div className="inline-flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => handleShiftWindow(-daySpan)}
                className="h-7.5 w-7 flex items-center justify-center rounded-l-lg bg-secondary hover:bg-muted border border-border text-foreground cursor-pointer transition-colors"
                title={`Önceki ${daySpan} gün`}
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                onClick={handleJumpToday}
                className="h-7.5 px-2.5 bg-secondary hover:bg-muted border-y border-border text-[11px] font-bold text-foreground cursor-pointer transition-colors"
              >
                Bugün
              </button>
              <button
                type="button"
                onClick={() => handleShiftWindow(daySpan)}
                className="h-7.5 w-7 flex items-center justify-center rounded-r-lg bg-secondary hover:bg-muted border border-border text-foreground cursor-pointer transition-colors"
                title={`Sonraki ${daySpan} gün`}
              >
                <ChevronRight size={14} />
              </button>
            </div>

            {/* Parti No Filtrele / Vurgula */}
            <div className="relative">
              <Search
                size={12}
                className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              />
              <input
                type="text"
                value={partyFilter}
                onChange={(e) => handlePartyFilterChange(e.target.value)}
                placeholder="149 veya 149/2"
                title="Parti veya alt parti ara (örn: 149, 149/2, /2)"
                className="h-7.5 w-32 pl-7 pr-6 bg-secondary/80 border border-border rounded-lg text-[11px] font-bold text-foreground placeholder:text-muted-foreground outline-none focus:border-indigo-500 font-mono"
              />
              {partyFilter && (
                <button
                  type="button"
                  onClick={() => handlePartyFilterChange("")}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X size={11} />
                </button>
              )}
            </div>

            {/* F11 Tarayıcı Tam Ekran */}
            <button
              type="button"
              onClick={toggleBrowserFullscreen}
              className={cn(
                "flex items-center justify-center w-7.5 h-7.5 rounded-lg border transition-all cursor-pointer active:scale-95",
                isBrowserFullscreen
                  ? "bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-500"
                  : "bg-secondary/80 text-foreground border-border hover:bg-secondary"
              )}
              title={isBrowserFullscreen ? "Tam Ekrandan Çık" : "Tam Ekran (F11)"}
            >
              {isBrowserFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>

            {/* Kapat */}
            <button
              type="button"
              onClick={handleCloseModal}
              className="flex items-center gap-1 px-2.5 h-7.5 rounded-lg font-bold text-[11px] uppercase tracking-wider bg-foreground text-background hover:opacity-90 transition-all cursor-pointer active:scale-95"
              title="Çizelgeyi Kapat (ESC)"
            >
              <X size={13} />
              <span>Kapat</span>
            </button>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 1.5 AKTİF DIŞ FİLTRE BİLGİ ŞERİDİ                         */}
        {/* ========================================================= */}
        {activeExternalFilters.length > 0 && (
          <div className="shrink-0 px-3.5 sm:px-4 py-1.5 border-b border-indigo-500/20 bg-indigo-500/5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 font-black text-indigo-600 dark:text-indigo-400">
                <Filter size={11} />
                Rapor filtresi aktif:
              </span>
              {activeExternalFilters.map((label) => (
                <span
                  key={label}
                  className="px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 text-[10px] font-bold"
                >
                  {label}
                </span>
              ))}
              <span className="text-[10px] text-muted-foreground font-medium">
                (Çizelge yalnızca bu filtrelere uyan {rows.length} satırı gösterir)
              </span>
            </div>
            {onClearExternalFilters && (
              <button
                type="button"
                onClick={onClearExternalFilters}
                className="px-2 py-0.5 rounded-md bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 text-[10px] font-black cursor-pointer transition-colors"
              >
                Tüm Rapor Filtrelerini Temizle
              </button>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* 2. ANA ÇİZELGE ALANI (GANTT veya GÜNLÜK KARTLAR)          */}
        {/* ========================================================= */}
        <div
          ref={scrollContainerRef}
          className="flex-1 min-h-0 overflow-auto custom-scrollbar relative bg-background/40"
        >
          {totalVisibleBlocks === 0 && (
            <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-amber-700 dark:text-amber-300">
              <span>
                {partyFilter.trim() && activeExternalFilters.length > 0
                  ? `"${partyFilter.trim()}" araması için sonuç yok (ana rapordaki aktif filtreler veriyi daraltıyor olabilir).`
                  : `Seçili tarih aralığında (${rangeLabel}) görüntülenen proses hareketi yok.`}
              </span>
              <div className="flex items-center gap-2">
                {activeExternalFilters.length > 0 && onClearExternalFilters && (
                  <button
                    type="button"
                    onClick={onClearExternalFilters}
                    className="px-2.5 py-1 rounded-md bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-700 dark:text-indigo-300 border border-indigo-500/40 text-[11px] font-black cursor-pointer transition-colors"
                  >
                    Rapor Filtrelerini Temizle
                  </button>
                )}
                {latestActivityDayMs !== null && (
                  <button
                    type="button"
                    onClick={() => setAnchorEndDayMs(latestActivityDayMs)}
                    className="px-2.5 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-[11px] font-black cursor-pointer transition-colors"
                  >
                    Son Hareketin Olduğu Tarihe Git →
                  </button>
                )}
              </div>
            </div>
          )}

          {viewMode === "GANTT" ? (
            /* -------------------- GANTT GÖRÜNÜMÜ -------------------- */
            <div
              className="flex flex-col min-h-full"
              style={{
                minWidth: `${LEFT_COL_PX + ganttTimelineMinWidth}px`,
                width: timeZoom < 1 ? `${LEFT_COL_PX + ganttTimelineMinWidth}px` : undefined,
              }}
            >
              {/* Sticky Üst Tarih Başlığı */}
              <div className="sticky top-0 z-30 flex border-b border-border bg-card shadow-xs">
                {/* Sol Köşe (Sticky Left + Top) */}
                <div className="sticky left-0 z-40 w-40 min-w-40 max-w-40 shrink-0 px-3 py-2 bg-card border-r-2 border-border flex flex-col justify-center">
                  <span className="text-[11px] font-black uppercase tracking-wider text-foreground">
                    Prosesler
                  </span>
                  <span className="text-[9px] font-bold text-muted-foreground">
                    {totalVisibleBlocks} işlem gösteriliyor
                  </span>
                </div>

                {/* Tarih Sütunları */}
                <div
                  className="flex-1 grid"
                  style={{
                    gridTemplateColumns: `repeat(${daySpan}, minmax(${ganttDayMinPx}px, 1fr))`,
                  }}
                >
                  {dayColumns.map((day) => (
                    <div
                      key={day.key}
                      className={cn(
                        "border-r border-border last:border-r-0 flex flex-col",
                        day.isToday
                          ? "bg-indigo-500/10"
                          : day.isWeekend
                          ? "bg-muted/40"
                          : "bg-card"
                      )}
                    >
                      <div className="px-2 py-1.5 flex items-center justify-center gap-1.5 border-b border-border/60">
                        <span
                          className={cn(
                            "text-xs font-black tracking-tight",
                            day.isToday ? "text-indigo-600 dark:text-indigo-400" : "text-foreground"
                          )}
                        >
                          {day.dayNumber} {day.monthShort}
                        </span>
                        <span className="text-[10px] font-bold text-muted-foreground">
                          {day.weekdayShort}
                        </span>
                        {day.isToday && (
                          <span className="px-1.5 py-0.2 rounded bg-indigo-600 text-white text-[9px] font-black uppercase">
                            Bugün
                          </span>
                        )}
                      </div>
                      {/* Dinamik Saat Ölçeği (zoom'a göre 12s / 8s / 4s / 2s / 1s) */}
                      <div
                        className="grid text-[9px] font-mono font-bold text-muted-foreground/80"
                        style={{ gridTemplateColumns: `repeat(${hourTicks.length}, minmax(0, 1fr))` }}
                      >
                        {hourTicks.map((hour, idx) => {
                          const isShiftStart = hour === 8 || hour === 16;
                          return (
                            <div
                              key={hour}
                              className={cn(
                                "px-1 py-0.5 truncate",
                                idx < hourTicks.length - 1 && "border-r border-dashed border-border/60",
                                isShiftStart && "text-foreground/80"
                              )}
                            >
                              {`${String(hour).padStart(2, "0")}:00`}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4 Proses Satırı */}
              <div className="flex-1 flex flex-col divide-y-2 divide-border">
                {STAGES.map((st) => {
                  const sched = stageSchedules[st.key];
                  const rowHeight = Math.max(
                    88,
                    sched.laneCount * LANE_HEIGHT_PX + ROW_PADDING_Y_PX * 2
                  );

                  return (
                    <div
                      key={st.key}
                      className="flex items-stretch"
                      style={{ minHeight: `${rowHeight}px` }}
                    >
                      {/* Sol Sabit Proses Hücresi */}
                      <div
                        className={cn(
                          "sticky left-0 z-20 w-40 min-w-40 max-w-40 shrink-0 px-3 py-3 border-r-2 border-border flex flex-col justify-center gap-1 bg-card"
                        )}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={cn(
                              "text-xs font-black uppercase tracking-wider px-2 py-0.5 rounded-md border",
                              st.headerBg,
                              st.borderColor
                            )}
                          >
                            {st.label}
                          </span>
                          <span className="text-[10px] font-mono font-black text-muted-foreground">
                            {sched.visibleCount}
                          </span>
                        </div>
                        <div className="text-[10px] font-bold text-muted-foreground flex items-center gap-1 mt-0.5">
                          <Clock size={10} className="shrink-0" />
                          <span>
                            Toplam:{" "}
                            <strong className="font-mono text-foreground">
                              {formatShortDuration(sched.totalDurationSecondsInWindow)}
                            </strong>
                          </span>
                        </div>
                      </div>

                      {/* Sağ Zaman Izgarası + Barlar */}
                      <div className={cn("flex-1 relative", st.cellBg)}>
                        {/* Arka Plan Gün ve Vardiya Çizgileri */}
                        <div
                          className="absolute inset-0 grid pointer-events-none"
                          style={{
                            gridTemplateColumns: `repeat(${daySpan}, minmax(${ganttDayMinPx}px, 1fr))`,
                          }}
                        >
                          {dayColumns.map((day) => (
                            <div
                              key={day.key}
                              className={cn(
                                "border-r border-border/80 last:border-r-0 grid",
                                day.isToday && "bg-indigo-500/[0.04]",
                                day.isWeekend && "bg-muted/25"
                              )}
                              style={{ gridTemplateColumns: `repeat(${hourTicks.length}, minmax(0, 1fr))` }}
                            >
                              {hourTicks.map((hour, idx) => {
                                const nextHour = hourTicks[idx + 1];
                                const isShiftBoundary = nextHour === 8 || nextHour === 16;
                                return (
                                  <div
                                    key={hour}
                                    className={cn(
                                      idx < hourTicks.length - 1 &&
                                        (isShiftBoundary
                                          ? "border-r border-dashed border-border/70"
                                          : "border-r border-dashed border-border/35")
                                    )}
                                  />
                                );
                              })}
                            </div>
                          ))}
                        </div>

                        {/* "Şimdi" Kırmızı Dikey Çizgisi */}
                        {nowPercent !== null && (
                          <div
                            className="absolute top-0 bottom-0 w-0.5 bg-red-500/80 z-10 pointer-events-none"
                            style={{ left: `${nowPercent}%` }}
                          />
                        )}

                        {/* Proses Zaman Barları */}
                        {sched.blocks.map((blk) => {
                          const clampedStart = Math.max(blk.startMs, windowStartMs);
                          const clampedEnd = Math.min(blk.endMs, windowEndMs);
                          const leftPct = ((clampedStart - windowStartMs) / totalWindowMs) * 100;
                          const widthPct = Math.max(
                            ((clampedEnd - clampedStart) / totalWindowMs) * 100,
                            0.6
                          );
                          const topPx = ROW_PADDING_Y_PX + blk.lane * LANE_HEIGHT_PX;

                          const isExactSubParty =
                            highlightedSubPartyKey === `${blk.partiNo}::${blk.altParti}`;
                          const isSamePartyOtherSub =
                            highlightedParty === blk.partiNo && !isExactSubParty;
                          const isDimmed =
                            highlightedParty !== null && highlightedParty !== blk.partiNo;
                          const isMarker =
                            blk.kind === "STALE_OPEN" || blk.kind === "MISSING_START";
                          const activeColor =
                            colorMode === "PROCESS" ? blk.stageColor : blk.partyColor;

                          return (
                            <button
                              key={blk.id}
                              type="button"
                              onMouseEnter={() => setHoveredBlock(blk)}
                              onMouseLeave={() => setHoveredBlock(null)}
                              onClick={() => onRowClick(blk.row)}
                              style={{
                                left: `${leftPct}%`,
                                width: isMarker ? "auto" : `${widthPct}%`,
                                top: `${topPx}px`,
                                height: `${LANE_HEIGHT_PX - 6}px`,
                                minWidth: isMarker ? "64px" : "24px",
                              }}
                              className={cn(
                                "absolute z-10 rounded-lg border px-1.5 flex items-center gap-1 text-[10px] font-mono font-black overflow-hidden transition-all cursor-pointer shadow-xs select-none",
                                isMarker
                                  ? "bg-amber-500/20 text-amber-900 dark:text-amber-200 border-amber-500/60 border-dashed"
                                  : cn(activeColor.barBg, activeColor.barBorder, activeColor.barText),
                                blk.kind === "ONGOING" &&
                                  "border-r-4 border-r-emerald-300 border-dashed",
                                isExactSubParty &&
                                  "z-20 ring-2 ring-foreground scale-[1.03] shadow-md",
                                isSamePartyOtherSub &&
                                  "z-15 opacity-75 ring-1 ring-foreground/45",
                                isDimmed && "opacity-20"
                              )}
                              title={`Parti #${blk.partiNo}/${blk.altParti} • ${blk.stageLabel}`}
                            >
                              {blk.kind === "ONGOING" && (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-200 animate-pulse shrink-0" />
                              )}
                              {(blk.hasAnomaly || isMarker) && (
                                <AlertTriangle
                                  size={10}
                                  className={cn(
                                    "shrink-0",
                                    isMarker ? "text-amber-600 dark:text-amber-400" : "text-amber-200"
                                  )}
                                />
                              )}
                              <span className="truncate">
                                #{blk.partiNo}/{blk.altParti}
                              </span>
                              {blk.durationSeconds !== null && widthPct > 4 && !isMarker && (
                                <span className="text-[9px] opacity-85 hidden sm:inline shrink-0">
                                  ({formatShortDuration(blk.durationSeconds)})
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* -------------------- GÜNLÜK KARTLAR MATRİSİ -------------------- */
            <div ref={dailyMatrixRef} className="relative w-max min-w-full">
              {dailyOverlay.items.length > 0 && (
                <svg
                  aria-hidden="true"
                  width={dailyOverlay.width}
                  height={dailyOverlay.height}
                  className="pointer-events-none absolute inset-0 z-10 overflow-visible"
                >
                  {dailyOverlay.items.map((conn) => {
                    const isExactSubParty =
                      highlightedSubPartyKey === `${conn.partiNo}::${conn.altParti}`;
                    const isSamePartyOtherSub =
                      highlightedParty === conn.partiNo && !isExactSubParty;
                    const isDimmed =
                      highlightedParty !== null && highlightedParty !== conn.partiNo;

                    const curvePath = `M ${conn.x1} ${conn.y1} C ${conn.c1x} ${conn.y1}, ${conn.c2x} ${conn.y2}, ${conn.x2} ${conn.y2}`;
                    const chevronPath = `M ${conn.x2 - 5} ${conn.y2 - 3.5} Q ${conn.x2 - 0.8} ${conn.y2 - 0.4} ${conn.x2} ${conn.y2} Q ${conn.x2 - 0.8} ${conn.y2 + 0.4} ${conn.x2 - 5} ${conn.y2 + 3.5}`;

                    return (
                      <g
                        key={conn.id}
                        className={cn(
                          "transition-opacity duration-150",
                          conn.textColorClass,
                          isExactSubParty
                            ? "opacity-95"
                            : isSamePartyOtherSub
                            ? "opacity-65"
                            : isDimmed
                            ? "opacity-10"
                            : "opacity-45"
                        )}
                      >
                        <circle
                          cx={conn.x1}
                          cy={conn.y1}
                          r={isExactSubParty ? 2.6 : 1.9}
                          fill="currentColor"
                        />
                        <path
                          d={curvePath}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={isExactSubParty ? 2.4 : 1.6}
                          strokeLinecap="round"
                        />
                        <path
                          d={chevronPath}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={isExactSubParty ? 2.2 : 1.6}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </g>
                    );
                  })}
                </svg>
              )}

              <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-30 shadow-xs">
                <tr>
                  <th className="sticky left-0 z-40 w-40 min-w-40 max-w-40 bg-card border-b border-r-2 border-border px-3 py-2.5 text-left font-black uppercase tracking-wider text-foreground">
                    Prosesler
                  </th>
                  {dayColumns.map((day) => (
                    <th
                      key={day.key}
                      className={cn(
                        "border-b border-r border-border last:border-r-0 px-2.5 py-2 text-center min-w-40",
                        day.isToday
                          ? "bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300"
                          : day.isWeekend
                          ? "bg-muted text-muted-foreground"
                          : "bg-card text-foreground"
                      )}
                    >
                      <div className="flex items-center justify-center gap-1.5">
                        <span className="font-black">
                          {day.dayNumber} {day.monthShort}
                        </span>
                        <span className="text-[10px] font-bold opacity-75">
                          {day.weekdayShort}
                        </span>
                        {day.isToday && (
                          <span className="px-1.5 py-0.2 rounded bg-indigo-600 text-white text-[9px] font-black uppercase">
                            Bugün
                          </span>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y-2 divide-border">
                {STAGES.map((st) => {
                  const sched = stageSchedules[st.key];
                  return (
                    <tr key={st.key}>
                      <td className="sticky left-0 z-20 w-40 min-w-40 max-w-40 bg-card border-r-2 border-border px-3 py-3 align-top">
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={cn(
                              "text-xs font-black uppercase tracking-wider px-2 py-0.5 rounded-md border",
                              st.headerBg,
                              st.borderColor
                            )}
                          >
                            {st.label}
                          </span>
                          <span className="text-[10px] font-mono font-black text-muted-foreground">
                            {sched.visibleCount}
                          </span>
                        </div>
                        <div className="text-[10px] font-bold text-muted-foreground mt-1.5">
                          Toplam:{" "}
                          <strong className="font-mono text-foreground">
                            {formatShortDuration(sched.totalDurationSecondsInWindow)}
                          </strong>
                        </div>
                      </td>

                      {dayColumns.map((day, dayIdx) => {
                        const prevDay = dayIdx > 0 ? dayColumns[dayIdx - 1] : null;
                        const nextDay =
                          dayIdx < dayColumns.length - 1 ? dayColumns[dayIdx + 1] : null;
                        const dayBlocks = sched.blocks.filter(
                          (b) => b.endMs > day.startMs && b.startMs < day.endMs
                        );

                        return (
                          <td
                            key={day.key}
                            className={cn(
                              "border-r border-border last:border-r-0 px-3.5 py-2 align-top",
                              st.cellBg,
                              day.isToday && "ring-1 ring-inset ring-indigo-500/20"
                            )}
                          >
                            {dayBlocks.length === 0 ? (
                              <div className="py-5 text-center text-[11px] font-mono text-muted-foreground/30">
                                —
                              </div>
                            ) : (
                              <div className="flex flex-col gap-1.5">
                                {dayBlocks.map((blk) => {
                                  const isExactSubParty =
                                    highlightedSubPartyKey === `${blk.partiNo}::${blk.altParti}`;
                                  const isSamePartyOtherSub =
                                    highlightedParty === blk.partiNo && !isExactSubParty;
                                  const isDimmed =
                                    highlightedParty !== null && highlightedParty !== blk.partiNo;
                                  const activeColor =
                                    colorMode === "PROCESS" ? blk.stageColor : blk.partyColor;
                                  const continuesBefore = blk.startMs < day.startMs;
                                  const continuesAfter = blk.endMs > day.endMs;
                                  const cardRefKey = `${st.key}::${blk.id}::${day.key}`;
                                  return (
                                    <button
                                      key={`${blk.id}-${day.key}`}
                                      ref={(el) => {
                                        if (el) {
                                          dailyCardElsRef.current.set(cardRefKey, el);
                                        } else {
                                          dailyCardElsRef.current.delete(cardRefKey);
                                        }
                                      }}
                                      type="button"
                                      onMouseEnter={() => setHoveredBlock(blk)}
                                      onMouseLeave={() => setHoveredBlock(null)}
                                      onClick={() => onRowClick(blk.row)}
                                      className={cn(
                                        "w-full text-left p-2 rounded-xl border transition-all cursor-pointer flex flex-col gap-0.5 bg-card/90 hover:shadow-xs",
                                        continuesBefore && "rounded-l-md",
                                        continuesAfter && "rounded-r-md",
                                        activeColor.chipBg,
                                        isExactSubParty && "ring-2 ring-foreground scale-[1.01] shadow-sm",
                                        isSamePartyOtherSub && "opacity-75 ring-1 ring-foreground/40",
                                        isDimmed && "opacity-20"
                                      )}
                                    >
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-mono font-black text-[11px]">
                                          #{blk.partiNo} / {blk.altParti}
                                        </span>
                                        <span className="font-mono text-[10px] font-bold">
                                          {blk.kind === "ONGOING"
                                            ? "Aktif"
                                            : blk.durationSeconds !== null
                                            ? formatShortDuration(blk.durationSeconds)
                                            : "Eksik"}
                                        </span>
                                      </div>
                                      <div className="text-[10px] font-mono opacity-80 flex items-center justify-between gap-1">
                                        <span>
                                          {blk.cell.startAt
                                            ? formatTimeHM(blk.cell.startAt)
                                            : "Yok"}{" "}
                                          →{" "}
                                          {blk.cell.endAt
                                            ? formatTimeHM(blk.cell.endAt)
                                            : blk.kind === "ONGOING"
                                            ? "..."
                                            : "Yok"}
                                        </span>
                                        <span className="inline-flex items-center gap-1 shrink-0">
                                          {(continuesBefore || continuesAfter) && (
                                            <span className="text-[9px] font-sans font-bold opacity-80">
                                              {continuesBefore && continuesAfter
                                                ? "← Devam →"
                                                : continuesBefore
                                                ? `← ${prevDay ? `${prevDay.dayNumber} ${prevDay.monthShort}` : "Dünden"}`
                                                : `${nextDay ? `${nextDay.dayNumber} ${nextDay.monthShort}` : "Devam"} →`}
                                            </span>
                                          )}
                                          {blk.hasAnomaly && (
                                            <AlertTriangle size={11} className="text-amber-500 shrink-0" />
                                          )}
                                        </span>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          )}
        </div>

        {/* ========================================================= */}
        {/* 3. ALT BİLGİ & CANLI HOVER ÖNİZLEME ÇUBUĞU                */}
        {/* ========================================================= */}
        <div className="shrink-0 px-3.5 sm:px-4 py-2 border-t border-border bg-muted/30 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          {hoveredBlock ? (
            <div className="flex flex-wrap items-center gap-2.5 font-bold text-foreground">
              <span
                className={cn(
                  "px-2 py-0.5 rounded-md border font-mono font-black text-[11px]",
                  (colorMode === "PROCESS" ? hoveredBlock.stageColor : hoveredBlock.partyColor).chipBg
                )}
              >
                Parti #{hoveredBlock.partiNo} / Alt {hoveredBlock.altParti}
              </span>
              <span className="text-indigo-600 dark:text-indigo-400 uppercase font-black">
                {hoveredBlock.stageLabel}
              </span>
              <span className="text-border">•</span>
              <span className="font-mono">
                {hoveredBlock.cell.startAt
                  ? `${formatDatePart(hoveredBlock.cell.startAt)} ${formatTimeHM(hoveredBlock.cell.startAt)}`
                  : "Başlangıç Yok"}{" "}
                →{" "}
                {hoveredBlock.cell.endAt
                  ? `${formatDatePart(hoveredBlock.cell.endAt)} ${formatTimeHM(hoveredBlock.cell.endAt)}`
                  : hoveredBlock.kind === "ONGOING"
                  ? "Devam Ediyor"
                  : "Bitiş Yok"}
              </span>
              {hoveredBlock.durationSeconds !== null && (
                <>
                  <span className="text-border">•</span>
                  <span className="font-mono font-black text-foreground">
                    Süre: {formatDurationHM(hoveredBlock.durationSeconds)}
                  </span>
                </>
              )}
              {hoveredBlock.operatorLabel && (
                <>
                  <span className="text-border">•</span>
                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                    <User size={11} />
                    {hoveredBlock.operatorLabel}
                  </span>
                </>
              )}
              {hoveredBlock.anomalyReason && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[10px]">
                  <AlertTriangle size={11} />
                  {hoveredBlock.anomalyReason}
                </span>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 w-full text-[10px] font-bold text-muted-foreground">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1 text-foreground">
                  <Sparkles size={11} className="text-indigo-500" />
                  Bir barın üzerine gelerek aynı partiyi vurgulayabilir,{" "}
                  <kbd className="px-1 py-0.2 rounded bg-secondary border border-border font-mono text-[9px]">
                    Ctrl + Scroll
                  </kbd>{" "}
                  ile saat ölçeğini ayarlayabilirsiniz
                </span>
                <span className="hidden md:inline text-border">•</span>
                {STAGES.map((st) => (
                  <span key={st.key} className="hidden sm:inline-flex items-center gap-1 text-foreground/90">
                    <span className={cn("w-2 h-2 rounded-full inline-block", st.dotBg)} />
                    {st.label}
                  </span>
                ))}
              </div>
              <div className="hidden lg:flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="w-3 h-0.5 bg-red-500 inline-block" />
                  Şimdi
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                  Devam Ediyor
                </span>
                <span className="inline-flex items-center gap-1">
                  <AlertTriangle size={11} className="text-amber-500" />
                  Eksik / Çift Basım
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
