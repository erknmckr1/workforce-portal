import React, { useState, useMemo } from "react";
import {
  Scale,
  History,
  User,
  Hash,
  Calendar,
  Info,
  AlertTriangle,
  Search,
  RotateCcw,
  PanelLeftClose,
  PanelLeftOpen,
  Filter,
} from "lucide-react";
import apiClient from "../lib/api";
import type { MeasurementRecord } from "../types/mes";
import SmartGridTable, {
  filterSmartGridData,
  type SmartGridColumn,
} from "@/components/common/SmartGridTable";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type MeasurementColumnKey =
  | "area_name"
  | "material_no"
  | "order_no"
  | "operator"
  | "entry_measurement"
  | "exit_measurement"
  | "entry_weight_50cm"
  | "exit_weight_50cm"
  | "gold_setting"
  | "weighed_quantity"
  | "weighed_weight"
  | "result_weight"
  | "zimpara_gram"
  | "gold_pure_scrap";

interface MeasureLimitVariant {
  materialCode: string;
  lowerLimit: number;
  upperLimit: number;
  weight_50cm: number;
}

interface MeasureLimits {
  materialCode?: string;
  lowerLimit: number;
  upperLimit: number;
  weight_50cm: number;
  variants?: MeasureLimitVariant[];
}

const formatWeight = (val: number | null | undefined) => {
  if (val === null || val === undefined) return "-";
  const num = Number(val);
  if (isNaN(num)) return "-";
  return num % 1 === 0 ? `${num}g` : `${num.toFixed(3)}g`;
};

