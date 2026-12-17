import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import { format } from "date-fns";
import {
  Layers,
  Search,
  RotateCcw,
  FileSpreadsheet,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Activity,
  Calendar,
  CalendarRange,
  X,
  Maximize2,
  ArrowUpDown,
} from "lucide-react";
import apiClient from "@/lib/api";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  STAGES,
  CARD_STATUS_LABELS,
  formatDatePart,
  formatTimeHM,
  formatDurationHM,
  formatShortDuration,
  type CardStatusFilter,
  type PartiReportResponse,
  type PartiReportRow,
  type PartiSortOption,
  type StageKey,
} from "@/components/parti/types";
import { PartiPivotTable } from "@/components/parti/PartiPivotTable";
import { PartiTableFullscreenModal } from "@/components/parti/PartiTableFullscreenModal";
import { PartiRowDetailModal } from "@/components/parti/PartiRowDetailModal";
import { PartiScheduleModal } from "@/components/parti/PartiScheduleModal";

const DATE_PRESET_LABELS: Record<"ALL" | "TODAY" | "LAST_7" | "THIS_MONTH" | "CUSTOM", string> = {
  ALL: "Tüm Zamanlar",
  TODAY: "Bugün",
  LAST_7: "Son 7 Gün",
  THIS_MONTH: "Bu Ay",
  CUSTOM: "Özel Tarih",
};

