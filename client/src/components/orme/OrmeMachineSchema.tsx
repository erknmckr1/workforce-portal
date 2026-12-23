import { useState, useMemo, useEffect } from "react";
import {
  Cpu,
  Flame,
  Clock,
  Calendar,
  Copy,
  Check,
  Layers,
  Info,
  CheckCircle2,
  CircleDashed,
  ArrowUpDown,
  Search,
  X,
  RefreshCw,
  PanelRightClose,
} from "lucide-react";
import { toast } from "sonner";

export interface MachineCatalogItem {
  machineNo: string;
  isyeriNos: string[];
  personels: string[];
  setSummaries: string[];
  totalDefinedYz: number;
  isMultiMachineGroup: boolean;
  groupMachines: string[];
}

export interface MachineOrderItem {
  siparisNo: string;
  sapIsyeri: string;
  sapIsyeriAdi: string;
  malzeme: string;
  malzemeTanimi: string;
  musteri: string;
  planBitis: string | null;
  hedef: number;
  kalan: number;
  isyeriBakiye: number;
  doluIsyerleri: string;
  ormeIsyeriNo: string | null;
  makineNo: string | null;
  yeniSetNo: number | null;
  yeniSetAciklama: string | null;
  ormeSuresiDk1000gr: number | null;
}

export interface EnrichedMachine extends MachineCatalogItem {
  status: "idle" | "active" | "overdue";
  orders: MachineOrderItem[];
  totalValue: number;
  totalHedef: number;
  totalKalan: number;
  totalBakiye: number;
  estHours: number;
  overdueCount: number;
  nearestPlanBitis: string | null;
  nearestDays: number | null;
}

type StatusFilter = "all" | "active" | "overdue" | "idle";
type SortMode = "number" | "active_first";

const numFmt = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });

