import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";
import { useConfirm } from "@/providers/ConfirmProvider";
import type { MilyemLayoutOutletContext } from "@/components/layout/MilyemRaporuLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  Database,
  Download,
  Eye,
  FlaskConical,
  Hash,
  Layers,
  Loader2,
  Mail,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  MilyemActionLog,
  MilyemDataset,
  MilyemEvalStatus,
  MilyemEvaluatedOrder,
  MilyemMaterialRule,
  MilyemOrderOverride,
} from "@/types/milyem";
import { DEFAULT_MILYEM_RULES } from "@/data/milyemSampleData";
import {
  bulkImportMilyemRulesApi,
  createMilyemRuleApi,
  deleteMilyemRuleApi,
  evaluateMilyemOrders,
  exportMilyemReportToExcel,
  fetchMilyemDatasetFromApi,
  fetchMilyemDeviationCasesApi,
  fetchMilyemMailConfigApi,
  fetchMilyemMailLogsApi,
  fetchMilyemRulesFromApi,
  formatDiff,
  formatMilyem,
  formatRuleSummary,
  getColorLabel,
  loadActionLogs,
  loadMilyemDataset,
  loadOrderOverrides,
  parseToleranceExcelFile,
  reopenMilyemCaseApi,
  resetAllMilyemDemoData,
  resolveMilyemCaseApi,
  saveActionLogs,
  saveOrderOverrides,
  sendMilyemMailApi,
  toggleMilyemRuleApi,
  updateMilyemRuleApi,
  type MilyemRuleUpsertPayload,
} from "@/services/milyemService";
import SmartGridTable, {
  filterSmartGridData,
  parseDateRangeFilter,
  type SmartGridColumn,
} from "@/components/common/SmartGridTable";
import MilyemOrderDetailModal from "@/components/milyem/MilyemOrderDetailModal";
import MilyemRuleModal from "@/components/milyem/MilyemRuleModal";
import MilyemMailPreviewModal from "@/components/milyem/MilyemMailPreviewModal";
import MilyemMailLogsTab from "@/components/milyem/MilyemMailLogsTab";
import { cn } from "@/lib/utils";

type MilyemColumnKey =
  | "select"
  | "orderNo"
  | "productionDate"
  | "lastAnalysisDate"
  | "materialNo"
  | "materialShortText"
  | "carat"
  | "color"
  | "ayarlananMilyem"
  | "labMilyem"
  | "fark"
  | "evalStatus"
  | "rule"
  | "note"
  | "actions";

type RuleTableColumnKey =
  | "materialNo"
  | "materialDescription"
  | "minLimit"
  | "maxLimit"
  | "band"
  | "updatedBy"
  | "isActive"
  | "actions";