export default function MeasurementMonitoring() {
  const [loading, setLoading] = useState(false);
  const [materialNo, setMaterialNo] = useState("");
  const [history, setHistory] = useState<MeasurementRecord[]>([]);
  const [limits, setLimits] = useState<MeasureLimits | null>(null);
  const [selectedLimitCode, setSelectedLimitCode] = useState<string | null>(
    null
  );
  const [searchedMaterial, setSearchedMaterial] = useState("");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [dateFilter, setDateFilter] = useState<string>("Tümü");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");

  const [selectedRowIds, setSelectedRowIds] = useState<number[]>([]);
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>(
    {}
  );
  const [globalFilter, setGlobalFilter] = useState("");

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const limit = 50;

  const clearAllColumnFilters = () => {
    setColumnFilters({});
    setGlobalFilter("");
  };

  const fetchData = async (targetMatNo: string, pageNumber: number = 1) => {
    if (!targetMatNo.trim()) return;
    const formattedMatNo = targetMatNo.trim().toUpperCase();

    setLoading(true);
    setSearchedMaterial(formattedMatNo);
    setSelectedRowIds([]);
    try {
      const historyRes = await apiClient.get(
        `/mes/measurements/by-material?material_no=${formattedMatNo}&page=${pageNumber}&limit=${limit}`
      );

      const {
        items,
        totalPages: fetchedTotalPages,
        totalItems: fetchedTotalItems,
        currentPage: fetchedCurrentPage,
      } = historyRes.data;

      setHistory(items || []);
      setTotalPages(fetchedTotalPages || 1);
      setTotalItems(fetchedTotalItems || 0);
      setCurrentPage(fetchedCurrentPage || 1);

      try {
        const limitsRes = await apiClient.get<MeasureLimits>(
          `/mes/measure-limits/${encodeURIComponent(formattedMatNo)}`
        );
        const fetchedLimits = limitsRes.data;
        setLimits(fetchedLimits);
        const variants = fetchedLimits?.variants || [];
        const firstItemMat = items?.[0]?.material_no?.toUpperCase();
        const matchingVariant = firstItemMat
          ? variants.find((v) => v.materialCode.toUpperCase() === firstItemMat)
          : undefined;
        setSelectedLimitCode(
          matchingVariant?.materialCode ||
            fetchedLimits?.materialCode ||
            variants[0]?.materialCode ||
            null
        );
      } catch (err) {
        console.warn("Tolerans limitleri alınamadı:", err);
        setLimits(null);
        setSelectedLimitCode(null);
      }
    } catch (error) {
      console.error("Ölçüm verileri alınırken hata oluştu:", error);
      setHistory([]);
      setLimits(null);
      setSelectedLimitCode(null);
      setTotalPages(1);
      setTotalItems(0);
      setCurrentPage(1);
      toast.error("Ölçüm kayıtları sorgulanırken bir hata oluştu.");
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchData(materialNo, 1);
  };

  const handleReset = () => {
    setMaterialNo("");
    setHistory([]);
    setLimits(null);
    setSelectedLimitCode(null);
    setSearchedMaterial("");
    setCurrentPage(1);
    setTotalPages(1);
    setTotalItems(0);
    setDateFilter("Tümü");
    setStartDate("");
    setEndDate("");
    setSelectedRowIds([]);
    clearAllColumnFilters();
  };

  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages) return;
    fetchData(searchedMaterial, newPage);
  };

  const activeLimit = useMemo<MeasureLimits | null>(() => {
    if (!limits) return null;
    if (limits.variants && limits.variants.length > 0 && selectedLimitCode) {
      const found = limits.variants.find(
        (v) => v.materialCode.toUpperCase() === selectedLimitCode.toUpperCase()
      );
      if (found) return found;
    }
    return limits;
  }, [limits, selectedLimitCode]);

  const isRowOutOfLimits = React.useCallback(
    (row: MeasurementRecord): boolean => {
      if (!activeLimit) return false;
      if (
        row.exit_weight_50cm === null ||
        row.exit_weight_50cm === undefined ||
        Number(row.exit_weight_50cm) <= 0
      ) {
        return false;
      }
      let targetLimit: Pick<MeasureLimits, "lowerLimit" | "upperLimit"> =
        activeLimit;
      if (limits?.variants && limits.variants.length > 0 && row.material_no) {
        const exact = limits.variants.find(
          (v) => v.materialCode.toUpperCase() === row.material_no.toUpperCase()
        );
        if (exact) targetLimit = exact;
      }
      const val = Number(row.exit_weight_50cm);
      const lower = Number(targetLimit.lowerLimit);
      const upper = Number(targetLimit.upperLimit);
      return val < lower || val > upper;
    },
    [activeLimit, limits]
  );

  const columns = useMemo<
    SmartGridColumn<MeasurementRecord, MeasurementColumnKey>[]
  >(
    () => [
      {
        key: "area_name",
        label: "Bölüm",
        width: "100px",
        filterValue: (row) => row.area_name || "",
        sortValue: (row) => row.area_name || "",
        renderCell: (row) => (
          <div className="flex items-center uppercase tracking-wider text-muted-foreground text-[10px] min-w-0">
            <div className="w-1.5 h-1.5 rounded-full bg-primary/70 mr-1.5 shrink-0" />
            <span className="truncate">{row.area_name}</span>
          </div>
        ),
      },
      {
        key: "material_no",
        label: "Malzeme",
        width: "140px",
        filterValue: (row) => row.material_no || "",
        sortValue: (row) => row.material_no || "",
        renderCell: (row) => (
          <div className="flex items-center text-primary min-w-0">
            <span className="truncate">{row.material_no}</span>
          </div>
        ),
      },
      {
        key: "order_no",
        label: "Sipariş",
        width: "110px",
        filterValue: (row) => row.order_no || "",
        sortValue: (row) => Number(row.order_no) || row.order_no || "",
        renderCell: (row) => (
          <div className="flex items-center gap-0.5 min-w-0">
            <Hash size={9} className="opacity-40 animate-pulse shrink-0" />
            <span className="truncate">{row.order_no}</span>
          </div>
        ),
      },
      {
        key: "operator",
        label: "Operatör",
        width: "160px",
        filterValue: (row) =>
          row.OperatorDetail
            ? `${row.OperatorDetail.name} ${row.OperatorDetail.surname}`
            : row.operator || "",
        sortValue: (row) =>
          row.OperatorDetail
            ? `${row.OperatorDetail.name} ${row.OperatorDetail.surname}`
            : row.operator || "",
        renderCell: (row) => (
          <div className="flex items-center gap-0.5 min-w-0 opacity-80">
            <User size={9} className="opacity-40 shrink-0" />
            <span className="truncate">
              {row.OperatorDetail
                ? `${row.OperatorDetail.name} ${row.OperatorDetail.surname}`
                : row.operator}
            </span>
          </div>
        ),
      },
      {
        key: "entry_measurement",
        label: "Giriş Ö.",
        width: "100px",
        filterValue: (row) => row.entry_measurement || "",
        sortValue: (row) => row.entry_measurement || "",
        renderCell: (row) => (
          <div className="flex items-center truncate">
            {row.entry_measurement || "-"}
          </div>
        ),
      },
      {
        key: "exit_measurement",
        label: "Çıkış Ö.",
        width: "100px",
        filterValue: (row) => row.exit_measurement || "",
        sortValue: (row) => row.exit_measurement || "",
        renderCell: (row) => (
          <div className="flex items-center truncate">
            {row.exit_measurement || "-"}
          </div>
        ),
      },
      {
        key: "entry_weight_50cm",
        label: "Giriş (50)",
        width: "100px",
        align: "center",
        filterValue: (row) => String(row.entry_weight_50cm ?? ""),
        sortValue: (row) =>
          row.entry_weight_50cm != null ? Number(row.entry_weight_50cm) : null,
        renderCell: (row) => (
          <div className="flex items-center justify-center text-amber-500">
            {formatWeight(row.entry_weight_50cm)}
          </div>
        ),
      },
      {
        key: "exit_weight_50cm",
        label: "Çıkış (50)",
        width: "100px",
        align: "center",
        filterValue: (row) => String(row.exit_weight_50cm ?? ""),
        sortValue: (row) =>
          row.exit_weight_50cm != null ? Number(row.exit_weight_50cm) : null,
        renderCell: (row) => {
          const out = isRowOutOfLimits(row);
          return (
            <div
              className={cn(
                "flex items-center justify-center",
                out ? "text-destructive font-black" : "text-amber-500"
              )}
            >
              {row.exit_weight_50cm ? formatWeight(row.exit_weight_50cm) : "-"}
              {out && " ⚠️"}
            </div>
          );
        },
      },
      {
        key: "gold_setting",
        label: "Ayar",
        width: "80px",
        align: "center",
        filterValue: (row) => String(row.gold_setting ?? ""),
        sortValue: (row) =>
          row.gold_setting != null ? Number(row.gold_setting) : null,
        renderCell: (row) => (
          <div className="flex items-center justify-center text-foreground/80">
            {row.gold_setting ? `${row.gold_setting}K` : "-"}
          </div>
        ),
      },
      {
        key: "weighed_quantity",
        label: "Tartılan Ad.",
        width: "110px",
        align: "center",
        filterValue: (row) => String(row.weighed_quantity ?? ""),
        sortValue: (row) =>
          row.weighed_quantity != null ? Number(row.weighed_quantity) : null,
        renderCell: (row) => (
          <div className="flex items-center justify-center text-foreground/80">
            {row.weighed_quantity || "-"}
          </div>
        ),
      },
      {
        key: "weighed_weight",
        label: "Tartılan Gr.",
        width: "120px",
        align: "center",
        filterValue: (row) => String(row.weighed_weight ?? ""),
        sortValue: (row) =>
          row.weighed_weight != null ? Number(row.weighed_weight) : null,
        renderCell: (row) => (
          <div className="flex items-center justify-center text-primary">
            {formatWeight(row.weighed_weight)}
          </div>
        ),
      },
      {
        key: "result_weight",
        label: "Sonuç Gr.",
        width: "120px",
        align: "center",
        filterValue: (row) => String(row.result_weight ?? ""),
        sortValue: (row) =>
          row.result_weight != null ? Number(row.result_weight) : null,
        renderCell: (row) => (
          <div className="flex items-center justify-center text-primary">
            {formatWeight(row.result_weight)}
          </div>
        ),
      },
      {
        key: "zimpara_gram",
        label: "Zımpara Gr.",
        width: "120px",
        align: "center",
        filterValue: (row) => String(row.zimpara_gram ?? ""),
        sortValue: (row) =>
          row.zimpara_gram != null ? Number(row.zimpara_gram) : null,
        renderCell: (row) => (
          <div className="flex items-center justify-center text-primary">
            {formatWeight(row.zimpara_gram)}
          </div>
        ),
      },
      {
        key: "gold_pure_scrap",
        label: "Has Fire",
        width: "120px",
        align: "center",
        filterValue: (row) => String(row.gold_pure_scrap ?? ""),
        sortValue: (row) =>
          row.gold_pure_scrap != null ? Number(row.gold_pure_scrap) : null,
        renderCell: (row) => (
          <div className="flex items-center justify-center text-amber-500">
            {formatWeight(row.gold_pure_scrap)}
          </div>
        ),
      },
    ],
    [isRowOutOfLimits]
  );

  // 1. Tarih filtresi -> 2. Ortak sütun & genel arama filtresi
  const filteredHistory = useMemo(() => {
    const dateFiltered = history.filter((row) => {
      if (dateFilter === "Tümü") return true;
      const now = new Date();
      const todayStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
      ).getTime();
      const todayEnd = todayStart + 24 * 60 * 60 * 1000 - 1;
      const rowTime = new Date(row.data_entry_date || row.createdAt).getTime();

      if (
        dateFilter === "Bugün" &&
        (rowTime < todayStart || rowTime > todayEnd)
      ) {
        return false;
      }
      if (dateFilter === "Dün") {
        const yesterdayStart = todayStart - 24 * 60 * 60 * 1000;
        const yesterdayEnd = todayStart - 1;
        if (rowTime < yesterdayStart || rowTime > yesterdayEnd) return false;
      }
      if (dateFilter === "Bu Hafta") {
        const day = now.getDay();
        const diff = now.getDate() - day + (day === 0 ? -6 : 1);
        const weekStart = new Date(now.setDate(diff));
        weekStart.setHours(0, 0, 0, 0);
        if (rowTime < weekStart.getTime()) return false;
      }
      if (dateFilter === "Bu Ay") {
        const monthStart = new Date(
          now.getFullYear(),
          now.getMonth(),
          1
        ).getTime();
        if (rowTime < monthStart) return false;
      }
      if (dateFilter === "Özel") {
        const start = startDate ? new Date(startDate).getTime() : 0;
        const end = endDate
          ? new Date(endDate).getTime() + 24 * 60 * 60 * 1000 - 1
          : Infinity;
        if (rowTime < start || rowTime > end) return false;
      }
      return true;
    });

    return filterSmartGridData(
      dateFiltered,
      columns,
      columnFilters,
      globalFilter,
      (row, term) => {
        if (row.description?.toLowerCase().includes(term)) return true;
        return columns.some((c) =>
          c.filterValue ? c.filterValue(row).toLowerCase().includes(term) : false
        );
      }
    );
  }, [
    history,
    dateFilter,
    startDate,
    endDate,
    columns,
    columnFilters,
    globalFilter,
  ]);

  // İstatistik hesaplamaları
  const stats = useMemo(() => {
    if (filteredHistory.length === 0) return null;

    const totalWeight = filteredHistory.reduce(
      (acc, row) => acc + (row.exit_weight_50cm || 0),
      0
    );
    const avgWeight = totalWeight / filteredHistory.length;

    const outOfLimitsCount = activeLimit
      ? filteredHistory.filter((row) => isRowOutOfLimits(row)).length
      : 0;

    return {
      count: filteredHistory.length,
      averageWeight: avgWeight.toFixed(2),
      outOfLimitsCount,
    };
  }, [filteredHistory, activeLimit, isRowOutOfLimits]);

  const selectedAvgWeight = useMemo(() => {
    const selectedRows = filteredHistory.filter((row) =>
      selectedRowIds.includes(row.id)
    );
    if (selectedRows.length === 0) return null;
    const totalWeight = selectedRows.reduce(
      (acc, row) => acc + (row.exit_weight_50cm || 0),
      0
    );
    return (totalWeight / selectedRows.length).toFixed(2);
  }, [filteredHistory, selectedRowIds]);

  return (
    <div className="flex flex-col space-y-3 h-full overflow-hidden">
      {/* METRICS & LIMITS BAR */}
      {activeLimit && searchedMaterial && (
        <div className="flex-none p-3 bg-secondary/15 border border-border rounded-xl space-y-2.5 animate-in fade-in duration-300">
          {((limits?.variants && limits.variants.length > 1) ||
            (activeLimit.materialCode &&
              activeLimit.materialCode.toUpperCase() !==
                searchedMaterial.toUpperCase())) && (
            <div className="flex flex-wrap items-center gap-1.5 pb-1 border-b border-border/50">
              <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground mr-1">
                {limits?.variants && limits.variants.length > 1
                  ? "Ayar Varyantları:"
                  : "Eşleşen Limit:"}
              </span>
              {(limits?.variants && limits.variants.length > 0
                ? limits.variants
                : [activeLimit]
              ).map((variant) => {
                const code = variant.materialCode || searchedMaterial;
                const isSelected =
                  activeLimit.materialCode?.toUpperCase() ===
                  code.toUpperCase();
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setSelectedLimitCode(code)}
                    className={cn(
                      "px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border transition-all cursor-pointer",
                      isSelected
                        ? "bg-primary text-primary-foreground border-primary shadow-xs"
                        : "bg-background text-muted-foreground border-border hover:border-primary/50 hover:text-foreground"
                    )}
                  >
                    {code}
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-2 bg-background border border-border/60 rounded-lg flex items-center gap-2 shadow-xs">
              <div className="p-1.5 rounded-lg bg-info/10 text-info">
                <Scale size={16} />
              </div>
              <div>
                <div className="text-[9px] font-black uppercase tracking-wider text-muted-foreground">
                  STANDART
                </div>
                <div className="text-xs font-bold text-foreground">
                  {formatWeight(activeLimit.weight_50cm)}
                </div>
              </div>
            </div>
            <div className="p-2 bg-background border border-border/60 rounded-lg flex items-center gap-2 shadow-xs">
              <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500">
                <Scale size={16} />
              </div>
              <div>
                <div className="text-[9px] font-black uppercase tracking-wider text-muted-foreground">
                  ALT LİMİT
                </div>
                <div className="text-xs font-bold text-amber-500">
                  {formatWeight(activeLimit.lowerLimit)}
                </div>
              </div>
            </div>
            <div className="p-2 bg-background border border-border/60 rounded-lg flex items-center gap-2 shadow-xs">
              <div className="p-1.5 rounded-lg bg-destructive/10 text-destructive">
                <Scale size={16} />
              </div>
              <div>
                <div className="text-[9px] font-black uppercase tracking-wider text-muted-foreground">
                  ÜST LİMİT
                </div>
                <div className="text-xs font-bold text-destructive">
                  {formatWeight(activeLimit.upperLimit)}
                </div>
              </div>
            </div>

            {stats && (
              <div className="p-2 bg-background border border-border/60 rounded-lg flex items-center gap-2 shadow-xs">
                <div
                  className={`p-1.5 rounded-lg ${stats.outOfLimitsCount > 0 ? "bg-destructive/10 text-destructive animate-pulse" : "bg-success/10 text-success"}`}
                >
                  <AlertTriangle size={16} />
                </div>
                <div>
                  <div className="text-[9px] font-black uppercase tracking-wider text-muted-foreground">
                    TOLERANS DIŞI (SAYFA)
                  </div>
                  <div className="text-xs font-bold text-foreground">
                    {stats.outOfLimitsCount} / {stats.count}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MAIN LAYOUT SPLIT */}
      <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-0">
        {/* LEFT COLUMN: FILTERS (Collapsible) */}
        <div
          className={cn(
            "bg-card border border-border rounded-3xl flex flex-col shadow-sm transition-all duration-300 h-full overflow-y-auto custom-scrollbar shrink-0",
            isSidebarCollapsed
              ? "lg:w-16 p-3 items-center gap-4"
              : "w-full lg:w-80 p-5 gap-4"
          )}
        >
          {isSidebarCollapsed ? (
            <div className="flex flex-col items-center gap-4 w-full animate-in fade-in duration-200">
              <button
                type="button"
                onClick={() => setIsSidebarCollapsed(false)}
                title="Sorgu & Filtre Panelini Genişlet"
                className="w-10 h-10 bg-primary/10 hover:bg-primary text-primary hover:text-primary-foreground rounded-xl transition-all shadow-xs flex items-center justify-center active:scale-95 border border-primary/20 cursor-pointer"
              >
                <PanelLeftOpen size={18} />
              </button>

              <button
                type="button"
                onClick={() => setIsSidebarCollapsed(false)}
                title="Arama Yap"
                className="w-10 h-10 bg-secondary hover:bg-secondary/80 text-foreground rounded-xl transition-all flex items-center justify-center active:scale-95 border border-border cursor-pointer relative"
              >
                <Search size={16} />
                {searchedMaterial && (
                  <span className="absolute -top-1 -right-1 w-3 h-3 bg-primary rounded-full border-2 border-card" />
                )}
              </button>

              {dateFilter !== "Tümü" && (
                <div
                  className="w-10 h-10 bg-amber-500/10 text-amber-500 rounded-xl flex items-center justify-center border border-amber-500/20"
                  title={`Filtre: ${dateFilter}`}
                >
                  <Filter size={16} />
                </div>
              )}

              {stats && (
                <div
                  className="p-2 bg-secondary/30 rounded-xl text-center border border-border/50 text-[10px] font-black text-muted-foreground"
                  title={`Toplam Kayıt: ${stats.count}`}
                >
                  {stats.count}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-black uppercase tracking-widest text-foreground flex items-center gap-2 mb-0.5">
                    <Search size={14} className="text-primary" />
                    Sorgu & Filtreler
                  </h3>
                  <p className="text-[9px] text-muted-foreground font-semibold uppercase tracking-wider">
                    Malzeme Arama Paneli
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSidebarCollapsed(true)}
                  title="Paneli Daralt (Tabloyu Genişlet)"
                  className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-secondary rounded-lg transition-all cursor-pointer border border-transparent hover:border-border"
                >
                  <PanelLeftClose size={18} />
                </button>
              </div>

              <form onSubmit={handleSearchSubmit} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">
                    MALZEME KODU
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Örn: YZ003821-14"
                      value={materialNo}
                      onChange={(e) => setMaterialNo(e.target.value)}
                      className="w-full h-10 pl-8 pr-4 bg-background border border-border rounded-lg font-mono text-xs uppercase focus:ring-2 focus:ring-primary focus:border-primary transition-all shadow-inner"
                      required
                    />
                    <Hash
                      size={12}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground/60"
                    />
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleReset}
                    title="Aramayı Sıfırla"
                    className="h-10 px-3 bg-secondary hover:bg-secondary/80 text-secondary-foreground rounded-lg transition-all shadow-sm flex items-center justify-center active:scale-95 border border-border cursor-pointer"
                  >
                    <RotateCcw size={14} />
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 h-10 bg-primary hover:bg-primary/90 text-primary-foreground font-black text-xs uppercase tracking-widest rounded-lg transition-all shadow-md flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-50 cursor-pointer"
                  >
                    <Search size={12} />
                    Sorgula
                  </button>
                </div>
              </form>

              {searchedMaterial && (
                <div className="space-y-3 pt-3 border-t border-border/50 animate-in fade-in duration-300">
                  <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">
                      Tarih Filtresi
                    </label>
                    <select
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      className="w-full h-10 px-2 bg-background border border-border rounded-lg text-xs font-semibold focus:ring-2 focus:ring-primary focus:outline-none transition-all cursor-pointer shadow-xs"
                    >
                      <option value="Tümü">Tümü</option>
                      <option value="Bugün">Bugün</option>
                      <option value="Dün">Dün</option>
                      <option value="Bu Hafta">Bu Hafta</option>
                      <option value="Bu Ay">Bu Ay</option>
                      <option value="Özel">Özel Tarih Aralığı</option>
                    </select>
                  </div>

                  {dateFilter === "Özel" && (
                    <div className="space-y-2.5 animate-in slide-in-from-top duration-200">
                      <div className="space-y-1">
                        <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">
                          Başlangıç Tarihi
                        </label>
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          className="w-full h-10 px-2.5 bg-background border border-border rounded-lg text-xs font-mono font-bold focus:ring-2 focus:ring-primary focus:outline-none transition-all shadow-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">
                          Bitiş Tarihi
                        </label>
                        <input
                          type="date"
                          value={endDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className="w-full h-10 px-2.5 bg-background border border-border rounded-lg text-xs font-mono font-bold focus:ring-2 focus:ring-primary focus:outline-none transition-all shadow-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {selectedRowIds.length > 0 && (
                <button
                  onClick={() => setSelectedRowIds([])}
                  className="mt-2 w-full h-10 bg-primary/10 hover:bg-primary hover:text-primary-foreground text-primary font-black text-xs uppercase tracking-widest rounded-lg transition-all shadow-xs flex items-center justify-center gap-2 active:scale-95 border border-primary/20 cursor-pointer"
                >
                  Seçimi Temizle ({selectedRowIds.length})
                </button>
              )}

              {stats && searchedMaterial && (
                <div className="mt-2 p-3.5 bg-secondary/15 border border-border/60 rounded-2xl space-y-2.5 animate-in fade-in duration-300">
                  <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground border-b border-border/40 pb-1.5 mb-1.5 flex items-center gap-1.5">
                    <Scale size={12} className="text-primary" />
                    Ölçüm Özet Bilgileri
                  </div>

                  <div className="flex justify-between items-center text-xs">
                    <span className="text-muted-foreground font-semibold">
                      Sayfadaki Toplam Kayıt:
                    </span>
                    <span className="text-foreground font-black">
                      {stats.count}
                    </span>
                  </div>

                  <div className="flex justify-between items-start text-xs gap-4">
                    <span className="text-muted-foreground font-semibold">
                      {selectedRowIds.length > 0
                        ? "Seçilen Ortalama Gramaj:"
                        : "Sayfa Ortalama Gramajı:"}
                    </span>
                    <span
                      className={cn(
                        "text-right font-black",
                        selectedRowIds.length > 0
                          ? "text-primary animate-pulse"
                          : "text-foreground"
                      )}
                    >
                      {selectedRowIds.length > 0
                        ? `${selectedAvgWeight} g`
                        : `${stats.averageWeight} g`}
                      {selectedRowIds.length > 0 && (
                        <span className="block text-[9px] font-black text-primary leading-none mt-0.5">
                          ({selectedRowIds.length} satır)
                        </span>
                      )}
                    </span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* RIGHT COLUMN: REUSABLE SMART GRID TABLE */}
        <SmartGridTable
          title="Ölçüm Kayıtları Tablosu"
          subtitle={
            searchedMaterial
              ? `${searchedMaterial} Sorgu Sonuçları`
              : "Malzeme sorgusu bekleniyor"
          }
          icon={<History size={16} />}
          columns={columns}
          data={searchedMaterial ? filteredHistory : []}
          getRowKey={(row) => row.id}
          storageKeyPrefix="mes_measurements"
          columnFilters={columnFilters}
          onColumnFiltersChange={setColumnFilters}
          globalFilter={globalFilter}
          onGlobalFilterChange={setGlobalFilter}
          enableInternalFiltering={false}
          showQuickSearch={Boolean(searchedMaterial)}
          onClearAllFilters={clearAllColumnFilters}
          resetScrollKey={history}
          loading={loading}
          loadingText="Ölçümler Yükleniyor..."
          className="h-full"
          onRowClick={(row) => {
            setSelectedRowIds((prev) =>
              prev.includes(row.id)
                ? prev.filter((id) => id !== row.id)
                : [...prev, row.id]
            );
          }}
          getRowClassName={(row) => {
            const isSelected = selectedRowIds.includes(row.id);
            const out = isRowOutOfLimits(row);
            return cn(
              "font-mono font-bold select-none",
              isSelected
                ? "bg-primary/10 border-primary text-primary"
                : out
                  ? "bg-destructive/5 border-destructive/30 hover:border-destructive/60 text-destructive"
                  : "bg-background border-border hover:border-primary/50 text-foreground"
            );
          }}
          renderRowFooter={(row) => (
            <div className="mt-1 pt-1.5 border-t border-border/30 text-[10px] text-muted-foreground flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <Info size={10} className="mt-0.5 shrink-0" />
                <span>{row.description || "Açıklama bulunmuyor."}</span>
              </div>
              <div className="flex items-center gap-1 opacity-70">
                <Calendar size={10} />
                <span>
                  {new Date(row.data_entry_date || row.createdAt).toLocaleString(
                    "tr-TR",
                    {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    }
                  )}
                </span>
              </div>
            </div>
          )}
          emptyContent={
            !searchedMaterial ? (
              <div className="py-20 flex items-center justify-center text-muted-foreground/30 font-black uppercase tracking-widest text-xs flex-col gap-3">
                <Search size={36} className="opacity-20" />
                Sorgulamak istediğiniz malzeme kodunu sol tarafa girip "Sorgula"
                butonuna basın.
              </div>
            ) : (
              <div className="py-20 flex items-center justify-center text-muted-foreground/30 font-black uppercase tracking-widest text-xs flex-col gap-3">
                <Scale size={36} className="opacity-20" />"{searchedMaterial}"
                Malzemesi İçin Kayıtlı Ölçüm Bulunmamaktadır.
              </div>
            )
          }
          pagination={
            searchedMaterial
              ? {
                  mode: "server",
                  currentPage,
                  totalPages,
                  totalItems,
                  pageSize: limit,
                  onPageChange: handlePageChange,
                  summaryText:
                    dateFilter !== "Tümü" ? (
                      <>
                        Filtrelenen:{" "}
                        <span className="text-primary font-black">
                          {filteredHistory.length}
                        </span>{" "}
                        kayıt (Toplam: {totalItems})
                      </>
                    ) : undefined,
                }
              : undefined
          }
        />
      </div>
    </div>
  );
}