const formatYmd = (d: Date) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function PartiRaporuPage() {
  const [search, setSearch] = useState("");
  const [datePreset, setDatePreset] = useState<"ALL" | "TODAY" | "LAST_7" | "THIS_MONTH" | "CUSTOM">("ALL");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [operatorFilter, setOperatorFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState<PartiSortOption>("LATEST");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedRow, setSelectedRow] = useState<PartiReportRow | null>(null);
  const [isTableFullscreen, setIsTableFullscreen] = useState(false);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const enteredBrowserFullscreenRef = useRef(false);

  const openTableFullscreen = () => {
    setIsTableFullscreen(true);
    if (
      typeof document !== "undefined" &&
      !document.fullscreenElement &&
      typeof document.documentElement.requestFullscreen === "function"
    ) {
      document.documentElement
        .requestFullscreen()
        .then(() => {
          enteredBrowserFullscreenRef.current = true;
        })
        .catch(() => {
          // Tarayıcı tam ekranı reddederse veya desteklemiyorsa standart modal açık kalır
        });
    }
  };

  const closeTableFullscreen = useCallback(() => {
    setIsTableFullscreen(false);
    if (
      typeof document !== "undefined" &&
      document.fullscreenElement &&
      enteredBrowserFullscreenRef.current
    ) {
      enteredBrowserFullscreenRef.current = false;
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  // Kullanıcı ESC veya tarayıcı butonuyla F11 tam ekrandan çıkarsa modalı da kapat
  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement && enteredBrowserFullscreenRef.current) {
        enteredBrowserFullscreenRef.current = false;
        setIsTableFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      if (document.fullscreenElement && enteredBrowserFullscreenRef.current) {
        enteredBrowserFullscreenRef.current = false;
        document.exitFullscreen().catch(() => {});
      }
    };
  }, []);
  // Kart bazlı çoklu filtreler (tek durum/aşama filtre kaynağı)
  const [selectedStatusCards, setSelectedStatusCards] = useState<CardStatusFilter[]>([]);
  const [selectedStageCards, setSelectedStageCards] = useState<StageKey[]>([]);

  const dateParams = useMemo(() => {
    const today = new Date();
    if (datePreset === "TODAY") {
      const ymd = formatYmd(today);
      return { startDate: ymd, endDate: ymd };
    }
    if (datePreset === "LAST_7") {
      const start = new Date(today);
      start.setDate(start.getDate() - 6);
      return { startDate: formatYmd(start), endDate: formatYmd(today) };
    }
    if (datePreset === "THIS_MONTH") {
      const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
      return { startDate: formatYmd(firstDay), endDate: formatYmd(today) };
    }
    if (datePreset === "CUSTOM") {
      return {
        startDate: customStartDate || undefined,
        endDate: customEndDate || undefined,
      };
    }
    return { startDate: undefined, endDate: undefined };
  }, [datePreset, customStartDate, customEndDate]);

  const { data, isLoading, isFetching, refetch } = useQuery<PartiReportResponse>({
    queryKey: ["partiReport", search, dateParams.startDate, dateParams.endDate, operatorFilter],
    queryFn: async () => {
      const res = await apiClient.get("/mes/parti-report", {
        params: {
          search: search.trim() || undefined,
          startDate: dateParams.startDate,
          endDate: dateParams.endDate,
          operator_id: operatorFilter !== "ALL" ? operatorFilter : undefined,
        },
      });
      return res.data;
    },
    staleTime: 1000 * 20,
  });

  // Filtre / sıralama değiştiğinde 1. sayfaya dönen yardımcı setter'lar
  const handleSearchChange = (val: string) => {
    setSearch(val);
    setPage(1);
  };
  const handleDatePresetChange = (val: "ALL" | "TODAY" | "LAST_7" | "THIS_MONTH" | "CUSTOM") => {
    setDatePreset(val);
    setPage(1);
  };
  const handleCustomStartDateChange = (val: string) => {
    setCustomStartDate(val);
    if (val && customEndDate && val > customEndDate) {
      setCustomEndDate(val);
    }
    setPage(1);
  };
  const handleCustomEndDateChange = (val: string) => {
    setCustomEndDate(val);
    if (val && customStartDate && val < customStartDate) {
      setCustomStartDate(val);
    }
    setPage(1);
  };
  const handleOperatorFilterChange = (val: string) => {
    setOperatorFilter(val);
    setPage(1);
  };
  const handleSortByChange = (val: PartiSortOption) => {
    setSortBy(val);
    setPage(1);
  };
  const handlePageSizeChange = (val: number) => {
    setPageSize(val);
    setPage(1);
  };

  // Kartlara tıklama ile çoklu filtre aç/kapat
  const toggleStatusCard = (statusKey: CardStatusFilter) => {
    setSelectedStatusCards((prev) =>
      prev.includes(statusKey) ? prev.filter((k) => k !== statusKey) : [...prev, statusKey]
    );
    setPage(1);
  };

  const toggleStageCard = (stageKey: StageKey) => {
    setSelectedStageCards((prev) =>
      prev.includes(stageKey) ? prev.filter((k) => k !== stageKey) : [...prev, stageKey]
    );
    setPage(1);
  };

  const clearCardFilters = () => {
    setSelectedStatusCards([]);
    setSelectedStageCards([]);
    setPage(1);
  };

  const clearAllFilters = () => {
    setSearch("");
    setDatePreset("ALL");
    setCustomStartDate("");
    setCustomEndDate("");
    setOperatorFilter("ALL");
    setSelectedStatusCards([]);
    setSelectedStageCards([]);
    setPage(1);
  };

  const hasActiveCardFilters =
    selectedStatusCards.length > 0 || selectedStageCards.length > 0;

  // Sıralanmış tüm satırlar
  const sortedRows = useMemo(() => {
    const raw = data?.rows || [];
    if (sortBy === "LATEST") return raw;

    return [...raw].sort((a, b) => {
      if (a.parti_no !== b.parti_no) {
        const numA = parseInt(a.parti_no, 10);
        const numB = parseInt(b.parti_no, 10);
        const bothNumeric = !isNaN(numA) && !isNaN(numB);
        if (sortBy === "PARTI_DESC") {
          return bothNumeric ? numB - numA : b.parti_no.localeCompare(a.parti_no);
        }
        return bothNumeric ? numA - numB : a.parti_no.localeCompare(b.parti_no);
      }
      const altA = parseInt(a.alt_parti, 10);
      const altB = parseInt(b.alt_parti, 10);
      if (!isNaN(altA) && !isNaN(altB)) return altA - altB;
      return a.alt_parti.localeCompare(b.alt_parti);
    });
  }, [data?.rows, sortBy]);

  // Kart seçimlerine göre filtrelenmiş satırlar (Excel ve Çizelge de buradan beslenir)
  const visibleRows = useMemo(() => {
    if (selectedStatusCards.length === 0 && selectedStageCards.length === 0) {
      return sortedRows;
    }

    const wantCompleted = selectedStatusCards.includes("COMPLETED");
    const wantActive = selectedStatusCards.includes("ACTIVE");
    const wantAnomaly = selectedStatusCards.includes("ANOMALY");
    const hasLifecycleFilter = wantCompleted || wantActive;

    return sortedRows.filter((row) => {
      // Hem durum hem aşama seçiliyse: seçili aşamalardan en az biri hem yaşam döngüsü hem hata koşulunu sağlamalı
      if (selectedStatusCards.length > 0 && selectedStageCards.length > 0) {
        return selectedStageCards.some((stageKey) => {
          const cell = row.stages[stageKey];
          const lifecycleMatch =
            !hasLifecycleFilter ||
            (wantCompleted && cell.status === "COMPLETED") ||
            (wantActive && cell.status === "IN_PROGRESS");
          const anomalyMatch = !wantAnomaly || cell.hasAnomaly;
          return lifecycleMatch && anomalyMatch;
        });
      }

      // Yalnızca durum kart(lar)ı seçiliyse:
      // Tamamlanan / Aktif kendi arasında VEYA, Hatalı/Eksik ise VE (kesişim) olarak çalışır
      if (selectedStatusCards.length > 0) {
        const lifecycleMatch =
          !hasLifecycleFilter ||
          (wantCompleted && row.completedStages === 4) ||
          (wantActive && row.inProgressStages > 0);
        const anomalyMatch = !wantAnomaly || row.hasAnomaly;
        return lifecycleMatch && anomalyMatch;
      }

      // Yalnızca aşama kart(lar)ı seçiliyse: seçili aşamalardan en az birinde kayıt bulunan satırlar
      return selectedStageCards.some((stageKey) => row.stages[stageKey].status !== "EMPTY");
    });
  }, [sortedRows, selectedStatusCards, selectedStageCards]);

  const totalRowsCount = visibleRows.length;
  const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(totalRowsCount / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedRows = useMemo(() => {
    if (pageSize === 0) return visibleRows;
    const start = (safePage - 1) * pageSize;
    return visibleRows.slice(start, start + pageSize);
  }, [visibleRows, safePage, pageSize]);

  const summary = data?.summary || {
    totalParties: 0,
    totalSubParties: 0,
    fullyCompletedSubParties: 0,
    activeInProgressRows: 0,
    anomalyRows: 0,
  };
  const stageStats = data?.stageStats || [];
  const availableOperators = useMemo(
    () => data?.availableOperators || [],
    [data?.availableOperators]
  );

  // Çizelge modalında gösterilecek aktif dış filtre etiketleri
  const activeExternalFilters = useMemo(() => {
    const items: string[] = [];
    if (search.trim()) items.push(`Parti: "${search.trim()}"`);
    if (datePreset !== "ALL") {
      if (datePreset === "CUSTOM") {
        if (customStartDate || customEndDate) {
          items.push(`Tarih: ${customStartDate || "…"} – ${customEndDate || "…"}`);
        }
      } else {
        items.push(`Tarih: ${DATE_PRESET_LABELS[datePreset]}`);
      }
    }
    if (operatorFilter !== "ALL") {
      const opName = availableOperators.find((o) => o.id === operatorFilter)?.name || operatorFilter;
      items.push(`Operatör: ${opName}`);
    }
    for (const stKey of selectedStatusCards) {
      items.push(CARD_STATUS_LABELS[stKey]);
    }
    for (const stageKey of selectedStageCards) {
      const stageObj = STAGES.find((s) => s.key === stageKey);
      items.push(stageObj?.label || stageKey);
    }
    return items;
  }, [
    search,
    datePreset,
    customStartDate,
    customEndDate,
    operatorFilter,
    availableOperators,
    selectedStatusCards,
    selectedStageCards,
  ]);

  // Excel (.xlsx) Export — Filtrelenen TÜM satırları (sayfalama olmadan) 2 katmanlı başlıkla indirir
  const handleExportExcel = () => {
    if (visibleRows.length === 0) {
      toast.warning("Dışa aktarılacak kayıt bulunamadı.");
      return;
    }

    try {
      const headerRow1 = [
        "",
        "",
        "Tambır",
        "",
        "",
        "",
        "",
        "Çt1",
        "",
        "",
        "",
        "",
        "Kurutma",
        "",
        "",
        "",
        "",
        "Eritme",
        "",
        "",
        "",
        "",
        "Toplam",
      ];

      const headerRow2 = [
        "Parti no",
        "Alt parti",
        "BAŞLADI (Tarih)",
        "BAŞLADI (Saat)",
        "BİTTİ (Tarih)",
        "BİTTİ (Saat)",
        "Süre",
        "BAŞLADI (Tarih)",
        "BAŞLADI (Saat)",
        "BİTTİ (Tarih)",
        "BİTTİ (Saat)",
        "Süre",
        "BAŞLADI (Tarih)",
        "BAŞLADI (Saat)",
        "BİTTİ (Tarih)",
        "BİTTİ (Saat)",
        "Süre",
        "BAŞLADI (Tarih)",
        "BAŞLADI (Saat)",
        "BİTTİ (Tarih)",
        "BİTTİ (Saat)",
        "Süre",
        "Toplam Süre",
      ];

      const dataRows = visibleRows.map((row) => {
        const stageCells = STAGES.flatMap((st) => {
          const cell = row.stages[st.key];
          return [
            formatDatePart(cell.startAt) || "-",
            formatTimeHM(cell.startAt) || "-",
            formatDatePart(cell.endAt) || (cell.status === "IN_PROGRESS" ? "Devam Ediyor" : "-"),
            formatTimeHM(cell.endAt) || "-",
            cell.durationSeconds !== null ? formatDurationHM(cell.durationSeconds) : "-",
          ];
        });

        return [
          row.parti_no,
          row.alt_parti,
          ...stageCells,
          row.totalDurationSeconds > 0 ? formatDurationHM(row.totalDurationSeconds) : "-",
        ];
      });

      const ws = XLSX.utils.aoa_to_sheet([headerRow1, headerRow2, ...dataRows]);

      ws["!merges"] = [
        { s: { r: 0, c: 2 }, e: { r: 0, c: 6 } },
        { s: { r: 0, c: 7 }, e: { r: 0, c: 11 } },
        { s: { r: 0, c: 12 }, e: { r: 0, c: 16 } },
        { s: { r: 0, c: 17 }, e: { r: 0, c: 21 } },
      ];

      ws["!cols"] = [
        { wch: 11 },
        { wch: 10 },
        ...Array.from({ length: 4 }).flatMap(() => [
          { wch: 13 },
          { wch: 11 },
          { wch: 13 },
          { wch: 11 },
          { wch: 11 },
        ]),
        { wch: 13 },
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Parti Süre Raporu");
      XLSX.writeFile(wb, `Parti_Sure_Raporu_${format(new Date(), "yyyyMMdd_HHmm")}.xlsx`);
      toast.success(`Excel raporu indirildi (${visibleRows.length} satır).`);
    } catch (err) {
      console.error("Excel export error:", err);
      toast.error("Excel dosyası oluşturulurken hata oluştu.");
    }
  };

  return (
    <div className="flex flex-col gap-2 w-full h-full min-h-0">
      {/* ========================================================= */}
      {/* 1. ÜST KONTROL, FİLTRE VE ÖZET KARTLAR (KOMPAKT TEK SATIR) */}
      {/* ========================================================= */}
      <div className="shrink-0 bg-card border border-border rounded-2xl p-2 sm:p-2.5 shadow-xs flex flex-col gap-1.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <div className="flex items-center gap-2 shrink-0">
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
              <Layers size={15} />
            </div>
            <div className="min-w-0">
              <h1 className="text-xs sm:text-sm font-black uppercase tracking-tight text-foreground leading-tight whitespace-nowrap">
                Parti İşlem Süre Raporu
              </h1>
              <p className="text-[10px] text-muted-foreground font-medium hidden 2xl:block">
                Tambır → Çt1 → Kurutma → Eritme matrisi
              </p>
            </div>
          </div>

          {/* Sağ Aksiyon & Filtreler (Desktopta tek satırda hizalı) */}
          <div className="flex flex-wrap xl:flex-nowrap items-center gap-1.5">
            {/* Parti No Arama */}
            <div className="relative shrink-0">
              <Search
                size={12}
                className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="149 veya 149/2"
                title="Parti veya alt parti ara (örn: 149, 149/2, /2)"
                className="h-7.5 w-32 sm:w-36 pl-7 pr-6 bg-secondary/80 border border-border rounded-lg text-[11px] font-bold text-foreground placeholder:text-muted-foreground outline-none focus:border-indigo-500 transition-colors font-mono"
              />
              {search && (
                <button
                  onClick={() => handleSearchChange("")}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X size={11} />
                </button>
              )}
            </div>

            {/* Tarih Filtresi */}
            <div className="flex items-center gap-1 shrink-0">
              <Calendar size={12} className="text-muted-foreground hidden sm:block" />
              <select
                value={datePreset}
                onChange={(e) => handleDatePresetChange(e.target.value as typeof datePreset)}
                className="h-7.5 px-1.5 bg-secondary/80 border border-border rounded-lg text-[11px] font-bold text-foreground outline-none cursor-pointer w-27"
              >
                <option value="ALL">Tüm Zamanlar</option>
                <option value="TODAY">Bugün</option>
                <option value="LAST_7">Son 7 Gün</option>
                <option value="THIS_MONTH">Bu Ay</option>
                <option value="CUSTOM">Özel Tarih</option>
              </select>

              {datePreset === "CUSTOM" && (
                <div className="flex items-center gap-1">
                  <input
                    type="date"
                    value={customStartDate}
                    max={customEndDate || undefined}
                    onChange={(e) => handleCustomStartDateChange(e.target.value)}
                    className="h-7.5 px-1.5 bg-secondary/80 border border-border rounded-lg text-[11px] font-bold text-foreground outline-none cursor-pointer"
                  />
                  <span className="text-xs text-muted-foreground">-</span>
                  <input
                    type="date"
                    value={customEndDate}
                    min={customStartDate || undefined}
                    onChange={(e) => handleCustomEndDateChange(e.target.value)}
                    className="h-7.5 px-1.5 bg-secondary/80 border border-border rounded-lg text-[11px] font-bold text-foreground outline-none cursor-pointer"
                  />
                </div>
              )}
            </div>

            {/* Operatör Filtresi */}
            <select
              value={operatorFilter}
              onChange={(e) => handleOperatorFilterChange(e.target.value)}
              className="h-7.5 px-1.5 bg-secondary/80 border border-border rounded-lg text-[11px] font-bold text-foreground outline-none cursor-pointer w-31 truncate shrink-0"
            >
              <option value="ALL">Tüm Operatörler</option>
              {availableOperators.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.name}
                </option>
              ))}
            </select>

            {/* Sıralama Seçici */}
            <div className="flex items-center gap-1 shrink-0">
              <ArrowUpDown size={12} className="text-muted-foreground hidden sm:block" />
              <select
                value={sortBy}
                onChange={(e) => handleSortByChange(e.target.value as PartiSortOption)}
                className="h-7.5 px-1.5 bg-secondary/80 border border-border rounded-lg text-[11px] font-bold text-foreground outline-none cursor-pointer w-28.5"
                title="Sıralama"
              >
                <option value="LATEST">Son Hareket</option>
                <option value="PARTI_DESC">Parti (B → K)</option>
                <option value="PARTI_ASC">Parti (K → B)</option>
              </select>
            </div>

            {/* Yenile */}
            <button
              onClick={() => refetch()}
              className="h-7.5 w-7.5 shrink-0 flex items-center justify-center bg-secondary hover:bg-muted text-muted-foreground hover:text-foreground rounded-lg transition-colors cursor-pointer border border-border"
              title="Yenile"
            >
              <RotateCcw size={13} className={isFetching ? "animate-spin text-indigo-500" : ""} />
            </button>

            {/* Excel İndir */}
            <button
              onClick={handleExportExcel}
              className="flex items-center gap-1 px-2.5 h-7.5 shrink-0 whitespace-nowrap bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 rounded-lg font-bold text-[11px] uppercase tracking-wider transition-all cursor-pointer active:scale-95"
              title="Excel (.xlsx) olarak indir"
            >
              <FileSpreadsheet size={13} />
              <span>Excel</span>
            </button>
          </div>
        </div>

        {/* Kompakt Özet & Aşama Süre Şeridi (Tek Tıklama ile Çoklu Filtre) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5 pt-2 border-t border-border/70">
          {/* Tümü / Filtre Temizle Kartı */}
          <button
            type="button"
            onClick={clearCardFilters}
            className={cn(
              "px-2.5 py-1.5 rounded-xl border flex flex-col justify-between text-left select-none transition-all",
              hasActiveCardFilters
                ? "bg-secondary/30 border-border hover:bg-secondary/60 cursor-pointer"
                : "bg-secondary/50 border-border cursor-default"
            )}
            title={
              hasActiveCardFilters
                ? "Tüm kart filtrelerini temizlemek için tıklayın"
                : "Toplam parti ve alt parti sayısı"
            }
          >
            <div className="flex items-center justify-between gap-1 w-full">
              <span className="text-[9px] font-black uppercase tracking-wider text-muted-foreground truncate">
                Parti / Alt Parti
              </span>
              {hasActiveCardFilters && (
                <span className="text-[8px] font-black text-indigo-500 uppercase">Sıfırla</span>
              )}
            </div>
            <div className="mt-0.5 flex items-baseline gap-1">
              <span className="text-base font-black text-foreground leading-none">{summary.totalParties}</span>
              <span className="text-[10px] font-bold text-muted-foreground">
                / {summary.totalSubParties} satır
              </span>
            </div>
          </button>

          {/* Tamamlanan (4/4) */}
          <button
            type="button"
            onClick={() => toggleStatusCard("COMPLETED")}
            className={cn(
              "px-2.5 py-1.5 rounded-xl border flex flex-col justify-between text-left select-none transition-all cursor-pointer active:scale-[0.98]",
              selectedStatusCards.includes("COMPLETED")
                ? "bg-emerald-500/15 border-emerald-500 ring-2 ring-emerald-500/35 shadow-xs"
                : "bg-secondary/40 border-border hover:bg-secondary/70"
            )}
            title="Tamamlanan (4/4) kayıtları filtrelemek için tıklayın (çoklu seçim destekli)"
          >
            <div className="flex items-center justify-between gap-1 w-full">
              <span className="text-[9px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1 truncate">
                <CheckCircle2 size={10} className="shrink-0" />
                Tamamlanan
              </span>
              {selectedStatusCards.includes("COMPLETED") && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              )}
            </div>
            <div className="mt-0.5 flex items-baseline gap-1">
              <span className="text-base font-black text-foreground leading-none">
                {summary.fullyCompletedSubParties}
              </span>
              <span className="text-[10px] font-bold text-muted-foreground">alt parti</span>
            </div>
          </button>

          {/* Aktif / Açık */}
          <button
            type="button"
            onClick={() => toggleStatusCard("ACTIVE")}
            className={cn(
              "px-2.5 py-1.5 rounded-xl border flex flex-col justify-between text-left select-none transition-all cursor-pointer active:scale-[0.98]",
              selectedStatusCards.includes("ACTIVE")
                ? "bg-indigo-500/15 border-indigo-500 ring-2 ring-indigo-500/35 shadow-xs"
                : "bg-secondary/40 border-border hover:bg-secondary/70"
            )}
            title="Devam eden / açık kayıtları filtrelemek için tıklayın (çoklu seçim destekli)"
          >
            <div className="flex items-center justify-between gap-1 w-full">
              <span className="text-[9px] font-black uppercase tracking-wider text-indigo-500 flex items-center gap-1 truncate">
                <Activity size={10} className="shrink-0" />
                Aktif / Açık
              </span>
              {selectedStatusCards.includes("ACTIVE") && (
                <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
              )}
            </div>
            <div className="mt-0.5 flex items-baseline gap-1">
              <span className="text-base font-black text-foreground leading-none">
                {summary.activeInProgressRows}
              </span>
              <span className="text-[10px] font-bold text-muted-foreground">satır</span>
            </div>
          </button>

          {/* Hatalı / Eksik Basım */}
          <button
            type="button"
            onClick={() => toggleStatusCard("ANOMALY")}
            className={cn(
              "px-2.5 py-1.5 rounded-xl border flex flex-col justify-between text-left select-none transition-all cursor-pointer active:scale-[0.98]",
              selectedStatusCards.includes("ANOMALY")
                ? "bg-amber-500/20 border-amber-500 ring-2 ring-amber-500/35 shadow-xs"
                : "bg-secondary/40 border-border hover:bg-secondary/70"
            )}
            title="Hatalı veya eksik basım içeren satırları filtrelemek için tıklayın (çoklu seçim destekli)"
          >
            <div className="flex items-center justify-between gap-1 w-full">
              <span className="text-[9px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1 truncate">
                <AlertTriangle size={10} className="shrink-0" />
                Hatalı / Eksik
              </span>
              {selectedStatusCards.includes("ANOMALY") && (
                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
              )}
            </div>
            <div className="mt-0.5 flex items-baseline gap-1">
              <span className="text-base font-black text-foreground leading-none">{summary.anomalyRows}</span>
              <span className="text-[10px] font-bold text-muted-foreground">satır</span>
            </div>
          </button>

          {/* 4 Aşamanın Medyan Süre Kartları (Tek Tıklama ile Çoklu Aşama Filtresi) */}
          {STAGES.map((st) => {
            const stat = stageStats.find((s) => s.key === st.key);
            const isSelected = selectedStageCards.includes(st.key);
            const completedCount = stat?.completedCount ?? 0;
            const inProgressCount = stat?.inProgressCount ?? 0;
            const missingStartCount = stat?.missingStartCount ?? 0;
            const extraCount = inProgressCount + missingStartCount;
            const totalStageRows = completedCount + extraCount;

            const detailParts = [`${completedCount} biten`];
            if (inProgressCount > 0) detailParts.push(`${inProgressCount} açık`);
            if (missingStartCount > 0) detailParts.push(`${missingStartCount} başlangıçsız`);

            return (
              <button
                key={st.key}
                type="button"
                onClick={() => toggleStageCard(st.key)}
                className={cn(
                  "px-2.5 py-1.5 rounded-xl border flex flex-col justify-between text-left select-none transition-all cursor-pointer active:scale-[0.98]",
                  st.cellBg,
                  isSelected
                    ? "ring-2 ring-foreground/70 border-foreground/60 shadow-xs"
                    : cn(st.borderColor, "hover:brightness-95 dark:hover:brightness-110")
                )}
                title={`${st.label}: ${detailParts.join(" · ")} (Toplam ${totalStageRows} satır) • Filtrelemek için tıklayın`}
              >
                <div className="flex items-center justify-between gap-1 w-full">
                  <span className={cn("text-[9px] font-black uppercase tracking-wider truncate flex items-center gap-1", st.accentText)}>
                    {isSelected && <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", st.dotBg)} />}
                    {st.label}
                  </span>
                  <span className="text-[9px] font-mono font-bold text-muted-foreground shrink-0">
                    {completedCount}
                    {extraCount > 0 && (
                      <span className="text-[8px] opacity-75">+{extraCount}</span>
                    )}
                  </span>
                </div>
                <div className="mt-0.5 flex items-baseline justify-between gap-1 w-full">
                  <span className="text-xs font-black font-mono text-foreground leading-none">
                    {formatShortDuration(stat?.medianSeconds || 0)}
                  </span>
                  <span className="text-[8px] font-bold text-muted-foreground uppercase">
                    medyan
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2. ANA PİVOT TABLO KARTI (KALAN EKRANI TAM KAPLAR)        */}
      {/* ========================================================= */}
      <div className="flex-1 min-h-0 bg-card border border-border rounded-2xl shadow-xs overflow-hidden flex flex-col">
        <div className="shrink-0 px-3 sm:px-3.5 py-1.5 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-muted/20">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-muted-foreground">
            <Clock size={14} className="text-indigo-500 shrink-0" />
            <span>
              Toplam <strong className="text-foreground">{totalRowsCount}</strong> alt parti satırı
            </span>

            {hasActiveCardFilters ? (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-border">•</span>
                {selectedStatusCards.map((stKey) => (
                  <span
                    key={stKey}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 text-[10px] font-black"
                  >
                    {CARD_STATUS_LABELS[stKey]}
                    <button
                      type="button"
                      onClick={() => toggleStatusCard(stKey)}
                      className="hover:text-foreground cursor-pointer"
                      title="Filtreyi kaldır"
                    >
                      <X size={10} />
                    </button>
                  </span>
                ))}
                {selectedStageCards.map((stageKey) => {
                  const stageObj = STAGES.find((s) => s.key === stageKey);
                  return (
                    <span
                      key={stageKey}
                      className={cn(
                        "inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-black",
                        stageObj ? stageObj.chipBg : "bg-secondary border-border text-foreground"
                      )}
                    >
                      {stageObj?.label || stageKey}
                      <button
                        type="button"
                        onClick={() => toggleStageCard(stageKey)}
                        className="hover:opacity-75 cursor-pointer"
                        title="Filtreyi kaldır"
                      >
                        <X size={10} />
                      </button>
                    </span>
                  );
                })}
                <button
                  type="button"
                  onClick={clearCardFilters}
                  className="text-[10px] font-black text-muted-foreground hover:text-destructive underline underline-offset-2 ml-1 cursor-pointer"
                >
                  Temizle
                </button>
              </div>
            ) : (
              <>
                <span className="hidden md:inline text-border">•</span>
                <span className="hidden md:inline text-[11px]">
                  Kartlara tıklayarak çoklu filtreleyebilir, satıra tıklayarak detay görebilirsiniz
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden lg:flex items-center gap-3 text-[10px] font-bold text-muted-foreground mr-1">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Devam Ediyor
              </span>
              <span className="inline-flex items-center gap-1">
                <AlertTriangle size={11} className="text-amber-500" />
                Eksik / Çift Basım
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsScheduleOpen(true)}
              className="flex items-center gap-1.5 px-2.5 h-7 rounded-lg font-bold text-[11px] uppercase tracking-wider border bg-violet-500/10 hover:bg-violet-500/20 text-violet-600 dark:text-violet-400 border-violet-500/25 transition-all cursor-pointer active:scale-95"
              title="Proses x Tarih Çizelgesini Aç"
            >
              <CalendarRange size={13} />
              <span>Çizelge</span>
            </button>

            <button
              type="button"
              onClick={openTableFullscreen}
              className="flex items-center gap-1.5 px-2.5 h-7 rounded-lg font-bold text-[11px] uppercase tracking-wider border bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border-indigo-500/25 transition-all cursor-pointer active:scale-95"
              title="Tabloyu Tam Ekran Görüntüle"
            >
              <Maximize2 size={13} />
              <span>Tam Ekran</span>
            </button>
          </div>
        </div>

        <PartiPivotTable
          rows={paginatedRows}
          totalRowsCount={totalRowsCount}
          isLoading={isLoading}
          onRowClick={setSelectedRow}
          page={safePage}
          totalPages={totalPages}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={handlePageSizeChange}
          highlightedStages={selectedStageCards}
          scrollContainerClassName="flex-1 min-h-0"
        />
      </div>

      {/* ========================================================= */}
      {/* 3. TAM EKRAN TABLO MODALI (AYRI COMPONENT)                */}
      {/* ========================================================= */}
      <PartiTableFullscreenModal
        open={isTableFullscreen}
        onClose={closeTableFullscreen}
        disableEscapeClose={!!selectedRow}
        rows={paginatedRows}
        totalRowsCount={totalRowsCount}
        isLoading={isLoading}
        isFetching={isFetching}
        search={search}
        onSearchChange={handleSearchChange}
        selectedStatusCards={selectedStatusCards}
        selectedStageCards={selectedStageCards}
        onToggleStatusCard={toggleStatusCard}
        onToggleStageCard={toggleStageCard}
        onClearCardFilters={clearCardFilters}
        sortBy={sortBy}
        onSortByChange={handleSortByChange}
        page={safePage}
        totalPages={totalPages}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={handlePageSizeChange}
        onRefresh={() => refetch()}
        onExportExcel={handleExportExcel}
        onRowClick={setSelectedRow}
      />

      {/* ========================================================= */}
      {/* 4. PROSES x TARİH ÇİZELGE MODALI (AYRI COMPONENT)         */}
      {/* ========================================================= */}
      <PartiScheduleModal
        open={isScheduleOpen}
        onClose={() => setIsScheduleOpen(false)}
        disableEscapeClose={!!selectedRow}
        rows={visibleRows}
        activeExternalFilters={activeExternalFilters}
        onClearExternalFilters={clearAllFilters}
        onRowClick={setSelectedRow}
      />

      {/* ========================================================= */}
      {/* 5. SATIR DETAY MODALI (AYRI COMPONENT)                    */}
      {/* ========================================================= */}
      <PartiRowDetailModal row={selectedRow} onClose={() => setSelectedRow(null)} />
    </div>
  );
}
