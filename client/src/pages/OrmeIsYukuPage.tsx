import { useState, useMemo, useEffect, Fragment } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useOutletContext } from "react-router-dom";
import {
  RefreshCw,
  Search,
  Copy,
  Check,
  AlertTriangle,
  Layers,
  Cpu,
  Users,
  Clock,
  Plus,
  X,
  BarChart3,
  Package,
  Calendar,
  LayoutGrid,
  List,
  Monitor,
  Flame,
} from "lucide-react";
import apiClient from "@/lib/api";
import { toast } from "sonner";
import type { OrmeIsYukuOutletContext } from "@/components/layout/OrmeIsYukuLayout";
import type { OrmeTabloRow } from "@/components/orme/OrmeGrupSetModal";
import {
  OrmeWorkloadCharts,
  TopSetsBarChart,
  type WorkcenterChartDatum,
  type UrgencyChartDatum,
  type SplitChartDatum,
  type TopSetDatum,
} from "@/components/orme/OrmeWorkloadCharts";
import {
  OrmeMachineSchemaModal,
  type MachineCatalogItem,
  type EnrichedMachine,
} from "@/components/orme/OrmeMachineSchema";

interface WorkloadOrder {
  siparisNo: string;
  sapIsyeri: string;
  sapIsyeriAdi: string;
  mip: string;
  malzeme: string;
  baseKod: string;
  malzemeTanimi: string;
  musteriSiparis: string;
  kalem: string;
  musteri: string;
  yaratmaTarihi: string | null;
  planBaslama: string | null;
  planBitis: string | null;
  hedef: number;
  teslim: number;
  kalan: number;
  isyeriBakiye: number;
  bakiyeOrani: number | null;
  birim: string;
  doluIsyerleri: string;
  aktif: boolean;
  sonAktarim: string | null;
  matched: boolean;
  ormeIsyeriNo: string | null;
  makineNo: string | null;
  yeniSetNo: number | null;
  yeniSetAciklama: string | null;
  personel: string | null;
  grupAdi: string | null;
  ormeSuresiDk1000gr: number | null;
}

interface WorkloadResponse {
  lastSyncAt: string | null;
  totalCount: number;
  orders: WorkloadOrder[];
  machinesCatalog?: MachineCatalogItem[];
}

type MetricKey = "hedef" | "kalan" | "isyeriBakiye" | "estHours";
type UrgencyBucket = "overdue" | "d0_3" | "d4_7" | "d8_14" | "d15plus";
type WorkspaceViewMode = "split" | "desks";

const METRIC_META: Record<
  MetricKey,
  { label: string; short: string; unit: string }
> = {
  hedef: { label: "Hedef Miktar", short: "Hedef", unit: "gr" },
  kalan: { label: "Kalan Miktar", short: "Kalan", unit: "gr" },
  isyeriBakiye: { label: "İşyeri Bakiye", short: "Bakiye", unit: "gr" },
  estHours: { label: "Tahmini Örme Süresi", short: "Süre (saat)", unit: "saat" },
};

const URGENCY_META: Record<
  UrgencyBucket,
  { label: string; color: string; badge: string }
> = {
  overdue: {
    label: "Gecikmiş",
    color: "#f43f5e",
    badge: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
  },
  d0_3: {
    label: "0-3 Gün",
    color: "#f97316",
    badge: "bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30",
  },
  d4_7: {
    label: "4-7 Gün",
    color: "#eab308",
    badge: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  d8_14: {
    label: "8-14 Gün",
    color: "#3b82f6",
    badge: "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30",
  },
  d15plus: {
    label: "15+ Gün",
    color: "#10b981",
    badge: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
  },
};

const UNASSIGNED_KEY = "__UNASSIGNED__";
const UNASSIGNED_LABEL = "İşyeri Atanmamış";

const numFmt = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const intFmt = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });

