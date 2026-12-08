import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";
import type { MilyemLayoutOutletContext } from "@/components/layout/MilyemRaporuLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FlaskConical,
  Hash,
  Layers,
  Mail,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import type {
  MilyemActionLog,
  MilyemDataset,
  MilyemEvalStatus,
  MilyemEvaluatedOrder,
  MilyemMaterialRule,
  MilyemOrderOverride,
} from "@/types/milyem";
import {
  evaluateMilyemOrders,
  exportMilyemReportToExcel,
  formatDiff,
  formatMilyem,
  formatRuleSummary,
  getColorLabel,
  loadActionLogs,
  loadMilyemDataset,
  loadMilyemRules,
  loadOrderOverrides,
  resetAllMilyemDemoData,
  saveActionLogs,
  saveMilyemRules,
  saveOrderOverrides,
} from "@/services/milyemService";
import SmartGridTable, {
  filterSmartGridData,
  parseDateRangeFilter,
  type SmartGridColumn,
} from "@/components/common/SmartGridTable";
import MilyemOrderDetailModal from "@/components/milyem/MilyemOrderDetailModal";
import MilyemRuleModal from "@/components/milyem/MilyemRuleModal";
import MilyemMailPreviewModal from "@/components/milyem/MilyemMailPreviewModal";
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
  NORMAL: "Normal",
};

