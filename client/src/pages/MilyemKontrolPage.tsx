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
  Calendar,
  CheckCircle2,
  ChevronRight,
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
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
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

type MilyemDateField = "productionDate" | "lastAnalysisDate";
type MilyemDatePreset = "ALL" | "TODAY" | "YESTERDAY" | "LAST_7" | "LAST_30" | "THIS_MONTH" | "CUSTOM";

function formatLocalYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getDateRangeForPreset(preset: Exclude<MilyemDatePreset, "CUSTOM">): {
  start: string;
  end: string;
} {
  if (preset === "ALL") return { start: "", end: "" };
  const today = new Date();
  const todayStr = formatLocalYmd(today);
  if (preset === "TODAY") return { start: todayStr, end: todayStr };
  if (preset === "YESTERDAY") {
    const y = new Date(today);
    y.setDate(y.getDate() - 1);
    const yStr = formatLocalYmd(y);
    return { start: yStr, end: yStr };
  }
  if (preset === "LAST_7") {
    const s = new Date(today);
    s.setDate(s.getDate() - 6);
    return { start: formatLocalYmd(s), end: todayStr };
  }
  if (preset === "LAST_30") {
    const s = new Date(today);
    s.setDate(s.getDate() - 29);
    return { start: formatLocalYmd(s), end: todayStr };
  }
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  return { start: formatLocalYmd(first), end: todayStr };
}

function detectDatePreset(start: string, end: string): MilyemDatePreset {
  if (!start && !end) return "ALL";
  const presets: Array<Exclude<MilyemDatePreset, "ALL" | "CUSTOM">> = [
    "TODAY",
    "YESTERDAY",
    "LAST_7",
    "LAST_30",
    "THIS_MONTH",
  ];
  for (const p of presets) {
    const r = getDateRangeForPreset(p);
    if (r.start === start && r.end === end) return p;
  }
  return "CUSTOM";
}

const EVAL_STATUS_LABEL: Record<MilyemEvalStatus, string> = {
  LOW: "Standart Altı",
  HIGH: "Standart Üstü",
  TOLERABLE: "Tolere Edilebilir",
  PENDING_LAB: "Analiz Bekliyor",
  NO_RULE: "Kural Tanımsız",
  NORMAL: "Normal",
};

const extractApiError = (err: unknown, fallback: string): string => {
  const anyErr = err as { response?: { data?: { message?: string } }; message?: string };
  return anyErr?.response?.data?.message || anyErr?.message || fallback;
};

const EMPTY_LIVE_DATASET: MilyemDataset = {
  sourceLabel: "Canlı SAP · MDSSAP yükleniyor...",
  loadedAt: "",
  mb51: [],
  zlab: [],
  coois: [],
};

const DEFAULT_LIVE_LOOKBACK_DAYS = 90;

function getDefaultLookbackStartYmd(): string {
  const d = new Date();
  d.setDate(d.getDate() - DEFAULT_LIVE_LOOKBACK_DAYS);
  return formatLocalYmd(d);
}

