import { useEffect } from "react";
import {
  Clock,
  Search,
  X,
  RotateCcw,
  FileSpreadsheet,
  AlertTriangle,
  Minimize2,
  ArrowUpDown,
} from "lucide-react";
import { PartiPivotTable } from "./PartiPivotTable";
import type { PartiReportRow, PartiSortOption, PartiStatusFilter } from "./types";

interface PartiTableFullscreenModalProps {
  open: boolean;
  onClose: () => void;
  disableEscapeClose?: boolean;
  rows: PartiReportRow[];
  totalRowsCount: number;
  isLoading: boolean;
  isFetching: boolean;
  search: string;
  onSearchChange: (val: string) => void;
  statusFilter: PartiStatusFilter;
  onStatusFilterChange: (val: PartiStatusFilter) => void;
  sortBy: PartiSortOption;
  onSortByChange: (val: PartiSortOption) => void;
  page: number;
  totalPages: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onRefresh: () => void;
  onExportExcel: () => void;
  onRowClick: (row: PartiReportRow) => void;
}

export function PartiTableFullscreenModal({
  open,
  onClose,
  disableEscapeClose = false,
  rows,
  totalRowsCount,
  isLoading,
  isFetching,
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  sortBy,
  onSortByChange,
  page,
  totalPages,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onRefresh,
  onExportExcel,
  onRowClick,
}: PartiTableFullscreenModalProps) {
  useEffect(() => {
    if (!open || disableEscapeClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector('[data-slot="dialog-content"]')) return;
      onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, disableEscapeClose, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-60 bg-background/95 backdrop-blur-md p-2.5 sm:p-4 flex flex-col animate-in fade-in duration-150">
      <div className="bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col flex-1 min-h-0">
        {/* Tam Ekran Üst Araç Çubuğu */}
        <div className="px-3.5 sm:px-4 py-2.5 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-muted/20">
          <div className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
            <Clock size={14} className="text-indigo-500 shrink-0" />
            <span className="text-foreground font-black uppercase tracking-tight">
              Parti Süre Matrisi
            </span>
            <span className="text-border">•</span>
            <span>
              Toplam <strong className="text-foreground">{totalRowsCount}</strong> alt parti satırı
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Parti No Arama */}
            <div className="relative">
              <Search
                size={12}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Parti No ara..."
                className="h-7 w-32 sm:w-36 pl-7 pr-6 bg-secondary/80 border border-border rounded-lg text-[11px] font-bold text-foreground placeholder:text-muted-foreground outline-none focus:border-indigo-500 font-mono"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X size={11} />
                </button>
              )}
            </div>

            {/* Sıralama */}
            <div className="flex items-center gap-1">
              <ArrowUpDown size={12} className="text-muted-foreground hidden sm:block" />
              <select
                value={sortBy}
                onChange={(e) => onSortByChange(e.target.value as PartiSortOption)}
                className="h-7 px-2 bg-secondary/80 border border-border rounded-lg text-[11px] font-bold text-foreground outline-none cursor-pointer"
                title="Sıralama"
              >
                <option value="LATEST">Son Hareket</option>
                <option value="PARTI_DESC">Parti No (B → K)</option>
                <option value="PARTI_ASC">Parti No (K → B)</option>
              </select>
            </div>

            {/* Durum Filtresi */}
            <select
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value as PartiStatusFilter)}
              className="h-7 px-2 bg-secondary/80 border border-border rounded-lg text-[11px] font-bold text-foreground outline-none cursor-pointer"
            >
              <option value="ALL">Tüm Durumlar</option>
              <option value="COMPLETED">Tamamlanan (4/4)</option>
              <option value="IN_PROGRESS">Devam Eden / Eksik</option>
              <option value="ANOMALY">Hatalı / Eksik Basım</option>
            </select>

            {/* Yenile */}
            <button
              type="button"
              onClick={onRefresh}
              className="h-7 w-7 flex items-center justify-center bg-secondary hover:bg-muted text-muted-foreground hover:text-foreground rounded-lg border border-border transition-colors cursor-pointer"
              title="Yenile"
            >
              <RotateCcw size={13} className={isFetching ? "animate-spin text-indigo-500" : ""} />
            </button>

            {/* Excel */}
            <button
              type="button"
              onClick={onExportExcel}
              className="flex items-center gap-1 px-2.5 h-7 bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 rounded-lg font-bold text-[11px] uppercase tracking-wider transition-all cursor-pointer"
            >
              <FileSpreadsheet size={13} />
              <span className="hidden sm:inline">Excel</span>
            </button>

            <span className="h-4 w-px bg-border mx-0.5 hidden sm:inline-block" />

            <div className="hidden xl:flex items-center gap-3 text-[10px] font-bold text-muted-foreground mr-1">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Devam Ediyor
              </span>
              <span className="inline-flex items-center gap-1">
                <AlertTriangle size={11} className="text-amber-500" />
                Eksik / Çift Basım
              </span>
            </div>

            {/* Küçült / Kapat */}
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1.5 px-2.5 h-7 rounded-lg font-bold text-[11px] uppercase tracking-wider border bg-foreground text-background border-foreground hover:opacity-90 transition-all cursor-pointer active:scale-95"
              title="Tam Ekrandan Çık (ESC)"
            >
              <Minimize2 size={13} />
              <span>Küçült (ESC)</span>
            </button>
          </div>
        </div>

        {/* Tam Boyutlu Pivot Tablo + Sayfalama */}
        <PartiPivotTable
          rows={rows}
          totalRowsCount={totalRowsCount}
          isLoading={isLoading}
          onRowClick={onRowClick}
          page={page}
          totalPages={totalPages}
          pageSize={pageSize}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
          scrollContainerClassName="flex-1 min-h-0"
        />
      </div>
    </div>
  );
}