export default function MilyemKontrolPage() {
  const outletContext = useOutletContext<MilyemLayoutOutletContext | null>();
  const { user } = useAuthStore();
  const currentUserName = user
    ? `${user.name} ${user.surname}`.trim()
    : "Kat Mühendisi";

  // --- PERSISTED PROTOTYPE STATE ---
  const [dataset, setDataset] = useState<MilyemDataset>(() =>
    loadMilyemDataset()
  );
  const [rules, setRules] = useState<MilyemMaterialRule[]>(() =>
    loadMilyemRules()
  );
  const [overrides, setOverrides] = useState<
    Record<string, MilyemOrderOverride>
  >(() => loadOrderOverrides());
  const [actionLogs, setActionLogs] = useState<MilyemActionLog[]>(() =>
    loadActionLogs()
  );

  // --- UI / FILTER STATE ---
  const [activeTab, setActiveTab] = useState<"report" | "rules">("report");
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
  const [ruleSearch, setRuleSearch] = useState("");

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

  // --- EVALUATED ORDERS (Her ZLAB ölçümü ayrı satır) ---
  const evaluatedOrders = useMemo(
    () => evaluateMilyemOrders(dataset, rules, overrides),
    [dataset, rules, overrides]
  );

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

  const materialsWithoutRule = useMemo(() => {
    const ruledSet = new Set(
      rules
        .filter((r) => r.materialNo !== "*")
        .map((r) => r.materialNo.toUpperCase())
    );
    return availableMaterials.filter(
      (m) => !ruledSet.has(m.materialNo.toUpperCase())
    );
  }, [availableMaterials, rules]);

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

  // --- KPI SUMMARY (Tarih filtresine duyarlı) ---
  const kpis = useMemo(() => {
    let normal = 0;
    let low = 0;
    let high = 0;
    let pending = 0;
    const uniqueOrders = new Set<string>();

    for (const o of dateFilteredOrders) {
      uniqueOrders.add(o.orderNo);
      if (o.evalStatus === "NORMAL") normal++;
      else if (o.evalStatus === "LOW") low++;
      else if (o.evalStatus === "HIGH") high++;
      else pending++;
    }

    return {
      total: dateFilteredOrders.length,
      uniqueOrderCount: uniqueOrders.size,
      normal,
      low,
      high,
      pending,
    };
  }, [dateFilteredOrders]);

  const openRuleEditorForOrder = (order: MilyemEvaluatedOrder) => {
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
  };

  const toggleSelectRow = (rowKey: string) => {
    setSelectedRowKeys((prev) =>
      prev.includes(rowKey)
        ? prev.filter((id) => id !== rowKey)
        : [...prev, rowKey]
    );
  };

  // --- TABLE COLUMNS FOR SMART GRID TABLE ---
  const preFilteredOrders = useMemo(() => {
    return dateFilteredOrders.filter((o) => {
      if (statusFilter !== "ALL" && o.evalStatus !== statusFilter) return false;
      if (caratFilter !== "ALL" && o.carat !== caratFilter) return false;
      if (colorFilter !== "ALL" && o.color !== colorFilter) return false;
      return true;
    });
  }, [dateFilteredOrders, statusFilter, caratFilter, colorFilter]);

  const columns = useMemo<SmartGridColumn<MilyemEvaluatedOrder, MilyemColumnKey>[]>(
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
                setSelectedRowKeys(Array.from(new Set([...selectedRowKeys, ...ids])));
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
        width: "145px",
        align: "right",
        filterValue: (o) =>
          o.labMilyem !== null
            ? `${formatMilyem(o.labMilyem, 1)} ${o.readingTag}`
            : "Bekliyor",
        sortValue: (o) => o.labMilyem,
        renderCell: (order) => (
          <div className="flex items-center justify-end gap-1.5">
            {order.hasMultipleReadings && (
              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[9px] font-black leading-none shrink-0">
                {order.readingTag || `${order.readingIndex}/${order.readingTotal}`}
              </span>
            )}
            <span className="font-mono font-black text-foreground">
              {order.labMilyem !== null ? (
                formatMilyem(order.labMilyem, 1)
              ) : (
                <span className="text-amber-600 dark:text-amber-400 text-[11px] font-bold">
                  Bekliyor
                </span>
              )}
            </span>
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
              order.evalStatus === "LOW"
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
        width: "150px",
        align: "center",
        filterValue: (o) => EVAL_STATUS_LABEL[o.evalStatus],
        sortValue: (o) => {
          const rank: Record<MilyemEvalStatus, number> = {
            LOW: 1,
            HIGH: 2,
            PENDING_LAB: 3,
            NORMAL: 4,
          };
          return rank[o.evalStatus];
        },
        renderCell: (order) => (
          <div className="flex items-center justify-center">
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
            {order.evalStatus === "NORMAL" && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                Normal
              </span>
            )}
          </div>
        ),
      },
      {
        key: "rule",
        label: "Uygulanan Kural",
        width: "185px",
        filterValue: (o) =>
          `${o.isCustomRule ? "Özel" : "Genel"} ${formatRuleSummary(o.appliedRule)}`,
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
                  : "bg-secondary/70 text-muted-foreground border-border hover:text-foreground"
              )}
              title="Bu malzeme için kural tanımla veya düzenle"
            >
              {order.isCustomRule ? "Özel" : "Genel"} ·{" "}
              {formatRuleSummary(order.appliedRule)}
            </button>
          </div>
        ),
      },
      {
        key: "note",
        label: "Açıklama",
        width: "minmax(170px, 1fr)",
        filterValue: (o) =>
          `${o.note} ${o.lastMailedAt ? "mail gönderildi" : ""}`,
        renderCell: (order) => (
          <div className="flex items-center gap-1.5 min-w-0">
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
              {order.note || "—"}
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
    [preFilteredOrders, selectedRowKeys, rules, overrides]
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

  const globalRule = useMemo(
    () => rules.find((r) => r.materialNo === "*") || null,
    [rules]
  );

  const customRules = useMemo(() => {
    const q = ruleSearch.trim().toLowerCase();
    return rules
      .filter((r) => r.materialNo !== "*")
      .filter((r) => {
        if (!q) return true;
        return (
          r.materialNo.toLowerCase().includes(q) ||
          (r.materialDescription || "").toLowerCase().includes(q) ||
          (r.note || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.materialNo.localeCompare(b.materialNo));
  }, [rules, ruleSearch]);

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

  const handleSaveRule = (
    rulePayload: Omit<MilyemMaterialRule, "id" | "updatedAt">,
    existingId?: string
  ) => {
    const now = new Date().toISOString();
    let nextRules: MilyemMaterialRule[];

    if (existingId) {
      nextRules = rules.map((r) =>
        r.id === existingId ? { ...r, ...rulePayload, updatedAt: now } : r
      );
      toast.success(
        rulePayload.materialNo === "*"
          ? "Genel varsayılan kural güncellendi."
          : `${rulePayload.materialNo} kuralı güncellendi.`
      );
    } else {
      const existingByCode = rules.find(
        (r) =>
          r.materialNo.toUpperCase() === rulePayload.materialNo.toUpperCase()
      );
      if (existingByCode) {
        nextRules = rules.map((r) =>
          r.id === existingByCode.id
            ? { ...r, ...rulePayload, updatedAt: now }
            : r
        );
        toast.success(`${rulePayload.materialNo} mevcut kuralı güncellendi.`);
      } else {
        const newRule: MilyemMaterialRule = {
          ...rulePayload,
          id: `rule-${Date.now()}`,
          updatedAt: now,
        };
        nextRules = [...rules, newRule];
        toast.success(`${rulePayload.materialNo} için özel kural eklendi.`);
      }
    }

    setRules(nextRules);
    saveMilyemRules(nextRules);
  };

  const handleToggleRuleActive = (ruleId: string, active: boolean) => {
    const nextRules = rules.map((r) =>
      r.id === ruleId
        ? { ...r, isActive: active, updatedAt: new Date().toISOString() }
        : r
    );
    setRules(nextRules);
    saveMilyemRules(nextRules);
  };

  const handleDeleteRule = (rule: MilyemMaterialRule) => {
    if (rule.materialNo === "*") return;
    const nextRules = rules.filter((r) => r.id !== rule.id);
    setRules(nextRules);
    saveMilyemRules(nextRules);
    toast.success(`${rule.materialNo} özel kuralı silindi.`);
  };

  const handleOpenBatchMail = useCallback(() => {
    const targets =
      selectedRowKeys.length > 0
        ? selectedRowKeys
        : dateFilteredOrders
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
  }, [selectedRowKeys, dateFilteredOrders]);

  const handleOpenMailForSingleOrder = (order: MilyemEvaluatedOrder) => {
    setMailTargetRowKeys([order.rowKey]);
    setMailModalOpen(true);
  };

  const handleConfirmMailSend = (payload: {
    recipients: string[];
    cc: string[];
    subject: string;
    message: string;
    orderNos: string[];
  }) => {
    const now = new Date().toISOString();
    const nextOverrides = { ...overrides };
    const newLogs: MilyemActionLog[] = [];
    const uniqueOrderNos = Array.from(new Set(payload.orderNos));

    for (const orderNo of uniqueOrderNos) {
      const prev = nextOverrides[orderNo];
      nextOverrides[orderNo] = {
        note:
          prev?.note ||
          "Atölye Merkez birimine tekrar kontrol için mail ile bildirildi.",
        lastMailedAt: now,
        updatedAt: now,
        updatedBy: currentUserName,
      };
      newLogs.push({
        id: `log-${Date.now()}-${orderNo}`,
        orderNo,
        actionType: "MAIL_WORKSHOP",
        summary: `Atölye Merkez'e bildirim maili kaydedildi (${payload.recipients.join(", ")})`,
        details: payload.subject,
        recipients: [...payload.recipients, ...payload.cc],
        performedBy: currentUserName,
        createdAt: now,
      });
    }

    setOverrides(nextOverrides);
    saveOrderOverrides(nextOverrides);
    appendLogs(newLogs);
    setSelectedRowKeys([]);
    toast.success(
      `${uniqueOrderNos.length} sipariş için Atölye Merkez mail bildirimi kaydedildi.`
    );
  };

  const handleResetDemo = useCallback(() => {
    resetAllMilyemDemoData();
    setDataset(loadMilyemDataset());
    setRules(loadMilyemRules());
    setOverrides({});
    setActionLogs([]);
    setSelectedRowKeys([]);
    setStatusFilter("ALL");
    setCaratFilter("ALL");
    setColorFilter("ALL");
    setColumnFilters({});
    setGlobalFilter("");
    toast.success("Örnek veri ve kurallar başlangıç haline sıfırlandı.");
  }, []);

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
          title="Örnek veriyi ve kuralları başlangıç haline döndür"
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
    const flagged = dateFilteredOrders
      .filter((o) => o.evalStatus === "LOW" || o.evalStatus === "HIGH")
      .map((o) => o.rowKey);
    setSelectedRowKeys(flagged);
    toast.info(`${flagged.length} sapmalı ölçüm satırı seçildi.`);
  };

  return (
    <div className="flex flex-col gap-2.5 h-full overflow-hidden">
      {/* KPI KARTLARI (Kompakt, Tıklanabilir Filtre) */}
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
              Toplam Ölçüm
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-xl font-black font-mono leading-none">
                {kpis.total}
              </span>
              <span className="text-[10px] text-muted-foreground truncate">
                {kpis.uniqueOrderCount} sipariş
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

      {/* SEKMELER: RAPOR TABLOSU & MALZEME KURALLARI */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "report" | "rules")}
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
              Malzeme Kuralları (
              {rules.filter((r) => r.materialNo !== "*").length})
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: REUSABLE SMART GRID TABLE */}
        <TabsContent
          value="report"
          className="flex-1 min-h-0 flex flex-col mt-0 overflow-hidden"
        >
          <SmartGridTable
            title="Atölye Günlük Milyem Kontrol Tablosu"
            subtitle={`Toplam ${filteredOrders.length} / ${evaluatedOrders.length} ölçüm kaydı · Sütunları sürükleyerek sıralayabilir, başlıklardan filtreleyebilirsiniz`}
            icon={<FlaskConical size={16} className="text-amber-500" />}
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
                </div>
              ),
            }}
          />
        </TabsContent>

        {/* TAB 2: MALZEME KURALLARI YÖNETİMİ */}
        <TabsContent
          value="rules"
          className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-3 mt-0 pr-0.5"
        >
          {globalRule && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge className="bg-amber-600 text-white text-[10px] font-black">
                    GENEL VARSAYILAN KURAL (*)
                  </Badge>
                  <span className="font-mono text-sm font-black text-foreground">
                    {formatRuleSummary(globalRule)}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Kendisine özel kural tanımlanmamış tüm malzemeler otomatik
                  olarak bu kural ile değerlendirilir.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditingRule(globalRule);
                  setPresetMaterial(null);
                  setRuleModalOpen(true);
                }}
                className="gap-1.5 font-bold text-xs shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Varsayılanı Düzenle
              </Button>
            </div>
          )}

          {materialsWithoutRule.length > 0 && (
            <div className="rounded-2xl border border-border bg-card p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-muted-foreground">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Bu Raporda Özel Kuralı Olmayan Malzemeler (
                {materialsWithoutRule.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {materialsWithoutRule.map((m) => (
                  <button
                    key={m.materialNo}
                    type="button"
                    onClick={() => {
                      setEditingRule(null);
                      setPresetMaterial(m);
                      setRuleModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-muted/40 hover:bg-amber-500/15 hover:border-amber-500/40 text-xs transition-colors cursor-pointer"
                    title={m.materialShortText}
                  >
                    <Plus className="w-3.5 h-3.5 text-amber-600" />
                    <span className="font-mono font-bold">{m.materialNo}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
            <div className="p-3 border-b border-border flex flex-wrap items-center justify-between gap-2.5 bg-muted/20">
              <div className="relative flex-1 min-w-52 max-w-sm">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={ruleSearch}
                  onChange={(e) => setRuleSearch(e.target.value)}
                  placeholder="Malzeme kodu veya açıklama ara..."
                  className="pl-9 h-9 text-xs"
                />
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingRule(null);
                  setPresetMaterial(null);
                  setRuleModalOpen(true);
                }}
                className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Yeni Malzeme Kuralı
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-muted-foreground uppercase text-[11px]">
                    <th className="py-3 px-4 text-left font-black">
                      Malzeme Kodu
                    </th>
                    <th className="py-3 px-4 text-left font-black">Açıklama</th>
                    <th className="py-3 px-4 text-left font-black">
                      Kural Tipi
                    </th>
                    <th className="py-3 px-4 text-right font-black text-red-600 dark:text-red-400">
                      Alt Limit (Kırmızı)
                    </th>
                    <th className="py-3 px-4 text-right font-black text-blue-600 dark:text-blue-400">
                      Üst Limit (Mavi)
                    </th>
                    <th className="py-3 px-4 text-center font-black">Aktif</th>
                    <th className="py-3 px-4 text-right font-black">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {customRules.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-10 text-center text-muted-foreground"
                      >
                        Henüz malzeme özelinde tanımlanmış kural yok.
                      </td>
                    </tr>
                  ) : (
                    customRules.map((rule) => (
                      <tr key={rule.id} className="hover:bg-muted/30">
                        <td className="py-3 px-4 font-mono font-black text-foreground">
                          {rule.materialNo}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-foreground">
                            {rule.materialDescription || "—"}
                          </div>
                          {rule.note && (
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                              {rule.note}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            variant="outline"
                            className="text-[10px] font-bold"
                          >
                            {rule.ruleType === "ABSOLUTE"
                              ? "Sabit Milyem Aralığı"
                              : "Fark Bazlı (±)"}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-red-600 dark:text-red-400">
                          {rule.ruleType === "ABSOLUTE"
                            ? `< ${formatMilyem(rule.minLimit, 2)}`
                            : `< ${formatDiff(rule.minLimit, 2)}`}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-blue-600 dark:text-blue-400">
                          {rule.ruleType === "ABSOLUTE"
                            ? `> ${formatMilyem(rule.maxLimit, 2)}`
                            : `> ${formatDiff(rule.maxLimit, 2)}`}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Switch
                            checked={rule.isActive}
                            onCheckedChange={(checked) =>
                              handleToggleRuleActive(rule.id, checked)
                            }
                          />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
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
                              onClick={() => handleDeleteRule(rule)}
                              className="h-7 px-2 text-red-600 hover:text-red-700 hover:bg-red-500/10"
                              title="Kuralı Sil"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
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
        onSave={handleSaveRule}
      />

      <MilyemMailPreviewModal
        open={mailModalOpen}
        onOpenChange={setMailModalOpen}
        orders={mailTargetOrders}
        onConfirmSend={handleConfirmMailSend}
      />
    </div>
  );
}