function compactVal(v: number): string {
  if (v >= 1000) return `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k`;
  return numFmt.format(v);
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

function getDaysUntil(val: string | null | undefined): number | null {
  if (!val) return null;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

interface OrmeMachineSchemaModalProps {
  open: boolean;
  onClose: () => void;
  machines: EnrichedMachine[];
  metricUnit: string;
  metricLabel: string;
  isFetching?: boolean;
  onRefresh?: () => void;
  onOpenGrupModal: () => void;
}

export function OrmeMachineSchemaModal({
  open,
  onClose,
  machines,
  metricUnit,
  metricLabel,
  isFetching = false,
  onRefresh,
  onOpenGrupModal,
}: OrmeMachineSchemaModalProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortMode, setSortMode] = useState<SortMode>("number");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedMachineNo, setSelectedMachineNo] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // ESC ile önce detay panelini, sonra modalı kapat
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (selectedMachineNo) {
          setSelectedMachineNo(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, selectedMachineNo, onClose]);

  const stats = useMemo(() => {
    let active = 0;
    let overdue = 0;
    let idle = 0;
    for (const m of machines) {
      if (m.status === "idle") {
        idle++;
      } else {
        active++;
        if (m.status === "overdue") overdue++;
      }
    }
    const occupancyPct = machines.length > 0 ? (active / machines.length) * 100 : 0;
    return { total: machines.length, active, overdue, idle, occupancyPct };
  }, [machines]);

  const filteredMachines = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("tr-TR");
    const list = machines.filter((m) => {
      if (statusFilter === "active" && m.status === "idle") return false;
      if (statusFilter === "overdue" && m.status !== "overdue") return false;
      if (statusFilter === "idle" && m.status !== "idle") return false;

      if (!q) return true;
      if (m.machineNo.toLocaleLowerCase("tr-TR").includes(q)) return true;
      if (m.isyeriNos.some((iy) => iy.toLocaleLowerCase("tr-TR").includes(q)))
        return true;
      if (m.setSummaries.some((s) => s.toLocaleLowerCase("tr-TR").includes(q)))
        return true;
      return m.orders.some(
        (o) =>
          o.siparisNo.toLocaleLowerCase("tr-TR").includes(q) ||
          o.malzeme.toLocaleLowerCase("tr-TR").includes(q) ||
          o.malzemeTanimi.toLocaleLowerCase("tr-TR").includes(q)
      );
    });

    if (sortMode === "active_first") {
      return [...list].sort((a, b) => {
        const rank = (s: EnrichedMachine["status"]) =>
          s === "overdue" ? 0 : s === "active" ? 1 : 2;
        const rd = rank(a.status) - rank(b.status);
        if (rd !== 0) return rd;
        if (b.totalValue !== a.totalValue) return b.totalValue - a.totalValue;
        return Number(a.machineNo) - Number(b.machineNo);
      });
    }

    return list;
  }, [machines, statusFilter, sortMode, searchQuery]);

  const activeMachine = useMemo(
    () => machines.find((m) => m.machineNo === selectedMachineNo) || null,
    [machines, selectedMachineNo]
  );

  if (!open) return null;

  const orderNums = activeMachine
    ? activeMachine.orders.map((o) => o.siparisNo).filter(Boolean)
    : [];

  const handleCopyOrders = async () => {
    if (!orderNums.length) return;
    try {
      await navigator.clipboard.writeText(orderNums.join(", "));
      setCopied(true);
      toast.success(`${orderNums.length} sipariş numarası kopyalandı.`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Kopyalama başarısız.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-2 sm:p-3 animate-in fade-in duration-150">
      <div className="w-[98vw] max-w-[1780px] h-[94vh] bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* MODAL ÜST BAR */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-border bg-muted/30 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 shrink-0">
              <Cpu size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black uppercase tracking-tight">
                  Canlı Makine Doluluk Şeması
                </h2>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                  {stats.active} Aktif
                </span>
                {stats.overdue > 0 && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-400 border border-rose-500/25">
                    {stats.overdue} Termin Riskli
                  </span>
                )}
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-muted text-muted-foreground border border-border">
                  {stats.idle} Boş · %{numFmt.format(stats.occupancyPct)} Doluluk
                </span>
              </div>
              <p className="text-xs text-muted-foreground truncate">
                Yeşil: SAP&apos;ta açık siparişi var · Kırmızı kenar: gecikmiş sipariş · Gri: boş — ne örüldüğünü görmek için bir makineye tıklayın ({metricLabel})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={isFetching}
                title="SAP Verilerini Yenile"
                className="p-2 rounded-xl border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={16} className={isFetching ? "animate-spin" : ""} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Kapat (ESC)"
              className="p-2 rounded-xl border border-border bg-background hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 text-muted-foreground transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* FİLTRE & DOLULUK ŞERİDİ */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-border bg-background/60 shrink-0 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            {/* Arama */}
            <div className="relative w-full sm:w-72">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Makine No (49, 296), işyeri, set, sipariş ara..."
                className="w-full pl-9 pr-7 py-1.5 text-xs rounded-xl bg-card border border-border focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Durum Filtreleri */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setStatusFilter("all")}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  statusFilter === "all"
                    ? "bg-foreground text-background border-foreground"
                    : "bg-card text-muted-foreground border-border hover:text-foreground"
                }`}
              >
                Tümü ({stats.total})
              </button>
              <button
                type="button"
                onClick={() =>
                  setStatusFilter((c) => (c === "active" ? "all" : "active"))
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  statusFilter === "active"
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                Aktif ({stats.active})
              </button>
              <button
                type="button"
                onClick={() =>
                  setStatusFilter((c) => (c === "overdue" ? "all" : "overdue"))
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  statusFilter === "overdue"
                    ? "bg-rose-600 text-white border-rose-600"
                    : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30"
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                Termin Riskli ({stats.overdue})
              </button>
              <button
                type="button"
                onClick={() =>
                  setStatusFilter((c) => (c === "idle" ? "all" : "idle"))
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  statusFilter === "idle"
                    ? "bg-slate-600 text-white border-slate-600"
                    : "bg-muted text-muted-foreground border-border hover:text-foreground"
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-slate-400" />
                Boş ({stats.idle})
              </button>
            </div>
          </div>

          {/* Sağ: Doluluk Barı + Sıralama */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden lg:flex items-center gap-2 text-xs text-muted-foreground">
              <div className="w-32 h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${Math.min(stats.occupancyPct, 100).toFixed(1)}%` }}
                />
              </div>
              <span className="font-mono font-bold text-foreground">
                %{numFmt.format(stats.occupancyPct)}
              </span>
            </div>

            <button
              type="button"
              onClick={() =>
                setSortMode((m) => (m === "number" ? "active_first" : "number"))
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-card hover:bg-muted text-xs font-bold cursor-pointer"
            >
              <ArrowUpDown size={13} />
              {sortMode === "number" ? "Sıra: No (1→555)" : "Sıra: Önce Aktifler"}
            </button>
          </div>
        </div>

        {/* ANA GÖVDE: 347 MAKİNE ŞEMASI + SAĞDAN AÇILAN DETAY ÇEKMECESİ */}
        <div className="flex-1 flex min-h-0 overflow-hidden bg-muted/20">
          {/* MAKİNE ŞEMASI WALLBOARD */}
          <div className="flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-4">
            {filteredMachines.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-muted-foreground gap-2">
                <Cpu size={36} className="opacity-25" />
                <p className="text-sm font-medium">
                  Filtreyle eşleşen makine bulunamadı.
                </p>
              </div>
            ) : (
              <div
                className={`grid gap-2 ${
                  activeMachine
                    ? "grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7"
                    : "grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12 2xl:grid-cols-14"
                }`}
              >
                {filteredMachines.map((m) => {
                  const isSelected = m.machineNo === selectedMachineNo;
                  const isIdle = m.status === "idle";
                  const isOverdue = m.status === "overdue";

                  const tileClass = isIdle
                    ? "bg-card/60 border-border/70 text-muted-foreground hover:bg-card hover:border-border"
                    : isOverdue
                      ? "bg-emerald-500/14 border-rose-500 text-foreground shadow-sm hover:bg-emerald-500/20"
                      : "bg-emerald-500/14 border-emerald-500/60 text-foreground shadow-sm hover:bg-emerald-500/22";

                  return (
                    <button
                      key={m.machineNo}
                      type="button"
                      onClick={() =>
                        setSelectedMachineNo((cur) =>
                          cur === m.machineNo ? null : m.machineNo
                        )
                      }
                      title={
                        isIdle
                          ? `Makine #${m.machineNo} — Boş (${m.isyeriNos.join(", ")})`
                          : `Makine #${m.machineNo} — ${m.orders.length} sipariş · ${numFmt.format(m.totalValue)} ${metricUnit}${m.isMultiMachineGroup ? ` (Ortak Grup: ${m.groupMachines.join("-")})` : ""}`
                      }
                      className={`relative rounded-xl border p-2 text-left transition-all cursor-pointer flex flex-col justify-between min-h-[78px] ${tileClass} ${
                        isSelected
                          ? "ring-2 ring-blue-500 ring-offset-2 ring-offset-background scale-[1.03] z-10"
                          : ""
                      }`}
                    >
                      {/* Üst Satır: LED + Makine No + Grup Rozeti */}
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isIdle
                                ? "bg-slate-400/60"
                                : isOverdue
                                  ? "bg-rose-500 animate-pulse"
                                  : "bg-emerald-500 animate-pulse"
                            }`}
                          />
                          <span className="font-mono font-black text-xs tracking-tight truncate">
                            M{m.machineNo}
                          </span>
                        </div>
                        {m.isMultiMachineGroup && (
                          <span
                            className="text-[9px] font-black px-1 rounded bg-blue-500/15 text-blue-600 dark:text-blue-400 shrink-0"
                            title={`Ortak Makine Grubu: ${m.groupMachines.join("-")}`}
                          >
                            {m.groupMachines.length}M
                          </span>
                        )}
                      </div>

                      {/* Orta: Yük veya Boş */}
                      {isIdle ? (
                        <div className="text-[10px] font-semibold opacity-60 my-0.5">
                          Boş
                        </div>
                      ) : (
                        <div className="my-0.5">
                          <div className="font-mono font-black text-[11px] leading-tight text-emerald-700 dark:text-emerald-300 tabular-nums">
                            {compactVal(m.totalValue)}{" "}
                            <span className="text-[9px] font-bold opacity-80">
                              {metricUnit}
                            </span>
                          </div>
                          <div className="text-[9px] font-bold text-muted-foreground leading-tight">
                            {m.orders.length} sip.
                            {isOverdue && (
                              <span className="text-rose-500 ml-1">
                                · {m.overdueCount}!
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Alt: İşyeri No */}
                      <div className="text-[9px] font-mono opacity-75 truncate">
                        {m.isyeriNos[0] || "-"}
                        {m.isyeriNos.length > 1 ? `+${m.isyeriNos.length - 1}` : ""}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* SAĞDAN AÇILAN MAKİNE DETAY ÇEKMECESİ */}
          {activeMachine && (
            <section className="w-full md:w-[540px] lg:w-[640px] xl:w-[720px] shrink-0 border-l border-border bg-card flex flex-col min-h-0 shadow-2xl animate-in slide-in-from-right-4 duration-150">
              {/* Detay Üst Bar */}
              <div className="p-4 border-b border-border bg-muted/25 shrink-0 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-sm font-black font-mono ${
                        activeMachine.status === "idle"
                          ? "bg-muted text-foreground border border-border"
                          : activeMachine.status === "overdue"
                            ? "bg-rose-600 text-white"
                            : "bg-emerald-600 text-white"
                      }`}
                    >
                      <Cpu size={14} />
                      MAKİNE #{activeMachine.machineNo}
                    </span>

                    {activeMachine.status === "idle" ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-muted border border-border text-xs font-bold text-muted-foreground">
                        <CircleDashed size={13} />
                        Boş / Müsait
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                        <CheckCircle2 size={13} />
                        Aktif — {activeMachine.orders.length} Sipariş
                      </span>
                    )}

                    {activeMachine.overdueCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold">
                        <Flame size={12} />
                        {activeMachine.overdueCount} gecikmiş
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedMachineNo(null)}
                    title="Detay Panelini Kapat"
                    className="p-1.5 rounded-lg border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
                  >
                    <PanelRightClose size={16} />
                  </button>
                </div>

                {/* Meta Rozetler */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-muted border border-border font-mono font-bold">
                    İşyeri: {activeMachine.isyeriNos.join(", ") || "-"}
                  </span>
                  {activeMachine.status !== "idle" && (
                    <span className="px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-700 dark:text-blue-300 font-mono font-bold">
                      {numFmt.format(activeMachine.totalValue)} {metricUnit}
                    </span>
                  )}
                  {activeMachine.estHours > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-500/10 border border-violet-500/20 text-violet-700 dark:text-violet-300 font-bold">
                      <Clock size={12} />
                      ~{numFmt.format(activeMachine.estHours)} saat
                      {activeMachine.isMultiMachineGroup &&
                      activeMachine.groupMachines.length > 1
                        ? ` (${activeMachine.groupMachines.length} makinede ~${numFmt.format(activeMachine.estHours / activeMachine.groupMachines.length)}s/mak)`
                        : ""}
                    </span>
                  )}
                </div>

                {/* Ortak Makine Grubu Uyarısı */}
                {activeMachine.isMultiMachineGroup &&
                  activeMachine.groupMachines.length > 1 && (
                    <div className="p-2.5 rounded-xl bg-blue-500/8 border border-blue-500/25 text-xs flex flex-wrap items-center gap-2">
                      <Info size={14} className="text-blue-500 shrink-0" />
                      <span className="text-muted-foreground">
                        <strong className="text-foreground">Ortak Grup:</strong>{" "}
                        Siparişler şu makinelerde paylaşılır:
                      </span>
                      <div className="flex items-center gap-1 flex-wrap">
                        {activeMachine.groupMachines.map((gm) => (
                          <button
                            key={gm}
                            type="button"
                            onClick={() => setSelectedMachineNo(gm)}
                            className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-bold border transition-colors cursor-pointer ${
                              gm === activeMachine.machineNo
                                ? "bg-blue-600 text-white border-blue-600"
                                : "bg-card text-foreground border-border hover:border-blue-500"
                            }`}
                          >
                            M{gm}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
              </div>

              {/* Detay Gövde */}
              <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-3.5 bg-background/50">
                {activeMachine.status === "idle" ? (
                  <div className="p-5 rounded-2xl bg-card border border-border space-y-3">
                    <div className="text-sm font-bold text-foreground">
                      Bu makinede şu an açık SAP siparişi bulunmuyor.
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      <strong>Makine #{activeMachine.machineNo}</strong> (
                      <code>{activeMachine.isyeriNos.join(", ")}</code>) için örme
                      tablosunda <strong>{activeMachine.totalDefinedYz}</strong> adet YZ
                      kodu tanımlıdır.
                    </p>

                    {activeMachine.setSummaries.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                          Bu Makinede Örülebilen Setler
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {activeMachine.setSummaries.map((s) => (
                            <span
                              key={s}
                              className="px-2.5 py-1 rounded-lg bg-muted border border-border text-xs font-semibold"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenGrupModal();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <Layers size={13} />
                        Gruplama &amp; Set Yönetiminde İncele
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Sipariş No Kopyala */}
                    <div className="p-2.5 rounded-xl bg-card border border-border flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-muted-foreground mb-0.5">
                          Makinedeki Siparişler ({orderNums.length})
                        </div>
                        <div className="text-xs font-mono leading-relaxed break-all text-foreground/90">
                          {orderNums.join(", ")}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyOrders}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-[11px] font-bold shrink-0 cursor-pointer"
                      >
                        {copied ? (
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

                    {/* Makinede Örülen Siparişler Tablosu */}
                    <div className="rounded-xl border border-border bg-card overflow-hidden">
                      <table className="w-full text-xs border-collapse">
                        <thead className="bg-muted/70 border-b border-border text-[11px] text-muted-foreground">
                          <tr>
                            <th className="text-left font-bold px-2.5 py-2">Sipariş</th>
                            <th className="text-left font-bold px-2.5 py-2">
                              Örülen Ürün / Set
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
                              Bakiye
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {activeMachine.orders.map((o) => {
                            const days = getDaysUntil(o.planBitis);
                            const overdue = days !== null && days < 0;
                            return (
                              <tr
                                key={`${o.siparisNo}-${o.sapIsyeri}`}
                                className="hover:bg-muted/40 transition-colors"
                              >
                                <td className="px-2.5 py-2 font-mono font-bold whitespace-nowrap align-top">
                                  {o.siparisNo}
                                </td>
                                <td className="px-2.5 py-2 align-top">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                                      {o.malzeme}
                                    </span>
                                    {o.yeniSetNo !== null && (
                                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                        Set {o.yeniSetNo}
                                        {o.yeniSetAciklama
                                          ? ` · ${o.yeniSetAciklama}`
                                          : ""}
                                      </span>
                                    )}
                                  </div>
                                  <div className="font-medium leading-snug mt-0.5">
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
                                      className={`inline-block mt-0.5 px-1.5 py-0.2 rounded border text-[10px] font-bold ${
                                        overdue
                                          ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30"
                                          : days <= 7
                                            ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                                            : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                                      }`}
                                    >
                                      {days < 0
                                        ? `${Math.abs(days)}g gecikti`
                                        : days === 0
                                          ? "Bugün"
                                          : `${days}g kaldı`}
                                    </span>
                                  )}
                                </td>
                                <td className="px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap align-top font-bold">
                                  {numFmt.format(o.hedef)}
                                </td>
                                <td className="px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap align-top text-muted-foreground">
                                  {numFmt.format(o.kalan)}
                                </td>
                                <td className="px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap align-top text-muted-foreground">
                                  {numFmt.format(o.isyeriBakiye)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