function formatShortTrDate(iso: string | null | undefined): string {
  if (!iso || iso === "-") return "—";
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

const EVAL_STATUS_LABEL: Record<MilyemEvalStatus, string> = {
  LOW: "Standart Altı",
  HIGH: "Standart Üstü",
  PENDING_LAB: "Analiz Bekliyor",
  NO_RULE: "Kural Tanımsız",
  NORMAL: "Normal",
};

const extractApiError = (err: unknown, fallback: string): string => {
  const anyErr = err as { response?: { data?: { message?: string } }; message?: string };
  return anyErr?.response?.data?.message || anyErr?.message || fallback;
};

export default function MilyemKontrolPage() {
  const outletContext = useOutletContext<MilyemLayoutOutletContext | null>();
  const { user } = useAuthStore();
  const { confirm } = useConfirm();
  const queryClient = useQueryClient();

  const currentUserName = user
    ? `${user.name} ${user.surname}`.trim()
    : "Kat Mühendisi";

  // --- CANLI SAP DIŞA AKTARIM VERİSİ (/api/milyem-data · MB51 + ZLABR) ---
  const [fallbackDataset] = useState<MilyemDataset>(() => loadMilyemDataset());
  const {
    data: apiDataset,
    isLoading: isDatasetLoading,
    refetch: refetchDataset,
  } = useQuery({
    queryKey: ["milyem-dataset"],
    queryFn: fetchMilyemDatasetFromApi,
    staleTime: 1000 * 60 * 2,
    retry: 1,
  });

  const dataset: MilyemDataset = apiDataset || fallbackDataset;

  const [overrides, setOverrides] = useState<
    Record<string, MilyemOrderOverride>
  >(() => loadOrderOverrides());
  const [actionLogs, setActionLogs] = useState<MilyemActionLog[]>(() =>
    loadActionLogs()
  );

  // --- CANLI MSSQL MALZEME KURALLARI (/api/milyem-rules) ---
  const {
    data: dbRules,
    isLoading: isRulesLoading,
    refetch: refetchRules,
  } = useQuery({
    queryKey: ["milyem-rules"],
    queryFn: fetchMilyemRulesFromApi,
    staleTime: 1000 * 60 * 2,
  });

  const rules: MilyemMaterialRule[] = useMemo(
    () => (dbRules && dbRules.length > 0 ? dbRules : DEFAULT_MILYEM_RULES),
    [dbRules]
  );

  const createRuleMutation = useMutation({
    mutationFn: (payload: MilyemRuleUpsertPayload) =>
      createMilyemRuleApi(payload),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["milyem-rules"] });
      toast.success(`${created.materialNo} tolerans kuralı veritabanına kaydedildi.`);
    },
  });

  const updateRuleMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Partial<MilyemRuleUpsertPayload>;
    }) => updateMilyemRuleApi(id, payload),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["milyem-rules"] });
      toast.success(
        updated.materialNo === "*"
          ? "Genel varsayılan kural güncellendi."
          : `${updated.materialNo} kuralı güncellendi.`
      );
    },
  });

  const toggleRuleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      toggleMilyemRuleApi(id, isActive),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["milyem-rules"] });
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Kural durumu değiştirilemedi."));
    },
  });

  const deleteRuleMutation = useMutation({
    mutationFn: (id: string) => deleteMilyemRuleApi(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["milyem-rules"] });
      toast.success("Malzeme kuralı veritabanından silindi.");
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Kural silinemedi."));
    },
  });

  const bulkImportMutation = useMutation({
    mutationFn: bulkImportMilyemRulesApi,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["milyem-rules"] });
      toast.success(res.message);
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Toplu kural aktarımı başarısız oldu."));
    },
  });

  // --- CANLI MSSQL MAIL & SAPMA TAKİP MOTORU (/api/milyem-mail) ---
  const { data: mailConfig } = useQuery({
    queryKey: ["milyem-mail-config"],
    queryFn: fetchMilyemMailConfigApi,
    staleTime: 1000 * 60 * 5,
  });

  const {
    data: deviationCases = [],
    isLoading: isCasesLoading,
    refetch: refetchCases,
  } = useQuery({
    queryKey: ["milyem-deviation-cases"],
    queryFn: () => fetchMilyemDeviationCasesApi(),
    staleTime: 1000 * 60,
  });

  const {
    data: mailLogs = [],
    isLoading: isMailLogsLoading,
    refetch: refetchMailLogs,
  } = useQuery({
    queryKey: ["milyem-mail-logs"],
    queryFn: fetchMilyemMailLogsApi,
    staleTime: 1000 * 60,
  });

  const sendMailMutation = useMutation({
    mutationFn: sendMilyemMailApi,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["milyem-deviation-cases"] });
      queryClient.invalidateQueries({ queryKey: ["milyem-mail-logs"] });
      toast.success(res.message);
    },
  });

  const resolveCaseMutation = useMutation({
    mutationFn: ({
      caseId,
      payload,
    }: {
      caseId: number;
      payload: { resolutionType: string; resolutionNote: string };
    }) => resolveMilyemCaseApi(caseId, payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["milyem-deviation-cases"] });
      toast.success(res.message);
    },
  });

  const reopenCaseMutation = useMutation({
    mutationFn: (caseId: number) => reopenMilyemCaseApi(caseId),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["milyem-deviation-cases"] });
      toast.success(res.message);
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Kayıt yeniden açılamadı."));
    },
  });

  // --- UI / FILTER STATE ---
  const [activeTab, setActiveTab] = useState<"report" | "rules" | "mail-logs">(
    "report"
  );
  const [readingViewMode, setReadingViewMode] = useState<"latest" | "all">(
    "latest"
  );
  const [statusFilter, setStatusFilter] = useState<MilyemEvalStatus | "ALL">(
    "ALL"
  );
  const [caratFilter, setCaratFilter] = useState<string>("ALL");
  const [colorFilter, setColorFilter] = useState<string>("ALL");
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>(
    {}
  );
  const [globalFilter, setGlobalFilter] = useState("");
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);

  // --- MODALS ---
  const [detailRowKey, setDetailRowKey] = useState<string | null>(null);
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<MilyemMaterialRule | null>(
    null
  );
  const [presetMaterial, setPresetMaterial] = useState<{
    materialNo: string;
    materialShortText: string;
  } | null>(null);
  const [mailModalOpen, setMailModalOpen] = useState(false);
  const [mailTargetRowKeys, setMailTargetRowKeys] = useState<string[]>([]);

  const toleranceFileInputRef = useRef<HTMLInputElement | null>(null);

  // --- EVALUATED ORDERS (Her ZLAB ölçümü ayrı satır + canlı MSSQL mail izi) ---
  const evaluatedOrders = useMemo(() => {
    const base = evaluateMilyemOrders(dataset, rules, overrides);
    if (deviationCases.length === 0 && mailLogs.length === 0) return base;

    // Sipariş bazlı en son başarılı mail tarihini MSSQL'den eşleştir
    const lastMailedByOrder = new Map<string, string>();
    for (const log of mailLogs) {
      if (log.deliveryStatus !== "SENT") continue;
      const existing = lastMailedByOrder.get(log.orderNo);
      if (!existing || log.createdAt > existing) {
        lastMailedByOrder.set(log.orderNo, log.createdAt);
      }
    }
    for (const c of deviationCases) {
      if (!c.lastNotifiedAt) continue;
      const existing = lastMailedByOrder.get(c.orderNo);
      if (!existing || c.lastNotifiedAt > existing) {
        lastMailedByOrder.set(c.orderNo, c.lastNotifiedAt);
      }
    }

    return base.map((row) => {
      const dbMailedAt = lastMailedByOrder.get(row.orderNo);
      if (!dbMailedAt) return row;
      return {
        ...row,
        lastMailedAt:
          !row.lastMailedAt || dbMailedAt > row.lastMailedAt
            ? dbMailedAt
            : row.lastMailedAt,
      };
    });
  }, [dataset, rules, overrides, deviationCases, mailLogs]);

  // --- UNIQUE FILTER OPTIONS ---
  const availableCarats = useMemo(() => {
    const set = new Set(
      evaluatedOrders.map((o) => o.carat).filter((c) => c && c !== "-")
    );
    return Array.from(set).sort((a, b) => Number(a) - Number(b));
  }, [evaluatedOrders]);

  const availableColors = useMemo(() => {
    const set = new Set(
      evaluatedOrders.map((o) => o.color).filter((c) => c && c !== "-")
    );
    return Array.from(set).sort();
  }, [evaluatedOrders]);

  const availableMaterials = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of evaluatedOrders) {
      if (o.materialNo && o.materialNo !== "-" && !map.has(o.materialNo)) {
        map.set(o.materialNo, o.materialShortText);
      }
    }
    return Array.from(map.entries())
      .map(([materialNo, materialShortText]) => ({
        materialNo,
        materialShortText,
      }))
      .sort((a, b) => a.materialNo.localeCompare(b.materialNo));
  }, [evaluatedOrders]);

  // --- TARİH SÜTUNU FİLTRELİ SİPARİŞLER (KPI'lar bu sete göre hesaplanır) ---
  const dateFilteredOrders = useMemo(() => {
    const prodRange = parseDateRangeFilter(columnFilters.productionDate);
    const analysisRange = parseDateRangeFilter(columnFilters.lastAnalysisDate);
    const hasProd = Boolean(prodRange.start || prodRange.end);
    const hasAnalysis = Boolean(analysisRange.start || analysisRange.end);

    if (!hasProd && !hasAnalysis) return evaluatedOrders;

    return evaluatedOrders.filter((o) => {
      if (hasProd) {
        if (!o.productionDate || o.productionDate === "-") return false;
        if (prodRange.start && o.productionDate < prodRange.start) return false;
        if (prodRange.end && o.productionDate > prodRange.end) return false;
      }
      if (hasAnalysis) {
        if (!o.lastAnalysisDate) return false;
        if (analysisRange.start && o.lastAnalysisDate < analysisRange.start)
          return false;
        if (analysisRange.end && o.lastAnalysisDate > analysisRange.end)
          return false;
      }
      return true;
    });
  }, [
    evaluatedOrders,
    columnFilters.productionDate,
    columnFilters.lastAnalysisDate,
  ]);

  // --- SİPARİŞ BAZLI GÜNCEL (SON ÖLÇÜM) SATIRLARI ---
  const latestDateFilteredOrders = useMemo(
    () => dateFilteredOrders.filter((o) => o.isLatestReading),
    [dateFilteredOrders]
  );

  // --- KPI SUMMARY (Sipariş bazlı en son ölçüme göre — sıfır çelişki) ---
  const kpis = useMemo(() => {
    let normal = 0;
    let low = 0;
    let high = 0;
    let pending = 0;
    let noRule = 0;

    for (const o of latestDateFilteredOrders) {
      if (o.evalStatus === "NORMAL") normal++;
      else if (o.evalStatus === "LOW") low++;
      else if (o.evalStatus === "HIGH") high++;
      else if (o.evalStatus === "NO_RULE") noRule++;
      else pending++;
    }

    return {
      totalOrders: latestDateFilteredOrders.length,
      totalMeasurements: dateFilteredOrders.length,
      normal,
      low,
      high,
      pending,
      noRule,
    };
  }, [latestDateFilteredOrders, dateFilteredOrders.length]);

  const openRuleEditorForOrder = useCallback(
    (order: MilyemEvaluatedOrder) => {
      const existing = rules.find(
        (r) => r.materialNo.toUpperCase() === order.materialNo.toUpperCase()
      );
      if (existing) {
        setEditingRule(existing);
        setPresetMaterial(null);
      } else {
        setEditingRule(null);
        setPresetMaterial({
          materialNo: order.materialNo,
          materialShortText: order.materialShortText,
        });
      }
      setRuleModalOpen(true);
    },
    [rules]
  );

  const toggleSelectRow = (rowKey: string) => {
    setSelectedRowKeys((prev) =>
      prev.includes(rowKey)
        ? prev.filter((id) => id !== rowKey)
        : [...prev, rowKey]
    );
  };

  // --- TABLE COLUMNS FOR REPORT SMART GRID TABLE ---
  const viewModeOrders = useMemo(
    () =>
      readingViewMode === "latest"
        ? latestDateFilteredOrders
        : dateFilteredOrders,
    [readingViewMode, latestDateFilteredOrders, dateFilteredOrders]
  );

  const preFilteredOrders = useMemo(() => {
    return viewModeOrders.filter((o) => {
      if (statusFilter !== "ALL") {
        // Giderilmiş eski sapmalar aktif Standart Altı / Üstü filtresinde gözükmez
        if (
          (statusFilter === "LOW" || statusFilter === "HIGH") &&
          o.isSuperseded
        ) {
          return false;
        }
        if (o.evalStatus !== statusFilter) return false;
      }
      if (caratFilter !== "ALL" && o.carat !== caratFilter) return false;
      if (colorFilter !== "ALL" && o.color !== colorFilter) return false;
      return true;
    });
  }, [viewModeOrders, statusFilter, caratFilter, colorFilter]);

  const columns = useMemo<
    SmartGridColumn<MilyemEvaluatedOrder, MilyemColumnKey>[]
  >(
    () => [
      {
        key: "select",
        label: "Seç",
        width: "36px",
        align: "center",
        filterable: false,
        draggable: false,
        hideable: false,
        renderHeader: () => (
          <input
            type="checkbox"
            checked={
              preFilteredOrders.length > 0 &&
              preFilteredOrders.every((o) =>
                selectedRowKeys.includes(o.rowKey)
              )
            }
            onChange={() => {
              const ids = preFilteredOrders.map((o) => o.rowKey);
              const allSelected =
                ids.length > 0 &&
                ids.every((id) => selectedRowKeys.includes(id));
              if (allSelected) {
                setSelectedRowKeys((prev) =>
                  prev.filter((id) => !ids.includes(id))
                );
              } else {
                setSelectedRowKeys(
                  Array.from(new Set([...selectedRowKeys, ...ids]))
                );
              }
            }}
            className="cursor-pointer accent-amber-600"
            title="Tümünü Seç"
          />
        ),
        renderCell: (order) => (
          <div
            className="flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              type="checkbox"
              checked={selectedRowKeys.includes(order.rowKey)}
              onChange={() => toggleSelectRow(order.rowKey)}
              className="cursor-pointer accent-amber-600"
            />
          </div>
        ),
      },
      {
        key: "orderNo",
        label: "Sipariş",
        width: "105px",
        filterValue: (o) => o.orderNo,
        sortValue: (o) => Number(o.orderNo) || o.orderNo,
        renderCell: (order) => (
          <div className="flex items-center gap-1 min-w-0 font-mono font-black">
            <Hash size={10} className="opacity-40 shrink-0" />
            <span className="truncate">{order.orderNo}</span>
          </div>
        ),
      },
      {
        key: "productionDate",
        label: "Üretim Tar.",
        width: "120px",
        align: "center",
        filterType: "dateRange",
        filterValue: (o) =>
          `${formatShortTrDate(o.productionDate)} ${o.productionDate}`,
        sortValue: (o) => o.productionDate,
        renderCell: (order) => (
          <div className="flex items-center justify-center font-mono text-[11px] font-semibold text-foreground/80">
            {formatShortTrDate(order.productionDate)}
          </div>
        ),
      },
      {
        key: "lastAnalysisDate",
        label: "Analiz Tar.",
        width: "120px",
        align: "center",
        filterType: "dateRange",
        filterValue: (o) =>
          o.lastAnalysisDate
            ? `${formatShortTrDate(o.lastAnalysisDate)} ${o.lastAnalysisDate}`
            : "Bekliyor",
        sortValue: (o) => o.lastAnalysisDate,
        renderCell: (order) => (
          <div className="flex items-center justify-center font-mono text-[11px] font-semibold text-muted-foreground">
            {order.lastAnalysisDate ? (
              formatShortTrDate(order.lastAnalysisDate)
            ) : (
              <span className="text-amber-600 dark:text-amber-400">—</span>
            )}
          </div>
        ),
      },
      {
        key: "materialNo",
        label: "Malzeme",
        width: "140px",
        filterValue: (o) => o.materialNo,
        sortValue: (o) => o.materialNo,
        renderCell: (order) => (
          <div className="flex items-center font-mono font-bold text-primary min-w-0">
            <span className="truncate">{order.materialNo}</span>
          </div>
        ),
      },
      {
        key: "materialShortText",
        label: "Malzeme Kısa Metni",
        width: "minmax(220px, 1.4fr)",
        filterValue: (o) => o.materialShortText,
        sortValue: (o) => o.materialShortText,
        renderCell: (order) => (
          <div
            className="flex items-center text-foreground/90 font-medium min-w-0"
            title={order.materialShortText}
          >
            <span className="truncate">{order.materialShortText}</span>
          </div>
        ),
      },
      {
        key: "carat",
        label: "Ayar",
        width: "90px",
        align: "center",
        filterValue: (o) => `${o.carat} ${o.carat}K`,
        sortValue: (o) => (o.carat !== "-" ? Number(o.carat) : null),
        renderCell: (order) => (
          <div className="flex items-center justify-center font-mono font-bold text-foreground/80">
            {order.carat !== "-" ? `${order.carat}K` : "-"}
          </div>
        ),
      },
      {
        key: "color",
        label: "Renk",
        width: "95px",
        align: "center",
        filterValue: (o) => `${o.color} ${getColorLabel(o.color)}`,
        sortValue: (o) => getColorLabel(o.color),
        renderCell: (order) => (
          <div className="flex items-center justify-center">
            <span className="px-1.5 py-0.5 rounded bg-secondary text-[10px] font-bold text-foreground">
              {getColorLabel(order.color)}
            </span>
          </div>
        ),
      },
      {
        key: "ayarlananMilyem",
        label: "Ayarlanan",
        width: "120px",
        align: "right",
        filterValue: (o) => formatMilyem(o.ayarlananMilyem, 1),
        sortValue: (o) => o.ayarlananMilyem,
        renderCell: (order) => (
          <div className="flex items-center justify-end font-mono font-bold text-foreground">
            {formatMilyem(order.ayarlananMilyem, 1)}
          </div>
        ),
      },
      {
        key: "labMilyem",
        label: "Lab Milyem",
        width: "120px",
        align: "right",
        filterValue: (o) =>
          o.labMilyem !== null ? formatMilyem(o.labMilyem, 1) : "Bekliyor",
        sortValue: (o) => o.labMilyem,
        renderCell: (order) => (
          <div className="flex items-center justify-end font-mono font-black text-foreground">
            {order.labMilyem !== null ? (
              formatMilyem(order.labMilyem, 1)
            ) : (
              <span className="text-amber-600 dark:text-amber-400 text-[11px] font-bold">
                Bekliyor
              </span>
            )}
          </div>
        ),
      },
      {
        key: "fark",
        label: "Fark",
        width: "100px",
        align: "right",
        filterValue: (o) => formatDiff(o.fark, 2),
        sortValue: (o) => o.fark,
        renderCell: (order) => (
          <div
            className={cn(
              "flex items-center justify-end font-mono font-black",
              order.isSuperseded
                ? "text-muted-foreground line-through"
                : order.evalStatus === "LOW"
                  ? "text-red-700 dark:text-red-400"
                  : order.evalStatus === "HIGH"
                    ? "text-blue-700 dark:text-blue-400"
                    : "text-foreground"
            )}
          >
            {formatDiff(order.fark, 2)}
          </div>
        ),
      },
      {
        key: "evalStatus",
        label: "Değerlendirme",
        width: "165px",
        align: "center",
        filterValue: (o) =>
          o.isSuperseded
            ? "Giderildi"
            : o.hasResolvedPriorDeviation
              ? "Normal Giderildi"
              : EVAL_STATUS_LABEL[o.evalStatus],
        sortValue: (o) => {
          if (o.isSuperseded) return 6;
          const rank: Record<MilyemEvalStatus, number> = {
            LOW: 1,
            HIGH: 2,
            PENDING_LAB: 3,
            NO_RULE: 4,
            NORMAL: 5,
          };
          return rank[o.evalStatus];
        },
        renderCell: (order) => (
          <div className="flex items-center justify-center gap-1">
            {order.isSuperseded ? (
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-muted text-muted-foreground border border-border whitespace-nowrap"
                title="Bu siparişin daha yeni ölçümü Normal çıktığı için giderildi"
              >
                Giderildi
              </span>
            ) : (
              <>
                {order.evalStatus === "LOW" && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-red-600 text-white whitespace-nowrap">
                    Standart Altı
                  </span>
                )}
                {order.evalStatus === "HIGH" && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-blue-600 text-white whitespace-nowrap">
                    Standart Üstü
                  </span>
                )}
                {order.evalStatus === "PENDING_LAB" && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500/25 text-amber-800 dark:text-amber-300 whitespace-nowrap">
                    Bekliyor
                  </span>
                )}
                {order.evalStatus === "NO_RULE" && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-muted text-muted-foreground border border-border whitespace-nowrap">
                    Kural Tanımsız
                  </span>
                )}
                {order.evalStatus === "NORMAL" && (
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 whitespace-nowrap"
                    title={
                      order.hasResolvedPriorDeviation && order.priorDeviationLab !== null
                        ? `Önceki sapmalı ölçüm (${formatMilyem(order.priorDeviationLab, 1)}) son ölçümle giderildi`
                        : undefined
                    }
                  >
                    Normal
                  </span>
                )}
              </>
            )}
          </div>
        ),
      },
      {
        key: "rule",
        label: "Uygulanan Kural",
        width: "185px",
        filterValue: (o) =>
          `${o.isCustomRule ? "Özel" : "Standart"} ${formatRuleSummary(o.appliedRule)}`,
        renderCell: (order) => (
          <div
            className="flex items-center min-w-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => openRuleEditorForOrder(order)}
              className={cn(
                "px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer truncate max-w-full",
                order.isCustomRule
                  ? "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/25"
                  : "bg-secondary/70 text-muted-foreground border-border hover:border-amber-500/50 hover:text-foreground"
              )}
              title={
                order.isCustomRule
                  ? "Malzeme ZMIN–ZMAX kuralını düzenle"
                  : "Standart tolerans (-0,3 / +2,0) uygulanıyor · Özel ZMIN–ZMAX kuralı eklemek için tıklayın"
              }
            >
              {formatRuleSummary(order.appliedRule)}
            </button>
          </div>
        ),
      },
      {
        key: "note",
        label: "Açıklama",
        width: "minmax(180px, 1fr)",
        filterValue: (o) =>
          `${o.readingTag} ${o.note} ${o.lastMailedAt ? "mail gönderildi" : ""}`,
        renderCell: (order) => (
          <div className="flex items-center gap-1.5 min-w-0">
            {order.readingTag && (
              <span
                className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-[9px] font-black leading-none shrink-0"
                title={`ZLABR Ölçüm Açıklaması: ${order.readingTag}`}
              >
                {order.readingTag}
              </span>
            )}
            {order.hasResolvedPriorDeviation && (
              <span
                className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[9px] font-bold leading-none shrink-0"
                title={
                  order.priorDeviationLab !== null
                    ? `${order.readingTotal} ölçüm · Önceki sapmalı ölçüm (${formatMilyem(order.priorDeviationLab, 1)}) son ölçümle giderildi`
                    : `${order.readingTotal} ölçüm · Önceki sapma giderildi`
                }
              >
                {order.readingTotal} Ölçüm · Giderildi
              </span>
            )}
            {!order.hasResolvedPriorDeviation &&
              order.hasMultipleReadings &&
              readingViewMode === "latest" && (
                <span
                  className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border text-[9px] font-bold leading-none shrink-0"
                  title={`Bu sipariş için toplam ${order.readingTotal} ZLAB ölçümü var — Detay'dan inceleyin`}
                >
                  {order.readingTotal} Ölçüm
                </span>
              )}
            {order.lastMailedAt && (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30 text-[9px] font-black shrink-0"
                title={`Atölye'ye mail gönderildi: ${new Date(order.lastMailedAt).toLocaleString("tr-TR")}`}
              >
                <Mail className="w-2.5 h-2.5" />
                Mail
              </span>
            )}
            <span
              className={cn(
                "truncate text-[11px]",
                order.note ? "text-foreground" : "text-muted-foreground/40"
              )}
              title={order.note || undefined}
            >
              {order.note ||
                (!order.readingTag &&
                !order.lastMailedAt &&
                !order.hasResolvedPriorDeviation &&
                !(order.hasMultipleReadings && readingViewMode === "latest")
                  ? "—"
                  : "")}
            </span>
          </div>
        ),
      },
      {
        key: "actions",
        label: "Detay",
        width: "80px",
        align: "right",
        filterable: false,
        sortable: false,
        renderCell: (order) => (
          <div
            className="flex items-center justify-end"
            onClick={(e) => e.stopPropagation()}
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setDetailRowKey(order.rowKey)}
              className="h-7 px-2 text-xs font-bold gap-1"
              title="Reçete, ölçümler ve açıklama detayı"
            >
              <Eye className="w-3.5 h-3.5" />
              Detay
            </Button>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [preFilteredOrders, selectedRowKeys, rules, overrides, openRuleEditorForOrder, readingViewMode]
  );

  // Excel indirme ve sayaç için aynı SmartGrid filtresini kullan
  const filteredOrders = useMemo(
    () =>
      filterSmartGridData(
        preFilteredOrders,
        columns,
        columnFilters,
        globalFilter,
        (o, term) =>
          `${o.orderNo} ${o.materialNo} ${o.materialShortText} ${o.note} ${o.readingTag} ${EVAL_STATUS_LABEL[o.evalStatus]}`
            .toLowerCase()
            .includes(term)
      ),
    [preFilteredOrders, columns, columnFilters, globalFilter]
  );

  const activeDetailOrder = useMemo(
    () => evaluatedOrders.find((o) => o.rowKey === detailRowKey) || null,
    [evaluatedOrders, detailRowKey]
  );

  const mailTargetOrders = useMemo(
    () => evaluatedOrders.filter((o) => mailTargetRowKeys.includes(o.rowKey)),
    [evaluatedOrders, mailTargetRowKeys]
  );

  const customRules = useMemo(
    () =>
      rules
        .filter((r) => r.materialNo !== "*")
        .sort((a, b) => a.materialNo.localeCompare(b.materialNo)),
    [rules]
  );

  const handleDeleteRule = useCallback(
    async (rule: MilyemMaterialRule) => {
      if (rule.materialNo === "*") return;
      const accepted = await confirm({
        title: "Malzeme Kuralını Sil",
        description: `${rule.materialNo} (${formatRuleSummary(rule)}) kuralı veritabanından kalıcı olarak silinecek. Devam edilsin mi?`,
        confirmText: "Evet, Sil",
        cancelText: "Vazgeç",
        variant: "destructive",
      });
      if (!accepted) return;
      deleteRuleMutation.mutate(rule.id);
    },
    [confirm, deleteRuleMutation]
  );

  // --- TABLE COLUMNS FOR RULES MANAGEMENT SMART GRID TABLE ---
  const ruleColumns = useMemo<
    SmartGridColumn<MilyemMaterialRule, RuleTableColumnKey>[]
  >(
    () => [
      {
        key: "materialNo",
        label: "Malzeme Kodu (MATNR)",
        width: "165px",
        filterValue: (r) => r.materialNo,
        sortValue: (r) => r.materialNo,
        renderCell: (rule) => (
          <div className="flex items-center font-mono font-black text-primary min-w-0">
            <span className="truncate">{rule.materialNo}</span>
          </div>
        ),
      },
      {
        key: "materialDescription",
        label: "Açıklama / Not",
        width: "minmax(200px, 1.4fr)",
        filterValue: (r) =>
          `${r.materialDescription || ""} ${r.note || ""}`.trim(),
        sortValue: (r) => r.materialDescription || r.note || "",
        renderCell: (rule) => (
          <div className="flex flex-col justify-center min-w-0">
            <span className="truncate text-foreground font-medium text-[11px]">
              {rule.materialDescription || rule.note || "—"}
            </span>
            {rule.materialDescription && rule.note && (
              <span className="truncate text-[10px] text-muted-foreground">
                {rule.note}
              </span>
            )}
          </div>
        ),
      },
      {
        key: "minLimit",
        label: "Alt Limit (ZMIN)",
        width: "130px",
        align: "right",
        filterValue: (r) => String(r.minLimit),
        sortValue: (r) => r.minLimit,
        renderCell: (rule) => (
          <div className="flex items-center justify-end font-mono font-black text-red-600 dark:text-red-400">
            {formatMilyem(rule.minLimit, 2)}
          </div>
        ),
      },
      {
        key: "maxLimit",
        label: "Üst Limit (ZMAX)",
        width: "130px",
        align: "right",
        filterValue: (r) => String(r.maxLimit),
        sortValue: (r) => r.maxLimit,
        renderCell: (rule) => (
          <div className="flex items-center justify-end font-mono font-black text-blue-600 dark:text-blue-400">
            {formatMilyem(rule.maxLimit, 2)}
          </div>
        ),
      },
      {
        key: "band",
        label: "Bant",
        width: "85px",
        align: "right",
        filterValue: (r) => (r.maxLimit - r.minLimit).toFixed(2),
        sortValue: (r) => Number((r.maxLimit - r.minLimit).toFixed(4)),
        renderCell: (rule) => (
          <div className="flex items-center justify-end font-mono text-[11px] font-semibold text-muted-foreground">
            {(rule.maxLimit - rule.minLimit).toLocaleString("tr-TR", {
              minimumFractionDigits: 1,
              maximumFractionDigits: 2,
            })}
          </div>
        ),
      },
      {
        key: "updatedBy",
        label: "Güncelleyen",
        width: "145px",
        filterValue: (r) => r.updatedBy || r.createdBy || "",
        sortValue: (r) => r.updatedBy || r.createdBy || "",
        renderCell: (rule) => (
          <div className="flex items-center text-[11px] text-muted-foreground truncate">
            {rule.updatedBy || rule.createdBy || "—"}
          </div>
        ),
      },
      {
        key: "isActive",
        label: "Aktif",
        width: "75px",
        align: "center",
        filterable: false,
        sortValue: (r) => (r.isActive ? 1 : 0),
        renderCell: (rule) => (
          <div
            className="flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <Switch
              checked={rule.isActive}
              disabled={toggleRuleMutation.isPending}
              onCheckedChange={(checked) =>
                toggleRuleMutation.mutate({ id: rule.id, isActive: checked })
              }
            />
          </div>
        ),
      },
      {
        key: "actions",
        label: "İşlem",
        width: "110px",
        align: "right",
        filterable: false,
        sortable: false,
        renderCell: (rule) => (
          <div
            className="flex items-center justify-end gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditingRule(rule);
                setPresetMaterial(null);
                setRuleModalOpen(true);
              }}
              className="h-7 px-2 text-xs font-bold"
            >
              Düzenle
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={deleteRuleMutation.isPending}
              onClick={() => handleDeleteRule(rule)}
              className="h-7 px-1.5 text-red-600 hover:text-red-700 hover:bg-red-500/10"
              title="Kuralı Sil"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        ),
      },
    ],
    [toggleRuleMutation, deleteRuleMutation.isPending, handleDeleteRule]
  );

  // --- HANDLERS ---

  const appendLogs = (newLogs: MilyemActionLog[]) => {
    const next = [...newLogs, ...actionLogs];
    setActionLogs(next);
    saveActionLogs(next);
  };

  const handleSaveOverride = (
    orderNo: string,
    payload: {
      note: string;
    }
  ) => {
    const prev = overrides[orderNo];
    const nextOverrides: Record<string, MilyemOrderOverride> = {
      ...overrides,
      [orderNo]: {
        note: payload.note,
        lastMailedAt: prev?.lastMailedAt,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUserName,
      },
    };
    setOverrides(nextOverrides);
    saveOrderOverrides(nextOverrides);

    const noteChanged = (prev?.note || "") !== payload.note;
    if (noteChanged) {
      appendLogs([
        {
          id: `log-${Date.now()}-n`,
          orderNo,
          actionType: "NOTE_UPDATED",
          summary: "Açıklama güncellendi",
          details: payload.note || "(Temizlendi)",
          performedBy: currentUserName,
          createdAt: new Date().toISOString(),
        },
      ]);
    }

    toast.success(`#${orderNo} kaydı güncellendi.`);
  };

  const handleSaveRule = async (
    rulePayload: Omit<MilyemMaterialRule, "id" | "updatedAt">,
    existingId?: string
  ) => {
    const payload: MilyemRuleUpsertPayload = {
      materialNo: rulePayload.materialNo,
      materialDescription: rulePayload.materialDescription,
      ruleType: rulePayload.ruleType,
      minLimit: rulePayload.minLimit,
      maxLimit: rulePayload.maxLimit,
      isActive: rulePayload.isActive,
      note: rulePayload.note,
    };

    try {
      if (existingId && /^\d+$/.test(existingId)) {
        await updateRuleMutation.mutateAsync({ id: existingId, payload });
      } else {
        await createRuleMutation.mutateAsync(payload);
      }
    } catch (err) {
      throw new Error(extractApiError(err, "Kural kaydedilemedi."));
    }
  };

  const handleToleranceExcelUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const items = await parseToleranceExcelFile(file);
      await bulkImportMutation.mutateAsync(items);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Excel dosyası okunurken bir hata oluştu."
      );
    }
  };

  const handleOpenBatchMail = useCallback(() => {
    const targets =
      selectedRowKeys.length > 0
        ? selectedRowKeys
        : latestDateFilteredOrders
            .filter((o) => o.evalStatus === "LOW" || o.evalStatus === "HIGH")
            .map((o) => o.rowKey);

    if (targets.length === 0) {
      toast.warning(
        "Mail için seçili veya sapmalı (Kırmızı/Mavi) kayıt bulunmuyor."
      );
      return;
    }

    setMailTargetRowKeys(targets);
    setMailModalOpen(true);
  }, [selectedRowKeys, latestDateFilteredOrders]);

  const handleOpenMailForSingleOrder = (order: MilyemEvaluatedOrder) => {
    setMailTargetRowKeys([order.rowKey]);
    setMailModalOpen(true);
  };

  const handleConfirmMailSend = async (payload: {
    selectedOrders: MilyemEvaluatedOrder[];
    includeReminderCaseIds: number[];
    recipientsTo: string[];
    recipientsCc: string[];
    replyTo: string;
    subject: string;
    introMessage: string;
  }) => {
    try {
      await sendMailMutation.mutateAsync({
        selectedOrders: payload.selectedOrders,
        includeReminderCaseIds: payload.includeReminderCaseIds,
        recipientsTo: payload.recipientsTo,
        recipientsCc: payload.recipientsCc,
        replyTo: payload.replyTo || undefined,
        subject: payload.subject,
        introMessage: payload.introMessage,
      });

      const now = new Date().toISOString();
      const newLogs: MilyemActionLog[] = payload.selectedOrders.map((o) => ({
        id: `log-${Date.now()}-${o.orderNo}`,
        orderNo: o.orderNo,
        actionType: "MAIL_WORKSHOP",
        summary: `Atölye maili gönderildi (${payload.recipientsTo.join(", ")})`,
        details: payload.subject,
        recipients: [...payload.recipientsTo, ...payload.recipientsCc],
        performedBy: currentUserName,
        createdAt: now,
      }));
      if (newLogs.length > 0) appendLogs(newLogs);
      setSelectedRowKeys([]);
    } catch (err) {
      queryClient.invalidateQueries({ queryKey: ["milyem-mail-logs"] });
      throw new Error(
        extractApiError(err, "Mail gönderimi sırasında bir hata oluştu.")
      );
    }
  };

  const handleResetDemo = useCallback(() => {
    resetAllMilyemDemoData();
    setOverrides({});
    setActionLogs([]);
    setSelectedRowKeys([]);
    setStatusFilter("ALL");
    setCaratFilter("ALL");
    setColorFilter("ALL");
    setColumnFilters({});
    setGlobalFilter("");
    refetchDataset();
    refetchRules();
    toast.success("Veriler yenilendi ve filtreler sıfırlandı.");
  }, [refetchDataset, refetchRules]);

  const handleExportExcel = useCallback(() => {
    exportMilyemReportToExcel(filteredOrders, dataset.sourceLabel);
    toast.success("FR.KL.76 Excel raporu indirildi.");
  }, [filteredOrders, dataset.sourceLabel]);

  // Aksiyon butonlarını üst TerminalHeader'a yerleştir
  const setHeaderRightContent = outletContext?.setHeaderRightContent;
  useEffect(() => {
    if (!setHeaderRightContent) return;

    const mailBadge =
      selectedRowKeys.length > 0
        ? ` (${selectedRowKeys.length})`
        : kpis.low + kpis.high > 0
          ? ` (${kpis.low + kpis.high})`
          : "";

    setHeaderRightContent(
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleExportExcel}
          className="h-7 sm:h-8 px-2.5 gap-1.5 text-[11px] font-bold"
          title="FR.KL.76 Excel Raporu İndir"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Excel İndir</span>
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={handleOpenBatchMail}
          className="h-7 sm:h-8 px-2.5 gap-1.5 text-[11px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
          title="Atölye Merkez'e Bildirim Maili Hazırla"
        >
          <Mail className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Atölye Maili{mailBadge}</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleResetDemo}
          title="Filtreleri ve yerel notları sıfırla"
          className="h-7 sm:h-8 px-2 gap-1 text-[11px] text-muted-foreground hover:text-foreground"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Sıfırla</span>
        </Button>
      </div>
    );

    return () => {
      setHeaderRightContent(null);
    };
  }, [
    setHeaderRightContent,
    handleExportExcel,
    handleOpenBatchMail,
    handleResetDemo,
    selectedRowKeys.length,
    kpis.low,
    kpis.high,
  ]);

  const selectAllFlagged = () => {
    const flagged = latestDateFilteredOrders
      .filter((o) => o.evalStatus === "LOW" || o.evalStatus === "HIGH")
      .map((o) => o.rowKey);
    setSelectedRowKeys(flagged);
    toast.info(`${flagged.length} sapmalı sipariş seçildi.`);
  };

  return (
    <div className="flex flex-col gap-2.5 h-full overflow-hidden">
      {/* KPI KARTLARI (Kompakt, Tarih Filtresine Duyarlı, Tıklanabilir) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setStatusFilter("ALL")}
          className={cn(
            "px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2",
            statusFilter === "ALL"
              ? "border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/30"
              : "border-border bg-card hover:bg-muted/40"
          )}
        >
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
              Toplam Sipariş
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-xl font-black font-mono leading-none">
                {kpis.totalOrders}
              </span>
              <span className="text-[10px] text-muted-foreground truncate">
                {kpis.totalMeasurements} ölçüm
              </span>
            </div>
          </div>
          <Layers className="w-4 h-4 text-amber-500 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter(statusFilter === "NORMAL" ? "ALL" : "NORMAL")
          }
          className={cn(
            "px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2",
            statusFilter === "NORMAL"
              ? "border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/30"
              : "border-border bg-card hover:bg-muted/40"
          )}
        >
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Normal
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-xl font-black font-mono leading-none text-emerald-600 dark:text-emerald-400">
                {kpis.normal}
              </span>
              <span className="text-[10px] text-muted-foreground truncate">
                Tolerans içi
              </span>
            </div>
          </div>
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter(statusFilter === "LOW" ? "ALL" : "LOW")
          }
          className={cn(
            "px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2",
            statusFilter === "LOW"
              ? "border-red-600 bg-red-500/15 ring-1 ring-red-600/40"
              : "border-red-500/30 bg-red-500/5 hover:bg-red-500/10"
          )}
        >
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-wider text-red-600 dark:text-red-400">
              Standart Altı
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-xl font-black font-mono leading-none text-red-600 dark:text-red-400">
                {kpis.low}
              </span>
              <span className="text-[10px] text-red-600/80 dark:text-red-400/80 truncate">
                Kırmızı · Tekrar
              </span>
            </div>
          </div>
          <ArrowDownCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter(statusFilter === "HIGH" ? "ALL" : "HIGH")
          }
          className={cn(
            "px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2",
            statusFilter === "HIGH"
              ? "border-blue-600 bg-blue-500/15 ring-1 ring-blue-600/40"
              : "border-blue-500/30 bg-blue-500/5 hover:bg-blue-500/10"
          )}
        >
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Standart Üstü
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-xl font-black font-mono leading-none text-blue-600 dark:text-blue-400">
                {kpis.high}
              </span>
              <span className="text-[10px] text-blue-600/80 dark:text-blue-400/80 truncate">
                Mavi · Tekrar
              </span>
            </div>
          </div>
          <ArrowUpCircle className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter(
              statusFilter === "PENDING_LAB" ? "ALL" : "PENDING_LAB"
            )
          }
          className={cn(
            "px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2",
            statusFilter === "PENDING_LAB"
              ? "border-amber-500 bg-amber-500/15 ring-1 ring-amber-500/40"
              : "border-border bg-card hover:bg-muted/40"
          )}
        >
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
              Analiz Bekleyen
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-xl font-black font-mono leading-none text-amber-600 dark:text-amber-400">
                {kpis.pending}
              </span>
              <span className="text-[10px] text-muted-foreground truncate">
                ZLABR bekliyor
              </span>
            </div>
          </div>
          <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
        </button>
      </div>

      {/* SEKMELER: RAPOR TABLOSU, MALZEME KURALLARI & MAIL/SAPMA LOGLARI */}
      <Tabs
        value={activeTab}
        onValueChange={(v) =>
          setActiveTab(v as "report" | "rules" | "mail-logs")
        }
        className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
          <TabsList className="h-8">
            <TabsTrigger
              value="report"
              className="gap-1.5 font-bold text-xs px-3 h-7 cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Günlük Kontrol Tablosu ({filteredOrders.length})
            </TabsTrigger>
            <TabsTrigger
              value="rules"
              className="gap-1.5 font-bold text-xs px-3 h-7 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Malzeme Kuralları ({customRules.length})
            </TabsTrigger>
            <TabsTrigger
              value="mail-logs"
              className="gap-1.5 font-bold text-xs px-3 h-7 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              Mail &amp; Sapma Logları (
              {deviationCases.filter((c) => c.status === "OPEN").length})
            </TabsTrigger>
          </TabsList>

          {activeTab === "report" && (
            <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setReadingViewMode("latest")}
                className={cn(
                  "px-2.5 py-1 rounded-md transition-colors cursor-pointer",
                  readingViewMode === "latest"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
                title="Her siparişin yalnızca en son ZLAB ölçümünü gösterir"
              >
                Son Ölçüm ({kpis.totalOrders})
              </button>
              <button
                type="button"
                onClick={() => setReadingViewMode("all")}
                className={cn(
                  "px-2.5 py-1 rounded-md transition-colors cursor-pointer",
                  readingViewMode === "all"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
                title="Tekrar ölçümler dahil tüm ZLAB satırlarını gösterir"
              >
                Tüm Ölçümler ({kpis.totalMeasurements})
              </button>
            </div>
          )}
        </div>

        {/* TAB 1: REUSABLE SMART GRID TABLE */}
        <TabsContent
          value="report"
          className="flex-1 min-h-0 flex flex-col mt-0 overflow-hidden"
        >
          <SmartGridTable
            title="Atölye Günlük Milyem Kontrol Tablosu"
            subtitle={
              readingViewMode === "latest"
                ? `${dataset.sourceLabel} · ${filteredOrders.length} / ${kpis.totalOrders} sipariş (son ölçüm)`
                : `${dataset.sourceLabel} · ${filteredOrders.length} / ${kpis.totalMeasurements} ölçüm kaydı (tüm geçmiş)`
            }
            icon={<FlaskConical size={16} className="text-amber-500" />}
            loading={isDatasetLoading}
            loadingText="MB51 ve ZLABR verileri yükleniyor..."
            columns={columns}
            data={filteredOrders}
            getRowKey={(o) => o.rowKey}
            storageKeyPrefix="milyem_kontrol"
            columnFilters={columnFilters}
            onColumnFiltersChange={setColumnFilters}
            globalFilter={globalFilter}
            onGlobalFilterChange={setGlobalFilter}
            enableInternalFiltering={false}
            quickSearchPlaceholder="Tabloda Hızlı Ara..."
            onClearAllFilters={() => {
              setColumnFilters({});
              setGlobalFilter("");
              setStatusFilter("ALL");
              setCaratFilter("ALL");
              setColorFilter("ALL");
            }}
            resetScrollKey={dataset.loadedAt}
            className="flex-1 min-h-0 h-full rounded-2xl p-3 sm:p-4"
            extraHeaderActions={
              <>
                <select
                  value={caratFilter}
                  onChange={(e) => setCaratFilter(e.target.value)}
                  className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-semibold cursor-pointer"
                >
                  <option value="ALL">Tüm Ayarlar</option>
                  {availableCarats.map((c) => (
                    <option key={c} value={c}>
                      {c} Ayar
                    </option>
                  ))}
                </select>

                <select
                  value={colorFilter}
                  onChange={(e) => setColorFilter(e.target.value)}
                  className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-semibold cursor-pointer"
                >
                  <option value="ALL">Tüm Renkler</option>
                  {availableColors.map((c) => (
                    <option key={c} value={c}>
                      {getColorLabel(c)} ({c})
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as MilyemEvalStatus | "ALL")
                  }
                  className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-semibold cursor-pointer"
                >
                  <option value="ALL">Tüm Durumlar</option>
                  <option value="LOW">Standart Altı (Kırmızı)</option>
                  <option value="HIGH">Standart Üstü (Mavi)</option>
                  <option value="PENDING_LAB">Analiz Bekliyor</option>
                  <option value="NO_RULE">Kural Tanımsız</option>
                  <option value="NORMAL">Normal</option>
                </select>

                {kpis.low + kpis.high > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={selectAllFlagged}
                    className="h-8 text-xs font-bold"
                  >
                    Sapmalıları Seç ({kpis.low + kpis.high})
                  </Button>
                )}

                {selectedRowKeys.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedRowKeys([])}
                    className="h-8 text-xs font-bold text-primary"
                  >
                    Seçimi Temizle ({selectedRowKeys.length})
                  </Button>
                )}
              </>
            }
            onRowClick={(order) => setDetailRowKey(order.rowKey)}
            getRowClassName={(order) => {
              const isSelected = selectedRowKeys.includes(order.rowKey);
              if (order.isSuperseded) {
                return cn(
                  "py-2 bg-muted/35 border-border/60 text-muted-foreground opacity-75 hover:opacity-100",
                  isSelected && "ring-2 ring-amber-500"
                );
              }
              if (order.evalStatus === "LOW") {
                return cn(
                  "py-2 bg-red-500/12 border-red-500/40 hover:border-red-500 text-foreground",
                  isSelected && "ring-2 ring-amber-500"
                );
              }
              if (order.evalStatus === "HIGH") {
                return cn(
                  "py-2 bg-blue-500/12 border-blue-500/40 hover:border-blue-500 text-foreground",
                  isSelected && "ring-2 ring-amber-500"
                );
              }
              if (order.evalStatus === "PENDING_LAB") {
                return cn(
                  "py-2 bg-amber-500/8 border-amber-500/30 hover:border-amber-500/70 text-foreground",
                  isSelected && "ring-2 ring-amber-500"
                );
              }
              return cn(
                "py-2",
                isSelected
                  ? "bg-primary/10 border-primary text-foreground"
                  : "bg-background border-border hover:border-primary/50 text-foreground"
              );
            }}
            pagination={{
              mode: "client",
              pageSize: 15,
              pageSizeOptions: [10, 15, 25, 50, 100],
              extraContent: (
                <div className="flex items-center gap-3 text-[10px] font-semibold text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" />
                    Standart Altı ({kpis.low})
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
                    Standart Üstü ({kpis.high})
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                    Analiz Bekleyen ({kpis.pending})
                  </span>
                  {kpis.noRule > 0 && (
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-muted-foreground/50 inline-block" />
                      Kural Tanımsız ({kpis.noRule})
                    </span>
                  )}
                </div>
              ),
            }}
          />
        </TabsContent>

        {/* TAB 2: MALZEME KURALLARI YÖNETİMİ (MSSQL CANLI) */}
        <TabsContent
          value="rules"
          className="flex-1 min-h-0 flex flex-col gap-2.5 mt-0 overflow-hidden"
        >
          {/* Malzeme Kuralları SmartGridTable (MSSQL) */}
          <input
            ref={toleranceFileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={handleToleranceExcelUpload}
          />
          <SmartGridTable
            title="Malzeme Bazlı Milyem Tolerans Tablosu (MSSQL)"
            subtitle={`Toplam ${customRules.length} malzeme kaydı · SAP MATNR / ZMIN / ZMAX uyumlu`}
            icon={<Database size={16} className="text-amber-500" />}
            columns={ruleColumns}
            data={customRules}
            getRowKey={(r) => r.id}
            storageKeyPrefix="milyem_rules_table"
            loading={isRulesLoading}
            loadingText="Malzeme kuralları veritabanından yükleniyor..."
            quickSearchPlaceholder="MATNR veya not ara..."
            className="flex-1 min-h-0 h-full rounded-2xl p-3 sm:p-4"
            extraHeaderActions={
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={bulkImportMutation.isPending}
                  onClick={() => toleranceFileInputRef.current?.click()}
                  className="h-8 gap-1.5 text-xs font-bold"
                  title="MATNR, ZMIN, ZMAX sütunlu Excel/CSV dosyasından toplu ekle veya güncelle"
                >
                  {bulkImportMutation.isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  Excel&apos;den Toplu Yükle
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setEditingRule(null);
                    setPresetMaterial(null);
                    setRuleModalOpen(true);
                  }}
                  className="h-8 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Yeni Malzeme Kuralı
                </Button>
              </>
            }
            getRowClassName={(rule) =>
              cn(
                "py-2",
                rule.isActive
                  ? "bg-background border-border hover:border-primary/50 text-foreground"
                  : "bg-muted/30 border-border/50 text-muted-foreground opacity-70"
              )
            }
            pagination={{
              mode: "client",
              pageSize: 25,
              pageSizeOptions: [15, 25, 50, 100],
            }}
          />
        </TabsContent>

        {/* TAB 3: MAIL & SAPMA TAKİP LOGLARI (MSSQL CANLI) */}
        <TabsContent
          value="mail-logs"
          className="flex-1 min-h-0 flex flex-col mt-0 overflow-hidden"
        >
          <MilyemMailLogsTab
            cases={deviationCases}
            logs={mailLogs}
            mailConfig={mailConfig}
            isLoadingCases={isCasesLoading}
            isLoadingLogs={isMailLogsLoading}
            isResolving={resolveCaseMutation.isPending}
            onRefresh={() => {
              refetchCases();
              refetchMailLogs();
            }}
            onResolveCase={async (caseId, payload) => {
              try {
                await resolveCaseMutation.mutateAsync({ caseId, payload });
              } catch (err) {
                throw new Error(
                  extractApiError(err, "Sapma kaydı kapatılamadı.")
                );
              }
            }}
            onReopenCase={async (caseId) => {
              await reopenCaseMutation.mutateAsync(caseId);
            }}
          />
        </TabsContent>
      </Tabs>

      {/* MODALLAR */}
      <MilyemOrderDetailModal
        order={activeDetailOrder}
        open={Boolean(activeDetailOrder)}
        onOpenChange={(open) => {
          if (!open) setDetailRowKey(null);
        }}
        actionLogs={actionLogs}
        onSaveOverride={handleSaveOverride}
        onOpenRuleEditor={openRuleEditorForOrder}
        onOpenMailForOrder={handleOpenMailForSingleOrder}
      />

      <MilyemRuleModal
        open={ruleModalOpen}
        onOpenChange={setRuleModalOpen}
        initialRule={editingRule}
        presetMaterial={presetMaterial}
        availableMaterials={availableMaterials}
        orders={evaluatedOrders}
        isSaving={createRuleMutation.isPending || updateRuleMutation.isPending}
        onSave={handleSaveRule}
      />

      <MilyemMailPreviewModal
        open={mailModalOpen}
        onOpenChange={setMailModalOpen}
        orders={mailTargetOrders}
        openCases={deviationCases}
        mailConfig={mailConfig}
        isSending={sendMailMutation.isPending}
        onConfirmSend={handleConfirmMailSend}
      />
    </div>
  );
}