function getDaysUntil(val: string | null | undefined): number | null {
  if (!val) return null;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

function getUrgencyBucket(val: string | null | undefined): UrgencyBucket {
  const days = getDaysUntil(val);
  if (days === null) return "d15plus";
  if (days < 0) return "overdue";
  if (days <= 3) return "d0_3";
  if (days <= 7) return "d4_7";
  if (days <= 14) return "d8_14";
  return "d15plus";
}

function getOrderEstHours(o: WorkloadOrder): number {
  if (!o.ormeSuresiDk1000gr || o.ormeSuresiDk1000gr <= 0) return 0;
  const grams = o.hedef > 0 ? o.hedef : o.kalan;
  return ((grams / 1000) * o.ormeSuresiDk1000gr) / 60;
}

function getOrderMetricValue(o: WorkloadOrder, metric: MetricKey): number {
  if (metric === "estHours") return getOrderEstHours(o);
  return Number(o[metric]) || 0;
}

function formatDateTR(val: string | null | undefined): string {
  if (!val) return "-";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

function formatDateTimeTR(val: string | null | undefined): string {
  if (!val) return "-";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function compareSetKeys(a: string, b: string): number {
  const na = Number(a);
  const nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  return a.localeCompare(b, "tr");
}

interface AggSet {
  key: string;
  setNo: number | null;
  setAciklama: string;
  value: number;
  hedefGr: number;
  estHours: number;
  count: number;
  orders: WorkloadOrder[];
}

interface AggWorkcenter {
  key: string;
  isUnassigned: boolean;
  value: number;
  hedefGr: number;
  estHours: number;
  count: number;
  overdueCount: number;
  soonCount: number;
  nearestPlanBitis: string | null;
  nearestDays: number | null;
  machines: string[];
  personels: string[];
  sets: AggSet[];
  orders: WorkloadOrder[];
}

interface QuickAssignForm {
  kod: string;
  malzemeAciklamasi: string;
  eskiKod: string;
  isyeriNo: string;
  makineNo: string;
  yeniSetNo: string;
  yeniSetAciklama: string;
  personel: string;
  ormeSuresiDk1000gr: string;
  grupAdi: string;
}

export default function OrmeIsYukuPage() {
  const queryClient = useQueryClient();
  const { openGrupSetModal } = useOutletContext<OrmeIsYukuOutletContext>();

  const [metric, setMetric] = useState<MetricKey>("hedef");
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("desks");
  const [sapDeptFilter, setSapDeptFilter] = useState<string>("");
  const [doluFilter, setDoluFilter] = useState<string>("");
  const [urgencyFilter, setUrgencyFilter] = useState<string>("");
  const [orderSearch, setOrderSearch] = useState<string>("");
  const [listSearch, setListSearch] = useState<string>("");
  const [selectedWorkcenterKey, setSelectedWorkcenterKey] = useState<string | null>(
    null
  );
  const [machineModalOpen, setMachineModalOpen] = useState(false);
  const [selectedSetFilter, setSelectedSetFilter] = useState<string>("ALL");
  const [copiedOrders, setCopiedOrders] = useState(false);

  const [assignForm, setAssignForm] = useState<QuickAssignForm | null>(null);

  const {
    data: workload,
    isLoading,
    isError,
    error,
    isFetching,
    refetch,
  } = useQuery<WorkloadResponse>({
    queryKey: ["orme-workload"],
    queryFn: async () => {
      const res = await apiClient.get("/orme-tablo/workload");
      return res.data;
    },
    staleTime: 1000 * 60 * 2,
  });

  const { data: ormeMasterRows = [] } = useQuery<OrmeTabloRow[]>({
    queryKey: ["orme-tablo"],
    queryFn: async () => {
      const res = await apiClient.get("/orme-tablo");
      return res.data?.data || [];
    },
    enabled: Boolean(assignForm),
    staleTime: 1000 * 60 * 5,
  });

  const masterLookup = useMemo(() => {
    const byIsyeri = new Map<
      string,
      { makineNo: string; personel: string; grupAdi: string }
    >();
    const personels = new Set<string>();
    for (const r of ormeMasterRows) {
      if (r.personel) personels.add(r.personel);
      if (r.isyeriNo && !byIsyeri.has(r.isyeriNo)) {
        byIsyeri.set(r.isyeriNo, {
          makineNo: r.makineNo || "",
          personel: r.personel || "",
          grupAdi: r.grupAdi || "",
        });
      }
    }
    return {
      byIsyeri,
      isyeris: Array.from(byIsyeri.keys()).sort((a, b) => a.localeCompare(b, "tr")),
      personels: Array.from(personels).sort((a, b) => a.localeCompare(b, "tr")),
    };
  }, [ormeMasterRows]);

  const quickAssignMutation = useMutation({
    mutationFn: async (form: QuickAssignForm) => {
      const res = await apiClient.post("/orme-tablo", form);
      return res.data;
    },
    onSuccess: (res, vars) => {
      toast.success(res?.message || `${vars.kod} örme tablosuna eklendi.`);
      queryClient.invalidateQueries({ queryKey: ["orme-workload"] });
      queryClient.invalidateQueries({ queryKey: ["orme-tablo"] });
      setAssignForm(null);
      if (vars.isyeriNo.trim()) {
        setSelectedWorkcenterKey(vars.isyeriNo.trim().toUpperCase());
      }
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || "Kayıt eklenemedi.");
    },
  });

  const allOrders = workload?.orders || [];

  // Filtre seçenekleri
  const filterOptions = useMemo(() => {
    const doluSet = new Set<string>();
    const deptCounts: Record<string, { name: string; count: number }> = {};

    for (const o of allOrders) {
      if (o.doluIsyerleri) doluSet.add(o.doluIsyerleri);
      if (o.sapIsyeri) {
        if (!deptCounts[o.sapIsyeri]) {
          deptCounts[o.sapIsyeri] = {
            name: o.sapIsyeriAdi || o.sapIsyeri,
            count: 0,
          };
        }
        deptCounts[o.sapIsyeri].count++;
      }
    }

    return {
      doluList: Array.from(doluSet).sort((a, b) => a.localeCompare(b, "tr")),
      depts: Object.entries(deptCounts).sort((a, b) => a[0].localeCompare(b[0])),
    };
  }, [allOrders]);

  // Temel (bölüm + dolu işyeri) filtrelenmiş siparişler — grafik cross-filter'da bağlamı korur
  const baseFilteredOrders = useMemo(() => {
    return allOrders.filter((o) => {
      if (sapDeptFilter && o.sapIsyeri !== sapDeptFilter) return false;
      if (doluFilter && o.doluIsyerleri !== doluFilter) return false;
      return getOrderMetricValue(o, metric) > 0;
    });
  }, [allOrders, sapDeptFilter, doluFilter, metric]);

  // Tüm aktif filtreler uygulanmış siparişler
  const filteredOrders = useMemo(() => {
    const orderTokens = orderSearch
      .trim()
      .toLocaleLowerCase("tr-TR")
      .split(/[\s,;]+/)
      .filter(Boolean);

    return baseFilteredOrders.filter((o) => {
      if (urgencyFilter) {
        if (getUrgencyBucket(o.planBitis) !== urgencyFilter) return false;
      }
      if (orderTokens.length > 0) {
        const sip = o.siparisNo.toLocaleLowerCase("tr-TR");
        const msip = (o.musteriSiparis || "").toLocaleLowerCase("tr-TR");
        const matchedAny = orderTokens.some(
          (tok) => sip.includes(tok) || (msip && msip.includes(tok))
        );
        if (!matchedAny) return false;
      }
      return true;
    });
  }, [baseFilteredOrders, urgencyFilter, orderSearch]);

  // 3 ANALİTİK GRAFİK VERİSİ (Recharts)
  const analyticsData = useMemo(() => {
    // 1. En yoğun 10 işyeri (termin aciliyetine göre yığılmış)
    const wcChartMap = new Map<string, WorkcenterChartDatum>();
    for (const o of filteredOrders) {
      const isUnassigned = !(o.matched && o.ormeIsyeriNo);
      const wcKey = isUnassigned ? UNASSIGNED_KEY : o.ormeIsyeriNo!;
      const label = isUnassigned ? "Atanmamış" : wcKey;
      const val = getOrderMetricValue(o, metric);
      const bucket = getUrgencyBucket(o.planBitis);
      let entry = wcChartMap.get(wcKey);
      if (!entry) {
        entry = {
          wcKey,
          label,
          makineNo: o.makineNo || "",
          isUnassigned,
          overdue: 0,
          soon: 0,
          normal: 0,
          total: 0,
          orderCount: 0,
          estHours: 0,
        };
        wcChartMap.set(wcKey, entry);
      }
      if (bucket === "overdue") entry.overdue += val;
      else if (bucket === "d0_3" || bucket === "d4_7") entry.soon += val;
      else entry.normal += val;
      entry.total += val;
      entry.orderCount += 1;
      entry.estHours += getOrderEstHours(o);
    }

    const workcenterData = Array.from(wcChartMap.values())
      .filter((w) => !w.isUnassigned)
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);

    // 2. Termin kovaları
    const bucketOrder: UrgencyBucket[] = [
      "overdue",
      "d0_3",
      "d4_7",
      "d8_14",
      "d15plus",
    ];
    const bucketMap = new Map<UrgencyBucket, UrgencyChartDatum>();
    for (const k of bucketOrder) {
      bucketMap.set(k, {
        bucketKey: k,
        label: URGENCY_META[k].label,
        value: 0,
        orderCount: 0,
        color: URGENCY_META[k].color,
      });
    }
    for (const o of filteredOrders) {
      const b = getUrgencyBucket(o.planBitis);
      const item = bucketMap.get(b)!;
      item.value += getOrderMetricValue(o, metric);
      item.orderCount += 1;
    }
    const urgencyData = bucketOrder.map((k) => bucketMap.get(k)!);

    // 3. Bölüm & Atanma Donut
    let ormeAssignedVal = 0;
    let ormeAssignedCnt = 0;
    let icibosAssignedVal = 0;
    let icibosAssignedCnt = 0;
    let unassignedVal = 0;
    let unassignedCnt = 0;

    for (const o of filteredOrders) {
      const val = getOrderMetricValue(o, metric);
      if (!o.matched) {
        unassignedVal += val;
        unassignedCnt++;
      } else if (o.sapIsyeri === "401") {
        icibosAssignedVal += val;
        icibosAssignedCnt++;
      } else {
        ormeAssignedVal += val;
        ormeAssignedCnt++;
      }
    }

    const splitData: SplitChartDatum[] = [
      {
        name: "ÖRME (Atanmış)",
        value: ormeAssignedVal,
        orderCount: ormeAssignedCnt,
        color: "#2563eb",
      },
      {
        name: "İÇİBOŞ (Atanmış)",
        value: icibosAssignedVal,
        orderCount: icibosAssignedCnt,
        color: "#10b981",
      },
      {
        name: "Atanmamış",
        value: unassignedVal,
        orderCount: unassignedCnt,
        color: "#f59e0b",
      },
    ].filter((x) => x.value > 0);

    return { workcenterData, urgencyData, splitData };
  }, [filteredOrders, metric]);

  // İşyeri & Set bazlı toplama
  const aggregated = useMemo(() => {
    const wcMap = new Map<
      string,
      {
        key: string;
        isUnassigned: boolean;
        value: number;
        hedefGr: number;
        estHours: number;
        count: number;
        overdueCount: number;
        soonCount: number;
        nearestPlanBitis: string | null;
        nearestDays: number | null;
        machineSet: Set<string>;
        personelSet: Set<string>;
        setMap: Map<string, AggSet>;
        orders: WorkloadOrder[];
      }
    >();

    let totalValue = 0;
    let totalHedefGr = 0;
    let totalEstHours = 0;
    let unassignedValue = 0;
    let unassignedCount = 0;
    let overdueOrders = 0;
    let overdueValue = 0;
    let soonOrders = 0;

    for (const o of filteredOrders) {
      const val = getOrderMetricValue(o, metric);
      const hours = getOrderEstHours(o);
      const bucket = getUrgencyBucket(o.planBitis);
      const days = getDaysUntil(o.planBitis);

      totalValue += val;
      totalHedefGr += o.hedef;
      totalEstHours += hours;

      if (bucket === "overdue") {
        overdueOrders++;
        overdueValue += val;
      } else if (bucket === "d0_3" || bucket === "d4_7") {
        soonOrders++;
      }

      const wKey = o.matched && o.ormeIsyeriNo ? o.ormeIsyeriNo : UNASSIGNED_KEY;
      const isUnassigned = wKey === UNASSIGNED_KEY;
      if (isUnassigned) {
        unassignedValue += val;
        unassignedCount++;
      }

      let wc = wcMap.get(wKey);
      if (!wc) {
        wc = {
          key: wKey,
          isUnassigned,
          value: 0,
          hedefGr: 0,
          estHours: 0,
          count: 0,
          overdueCount: 0,
          soonCount: 0,
          nearestPlanBitis: null,
          nearestDays: null,
          machineSet: new Set<string>(),
          personelSet: new Set<string>(),
          setMap: new Map<string, AggSet>(),
          orders: [],
        };
        wcMap.set(wKey, wc);
      }

      wc.value += val;
      wc.hedefGr += o.hedef;
      wc.estHours += hours;
      wc.count += 1;
      if (bucket === "overdue") wc.overdueCount++;
      else if (bucket === "d0_3" || bucket === "d4_7") wc.soonCount++;
      if (days !== null && (wc.nearestDays === null || days < wc.nearestDays)) {
        wc.nearestDays = days;
        wc.nearestPlanBitis = o.planBitis;
      }
      wc.orders.push(o);
      if (o.makineNo) wc.machineSet.add(o.makineNo);
      if (o.personel) wc.personelSet.add(o.personel);

      const sKey =
        o.yeniSetNo !== null && o.yeniSetNo !== undefined
          ? String(o.yeniSetNo)
          : "(set yok)";
      let sg = wc.setMap.get(sKey);
      if (!sg) {
        sg = {
          key: sKey,
          setNo: o.yeniSetNo,
          setAciklama: o.yeniSetAciklama || "",
          value: 0,
          hedefGr: 0,
          estHours: 0,
          count: 0,
          orders: [],
        };
        wc.setMap.set(sKey, sg);
      }
      sg.value += val;
      sg.hedefGr += o.hedef;
      sg.estHours += hours;
      sg.count += 1;
      sg.orders.push(o);
    }

    const allWcs: AggWorkcenter[] = Array.from(wcMap.values()).map((wc) => {
      const sets = Array.from(wc.setMap.values())
        .map((s) => ({
          ...s,
          orders: [...s.orders].sort(
            (a, b) => getOrderMetricValue(b, metric) - getOrderMetricValue(a, metric)
          ),
        }))
        .sort((a, b) => b.value - a.value || compareSetKeys(a.key, b.key));

      return {
        key: wc.key,
        isUnassigned: wc.isUnassigned,
        value: wc.value,
        hedefGr: wc.hedefGr,
        estHours: wc.estHours,
        count: wc.count,
        overdueCount: wc.overdueCount,
        soonCount: wc.soonCount,
        nearestPlanBitis: wc.nearestPlanBitis,
        nearestDays: wc.nearestDays,
        machines: Array.from(wc.machineSet),
        personels: Array.from(wc.personelSet),
        sets,
        orders: wc.orders,
      };
    });

    const assigned = allWcs
      .filter((w) => !w.isUnassigned)
      .sort((a, b) => b.value - a.value || a.key.localeCompare(b.key, "tr"));
    const unassignedList = allWcs.filter((w) => w.isUnassigned);
    const list = assigned.concat(unassignedList);

    let setCount = 0;
    const allSetsFlat: TopSetDatum[] = [];

    for (const w of assigned) {
      setCount += w.sets.length;
      for (const s of w.sets) {
        const desc = s.setAciklama ? ` · ${s.setAciklama}` : "";
        const rawLabel = `${w.key} · S${s.key}${desc}`;
        allSetsFlat.push({
          id: `${w.key}-${s.key}`,
          label: rawLabel,
          shortLabel: rawLabel.length > 28 ? `${rawLabel.slice(0, 27)}…` : rawLabel,
          wcKey: w.key,
          setKey: s.key,
          setAciklama: s.setAciklama,
          makineNo: w.machines[0] || "",
          value: s.value,
          orderCount: s.count,
          estHours: s.estHours,
        });
      }
    }

    allSetsFlat.sort((a, b) => b.value - a.value);
    const top10Sets = allSetsFlat.slice(0, 10);

    const assignedValue = totalValue - unassignedValue;
    const maxWcValue = list.reduce((m, w) => Math.max(m, w.value), 1);

    return {
      list,
      assigned,
      totalValue,
      totalHedefGr,
      totalEstHours,
      assignedValue,
      unassignedValue,
      unassignedCount,
      overdueOrders,
      overdueValue,
      soonOrders,
      setCount,
      maxWcValue,
      top10Sets,
    };
  }, [filteredOrders, metric]);

  useEffect(() => {
    if (aggregated.list.length === 0) {
      setSelectedWorkcenterKey(null);
      return;
    }
    if (
      !selectedWorkcenterKey ||
      !aggregated.list.some((w) => w.key === selectedWorkcenterKey)
    ) {
      setSelectedWorkcenterKey(aggregated.list[0].key);
      setSelectedSetFilter("ALL");
    }
  }, [aggregated.list, selectedWorkcenterKey]);

  const visibleWorkcenters = useMemo(() => {
    const q = listSearch.trim().toLocaleLowerCase("tr-TR");
    if (!q) {
      return aggregated.list.map((w, idx) => ({ w, rank: idx + 1 }));
    }
    return aggregated.list
      .map((w, idx) => ({ w, rank: idx + 1 }))
      .filter(({ w }) => {
        const label = w.isUnassigned ? UNASSIGNED_LABEL : w.key;
        if (label.toLocaleLowerCase("tr-TR").includes(q)) return true;
        if (w.machines.some((m) => m.toLocaleLowerCase("tr-TR").includes(q))) return true;
        if (w.personels.some((p) => p.toLocaleLowerCase("tr-TR").includes(q))) return true;
        return w.orders.some(
          (o) =>
            o.siparisNo.toLocaleLowerCase("tr-TR").includes(q) ||
            o.malzeme.toLocaleLowerCase("tr-TR").includes(q) ||
            o.malzemeTanimi.toLocaleLowerCase("tr-TR").includes(q)
        );
      });
  }, [aggregated.list, listSearch]);

  const activeWc = useMemo(
    () => aggregated.list.find((w) => w.key === selectedWorkcenterKey) || null,
    [aggregated.list, selectedWorkcenterKey]
  );

  // 347 Fiziksel Makine Şeması: tüm makineler + canlı SAP sipariş eşleşmesi
  const enrichedMachines = useMemo<EnrichedMachine[]>(() => {
    const catalog = workload?.machinesCatalog || [];
    const ordersByMachine = new Map<string, WorkloadOrder[]>();

    for (const o of filteredOrders) {
      if (!o.makineNo) continue;
      const parts = String(o.makineNo)
        .split(/[-,/]+/)
        .map((p) => p.trim())
        .filter(Boolean);
      for (const mNo of parts) {
        const list = ordersByMachine.get(mNo);
        if (list) list.push(o);
        else ordersByMachine.set(mNo, [o]);
      }
    }

    return catalog.map((item) => {
      const mOrders = ordersByMachine.get(item.machineNo) || [];
      let totalValue = 0;
      let totalHedef = 0;
      let totalKalan = 0;
      let totalBakiye = 0;
      let estHours = 0;
      let overdueCount = 0;
      let nearestPlanBitis: string | null = null;
      let nearestDays: number | null = null;

      for (const o of mOrders) {
        totalValue += getOrderMetricValue(o, metric);
        totalHedef += o.hedef;
        totalKalan += o.kalan;
        totalBakiye += o.isyeriBakiye;
        estHours += getOrderEstHours(o);
        const days = getDaysUntil(o.planBitis);
        if (days !== null && days < 0) overdueCount++;
        if (days !== null && (nearestDays === null || days < nearestDays)) {
          nearestDays = days;
          nearestPlanBitis = o.planBitis;
        }
      }

      const sortedOrders = [...mOrders].sort(
        (a, b) => getOrderMetricValue(b, metric) - getOrderMetricValue(a, metric)
      );

      const status: EnrichedMachine["status"] =
        mOrders.length === 0
          ? "idle"
          : overdueCount > 0
            ? "overdue"
            : "active";

      return {
        ...item,
        status,
        orders: sortedOrders,
        totalValue,
        totalHedef,
        totalKalan,
        totalBakiye,
        estHours,
        overdueCount,
        nearestPlanBitis,
        nearestDays,
      };
    });
  }, [workload?.machinesCatalog, filteredOrders, metric]);

  const activeMachineCount = useMemo(
    () => enrichedMachines.filter((m) => m.status !== "idle").length,
    [enrichedMachines]
  );

  const activeDetailSets = useMemo(() => {
    if (!activeWc) return [];
    if (selectedSetFilter === "ALL") return activeWc.sets;
    return activeWc.sets.filter((s) => s.key === selectedSetFilter);
  }, [activeWc, selectedSetFilter]);

  const activeOrderNumbers = useMemo(() => {
    return activeDetailSets
      .flatMap((s) => s.orders.map((o) => o.siparisNo))
      .filter(Boolean);
  }, [activeDetailSets]);

  const handleCopyOrders = async () => {
    if (activeOrderNumbers.length === 0) return;
    try {
      await navigator.clipboard.writeText(activeOrderNumbers.join(", "));
      setCopiedOrders(true);
      toast.success(`${activeOrderNumbers.length} sipariş numarası kopyalandı.`);
      setTimeout(() => setCopiedOrders(false), 1800);
    } catch {
      toast.error("Kopyalama başarısız.");
    }
  };

  const handleOpenQuickAssign = (order: WorkloadOrder) => {
    setAssignForm({
      kod: order.baseKod || order.malzeme.slice(0, 8),
      malzemeAciklamasi: order.malzemeTanimi || "",
      eskiKod: "",
      isyeriNo: "",
      makineNo: "",
      yeniSetNo: "",
      yeniSetAciklama: "",
      personel: "",
      ormeSuresiDk1000gr: "",
      grupAdi: "",
    });
  };

  const hasActiveFilter = Boolean(
    sapDeptFilter || doluFilter || urgencyFilter || orderSearch.trim() || listSearch
  );

  const clearAllFilters = () => {
    setSapDeptFilter("");
    setDoluFilter("");
    setUrgencyFilter("");
    setOrderSearch("");
    setListSearch("");
  };

  const assignedPct =
    aggregated.totalValue > 0
      ? (aggregated.assignedValue / aggregated.totalValue) * 100
      : 0;
  const unassignedPct =
    aggregated.totalValue > 0
      ? (aggregated.unassignedValue / aggregated.totalValue) * 100
      : 0;
  const metricUnit = METRIC_META[metric].unit;

  return (
    <div className="flex flex-col space-y-4 w-full pb-8">
      {/* ÜST KONTROL & FİLTRE BARI (TEK SATIR KOMPAKT) */}
      <div className="px-3 py-2 rounded-2xl bg-card border border-border shadow-xs flex flex-wrap xl:flex-nowrap items-center justify-between gap-2">
        <div className="flex flex-wrap xl:flex-nowrap items-center gap-1.5 min-w-0">
          {/* Canlı SAP Durumu */}
          <div
            title={`Son SAP Aktarımı: ${formatDateTimeTR(workload?.lastSyncAt)}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] shrink-0 whitespace-nowrap"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-bold text-emerald-700 dark:text-emerald-300">
              SAP Canlı
            </span>
            <span className="text-muted-foreground hidden 2xl:inline">
              · {formatDateTimeTR(workload?.lastSyncAt)}
            </span>
          </div>

          {/* Metrik Seçici (Gramaj & Tahmini Saat) */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-muted border border-border shrink-0">
            {(["hedef", "kalan", "isyeriBakiye", "estHours"] as MetricKey[]).map(
              (m) => (
                <button
                  key={m}
                  type="button"
                  title={`${METRIC_META[m].label} (${METRIC_META[m].unit})`}
                  onClick={() => setMetric(m)}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                    metric === m
                      ? "bg-blue-600 text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {METRIC_META[m].short}
                </button>
              )
            )}
          </div>

          {/* Bölüm (201 / 401) */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-muted border border-border shrink-0">
            <button
              type="button"
              onClick={() => setSapDeptFilter("")}
              className={`px-2 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                sapDeptFilter === ""
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Tümü ({allOrders.length})
            </button>
            {filterOptions.depts.map(([code, info]) => (
              <button
                key={code}
                type="button"
                onClick={() => setSapDeptFilter(code)}
                className={`px-2 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                  sapDeptFilter === code
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {info.name} ({info.count})
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap xl:flex-nowrap items-center gap-1.5 shrink-0">
          {/* Sipariş No Özel Arama */}
          <div className="relative w-40">
            <Search
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="text"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder="Sipariş No ara..."
              aria-label="Sipariş numarası ile ara"
              title="Tek sipariş veya virgül/boşlukla birden fazla sipariş no girebilirsiniz"
              className="w-full pl-7 pr-6 py-1 text-[11px] font-mono font-semibold rounded-lg bg-background border border-border focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500"
            />
            {orderSearch && (
              <button
                type="button"
                onClick={() => setOrderSearch("")}
                title="Sipariş aramasını temizle"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </div>

          <select
            value={doluFilter}
            onChange={(e) => setDoluFilter(e.target.value)}
            aria-label="Dolu işyeri filtresi"
            className="px-2 py-1 text-[11px] font-semibold rounded-lg bg-background border border-border focus:outline-none focus:border-blue-500 max-w-[145px]"
          >
            <option value="">Dolu İşyeri: Tümü</option>
            {filterOptions.doluList.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={urgencyFilter}
            onChange={(e) => setUrgencyFilter(e.target.value)}
            aria-label="Termin filtresi"
            className="px-2 py-1 text-[11px] font-semibold rounded-lg bg-background border border-border focus:outline-none focus:border-blue-500"
          >
            <option value="">Termin: Tümü</option>
            {(Object.keys(URGENCY_META) as UrgencyBucket[]).map((k) => (
              <option key={k} value={k}>
                {URGENCY_META[k].label}
              </option>
            ))}
          </select>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={clearAllFilters}
              title="Tüm filtreleri temizle"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/25 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <X size={12} />
              Temizle
            </button>
          )}

          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            title="SAP Verilerini Yenile"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-background hover:bg-muted text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw size={13} className={isFetching ? "animate-spin" : ""} />
            Yenile
          </button>
        </div>
      </div>

      {/* YÜKLENİYOR / HATA */}
      {isLoading ? (
        <div className="p-16 rounded-2xl bg-card border border-border text-center text-sm text-muted-foreground">
          SAP açık siparişleri ve örme iş yükü hesaplanıyor...
        </div>
      ) : isError ? (
        <div className="p-6 rounded-2xl bg-destructive/10 border border-destructive/30 text-destructive flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="font-bold flex items-center gap-2 text-sm">
              <AlertTriangle size={16} />
              SAP açık sipariş verisi alınamadı
            </div>
            <p className="text-xs opacity-90">
              {(error as any)?.response?.data?.message ||
                (error as any)?.message ||
                "Sunucu bağlantısı kontrol edilmelidir."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-4 py-2 rounded-xl bg-destructive text-white text-xs font-bold cursor-pointer shrink-0"
          >
            Tekrar Dene
          </button>
        </div>
      ) : (
        <>
          {/* 5 AKILLI KPI KARTI */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {/* KPI 1: Toplam İş Yükü */}
            <div className="p-4 rounded-2xl bg-card border border-border shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                <span>Toplam {METRIC_META[metric].label}</span>
                <BarChart3 size={14} className="text-blue-500" />
              </div>
              <div className="text-2xl font-black tracking-tight mt-1 tabular-nums">
                {numFmt.format(aggregated.totalValue)}{" "}
                <span className="text-xs font-bold text-muted-foreground">
                  {metricUnit}
                </span>
              </div>
              <div className="text-xs text-muted-foreground mt-1.5 flex items-center gap-1.5 flex-wrap">
                <strong>{filteredOrders.length}</strong> sipariş
                {metric !== "estHours" && aggregated.totalEstHours > 0 && (
                  <span>· ~{intFmt.format(aggregated.totalEstHours)} saat</span>
                )}
                {metric === "estHours" && (
                  <span>· {numFmt.format(aggregated.totalHedefGr)} gr</span>
                )}
              </div>
            </div>

            {/* KPI 2: Termin Riski (Tıklanabilir) */}
            <button
              type="button"
              onClick={() =>
                setUrgencyFilter((cur) => (cur === "overdue" ? "" : "overdue"))
              }
              className={`text-left p-4 rounded-2xl bg-card border shadow-xs transition-all cursor-pointer flex flex-col justify-between ${
                urgencyFilter === "overdue"
                  ? "border-rose-500 ring-2 ring-rose-500/25"
                  : "border-rose-500/30 hover:border-rose-500"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                <span>Termini Geçmiş</span>
                <Flame size={14} className="text-rose-500" />
              </div>
              <div className="text-2xl font-black tracking-tight mt-1 tabular-nums text-rose-600 dark:text-rose-400">
                {aggregated.overdueOrders}{" "}
                <span className="text-xs font-bold text-muted-foreground">sipariş</span>
              </div>
              <div className="text-xs text-muted-foreground mt-1.5">
                {numFmt.format(aggregated.overdueValue)} {metricUnit} ·{" "}
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  {aggregated.soonOrders} acil (0-7g)
                </span>
              </div>
            </button>

            {/* KPI 3: İşyerine Atanmış */}
            <div className="p-4 rounded-2xl bg-card border border-border shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                <span>İşyerine Atanmış</span>
                <Monitor size={14} className="text-emerald-500" />
              </div>
              <div className="text-2xl font-black tracking-tight mt-1 tabular-nums text-blue-600 dark:text-blue-400">
                {numFmt.format(aggregated.assignedValue)}{" "}
                <span className="text-xs font-bold text-muted-foreground">
                  {metricUnit}
                </span>
              </div>
              <div className="mt-1.5 space-y-1">
                <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-600"
                    style={{ width: `${Math.min(assignedPct, 100).toFixed(1)}%` }}
                  />
                </div>
                <div className="text-[11px] text-muted-foreground flex justify-between">
                  <span>%{numFmt.format(assignedPct)} eşleşti</span>
                  <span>
                    {aggregated.assigned.length} işyeri · {aggregated.setCount} set
                  </span>
                </div>
              </div>
            </div>

            {/* KPI 4: Atanmamış (Tıklanabilir) */}
            <button
              type="button"
              onClick={() => {
                if (aggregated.unassignedCount > 0) {
                  setSelectedWorkcenterKey(UNASSIGNED_KEY);
                  setSelectedSetFilter("ALL");
                }
              }}
              className="text-left p-4 rounded-2xl bg-card border border-amber-500/35 hover:border-amber-500 shadow-xs transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                <span>Tanım Bekleyen (Atanmamış)</span>
                <AlertTriangle size={14} className="text-amber-500" />
              </div>
              <div className="text-2xl font-black tracking-tight mt-1 tabular-nums text-amber-600 dark:text-amber-400">
                {numFmt.format(aggregated.unassignedValue)}{" "}
                <span className="text-xs font-bold text-muted-foreground">
                  {metricUnit}
                </span>
              </div>
              <div className="text-xs text-muted-foreground mt-1.5">
                %{numFmt.format(unassignedPct)} · {aggregated.unassignedCount} sipariş
                (tıkla ve tanımla)
              </div>
            </button>

            {/* KPI 5: En Yoğun Darboğaz */}
            <button
              type="button"
              onClick={() => {
                if (aggregated.assigned[0]) {
                  setSelectedWorkcenterKey(aggregated.assigned[0].key);
                  setSelectedSetFilter("ALL");
                }
              }}
              className="text-left p-4 rounded-2xl bg-card border border-border hover:border-blue-500/50 shadow-xs transition-all cursor-pointer col-span-2 lg:col-span-1 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                <span>En Yoğun İşyeri</span>
                <Cpu size={14} className="text-violet-500" />
              </div>
              <div className="text-2xl font-black font-mono tracking-tight mt-1">
                {aggregated.assigned[0]?.key || "-"}
              </div>
              <div className="text-xs text-muted-foreground mt-1.5 truncate">
                {aggregated.assigned[0] ? (
                  <>
                    <strong className="text-foreground">
                      {numFmt.format(aggregated.assigned[0].value)} {metricUnit}
                    </strong>{" "}
                    · {aggregated.assigned[0].count} sip. (
                    {aggregated.assigned[0].personels[0] || "-"})
                  </>
                ) : (
                  "Kayıt yok"
                )}
              </div>
            </button>
          </div>

          {/* 3 İNTERAKTİF RECHARTS ANALİTİK GRAFİĞİ */}
          <OrmeWorkloadCharts
            metricUnit={metricUnit}
            metricLabel={METRIC_META[metric].label}
            workcenterData={analyticsData.workcenterData}
            urgencyData={analyticsData.urgencyData}
            splitData={analyticsData.splitData}
            totalValue={aggregated.totalValue}
            selectedWcKey={selectedWorkcenterKey}
            activeUrgencyFilter={urgencyFilter}
            onSelectWorkcenter={(wcKey) => {
              setSelectedWorkcenterKey(wcKey);
              setSelectedSetFilter("ALL");
            }}
            onSelectUrgency={(bucket) =>
              setUrgencyFilter((cur) => (cur === bucket ? "" : bucket))
            }
          />

          {/* ÇALIŞMA ALANI: CANLI MASA SALONU vs SIRALI LİSTE + SAĞ DETAY PANELİ */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* SOL PANEL: CANLI MASA SALONU / SIRALI İŞYERİ LİSTESİ */}
            <section className="xl:col-span-6 rounded-2xl bg-card border border-border shadow-xs p-4 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
                    {viewMode === "desks" ? (
                      <LayoutGrid size={16} className="text-blue-500" />
                    ) : (
                      <List size={16} className="text-blue-500" />
                    )}
                    {viewMode === "desks"
                      ? "Canlı İşyeri Masa Doluluk Salonu"
                      : `İşyeri Bazında ${METRIC_META[metric].label}`}
                  </h2>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {viewMode === "desks"
                      ? "Kırmızı: gecikmiş · Turuncu: 0-7 gün acil · Mavi: normal takvim"
                      : "Büyükten küçüğe sıralı. Detay için bir işyerine tıklayın."}
                  </p>
                </div>

                {/* Görünüm Geçişi + Makine Şeması Modal Butonu */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMachineModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                  >
                    <Cpu size={13} />
                    Makine Şeması
                    {enrichedMachines.length > 0 && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-white/20 font-mono">
                        {activeMachineCount}/{enrichedMachines.length}
                      </span>
                    )}
                  </button>

                  <div className="inline-flex items-center p-0.5 rounded-xl bg-muted border border-border">
                    <button
                      type="button"
                      onClick={() => setViewMode("desks")}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        viewMode === "desks"
                          ? "bg-card text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <LayoutGrid size={13} />
                      Masalar
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("split")}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        viewMode === "split"
                          ? "bg-card text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <List size={13} />
                      Liste
                    </button>
                  </div>
                </div>
              </div>

              {/* Arama */}
              <div className="relative mb-3">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  type="text"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  placeholder="İşyeri (IY0023), makine, ekip, sipariş veya malzeme ara..."
                  className="w-full pl-9 pr-8 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500"
                />
                {listSearch && (
                  <button
                    type="button"
                    onClick={() => setListSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              {/* GÖRÜNÜM 1: CANLI İNTERNET KAFE MASA SALONU */}
              {viewMode === "desks" ? (
                <div className="max-h-[640px] overflow-y-auto custom-scrollbar pr-1">
                  {visibleWorkcenters.length === 0 ? (
                    <div className="py-12 text-center text-xs text-muted-foreground">
                      Eşleşen işyeri bulunamadı.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {visibleWorkcenters.map(({ w, rank }) => {
                        const isSelected = w.key === selectedWorkcenterKey;
                        const fillPct = Math.max(
                          (w.value / aggregated.maxWcValue) * 100,
                          4
                        );
                        const ledColor = w.isUnassigned
                          ? "bg-amber-500"
                          : w.overdueCount > 0
                            ? "bg-rose-500"
                            : w.soonCount > 0
                              ? "bg-amber-500"
                              : "bg-blue-500";
                        const barColor = w.isUnassigned
                          ? "bg-amber-500"
                          : w.overdueCount > 0
                            ? "bg-rose-500"
                            : w.soonCount > 0
                              ? "bg-amber-500"
                              : "bg-blue-600";

                        return (
                          <button
                            key={w.key}
                            type="button"
                            onClick={() => {
                              setSelectedWorkcenterKey(w.key);
                              setSelectedSetFilter("ALL");
                            }}
                            className={`text-left rounded-2xl border overflow-hidden transition-all cursor-pointer flex flex-col ${
                              isSelected
                                ? "bg-blue-500/6 border-blue-500 ring-2 ring-blue-500/35 shadow-md"
                                : "bg-background/60 border-border/80 hover:border-primary/50 hover:shadow-sm"
                            }`}
                          >
                            {/* Aciliyet LED Şeridi */}
                            <div className={`h-1.5 w-full ${ledColor}`} />

                            <div className="p-2.5 flex flex-col flex-1 gap-1.5">
                              {/* Üst Satır */}
                              <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-[10px] font-mono text-muted-foreground">
                                    {w.isUnassigned ? "!" : `#${rank}`}
                                  </span>
                                  <span
                                    className={`font-mono font-black text-xs truncate ${
                                      w.isUnassigned
                                        ? "text-amber-600 dark:text-amber-400"
                                        : "text-foreground"
                                    }`}
                                  >
                                    {w.isUnassigned ? "Atanmamış" : w.key}
                                  </span>
                                </div>
                                {w.overdueCount > 0 && (
                                  <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-rose-500/15 text-rose-600 dark:text-rose-400 shrink-0">
                                    {w.overdueCount} gecik.
                                  </span>
                                )}
                              </div>

                              {/* Büyük Yük Göstergesi */}
                              <div className="flex items-baseline justify-between gap-1">
                                <span className="text-base font-black font-mono tabular-nums tracking-tight">
                                  {numFmt.format(w.value)}
                                  <span className="text-[10px] font-bold text-muted-foreground ml-0.5">
                                    {metricUnit}
                                  </span>
                                </span>
                                {metric !== "estHours" && w.estHours > 0 && (
                                  <span className="text-[10px] font-bold text-violet-600 dark:text-violet-400 font-mono">
                                    ~{numFmt.format(w.estHours)}s
                                  </span>
                                )}
                              </div>

                              {/* Doluluk Çubuğu */}
                              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${barColor}`}
                                  style={{ width: `${fillPct.toFixed(1)}%` }}
                                />
                              </div>

                              {/* Makine & Ekip */}
                              <div className="text-[10px] text-muted-foreground flex items-center justify-between gap-1 pt-0.5">
                                <span className="font-mono truncate">
                                  {w.isUnassigned
                                    ? "Tanım gerekli"
                                    : w.machines[0]
                                      ? `M: ${w.machines[0]}`
                                      : "M: -"}
                                </span>
                                <span className="font-bold shrink-0">
                                  {w.personels[0] || "-"}
                                </span>
                              </div>

                              {/* Alt Satır: Sipariş & En Yakın Termin */}
                              <div className="mt-auto pt-1.5 border-t border-border/60 flex items-center justify-between text-[10px] text-muted-foreground">
                                <span>
                                  <strong className="text-foreground">{w.count}</strong>{" "}
                                  sip · {w.sets.length} set
                                </span>
                                <span
                                  className={`font-mono font-bold ${
                                    w.nearestDays !== null && w.nearestDays < 0
                                      ? "text-rose-500"
                                      : w.nearestDays !== null && w.nearestDays <= 3
                                        ? "text-amber-600 dark:text-amber-400"
                                        : ""
                                  }`}
                                >
                                  {w.nearestPlanBitis
                                    ? formatDateTR(w.nearestPlanBitis).slice(0, 5)
                                    : "-"}
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                /* GÖRÜNÜM 2: SIRALI BAR LİSTESİ */
                <div className="max-h-[640px] overflow-y-auto custom-scrollbar pr-1 space-y-1">
                  {visibleWorkcenters.length === 0 ? (
                    <div className="py-12 text-center text-xs text-muted-foreground">
                      Eşleşen işyeri bulunamadı.
                    </div>
                  ) : (
                    visibleWorkcenters.map(({ w, rank }) => {
                      const isSelected = w.key === selectedWorkcenterKey;
                      const pctWidth = Math.max(
                        (w.value / aggregated.maxWcValue) * 100,
                        2
                      );
                      return (
                        <button
                          key={w.key}
                          type="button"
                          onClick={() => {
                            setSelectedWorkcenterKey(w.key);
                            setSelectedSetFilter("ALL");
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-xl border transition-all cursor-pointer ${
                            isSelected
                              ? w.isUnassigned
                                ? "bg-amber-500/12 border-amber-500/60"
                                : "bg-blue-500/10 border-blue-500/60"
                              : "bg-transparent border-transparent hover:bg-muted/60"
                          }`}
                        >
                          <div className="grid grid-cols-[24px_92px_1fr_82px] items-center gap-2">
                            <span className="text-[11px] font-mono text-muted-foreground text-right">
                              {w.isUnassigned ? "–" : rank}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                {w.overdueCount > 0 && (
                                  <span
                                    title={`${w.overdueCount} gecikmiş sipariş`}
                                    className="w-2 h-2 rounded-full bg-rose-500 shrink-0"
                                  />
                                )}
                                <span
                                  className={`font-mono text-xs font-black truncate ${
                                    w.isUnassigned
                                      ? "text-amber-600 dark:text-amber-400"
                                      : "text-foreground"
                                  }`}
                                >
                                  {w.isUnassigned ? "Atanmamış" : w.key}
                                </span>
                              </div>
                              {!w.isUnassigned && (w.machines[0] || w.personels[0]) && (
                                <div className="text-[10px] text-muted-foreground truncate">
                                  {w.machines[0] ? `M:${w.machines[0]}` : ""}
                                  {w.machines[0] && w.personels[0] ? " · " : ""}
                                  {w.personels[0] || ""}
                                </div>
                              )}
                            </div>
                            <div className="h-4 rounded-md bg-muted overflow-hidden relative">
                              <div
                                className={`h-full rounded-md transition-all ${
                                  w.isUnassigned
                                    ? "bg-amber-500/85"
                                    : w.overdueCount > 0
                                      ? "bg-rose-500/85"
                                      : isSelected
                                        ? "bg-blue-600"
                                        : "bg-blue-500/80"
                                }`}
                                style={{ width: `${pctWidth.toFixed(1)}%` }}
                              />
                            </div>
                            <div className="text-right">
                              <div className="text-xs font-black font-mono tabular-nums">
                                {numFmt.format(w.value)}
                              </div>
                              <div className="text-[10px] text-muted-foreground">
                                {w.count} sip.
                                {metric !== "estHours" && w.estHours > 0
                                  ? ` · ${numFmt.format(w.estHours)}s`
                                  : ""}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </section>

            {/* SAĞ PANEL: SEÇİLİ İŞYERİ DETAYI */}
            <section className="xl:col-span-6 rounded-2xl bg-card border border-border shadow-xs p-4 flex flex-col space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-black uppercase tracking-tight">
                  Seçili İşyeri Detayı &amp; Sipariş Listesi
                </h2>
                <button
                  type="button"
                  onClick={openGrupSetModal}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border bg-background hover:bg-muted text-[11px] font-bold transition-colors cursor-pointer"
                >
                  <Layers size={13} className="text-blue-500" />
                  Gruplama &amp; Set Yönetimi
                </button>
              </div>

              {!activeWc ? (
                <div className="py-16 text-center text-xs text-muted-foreground">
                  Soldan bir işyeri masası seçin.
                </div>
              ) : (
                <>
                  {/* Özet Chip'ler */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-xl text-xs font-black font-mono ${
                        activeWc.isUnassigned
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                          : "bg-blue-600 text-white"
                      }`}
                    >
                      {activeWc.isUnassigned ? UNASSIGNED_LABEL : activeWc.key}
                    </span>

                    <span className="px-2.5 py-1 rounded-xl bg-muted border border-border text-xs">
                      <strong>
                        {numFmt.format(activeWc.value)} {metricUnit}
                      </strong>{" "}
                      <span className="text-muted-foreground">
                        (%
                        {numFmt.format(
                          aggregated.totalValue > 0
                            ? (activeWc.value / aggregated.totalValue) * 100
                            : 0
                        )}
                        )
                      </span>
                    </span>

                    <span className="px-2.5 py-1 rounded-xl bg-muted border border-border text-xs font-semibold">
                      {activeWc.sets.length} set · {activeWc.count} sipariş
                    </span>

                    {!activeWc.isUnassigned && activeWc.machines.length > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-700 dark:text-blue-300 text-xs font-mono font-bold">
                        <Cpu size={12} />
                        M: {activeWc.machines.join(" / ")}
                      </span>
                    )}

                    {!activeWc.isUnassigned && activeWc.personels.length > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                        <Users size={12} />
                        {activeWc.personels.join(", ")}
                      </span>
                    )}

                    {activeWc.estHours > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-violet-500/10 border border-violet-500/20 text-violet-700 dark:text-violet-300 text-xs font-bold">
                        <Clock size={12} />
                        ~{numFmt.format(activeWc.estHours)} saat
                      </span>
                    )}

                    {activeWc.overdueCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-bold">
                        <Flame size={12} />
                        {activeWc.overdueCount} gecikmiş
                      </span>
                    )}
                  </div>

                  {/* Set Bazlı Yatay Bar Dağılımı */}
                  {!activeWc.isUnassigned && activeWc.sets.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>Set dağılımı (filtrelemek için sete tıklayın)</span>
                        {selectedSetFilter !== "ALL" && (
                          <button
                            type="button"
                            onClick={() => setSelectedSetFilter("ALL")}
                            className="text-blue-600 dark:text-blue-400 font-bold hover:underline cursor-pointer"
                          >
                            Tüm Setler
                          </button>
                        )}
                      </div>
                      <div className="space-y-1">
                        {activeWc.sets.map((s) => {
                          const sMax = activeWc.sets[0]?.value || 1;
                          const sPctOfWc =
                            activeWc.value > 0 ? (s.value / activeWc.value) * 100 : 0;
                          const isSetActive = selectedSetFilter === s.key;
                          return (
                            <button
                              key={s.key}
                              type="button"
                              onClick={() =>
                                setSelectedSetFilter(isSetActive ? "ALL" : s.key)
                              }
                              className={`w-full grid grid-cols-[145px_1fr_140px] items-center gap-2 px-2 py-1 rounded-lg border text-left transition-colors cursor-pointer ${
                                isSetActive
                                  ? "bg-amber-500/12 border-amber-500/50"
                                  : "border-transparent hover:bg-muted/50"
                              }`}
                            >
                              <div className="truncate text-xs">
                                <span className="font-mono font-bold">
                                  {s.key === "(set yok)" ? "Set Yok" : `Set ${s.key}`}
                                </span>
                                {s.setAciklama && (
                                  <span className="text-[11px] text-muted-foreground ml-1">
                                    · {s.setAciklama}
                                  </span>
                                )}
                              </div>
                              <div className="h-3 rounded-md bg-muted overflow-hidden">
                                <div
                                  className="h-full rounded-md bg-amber-500"
                                  style={{
                                    width: `${Math.max((s.value / sMax) * 100, 3).toFixed(1)}%`,
                                  }}
                                />
                              </div>
                              <div className="text-right text-xs tabular-nums">
                                <strong className="font-bold">
                                  {numFmt.format(s.value)}
                                </strong>{" "}
                                <span className="text-[11px] text-muted-foreground">
                                  (%{numFmt.format(sPctOfWc)} · {s.count})
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Sipariş Numaraları Kutusu */}
                  <div className="p-2.5 rounded-xl bg-muted/40 border border-border flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-muted-foreground mb-0.5">
                        Sipariş Numaraları ({activeOrderNumbers.length})
                      </div>
                      <div className="text-xs font-mono leading-relaxed break-all text-foreground/90">
                        {activeOrderNumbers.join(", ") || "-"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyOrders}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      {copiedOrders ? (
                        <>
                          <Check size={12} className="text-emerald-500" />
                          Kopyalandı
                        </>
                      ) : (
                        <>
                          <Copy size={12} />
                          Kopyala
                        </>
                      )}
                    </button>
                  </div>

                  {/* Atanmamış Uyarı Şeridi */}
                  {activeWc.isUnassigned && (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                      <AlertTriangle size={15} className="shrink-0" />
                      <span>
                        Bu siparişlerin YZ kodları <code>dbo.orme_tablo</code> içinde henüz tanımlı değil.{" "}
                        <strong>+ Tanımla</strong> ile doğrudan işyeri ve set atayabilirsiniz.
                      </span>
                    </div>
                  )}

                  {/* Set Bazında Gruplanmış Sipariş Tablosu */}
                  <div className="max-h-[420px] overflow-auto custom-scrollbar rounded-xl border border-border">
                    <table className="w-full text-xs border-collapse">
                      <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs border-b border-border text-[11px] text-muted-foreground">
                        <tr>
                          <th className="text-left font-bold px-2.5 py-2">Sipariş</th>
                          <th className="text-left font-bold px-2.5 py-2">
                            Malzeme &amp; Açıklama
                          </th>
                          <th className="text-left font-bold px-2.5 py-2 whitespace-nowrap">
                            Termin
                          </th>
                          <th className="text-right font-bold px-2.5 py-2 whitespace-nowrap">
                            Hedef
                          </th>
                          <th className="text-right font-bold px-2.5 py-2 whitespace-nowrap">
                            Kalan
                          </th>
                          <th className="text-right font-bold px-2.5 py-2 whitespace-nowrap">
                            Süre
                          </th>
                          {activeWc.isUnassigned && (
                            <th className="text-right font-bold px-2.5 py-2">
                              İşlem
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {activeDetailSets.map((s) => (
                          <Fragment key={s.key}>
                            <tr className="bg-amber-500/10 font-bold text-foreground">
                              <td
                                colSpan={activeWc.isUnassigned ? 7 : 6}
                                className="px-2.5 py-1.5 text-[11px]"
                              >
                                <span className="font-mono">
                                  {s.key === "(set yok)" ? "Set Yok" : `Set ${s.key}`}
                                </span>
                                {s.setAciklama ? ` · ${s.setAciklama}` : ""} ·{" "}
                                {numFmt.format(s.value)} {metricUnit} · {s.count} sipariş
                              </td>
                            </tr>
                            {s.orders.map((o) => {
                              const days = getDaysUntil(o.planBitis);
                              const bucket = getUrgencyBucket(o.planBitis);
                              const estH = getOrderEstHours(o);
                              return (
                                <tr
                                  key={`${o.siparisNo}-${o.sapIsyeri}`}
                                  className="hover:bg-muted/40 transition-colors"
                                >
                                  <td className="px-2.5 py-2 font-mono font-bold whitespace-nowrap align-top">
                                    {o.siparisNo}
                                  </td>
                                  <td className="px-2.5 py-2 align-top">
                                    <div className="font-mono font-bold text-blue-600 dark:text-blue-400">
                                      {o.malzeme}
                                    </div>
                                    <div className="font-medium leading-snug">
                                      {o.malzemeTanimi || "-"}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground mt-0.5">
                                      {o.doluIsyerleri || o.sapIsyeriAdi}
                                      {o.musteri ? ` · ${o.musteri}` : ""}
                                    </div>
                                  </td>
                                  <td className="px-2.5 py-2 whitespace-nowrap align-top">
                                    <div className="font-mono text-[11px] flex items-center gap-1">
                                      <Calendar size={11} className="opacity-60" />
                                      {formatDateTR(o.planBitis)}
                                    </div>
                                    {days !== null && (
                                      <span
                                        className={`inline-block mt-0.5 px-1.5 py-0.2 rounded border text-[10px] font-bold ${URGENCY_META[bucket].badge}`}
                                      >
                                        {days < 0
                                          ? `${Math.abs(days)}g gecikti`
                                          : days === 0
                                            ? "Bugün"
                                            : `${days}g kaldı`}
                                      </span>
                                    )}
                                  </td>
                                  <td
                                    className={`px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap align-top ${
                                      metric === "hedef" ? "font-black" : ""
                                    }`}
                                  >
                                    {numFmt.format(o.hedef)}
                                  </td>
                                  <td
                                    className={`px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap align-top ${
                                      metric === "kalan"
                                        ? "font-black text-blue-600 dark:text-blue-400"
                                        : "text-muted-foreground"
                                    }`}
                                  >
                                    {numFmt.format(o.kalan)}
                                  </td>
                                  <td className="px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap align-top text-muted-foreground">
                                    {estH > 0 ? `${numFmt.format(estH)}s` : "-"}
                                  </td>
                                  {activeWc.isUnassigned && (
                                    <td className="px-2.5 py-2 text-right whitespace-nowrap align-top">
                                      <button
                                        type="button"
                                        onClick={() => handleOpenQuickAssign(o)}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
                                      >
                                        <Plus size={11} />
                                        Tanımla
                                      </button>
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          </div>

          {/* ALT PANEL: RECHARTS EN YÜKSEK İŞ YÜKLÜ 10 SET */}
          <TopSetsBarChart
            data={aggregated.top10Sets}
            metricUnit={metricUnit}
            metricLabel={METRIC_META[metric].label}
            selectedWcKey={selectedWorkcenterKey}
            selectedSetKey={selectedSetFilter}
            onSelectSet={(wcKey, setKey) => {
              setSelectedWorkcenterKey(wcKey);
              setSelectedSetFilter(setKey);
            }}
          />

          <p className="text-[11px] text-muted-foreground px-1">
            Kaynak: <code>MDSSAP.dbo.SAP_AcikSiparis</code> (Aktif = 1) ×{" "}
            <code>MDSN.dbo.orme_tablo</code>. Tahmini süreler{" "}
            <code>orme_suresi_dk_1000gr</code> değeri tanımlı YZ kayıtlarından hesaplanır.
          </p>
        </>
      )}

      {/* 347 MAKİNE DOLULUK ŞEMASI MODALI */}
      <OrmeMachineSchemaModal
        open={machineModalOpen}
        onClose={() => setMachineModalOpen(false)}
        machines={enrichedMachines}
        metricUnit={metricUnit}
        metricLabel={METRIC_META[metric].label}
        isFetching={isFetching}
        onRefresh={() => refetch()}
        onOpenGrupModal={openGrupSetModal}
      />

      {/* HIZLI TANIMLAMA MODALI (ATANMAMIŞ YZ -> dbo.orme_tablo) */}
      {assignForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-muted/30">
              <div className="flex items-center gap-2">
                <Package size={16} className="text-blue-500" />
                <h3 className="text-sm font-black uppercase tracking-tight">
                  Örme Tablosuna Tanımla ({assignForm.kod})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAssignForm(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                quickAssignMutation.mutate(assignForm);
              }}
              className="p-5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                    YZ Kodu *
                  </label>
                  <input
                    type="text"
                    required
                    value={assignForm.kod}
                    onChange={(e) =>
                      setAssignForm({
                        ...assignForm,
                        kod: e.target.value.toUpperCase(),
                      })
                    }
                    className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                    Eski Kod
                  </label>
                  <input
                    type="text"
                    value={assignForm.eskiKod}
                    onChange={(e) =>
                      setAssignForm({ ...assignForm, eskiKod: e.target.value })
                    }
                    placeholder="Opsiyonel"
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                  Malzeme Açıklaması
                </label>
                <input
                  type="text"
                  value={assignForm.malzemeAciklamasi}
                  onChange={(e) =>
                    setAssignForm({
                      ...assignForm,
                      malzemeAciklamasi: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                    İşyeri No *
                  </label>
                  <input
                    type="text"
                    required
                    list="quick-isyeri-list"
                    value={assignForm.isyeriNo}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      const found = masterLookup.byIsyeri.get(val);
                      setAssignForm({
                        ...assignForm,
                        isyeriNo: val,
                        makineNo: found ? found.makineNo : assignForm.makineNo,
                        personel: found ? found.personel : assignForm.personel,
                        grupAdi: found ? found.grupAdi : assignForm.grupAdi,
                      });
                    }}
                    placeholder="örn. IY0004"
                    className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                    Makine No
                  </label>
                  <input
                    type="text"
                    value={assignForm.makineNo}
                    onChange={(e) =>
                      setAssignForm({ ...assignForm, makineNo: e.target.value })
                    }
                    placeholder="örn. 55-56"
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                    Yeni Set No
                  </label>
                  <input
                    type="number"
                    value={assignForm.yeniSetNo}
                    onChange={(e) =>
                      setAssignForm({ ...assignForm, yeniSetNo: e.target.value })
                    }
                    placeholder="örn. 230"
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                    Yeni Set Açıklama
                  </label>
                  <input
                    type="text"
                    value={assignForm.yeniSetAciklama}
                    onChange={(e) =>
                      setAssignForm({
                        ...assignForm,
                        yeniSetAciklama: e.target.value,
                      })
                    }
                    placeholder="örn. İçi Boş Ezme Tondo 60"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                    Personel
                  </label>
                  <input
                    type="text"
                    list="quick-personel-list"
                    value={assignForm.personel}
                    onChange={(e) =>
                      setAssignForm({ ...assignForm, personel: e.target.value })
                    }
                    placeholder="örn. HY"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                    Örme Süresi (dk/1000gr)
                  </label>
                  <input
                    type="text"
                    value={assignForm.ormeSuresiDk1000gr}
                    onChange={(e) =>
                      setAssignForm({
                        ...assignForm,
                        ormeSuresiDk1000gr: e.target.value.replace(",", "."),
                      })
                    }
                    placeholder="örn. 240"
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <datalist id="quick-isyeri-list">
                {masterLookup.isyeris.map((i) => (
                  <option key={i} value={i} />
                ))}
              </datalist>
              <datalist id="quick-personel-list">
                {masterLookup.personels.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setAssignForm(null)}
                  className="px-4 py-2 rounded-xl border border-border text-xs font-bold hover:bg-muted cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={quickAssignMutation.isPending}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {quickAssignMutation.isPending
                    ? "Kaydediliyor..."
                    : "Kaydet & Eşleştir"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