export default function MilyemKontrolPage() {
  const outletContext = useOutletContext<MilyemLayoutOutletContext | null>();
  const { user } = useAuthStore();
  const { confirm } = useConfirm();
  const queryClient = useQueryClient();

  const currentUserName = user
    ? `${user.name} ${user.surname}`.trim()
    : "Kat Mühendisi";

  // Tarih filtresi state'i canlı MDSSAP sorgusunu da dinamik genişletebilmek için üstte tutulur
  const [dateFilterField, setDateFilterField] =
    useState<MilyemDateField>("productionDate");
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>(
    {}
  );

  // Varsayılan son 90 gün canlı MDSSAP'tan çekilir; kullanıcı daha eski bir tarih seçerse
  // API sorgusu otomatik olarak o başlangıç tarihine kadar genişler.
  const defaultLookbackStart = useMemo(() => getDefaultLookbackStartYmd(), []);
  const datasetQueryParams = useMemo(() => {
    const prod = parseDateRangeFilter(columnFilters.productionDate);
    const anal = parseDateRangeFilter(columnFilters.lastAnalysisDate);
    const earliestStart = [prod.start, anal.start]
      .filter(Boolean)
      .sort()[0];
    if (earliestStart && earliestStart < defaultLookbackStart) {
      return {
        startDate: earliestStart,
        endDate: undefined as string | undefined,
      };
    }
    return {
      startDate: undefined as string | undefined,
      endDate: undefined as string | undefined,
    };
  }, [columnFilters.productionDate, columnFilters.lastAnalysisDate, defaultLookbackStart]);

  // --- CANLI SAP VERİTABANI (/api/milyem-data · MDSSAP.dbo.SAP_MB51 + SAP_Laboratuvar) ---
  const {
    data: apiDataset,
    isLoading: isDatasetLoading,
    isFetching: isDatasetFetching,
    refetch: refetchDataset,
  } = useQuery({
    queryKey: [
      "milyem-dataset",
      datasetQueryParams.startDate || `last-${DEFAULT_LIVE_LOOKBACK_DAYS}d`,
      datasetQueryParams.endDate || "today",
    ],
    queryFn: () =>
      fetchMilyemDatasetFromApi(
        datasetQueryParams.startDate
          ? { startDate: datasetQueryParams.startDate }
          : { days: DEFAULT_LIVE_LOOKBACK_DAYS }
      ),
    placeholderData: (prev) => prev,
    staleTime: 1000 * 60 * 2,
    retry: 1,
  });

  const dataset: MilyemDataset = apiDataset || EMPTY_LIVE_DATASET;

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
  const [statusFilters, setStatusFilters] = useState<MilyemEvalStatus[]>([]);
  const toggleStatusFilter = useCallback((status: MilyemEvalStatus) => {
    setStatusFilters((prev) =>
      prev.includes(status)
        ? prev.filter((s) => s !== status)
        : [...prev, status]
    );
  }, []);
  const [caratFilter, setCaratFilter] = useState<string>("ALL");
  const [colorFilter, setColorFilter] = useState<string>("ALL");
  const [globalFilter, setGlobalFilter] = useState("");
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);
  const [expandedOrderNos, setExpandedOrderNos] = useState<string[]>([]);
  const toggleExpandOrder = useCallback((orderNo: string) => {
    setExpandedOrderNos((prev) =>
      prev.includes(orderNo)
        ? prev.filter((o) => o !== orderNo)
        : [...prev, orderNo]
    );
  }, []);

  // Üst tarih aralığı çubuğu doğrudan SmartGridTable columnFilters ile senkron çalışır
  const activeDateRange = useMemo(
    () => parseDateRangeFilter(columnFilters[dateFilterField]),
    [columnFilters, dateFilterField]
  );
  const activeDatePreset = useMemo(
    () => detectDatePreset(activeDateRange.start, activeDateRange.end),
    [activeDateRange.start, activeDateRange.end]
  );

  const applyDateRange = useCallback(
    (start: string, end: string, field: MilyemDateField = dateFilterField) => {
      setColumnFilters((prev) => {
        const next = { ...prev };
        if (start || end) {
          next[field] = `${start}|${end}`;
        } else {
          delete next[field];
        }
        return next;
      });
    },
    [dateFilterField]
  );

  const handleDateFieldChange = (nextField: MilyemDateField) => {
    if (nextField === dateFilterField) return;
    const prevRaw = columnFilters[dateFilterField];
    setDateFilterField(nextField);
    if (prevRaw) {
      setColumnFilters((prev) => {
        const next = { ...prev };
        delete next[dateFilterField];
        next[nextField] = prevRaw;
        return next;
      });
    }
  };

  const handleDatePresetChange = (preset: MilyemDatePreset) => {
    if (preset === "CUSTOM") return;
    const { start, end } = getDateRangeForPreset(preset);
    applyDateRange(start, end);
  };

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

  // Çoklu ölçüm akordeonu için aynı siparişin tüm değerlendirilmiş ölçümleri (kronolojik)
  const evaluatedRowsByOrder = useMemo(() => {
    const map = new Map<string, MilyemEvaluatedOrder[]>();
    for (const row of evaluatedOrders) {
      const list = map.get(row.orderNo);
      if (list) {
        list.push(row);
      } else {
        map.set(row.orderNo, [row]);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.readingIndex - b.readingIndex);
    }
    return map;
  }, [evaluatedOrders]);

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
    let tolerable = 0;
    let low = 0;
    let high = 0;
    let pending = 0;
    let noRule = 0;

    for (const o of latestDateFilteredOrders) {
      if (o.evalStatus === "NORMAL") normal++;
      else if (o.evalStatus === "TOLERABLE") tolerable++;
      else if (o.evalStatus === "LOW") low++;
      else if (o.evalStatus === "HIGH") high++;
      else if (o.evalStatus === "NO_RULE") noRule++;
      else pending++;
    }

    return {
      totalOrders: latestDateFilteredOrders.length,
      totalMeasurements: dateFilteredOrders.length,
      normal,
      tolerable,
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
      if (statusFilters.length > 0) {
        if (!statusFilters.includes(o.evalStatus)) return false;
        // Giderilmiş eski sapmalar aktif Standart Altı / Üstü filtresinde gözükmez
        if (
          (o.evalStatus === "LOW" || o.evalStatus === "HIGH") &&
          o.isSuperseded
        ) {
          return false;
        }
      }
      if (caratFilter !== "ALL" && o.carat !== caratFilter) return false;
      if (colorFilter !== "ALL" && o.color !== colorFilter) return false;
      return true;
    });
  }, [viewModeOrders, statusFilters, caratFilter, colorFilter]);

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
        width: "125px",
        filterValue: (o) => o.orderNo,
        sortValue: (o) => Number(o.orderNo) || o.orderNo,
        renderCell: (order) => {
          const canExpand =
            readingViewMode === "latest" && order.hasMultipleReadings;
          const isExpanded =
            canExpand && expandedOrderNos.includes(order.orderNo);
          if (canExpand) {
            return (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleExpandOrder(order.orderNo);
                }}
                aria-expanded={isExpanded}
                title={
                  isExpanded
                    ? "Ölçüm geçmişini gizle"
                    : `${order.readingTotal} ölçümü satır altında göster`
                }
                className="inline-flex items-center gap-1 min-w-0 font-mono font-black text-left hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
              >
                <ChevronRight
                  size={13}
                  className={cn(
                    "shrink-0 text-amber-600 dark:text-amber-400 transition-transform duration-150",
                    isExpanded && "rotate-90"
                  )}
                />
                <span className="truncate">{order.orderNo}</span>
                <span className="px-1 py-0.2 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[9px] font-black leading-none shrink-0">
                  {order.readingTotal}
                </span>
              </button>
            );
          }
          return (
            <div className="flex items-center gap-1 min-w-0 font-mono font-black">
              <Hash size={10} className="opacity-40 shrink-0" />
              <span className="truncate">{order.orderNo}</span>
            </div>
          );
        },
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
        width: "130px",
        align: "right",
        filterValue: (o) =>
          o.labMilyem !== null ? formatMilyem(o.labMilyem, 1) : "Bekliyor",
        sortValue: (o) => o.labMilyem,
        renderCell: (order) => {
          const historyRows =
            readingViewMode === "latest" && order.hasMultipleReadings
              ? evaluatedRowsByOrder.get(order.orderNo) || []
              : [];
          return (
            <div className="flex flex-col items-end justify-center leading-tight">
              <span className="font-mono font-black text-foreground">
                {order.labMilyem !== null ? (
                  formatMilyem(order.labMilyem, 1)
                ) : (
                  <span className="text-amber-600 dark:text-amber-400 text-[11px] font-bold">
                    Bekliyor
                  </span>
                )}
              </span>
              {historyRows.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleExpandOrder(order.orderNo);
                  }}
                  title={`${historyRows.length} ölçüm geçmişini aç / kapat`}
                  className="inline-flex items-center gap-0.5 mt-0.5 cursor-pointer hover:opacity-80"
                >
                  {historyRows.slice(0, 6).map((hr) => (
                    <span
                      key={hr.rowKey}
                      className={cn(
                        "w-1.5 h-1.5 rounded-full",
                        hr.evalStatus === "LOW"
                          ? "bg-red-500"
                          : hr.evalStatus === "HIGH"
                            ? "bg-blue-500"
                            : hr.evalStatus === "TOLERABLE"
                              ? "bg-violet-500"
                              : hr.evalStatus === "NORMAL"
                                ? "bg-emerald-500"
                                : "bg-amber-500",
                        hr.isSuperseded && "opacity-55"
                      )}
                    />
                  ))}
                  {historyRows.length > 6 && (
                    <span className="text-[8px] font-mono font-bold text-muted-foreground ml-0.5">
                      +{historyRows.length - 6}
                    </span>
                  )}
                </button>
              )}
            </div>
          );
        },
      },
      {
        key: "fark",
        label: "Fark",
        width: "100px",
        align: "right",
        filterValue: (o) => formatDiff(o.fark),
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
                    : order.evalStatus === "TOLERABLE"
                      ? "text-violet-700 dark:text-violet-400"
                      : "text-foreground"
            )}
          >
            {formatDiff(order.fark)}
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
          if (o.isSuperseded) return 7;
          const rank: Record<MilyemEvalStatus, number> = {
            LOW: 1,
            HIGH: 2,
            TOLERABLE: 3,
            PENDING_LAB: 4,
            NO_RULE: 5,
            NORMAL: 6,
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
                {order.evalStatus === "TOLERABLE" && (
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-violet-600 text-white whitespace-nowrap"
                    title="Fark 0,5'ten küçük — tolere edilebilir değer"
                  >
                    Tolere Edilebilir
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
              <button
                type="button"
                onClick={(e) => {
                  if (readingViewMode === "latest" && order.hasMultipleReadings) {
                    e.stopPropagation();
                    toggleExpandOrder(order.orderNo);
                  }
                }}
                className={cn(
                  "px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[9px] font-bold leading-none shrink-0",
                  readingViewMode === "latest" &&
                    order.hasMultipleReadings &&
                    "cursor-pointer hover:bg-emerald-500/25"
                )}
                title={
                  order.priorDeviationLab !== null
                    ? `${order.readingTotal} ölçüm · Önceki sapmalı ölçüm (${formatMilyem(order.priorDeviationLab, 1)}) son ölçümle giderildi — tıklayarak açın`
                    : `${order.readingTotal} ölçüm · Önceki sapma giderildi — tıklayarak açın`
                }
              >
                {order.readingTotal} Ölçüm · Giderildi
              </button>
            )}
            {!order.hasResolvedPriorDeviation &&
              order.hasMultipleReadings &&
              readingViewMode === "latest" && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleExpandOrder(order.orderNo);
                  }}
                  className="px-1.5 py-0.5 rounded bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground border border-border text-[9px] font-bold leading-none shrink-0 cursor-pointer transition-colors"
                  title={`Bu sipariş için toplam ${order.readingTotal} ZLAB ölçümü var — tıklayarak satır altında açın`}
                >
                  {order.readingTotal} Ölçüm
                </button>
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
    [
      preFilteredOrders,
      selectedRowKeys,
      rules,
      overrides,
      openRuleEditorForOrder,
      readingViewMode,
      expandedOrderNos,
      toggleExpandOrder,
      evaluatedRowsByOrder,
    ]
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
    () =>
      evaluatedOrders.filter(
        (o) =>
          mailTargetRowKeys.includes(o.rowKey) &&
          o.evalStatus !== "TOLERABLE"
      ),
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
    const selectedMailRows =
      selectedRowKeys.length > 0
        ? evaluatedOrders.filter(
            (o) =>
              selectedRowKeys.includes(o.rowKey) &&
              o.evalStatus !== "TOLERABLE"
          )
        : [];
    const skippedTolerable =
      selectedRowKeys.length > 0
        ? selectedRowKeys.length - selectedMailRows.length
        : 0;

    const targets =
      selectedRowKeys.length > 0
        ? selectedMailRows.map((o) => o.rowKey)
        : latestDateFilteredOrders
            .filter((o) => o.evalStatus === "LOW" || o.evalStatus === "HIGH")
            .map((o) => o.rowKey);

    if (targets.length === 0) {
      toast.warning(
        skippedTolerable > 0
          ? "Seçili kayıtların tamamı Tolere Edilebilir (fark < 0,5) olduğu için mail içeriğine eklenmedi."
          : "Mail için seçili veya sapmalı (Kırmızı/Mavi) kayıt bulunmuyor."
      );
      return;
    }

    if (skippedTolerable > 0) {
      toast.info(
        `${skippedTolerable} adet Tolere Edilebilir (fark < 0,5) kayıt mail içeriğinin dışında bırakıldı.`
      );
    }

    setMailTargetRowKeys(targets);
    setMailModalOpen(true);
  }, [selectedRowKeys, evaluatedOrders, latestDateFilteredOrders]);

  const handleOpenMailForSingleOrder = (order: MilyemEvaluatedOrder) => {
    if (order.evalStatus === "TOLERABLE") {
      toast.info(
        "Fark 0,5'ten küçük (Tolere Edilebilir) kayıtlar mail içeriğinde yer almaz."
      );
      return;
    }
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
    setExpandedOrderNos([]);
    setStatusFilters([]);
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
      {/* KPI KARTLARI (Kompakt, Tarih Filtresine Duyarlı, Çoklu Seçilebilir) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setStatusFilters([])}
          title="Tüm durumları göster (seçimi temizle)"
          className={cn(
            "px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2",
            statusFilters.length === 0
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
          onClick={() => toggleStatusFilter("NORMAL")}
          aria-pressed={statusFilters.includes("NORMAL")}
          title="Normal siparişleri ekle / çıkar (çoklu seçim)"
          className={cn(
            "px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2",
            statusFilters.includes("NORMAL")
              ? "border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/40 shadow-xs"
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
          onClick={() => toggleStatusFilter("TOLERABLE")}
          aria-pressed={statusFilters.includes("TOLERABLE")}
          title="Tolere Edilebilir (fark < 0,5) siparişleri ekle / çıkar"
          className={cn(
            "px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2",
            statusFilters.includes("TOLERABLE")
              ? "border-violet-600 bg-violet-500/15 ring-2 ring-violet-600/45 shadow-xs"
              : "border-violet-500/30 bg-violet-500/5 hover:bg-violet-500/10"
          )}
        >
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-wider text-violet-600 dark:text-violet-400">
              Tolere Edilebilir
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-xl font-black font-mono leading-none text-violet-600 dark:text-violet-400">
                {kpis.tolerable}
              </span>
              <span className="text-[10px] text-violet-600/80 dark:text-violet-400/80 truncate">
                Fark &lt; 0,5
              </span>
            </div>
          </div>
          <ShieldCheck className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => toggleStatusFilter("LOW")}
          aria-pressed={statusFilters.includes("LOW")}
          title="Standart Altı siparişleri ekle / çıkar (çoklu seçim)"
          className={cn(
            "px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2",
            statusFilters.includes("LOW")
              ? "border-red-600 bg-red-500/15 ring-2 ring-red-600/45 shadow-xs"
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
          onClick={() => toggleStatusFilter("HIGH")}
          aria-pressed={statusFilters.includes("HIGH")}
          title="Standart Üstü siparişleri ekle / çıkar (çoklu seçim)"
          className={cn(
            "px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2",
            statusFilters.includes("HIGH")
              ? "border-blue-600 bg-blue-500/15 ring-2 ring-blue-600/45 shadow-xs"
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
          onClick={() => toggleStatusFilter("PENDING_LAB")}
          aria-pressed={statusFilters.includes("PENDING_LAB")}
          title="Analiz Bekleyen siparişleri ekle / çıkar (çoklu seçim)"
          className={cn(
            "px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2",
            statusFilters.includes("PENDING_LAB")
              ? "border-amber-500 bg-amber-500/15 ring-2 ring-amber-500/45 shadow-xs"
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
            <div className="flex flex-wrap items-center gap-2">
              {/* Görünür Tarih Aralığı Filtresi (KPI, tablo, sütun filtresi ve Excel ile senkron) */}
              <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card px-1.5 py-0.5 text-[11px] shadow-2xs">
                <Calendar className="w-3.5 h-3.5 text-muted-foreground ml-0.5 shrink-0" />
                <select
                  value={dateFilterField}
                  onChange={(e) =>
                    handleDateFieldChange(e.target.value as MilyemDateField)
                  }
                  className="h-7 bg-card text-[11px] font-bold text-foreground outline-none cursor-pointer pr-0.5 rounded-md"
                  title="Filtrelenecek tarih alanı"
                >
                  <option value="productionDate">Üretim Tar.</option>
                  <option value="lastAnalysisDate">Analiz Tar.</option>
                </select>
                <span className="h-4 w-px bg-border mx-0.5" />
                <select
                  value={activeDatePreset}
                  onChange={(e) =>
                    handleDatePresetChange(e.target.value as MilyemDatePreset)
                  }
                  className="h-7 bg-card text-[11px] font-bold text-foreground outline-none cursor-pointer pr-0.5 rounded-md"
                  title="Hızlı tarih aralığı"
                >
                  <option value="ALL">Tüm Tarihler</option>
                  <option value="TODAY">Bugün</option>
                  <option value="YESTERDAY">Dün</option>
                  <option value="LAST_7">Son 7 Gün</option>
                  <option value="LAST_30">Son 30 Gün</option>
                  <option value="THIS_MONTH">Bu Ay</option>
                  {activeDatePreset === "CUSTOM" && (
                    <option value="CUSTOM">Özel Aralık</option>
                  )}
                </select>
                <input
                  type="date"
                  value={activeDateRange.start}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    const nextEnd =
                      activeDateRange.end && nextStart && nextStart > activeDateRange.end
                        ? nextStart
                        : activeDateRange.end;
                    applyDateRange(nextStart, nextEnd);
                  }}
                  aria-label="Başlangıç tarihi"
                  className="h-7 px-1.5 rounded-md border border-border/70 bg-muted/40 font-mono text-[11px] font-semibold text-foreground outline-none focus:border-amber-500"
                />
                <span className="text-muted-foreground font-bold">–</span>
                <input
                  type="date"
                  value={activeDateRange.end}
                  onChange={(e) => {
                    const nextEnd = e.target.value;
                    const nextStart =
                      activeDateRange.start && nextEnd && nextEnd < activeDateRange.start
                        ? nextEnd
                        : activeDateRange.start;
                    applyDateRange(nextStart, nextEnd);
                  }}
                  aria-label="Bitiş tarihi"
                  className="h-7 px-1.5 rounded-md border border-border/70 bg-muted/40 font-mono text-[11px] font-semibold text-foreground outline-none focus:border-amber-500"
                />
                {(activeDateRange.start || activeDateRange.end) && (
                  <button
                    type="button"
                    onClick={() => applyDateRange("", "")}
                    title="Tarih filtresini temizle"
                    className="h-6 w-6 rounded-md inline-flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-muted transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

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
                  onClick={() => {
                    setReadingViewMode("all");
                    setExpandedOrderNos([]);
                  }}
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
            loading={isDatasetLoading || (isDatasetFetching && !apiDataset)}
            loadingText="Canlı SAP (MDSSAP) verileri yükleniyor..."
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
              setStatusFilters([]);
              setCaratFilter("ALL");
              setColorFilter("ALL");
              setExpandedOrderNos([]);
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
                  value={
                    statusFilters.length === 0
                      ? "ALL"
                      : statusFilters.length === 1
                      ? statusFilters[0]
                      : "MULTI"
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "ALL") {
                      setStatusFilters([]);
                    } else if (val !== "MULTI") {
                      setStatusFilters([val as MilyemEvalStatus]);
                    }
                  }}
                  className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-semibold cursor-pointer"
                >
                  <option value="ALL">Tüm Durumlar</option>
                  {statusFilters.length > 1 && (
                    <option value="MULTI">
                      Çoklu Seçim ({statusFilters.length} durum)
                    </option>
                  )}
                  <option value="LOW">Standart Altı (Kırmızı)</option>
                  <option value="HIGH">Standart Üstü (Mavi)</option>
                  <option value="TOLERABLE">Tolere Edilebilir (Fark &lt; 0,5)</option>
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
            renderRowFooter={(order) => {
              if (
                readingViewMode !== "latest" ||
                !order.hasMultipleReadings ||
                !expandedOrderNos.includes(order.orderNo)
              ) {
                return null;
              }
              const historyRows = evaluatedRowsByOrder.get(order.orderNo) || [];
              if (historyRows.length <= 1) return null;

              return (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="mt-2 ml-3 sm:ml-7 mr-1 rounded-xl border border-border/80 bg-card/95 overflow-hidden shadow-xs cursor-default animate-in fade-in slide-in-from-top-1 duration-150"
                >
                  <div className="px-3 py-1.5 bg-muted/45 border-b border-border/60 flex flex-wrap items-center justify-between gap-2 text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    <span>
                      Ölçüm Geçmişi ({historyRows.length} kayıt) · Ayarlanan:{" "}
                      <span className="font-mono text-foreground">
                        {formatMilyem(order.ayarlananMilyem, 1)}
                      </span>
                    </span>
                    <span className="font-semibold normal-case tracking-normal opacity-80">
                      Satıra tıklayarak detayı açabilirsiniz
                    </span>
                  </div>
                  <div className="divide-y divide-border/50 overflow-x-auto">
                    {historyRows.map((hr) => {
                      const statusBadge = hr.isSuperseded
                        ? {
                            label: "Giderildi",
                            cls: "bg-muted text-muted-foreground border-border",
                          }
                        : hr.evalStatus === "LOW"
                          ? {
                              label: "Standart Altı",
                              cls: "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30",
                            }
                          : hr.evalStatus === "HIGH"
                            ? {
                                label: "Standart Üstü",
                                cls: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
                              }
                            : hr.evalStatus === "TOLERABLE"
                              ? {
                                  label: "Tolere Edilebilir",
                                  cls: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
                                }
                              : hr.evalStatus === "NORMAL"
                              ? {
                                  label: "Normal",
                                  cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
                                }
                              : {
                                  label: EVAL_STATUS_LABEL[hr.evalStatus],
                                  cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
                                };

                      return (
                        <button
                          key={hr.rowKey}
                          type="button"
                          onClick={() => setDetailRowKey(hr.rowKey)}
                          className={cn(
                            "w-full text-left px-3 py-1.5 grid grid-cols-[64px_92px_minmax(100px,1fr)_90px_80px_115px] items-center gap-2 text-[11px] hover:bg-muted/50 transition-colors cursor-pointer min-w-140",
                            hr.isSuperseded && "opacity-70",
                            hr.isLatestReading && "bg-amber-500/5"
                          )}
                        >
                          <span className="inline-flex items-center gap-1 font-mono font-black text-foreground">
                            #{hr.readingIndex}
                            {hr.isLatestReading && (
                              <span className="px-1 py-0.2 rounded bg-foreground text-background text-[8px] font-black uppercase leading-none">
                                SON
                              </span>
                            )}
                          </span>
                          <span className="font-mono text-muted-foreground font-semibold">
                            {formatShortTrDate(hr.lastAnalysisDate)}
                          </span>
                          <span className="truncate">
                            {hr.readingTag ? (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/25 text-[9px] font-black">
                                {hr.readingTag}
                              </span>
                            ) : (
                              <span className="text-muted-foreground/60">—</span>
                            )}
                          </span>
                          <span className="font-mono font-black text-right text-foreground">
                            {hr.labMilyem !== null
                              ? formatMilyem(hr.labMilyem, 1)
                              : "Bekliyor"}
                          </span>
                          <span
                            className={cn(
                              "font-mono font-black text-right",
                              hr.isSuperseded
                                ? "text-muted-foreground line-through"
                                : hr.evalStatus === "LOW"
                                  ? "text-red-700 dark:text-red-400"
                                  : hr.evalStatus === "HIGH"
                                    ? "text-blue-700 dark:text-blue-400"
                                    : hr.evalStatus === "TOLERABLE"
                                      ? "text-violet-700 dark:text-violet-400"
                                      : hr.evalStatus === "NORMAL"
                                      ? "text-emerald-700 dark:text-emerald-400"
                                      : "text-muted-foreground"
                            )}
                          >
                            {formatDiff(hr.fark)}
                          </span>
                          <span className="flex justify-end">
                            <span
                              className={cn(
                                "px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border whitespace-nowrap",
                                statusBadge.cls
                              )}
                            >
                              {statusBadge.label}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            }}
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
              if (order.evalStatus === "TOLERABLE") {
                return cn(
                  "py-2 bg-violet-500/10 border-violet-500/35 hover:border-violet-500 text-foreground",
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
              pageSizeOptions: [10, 15, 25, 50, 100, 500],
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
                    <span className="w-2.5 h-2.5 rounded-full bg-violet-600 inline-block" />
                    Tolere Edilebilir ({kpis.tolerable})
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
            subtitle={`Toplam ${customRules.length} malzeme kaydı · Değerlendirmede tüm malzemeler için Standart (-0,3 / +2,0) uygulanmaktadır`}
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
              pageSizeOptions: [15, 25, 50, 100, 500],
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
