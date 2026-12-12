import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  STAGES,
  formatDatePart,
  formatTimeHM,
  formatDurationHM,
  type PartiReportRow,
  type StageCell,
  type StageKey,
} from "./types";

interface PartiPivotTableProps {
  rows: PartiReportRow[];
  totalRowsCount: number;
  isLoading: boolean;
  onRowClick: (row: PartiReportRow) => void;
  page: number;
  totalPages: number;
  pageSize: number; // 0 = Tümü
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  highlightedStages?: StageKey[];
  scrollContainerClassName?: string;
}

export function PartiPivotTable({
  rows,
  totalRowsCount,
  isLoading,
  onRowClick,
  page,
  totalPages,
  pageSize,
  onPageChange,
  onPageSizeChange,
  highlightedStages = [],
  scrollContainerClassName = "max-h-[calc(100vh-18.5rem)] min-h-[340px]",
}: PartiPivotTableProps) {
  const startIndex = totalRowsCount === 0 ? 0 : pageSize === 0 ? 1 : (page - 1) * pageSize + 1;
  const endIndex =
    totalRowsCount === 0
      ? 0
      : pageSize === 0
      ? totalRowsCount
      : Math.min(page * pageSize, totalRowsCount);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className={cn("overflow-x-auto overflow-y-auto custom-scrollbar", scrollContainerClassName)}>
        <table className="w-full border-collapse text-xs whitespace-nowrap">
          <thead className="sticky top-0 z-20 shadow-xs">
            {/* 1. ÜST GRUP BAŞLIK SATIRI */}
            <tr>
              <th
                rowSpan={2}
                className="sticky left-0 z-30 bg-card border-b border-r border-border px-2.5 py-2 text-center font-black uppercase tracking-wider text-foreground w-22 min-w-22 max-w-22"
              >
                Parti No
              </th>
              <th
                rowSpan={2}
                className="sticky left-22 z-30 bg-card border-b border-r-2 border-border px-2 py-2 text-center font-black uppercase tracking-wider text-foreground w-17 min-w-17 max-w-17"
              >
                Alt Parti
              </th>

              {STAGES.map((st) => {
                const isHighlighted = highlightedStages.includes(st.key);
                return (
                  <th
                    key={st.key}
                    colSpan={5}
                    className={cn(
                      "px-2 py-2 text-center text-xs font-black uppercase tracking-wider border-b border-r-2 border-border",
                      st.headerBg,
                      isHighlighted && "ring-2 ring-inset ring-foreground/60"
                    )}
                  >
                    <span className="inline-flex items-center justify-center gap-1.5">
                      {isHighlighted && (
                        <span className={cn("w-2 h-2 rounded-full shrink-0", st.dotBg)} />
                      )}
                      {st.label}
                    </span>
                  </th>
                );
              })}

              <th
                rowSpan={2}
                className="bg-secondary border-b border-border px-3 py-2 text-center font-black uppercase tracking-wider text-foreground min-w-24"
              >
                Toplam Süre
              </th>
            </tr>

            {/* 2. ALT BAŞLIK SATIRI (BAŞLADI | BİTTİ | Süre) */}
            <tr>
              {STAGES.map((st) => (
                <SubHeaderGroup key={st.key} subHeaderBg={st.subHeaderBg} />
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-border/70">
            {isLoading ? (
              <tr>
                <td colSpan={23} className="py-16 text-center text-muted-foreground font-bold">
                  Parti raporu yükleniyor...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={23} className="py-16 text-center text-muted-foreground font-bold">
                  Seçili filtrelere uygun parti kaydı bulunamadı.
                </td>
              </tr>
            ) : (
              rows.map((row, index) => {
                const prevRow = index > 0 ? rows[index - 1] : null;
                const isNewPartyGroup = prevRow && prevRow.parti_no !== row.parti_no;

                return (
                  <tr
                    key={`${row.parti_no}-${row.alt_parti}`}
                    onClick={() => onRowClick(row)}
                    className={cn(
                      "group hover:bg-muted/50 transition-colors cursor-pointer",
                      isNewPartyGroup && "border-t-2 border-t-foreground/20"
                    )}
                  >
                    {/* Sticky: Parti No */}
                    <td
                      className="sticky left-0 z-10 bg-card group-hover:bg-muted border-r border-border px-2.5 py-2 text-center font-mono font-black text-[13px] text-foreground w-22 min-w-22 max-w-22 truncate"
                      title={row.parti_no}
                    >
                      {row.parti_no}
                    </td>

                    {/* Sticky: Alt Parti */}
                    <td className="sticky left-22 z-10 bg-card group-hover:bg-muted border-r-2 border-border px-2 py-2 text-center font-mono font-black text-foreground w-17 min-w-17 max-w-17">
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-secondary border border-border text-xs">
                        {row.alt_parti}
                      </span>
                    </td>

                    {/* 4 İşlem Grubu: Tambır, Çt1, Kurutma, Eritme */}
                    {STAGES.map((st) => {
                      const cell = row.stages[st.key];
                      const isShortDuration =
                        cell.status === "COMPLETED" &&
                        cell.durationSeconds !== null &&
                        cell.durationSeconds < 60;

                      return (
                        <StageRowCells
                          key={st.key}
                          cell={cell}
                          cellBg={st.cellBg}
                          isShortDuration={isShortDuration}
                        />
                      );
                    })}

                    {/* Toplam Süre & İlerleme */}
                    <td className="px-2.5 py-2 text-center font-mono bg-secondary/20">
                      <div className="flex flex-col items-center gap-0.5">
                        <span className="font-black text-[13px] text-foreground">
                          {row.totalDurationSeconds > 0
                            ? formatDurationHM(row.totalDurationSeconds)
                            : "—"}
                        </span>
                        <span
                          className={cn(
                            "text-[9px] font-black px-1.5 py-0.2 rounded-full border",
                            row.completedStages === 4
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                              : "bg-secondary text-muted-foreground border-border"
                          )}
                        >
                          {row.completedStages}/4
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* SAYFALAMA (PAGINATION) ALT ÇUBUĞU */}
      <div className="px-3.5 sm:px-4 py-2 border-t border-border bg-muted/20 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-muted-foreground font-bold">
          <span>
            <strong className="text-foreground">
              {startIndex}–{endIndex}
            </strong>{" "}
            / {totalRowsCount} satır
          </span>
          <span className="text-border">•</span>
          <label className="flex items-center gap-1.5">
            <span className="text-[11px]">Sayfa başı:</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="h-7 px-2 bg-secondary/80 border border-border rounded-lg text-[11px] font-bold text-foreground outline-none cursor-pointer"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={0}>Tümü</option>
            </select>
          </label>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1 || pageSize === 0}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            className="h-7 px-2.5 flex items-center gap-1 rounded-lg bg-secondary hover:bg-muted text-foreground border border-border font-bold text-[11px] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ChevronLeft size={13} />
            <span>Önceki</span>
          </button>

          <span className="px-2.5 py-1 rounded-lg bg-card border border-border font-mono font-bold text-[11px] text-foreground">
            {pageSize === 0 ? "1 / 1" : `${page} / ${totalPages}`}
          </span>

          <button
            type="button"
            disabled={page >= totalPages || pageSize === 0}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            className="h-7 px-2.5 flex items-center gap-1 rounded-lg bg-secondary hover:bg-muted text-foreground border border-border font-bold text-[11px] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <span>Sonraki</span>
            <ChevronRight size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}

function SubHeaderGroup({ subHeaderBg }: { subHeaderBg: string }) {
  return (
    <>
      <th
        colSpan={2}
        className={cn(
          "px-2 py-1.5 text-center text-[10px] font-black uppercase tracking-wider border-b border-r border-border/70",
          subHeaderBg
        )}
      >
        BAŞLADI
      </th>
      <th
        colSpan={2}
        className={cn(
          "px-2 py-1.5 text-center text-[10px] font-black uppercase tracking-wider border-b border-r border-border/70",
          subHeaderBg
        )}
      >
        BİTTİ
      </th>
      <th
        className={cn(
          "px-2.5 py-1.5 text-center text-[10px] font-black uppercase tracking-wider border-b border-r-2 border-border",
          subHeaderBg
        )}
      >
        Süre
      </th>
    </>
  );
}

function StageRowCells({
  cell,
  cellBg,
  isShortDuration,
}: {
  cell: StageCell;
  cellBg: string;
  isShortDuration: boolean;
}) {
  if (cell.status === "EMPTY") {
    return (
      <>
        <td className={cn("px-2 py-2 text-center font-mono text-muted-foreground/35 border-r border-border/40", cellBg)}>
          —
        </td>
        <td className={cn("px-2 py-2 text-center font-mono text-muted-foreground/35 border-r border-border/70", cellBg)}>
          —
        </td>
        <td className={cn("px-2 py-2 text-center font-mono text-muted-foreground/35 border-r border-border/40", cellBg)}>
          —
        </td>
        <td className={cn("px-2 py-2 text-center font-mono text-muted-foreground/35 border-r border-border/70", cellBg)}>
          —
        </td>
        <td className={cn("px-2.5 py-2 text-center font-mono text-muted-foreground/35 border-r-2 border-border", cellBg)}>
          —
        </td>
      </>
    );
  }

  return (
    <>
      {/* BAŞLADI Tarih */}
      <td
        className={cn(
          "px-1.5 py-2 text-center font-mono text-[13px] font-semibold border-r border-border/40",
          cellBg,
          !cell.startAt ? "text-amber-600 dark:text-amber-400" : "text-foreground/90"
        )}
      >
        {cell.startAt ? formatDatePart(cell.startAt) : "Yok"}
      </td>

      {/* BAŞLADI Saat */}
      <td
        className={cn(
          "px-1.5 py-2 text-center font-mono text-[13px] font-bold border-r border-border/70",
          cellBg,
          !cell.startAt ? "text-amber-600/60 dark:text-amber-400/60" : "text-foreground"
        )}
      >
        {cell.startAt ? formatTimeHM(cell.startAt) : "—"}
      </td>

      {/* BİTTİ Tarih */}
      <td
        className={cn(
          "px-1.5 py-2 text-center font-mono text-[13px] font-semibold border-r border-border/40",
          cellBg,
          cell.status === "IN_PROGRESS" ? "text-emerald-600 dark:text-emerald-400" : "text-foreground/90"
        )}
      >
        {cell.endAt ? (
          formatDatePart(cell.endAt)
        ) : (
          <span className="inline-flex items-center gap-1 text-[11px] font-black">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Aktif
          </span>
        )}
      </td>

      {/* BİTTİ Saat */}
      <td
        className={cn(
          "px-1.5 py-2 text-center font-mono text-[13px] font-bold border-r border-border/70",
          cellBg,
          "text-foreground"
        )}
      >
        {cell.endAt ? formatTimeHM(cell.endAt) : "—"}
      </td>

      {/* SÜRE */}
      <td
        className={cn(
          "px-2 py-2 text-center font-mono text-[13px] font-black border-r-2 border-border",
          cellBg,
          isShortDuration || cell.status === "MISSING_START"
            ? "text-amber-600 dark:text-amber-400"
            : "text-foreground"
        )}
        title={cell.anomalyReason || undefined}
      >
        <div className="inline-flex items-center justify-center gap-1">
          <span>
            {cell.durationSeconds !== null ? formatDurationHM(cell.durationSeconds) : "—"}
          </span>
          {cell.hasAnomaly && (
            <AlertTriangle size={12} className="text-amber-500 shrink-0" />
          )}
        </div>
      </td>
    </>
  );
}
