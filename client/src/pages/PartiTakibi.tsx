import { useState, useRef, useEffect } from "react";
import {
  Layers,
  Play,
  Square,
  RotateCcw,
  Barcode,
  Hash,
  Activity,
  Clock,
  Scan,
  Lock,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import apiClient from "@/lib/api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import DataTable, { type DataTableColumn } from "@/components/common/DataTable";
import { STAGES, getStageById } from "@/components/parti/types";
import { useDebounce } from "@/hooks/useDebounce";

interface OperatorData {
  id_dec: string;
  name: string;
  surname: string;
  photo_url?: string | null;
  isOnBreak?: boolean;
}

interface PartiLogItem {
  id: number;
  parti_no: string;
  alt_parti: string;
  islem_id: string;
  islem_label: string | null;
  action_type: number | string;
  action_label: string | null;
  operator_id: string;
  operator_name: string | null;
  record_date: string;
  createdAt: string;
}

interface SubPartyStageState {
  islemId: string;
  key: string;
  label: string;
  status: "EMPTY" | "IN_PROGRESS" | "COMPLETED";
  isActive: boolean;
  isCompleted: boolean;
  isLocked: boolean;
  lockedReason: string | null;
  canStart: boolean;
  canFinish: boolean;
  startCount: number;
  endCount: number;
}

interface PartiStageStatusResponse {
  parti_no: string;
  alt_parti: string;
  stages: Record<string, SubPartyStageState>;
}

const ISLEMLER = [
  { id: "1", label: "Tambır" },
  { id: "2", label: "Çt1" },
  { id: "3", label: "Kurutma" },
  { id: "4", label: "Eritme" },
];

export const PARTI_ACTION_TYPES = {
  BASLA: 1,
  BITIR: 2,
  DURDUR: 3,
  IPTAL: 4,
} as const;

const PARTI_COLUMNS: DataTableColumn<PartiLogItem>[] = [
  { header: "Tarih", width: "95px" },
  { header: "Saat", width: "80px" },
  { header: "Operatör" },
  { header: "Parti No", width: "110px" },
  { header: "Alt Parti", width: "95px" },
  { header: "İşlem", width: "110px" },
  { header: "Durum", align: "right", width: "120px" },
];

export default function PartiTakibi() {
  const queryClient = useQueryClient();

  // Form State
  const [operatorInput, setOperatorInput] = useState("");
  const [operator, setOperator] = useState<OperatorData | null>(null);
  const [isFetchingOperator, setIsFetchingOperator] = useState(false);

  const [partiNo, setPartiNo] = useState("");
  const [altParti, setAltParti] = useState("");
  const [selectedIslem, setSelectedIslem] = useState<string | null>(null);

  // Pagination State
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  // Refs
  const operatorInputRef = useRef<HTMLInputElement>(null);
  const partiInputRef = useRef<HTMLInputElement>(null);

  // İlk yüklemede Operatör ID'ye odaklan
  useEffect(() => {
    operatorInputRef.current?.focus();
  }, []);

  // 1. React Query: Parti Loglarını Sayfalı Çekme
  const {
    data: logsResponse,
    isLoading: isLoadingLogs,
    isFetching: isFetchingLogs,
    refetch: refetchLogs,
  } = useQuery({
    queryKey: ["partiLogs", page, limit],
    queryFn: async () => {
      const res = await apiClient.get("/mes/parti-logs", {
        params: { page, limit },
      });
      return res.data as {
        totalCount: number;
        totalPages: number;
        currentPage: number;
        limit: number;
        data: PartiLogItem[];
      };
    },
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30, // 30 saniye boyunca taze kabul et
  });

  const logs = logsResponse?.data || [];
  const totalCount = logsResponse?.totalCount || 0;
  const totalPages = logsResponse?.totalPages || 1;

  // 1.5 Seçili (parti_no, alt_parti) için aşama durumları & sıra kilitleri
  const trimmedPartiNo = partiNo.trim();
  const debouncedPartiNo = useDebounce(trimmedPartiNo, 250);
  const canQueryStageStatus = !!operator && debouncedPartiNo.length > 0 && altParti.trim().length > 0;

  const {
    data: stageStatusData,
    isLoading: isLoadingStageStatus,
    isFetching: isFetchingStageStatus,
    isError: isStageStatusError,
  } = useQuery({
    queryKey: ["partiStageStatus", debouncedPartiNo, altParti.trim()],
    queryFn: async () => {
      const res = await apiClient.get("/mes/parti-stage-status", {
        params: {
          parti_no: debouncedPartiNo,
          alt_parti: altParti.trim(),
        },
      });
      return res.data as PartiStageStatusResponse;
    },
    enabled: canQueryStageStatus,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });

  const isWaitingStageStatus =
    !!operator &&
    trimmedPartiNo.length > 0 &&
    altParti.trim().length > 0 &&
    (trimmedPartiNo !== debouncedPartiNo || isLoadingStageStatus);

  const stageStates = stageStatusData?.stages;
  const selectedStageState =
    selectedIslem && stageStates ? stageStates[selectedIslem] || null : null;

  // 2. React Query Mutation: Yeni Kayıt Ekleme
  const createLogMutation = useMutation({
    mutationFn: async (payload: {
      parti_no: string;
      alt_parti: string;
      islem_id: string;
      islem_label: string;
      action_type: number;
      action_label: string;
      operator_id: string;
      operator_name: string;
    }) => {
      const res = await apiClient.post("/mes/parti-logs", payload);
      return res.data;
    },
    onSuccess: (_, variables) => {
      if (variables.action_type === PARTI_ACTION_TYPES.BASLA) {
        toast.success(`[BAŞLADI] Parti: ${variables.parti_no} / Alt: ${variables.alt_parti} - ${variables.islem_label}`);
      } else {
        toast.success(`[BİTTİ] Parti: ${variables.parti_no} / Alt: ${variables.alt_parti} - ${variables.islem_label}`);
      }
      // Tabloyu ve aşama durumlarını tazele, 1. sayfaya dön
      queryClient.invalidateQueries({ queryKey: ["partiLogs"] });
      queryClient.invalidateQueries({ queryKey: ["partiStageStatus"] });
      queryClient.invalidateQueries({ queryKey: ["parti-report"] });
      setPage(1);
      resetForm(false);
    },
    onError: (error: unknown) => {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err?.response?.data?.message || "Kayıt sırasında bir hata oluştu.");
      // Eşzamanlı başka bir cihazdan kayıt atıldıysa kilit durumunu yenile
      queryClient.invalidateQueries({ queryKey: ["partiStageStatus"] });
    },
  });

  // Operatör ID sorgulama (NFC okutulduğunda Enter otomatik tetiklenir)
  const handleFetchOperator = async (idToSearch?: string) => {
    const searchId = (idToSearch || operatorInput).trim();
    if (!searchId) return;

    setIsFetchingOperator(true);
    try {
      const res = await apiClient.get(`/mes/operator/${searchId}`);
      if (res.data && res.data.id_dec) {
        setOperator(res.data);
        toast.success(`Operatör: ${res.data.name} ${res.data.surname}`);
        setTimeout(() => {
          partiInputRef.current?.focus();
        }, 80);
      } else {
        toast.error("Operatör bulunamadı.");
        setOperator(null);
        setOperatorInput("");
        setTimeout(() => operatorInputRef.current?.focus(), 80);
      }
    } catch {
      toast.error("Operatör bulunamadı.");
      setOperator(null);
      setOperatorInput("");
      setTimeout(() => operatorInputRef.current?.focus(), 80);
    } finally {
      setIsFetchingOperator(false);
    }
  };

  const handleOperatorKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleFetchOperator();
    }
  };

  const handlePartiKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && partiNo.trim()) {
      e.preventDefault();
    }
  };

  // Form Sıfırlama
  const resetForm = (resetOperator = false) => {
    setPartiNo("");
    setAltParti("");
    setSelectedIslem(null);
    if (resetOperator) {
      setOperator(null);
      setOperatorInput("");
      setTimeout(() => operatorInputRef.current?.focus(), 80);
    } else {
      setTimeout(() => partiInputRef.current?.focus(), 80);
    }
  };

  // Operasyon Kaydet (1: BAŞLA, 2: BİTİR)
  const handleOperationSubmit = (actionType: number) => {
    if (!operator) {
      toast.error("Önce operatör kimliğini okutun!");
      operatorInputRef.current?.focus();
      return;
    }
    if (!partiNo.trim()) {
      toast.error("Parti numarası giriniz!");
      partiInputRef.current?.focus();
      return;
    }
    if (!altParti.trim()) {
      toast.error("Lütfen alt parti seçiniz (1, 2, 3, 4)!");
      return;
    }
    if (!selectedIslem) {
      toast.error("Lütfen işlem seçiniz (1, 2, 3, 4)!");
      return;
    }

    if (selectedStageState) {
      if (actionType === PARTI_ACTION_TYPES.BASLA) {
        if (selectedStageState.isActive) {
          toast.error(`${selectedStageState.label} zaten aktif. Önce bitiriniz.`);
          return;
        }
        if (selectedStageState.isLocked) {
          toast.error(
            selectedStageState.lockedReason ||
              `${selectedStageState.label} için önceki aşama tamamlanmalı.`
          );
          return;
        }
      } else if (actionType === PARTI_ACTION_TYPES.BITIR && !selectedStageState.isActive) {
        toast.error(`${selectedStageState.label} başlatılmadan bitirilemez.`);
        return;
      }
    }

    const islemObj = ISLEMLER.find((i) => i.id === selectedIslem);
    const islemLabel = islemObj ? islemObj.label : `İşlem ${selectedIslem}`;
    const actionLabel = actionType === PARTI_ACTION_TYPES.BASLA ? "BAŞLADI" : "BİTTİ";

    createLogMutation.mutate({
      parti_no: partiNo.trim(),
      alt_parti: altParti.trim(),
      islem_id: selectedIslem,
      islem_label: islemLabel,
      action_type: actionType,
      action_label: actionLabel,
      operator_id: operator.id_dec,
      operator_name: `${operator.name} ${operator.surname}`.trim(),
    });
  };

  const isFormValid =
    !!operator &&
    partiNo.trim().length > 0 &&
    altParti.trim().length > 0 &&
    selectedIslem !== null;

  const isSubmitting = createLogMutation.isPending;
  const canStartAction =
    isFormValid &&
    !isWaitingStageStatus &&
    !isSubmitting &&
    (selectedStageState ? selectedStageState.canStart : isStageStatusError);
  const canFinishAction =
    isFormValid &&
    !isWaitingStageStatus &&
    !isSubmitting &&
    (selectedStageState ? selectedStageState.canFinish : isStageStatusError);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 lg:gap-6 w-full h-full items-start pb-10 xl:pb-0">
      
      {/* ========================================================= */}
      {/* 1. KİOSK FORM ALANI (Tablette Kompakt Üstte, Desktopta Orijinal Geniş Sol 5 Kolon) */}
      {/* ========================================================= */}
      <div className="xl:col-span-5 bg-card border border-border rounded-2xl p-3.5 sm:p-4 xl:p-6 shadow-xs flex flex-col gap-2.5 sm:gap-3 xl:gap-6">
        
        {/* BAŞLIK */}
        <div className="flex items-center justify-between border-b border-border pb-2 xl:pb-4">
          <div className="flex items-center gap-2">
            <div className="p-1.5 xl:p-2 bg-foreground text-background rounded-lg">
              <Layers size={16} />
            </div>
            <div>
              <h2 className="text-xs sm:text-sm xl:text-base font-black uppercase tracking-tight text-foreground">
                Parti Veri Girişi
              </h2>
              <p className="text-[10px] xl:text-xs text-muted-foreground font-medium hidden sm:block">
                Operasyon başlatma veya tamamlama kaydı
              </p>
            </div>
          </div>
          {operator && (
            <button
              onClick={() => resetForm(true)}
              className="px-2 py-1 xl:px-2.5 xl:py-1.5 bg-secondary hover:bg-destructive hover:text-white text-muted-foreground rounded-lg text-[11px] xl:text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer"
              title="Operatörü Sıfırla"
            >
              <RotateCcw size={12} />
              <span>Sıfırla</span>
            </button>
          )}
        </div>

        {/* 1. OPERATÖR NFC / KART OKUTMA */}
        <div className="space-y-1 xl:space-y-2">
          <label className="text-[11px] xl:text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
            <Scan size={13} className="text-indigo-500" />
            1. Operatör NFC / Kart
          </label>

          {!operator ? (
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Barcode
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  size={15}
                />
                <input
                  ref={operatorInputRef}
                  type="text"
                  autoComplete="off"
                  placeholder="NFC KARTINI OKUTUN..."
                  value={operatorInput}
                  onChange={(e) => setOperatorInput(e.target.value)}
                  onKeyDown={handleOperatorKeyDown}
                  disabled={isFetchingOperator}
                  className="w-full pl-9 pr-2.5 py-2 xl:py-2.5 bg-secondary/60 border border-border rounded-xl font-mono text-xs sm:text-sm font-bold text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-foreground focus:ring-1 focus:ring-foreground transition-all uppercase"
                />
              </div>
              <button
                onClick={() => handleFetchOperator()}
                disabled={isFetchingOperator || !operatorInput.trim()}
                className="px-3.5 py-2 xl:px-4 xl:py-2.5 bg-foreground text-background hover:opacity-90 disabled:opacity-40 rounded-xl font-bold text-xs tracking-wider uppercase transition-all cursor-pointer shrink-0"
              >
                {isFetchingOperator ? "..." : "Okut"}
              </button>
            </div>
          ) : (
            <div className="p-2 xl:p-3 bg-secondary/80 border border-border rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2.5 xl:gap-3">
                <div className="w-7 h-7 xl:w-9 xl:h-9 rounded-lg bg-foreground text-background font-bold text-xs xl:text-sm flex items-center justify-center">
                  {operator.name?.[0] || "O"}
                </div>
                <div className="text-xs sm:text-sm font-black text-foreground uppercase">
                  {operator.name} {operator.surname}
                </div>
              </div>
              <span className="text-[9px] xl:text-[11px] font-bold px-1.5 py-0.5 bg-emerald-600 text-white rounded-md">
                Aktif
              </span>
            </div>
          )}
        </div>

        {/* 2. PARTİ NO & 3. ALT PARTİ (Tablette yan yana 2 kolon, Desktopta alt alta geniş) */}
        <div className="grid grid-cols-2 xl:grid-cols-1 gap-2.5 sm:gap-3.5 xl:gap-6">
          {/* 2. PARTİ NO */}
          <div className="space-y-1 xl:space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] xl:text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1">
                <Hash size={13} />
                2. Parti No
              </label>
              {partiNo && (
                <button
                  type="button"
                  onClick={() => {
                    setPartiNo("");
                    setSelectedIslem(null);
                  }}
                  className="text-[9px] xl:text-[11px] font-bold text-muted-foreground hover:text-destructive px-1 py-0.5 cursor-pointer"
                >
                  Temizle
                </button>
              )}
            </div>

            <div className="w-full xl:max-w-xs">
              <input
                ref={partiInputRef}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                placeholder="Örn: 104250"
                value={partiNo}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, "");
                  setPartiNo(val);
                  setSelectedIslem(null);
                }}
                onKeyDown={handlePartiKeyDown}
                disabled={!operator}
                className={cn(
                  "w-full h-10 xl:h-auto px-3 py-2 xl:py-2.5 bg-secondary/60 border border-border rounded-xl font-mono text-sm sm:text-base font-black text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-foreground focus:ring-1 focus:ring-foreground transition-all",
                  !operator && "opacity-40 cursor-not-allowed"
                )}
              />
            </div>
          </div>

          {/* 3. ALT PARTİ SEÇİMİ (1, 2, 3, 4) */}
          <div className="space-y-1 xl:space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] xl:text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1">
                <Layers size={13} />
                3. Alt Parti
              </label>
              {altParti && (
                <span className="text-[9px] xl:text-[11px] font-mono font-bold px-1.5 py-0.5 bg-secondary border border-border rounded text-foreground">
                  Seçilen: {altParti}
                </span>
              )}
            </div>
            <div className="grid grid-cols-4 gap-1.5 xl:gap-2.5">
              {["1", "2", "3", "4"].map((ap) => {
                const isSelected = altParti === ap;
                const isDisabled = !operator || !partiNo.trim();

                return (
                  <button
                    key={ap}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => {
                      setAltParti(ap);
                      setSelectedIslem(null);
                    }}
                    className={cn(
                      "h-10 xl:h-auto xl:py-4 px-2 rounded-xl border text-center font-black text-sm sm:text-base xl:text-lg uppercase transition-all select-none cursor-pointer flex items-center justify-center active:scale-95 shadow-xs",
                      isDisabled && "opacity-40 cursor-not-allowed pointer-events-none",
                      isSelected
                        ? "bg-foreground text-background border-foreground shadow-md scale-[1.03]"
                        : "bg-secondary/60 border-border text-foreground hover:bg-secondary"
                    )}
                  >
                    {ap}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 4. İŞLEM SEÇİMİ (Tambır, Çt1, Kurutma, Eritme) */}
        <div className="space-y-1 xl:space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[11px] xl:text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
              <Activity size={13} />
              <span>4. İşlem Seçimi</span>
              {(isWaitingStageStatus || isFetchingStageStatus) && (
                <Loader2 size={12} className="animate-spin text-muted-foreground" />
              )}
            </label>
            {selectedIslem && (() => {
              const st = getStageById(selectedIslem);
              return (
                <span
                  className={cn(
                    "text-[9px] xl:text-[11px] font-mono font-black px-1.5 py-0.5 rounded border inline-flex items-center gap-1",
                    st ? st.chipBg : "bg-secondary border-border text-foreground"
                  )}
                >
                  {st && <span className={cn("w-1.5 h-1.5 rounded-full", st.dotBg)} />}
                  {st?.label || selectedIslem}
                </span>
              );
            })()}
          </div>
          <div className="grid grid-cols-4 gap-1.5 xl:gap-2.5">
            {STAGES.map((islem) => {
              const isSelected = selectedIslem === islem.id;
              const stageState = stageStates?.[islem.id];
              const isLocked = !!stageState?.isLocked && !stageState.isActive;
              const isActive = !!stageState?.isActive;
              const isCompleted = !!stageState?.isCompleted;
              const isBaseDisabled =
                !operator || !trimmedPartiNo || !altParti.trim() || isWaitingStageStatus;
              const isDisabled = isBaseDisabled || isLocked;

              return (
                <button
                  key={islem.id}
                  type="button"
                  disabled={isDisabled}
                  title={isLocked && stageState?.lockedReason ? stageState.lockedReason : undefined}
                  onClick={() => setSelectedIslem(islem.id)}
                  className={cn(
                    "min-h-12 xl:min-h-20 py-1.5 xl:py-3 px-1.5 rounded-xl border text-center font-black text-[11px] sm:text-xs xl:text-sm uppercase transition-all select-none flex flex-col items-center justify-center gap-0.5 xl:gap-1 shadow-xs",
                    isBaseDisabled && "opacity-40 cursor-not-allowed pointer-events-none",
                    !isBaseDisabled && isLocked &&
                      "bg-muted/50 border-dashed border-border text-muted-foreground/60 cursor-not-allowed",
                    !isDisabled && "cursor-pointer active:scale-95",
                    !isLocked && (isSelected ? islem.buttonSelected : islem.buttonIdle)
                  )}
                >
                  <span className="flex items-center gap-1 text-[9px] xl:text-[11px] font-mono opacity-80">
                    {isLocked ? (
                      <Lock size={10} />
                    ) : isCompleted ? (
                      <CheckCircle2 size={10} className={isSelected ? "text-white" : "text-emerald-600 dark:text-emerald-400"} />
                    ) : (
                      <span
                        className={cn(
                          "w-1.5 h-1.5 rounded-full",
                          isSelected ? "bg-white" : islem.dotBg
                        )}
                      />
                    )}
                    #{islem.id}
                  </span>
                  <span className="truncate max-w-full">{islem.label}</span>
                  {stageState && !isBaseDisabled && (
                    <span
                      className={cn(
                        "text-[8px] xl:text-[10px] font-bold px-1.5 py-0.2 rounded-full leading-tight",
                        isLocked && "text-muted-foreground/70",
                        isActive &&
                          (isSelected
                            ? "bg-white/20 text-white"
                            : "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"),
                        isCompleted &&
                          (isSelected
                            ? "bg-white/20 text-white"
                            : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"),
                        !isLocked && !isActive && !isCompleted && "opacity-0 select-none"
                      )}
                    >
                      {isLocked ? "Kilitli" : isActive ? "Aktif" : isCompleted ? "Bitti" : "."}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Seçili aşama durum ipucu */}
          {selectedStageState && !isWaitingStageStatus && (
            <p className="text-[10px] xl:text-xs font-semibold text-muted-foreground pt-0.5">
              {selectedStageState.isActive
                ? `${selectedStageState.label} şu an aktif — tamamlamak için BİTİR'e basın.`
                : selectedStageState.isCompleted
                  ? `${selectedStageState.label} daha önce tamamlandı — gerekirse tekrar başlatabilirsiniz.`
                  : `${selectedStageState.label} başlatmaya hazır — BAŞLA butonuna basın.`}
            </p>
          )}
          {isStageStatusError && !isWaitingStageStatus && canQueryStageStatus && (
            <p className="text-[10px] xl:text-xs font-semibold text-amber-600 dark:text-amber-400 pt-0.5">
              Aşama durumu şu an alınamadı; kayıt sırasında sunucu sıra kontrolü yapacaktır.
            </p>
          )}
        </div>

        {/* 5. OPERASYON BUTONLARI (BAŞLA / BİTİR) */}
        <div className="pt-2 xl:pt-3 border-t border-border flex items-center gap-2.5 xl:gap-3">
          {/* BAŞLA BUTONU (Solid Green) */}
          <button
            onClick={() => handleOperationSubmit(PARTI_ACTION_TYPES.BASLA)}
            disabled={!canStartAction}
            className={cn(
              "flex-1 py-3 xl:py-5 px-3 rounded-xl font-black text-sm sm:text-base xl:text-lg uppercase tracking-wider flex items-center justify-center gap-1.5 xl:gap-2.5 transition-all select-none shadow-md",
              canStartAction
                ? "bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer active:scale-95 shadow-emerald-950/20"
                : "bg-secondary text-muted-foreground/40 border border-border cursor-not-allowed"
            )}
          >
            <Play size={18} className="fill-current" />
            <span>{isSubmitting ? "KAYDEDİLİYOR..." : "BAŞLA"}</span>
          </button>

          {/* BİTİR BUTONU (Solid Red) */}
          <button
            onClick={() => handleOperationSubmit(PARTI_ACTION_TYPES.BITIR)}
            disabled={!canFinishAction}
            className={cn(
              "flex-1 py-3 xl:py-5 px-3 rounded-xl font-black text-sm sm:text-base xl:text-lg uppercase tracking-wider flex items-center justify-center gap-1.5 xl:gap-2.5 transition-all select-none shadow-md",
              canFinishAction
                ? "bg-red-600 hover:bg-red-500 text-white cursor-pointer active:scale-95 shadow-red-950/20"
                : "bg-secondary text-muted-foreground/40 border border-border cursor-not-allowed"
            )}
          >
            <Square size={18} className="fill-current" />
            <span>{isSubmitting ? "KAYDEDİLİYOR..." : "BİTİR"}</span>
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2. GİRİLEN KAYITLAR TABLOSU (Tablette Altta, Desktopta Sağ 7 Kolon) */}
      {/* ========================================================= */}
      <DataTable
        className="xl:col-span-7"
        heightClassName="min-h-[420px] xl:h-[calc(100vh-6.5rem)] xl:min-h-[550px]"
        title="Girilen Parti Hareketleri"
        subtitle="Veritabanında kayıtlı parti işlemleri"
        icon={<Clock size={16} />}
        columns={PARTI_COLUMNS}
        data={logs}
        keyExtractor={(log) => log.id}
        page={page}
        totalPages={totalPages}
        totalCount={totalCount}
        limit={limit}
        onPageChange={setPage}
        onLimitChange={(l) => {
          setLimit(l);
          setPage(1);
        }}
        onRefresh={refetchLogs}
        isRefreshing={isFetchingLogs}
        isLoading={isLoadingLogs}
        emptyTitle="Henüz Kayıt Bulunamadı"
        emptyDescription="Sol taraftaki formu doldurup BAŞLA veya BİTİR butonuna bastığınızda işlemler burada listelenecektir."
        renderRow={(log) => {
          const recDate = new Date(log.record_date || log.createdAt);
          const dateStr = recDate.toLocaleDateString("tr-TR", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          });
          const timeStr = recDate.toLocaleTimeString("tr-TR", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          });

          const actionTypeNum = Number(log.action_type);

          return (
            <tr
              key={log.id}
              className="hover:bg-muted/30 transition-colors font-medium text-foreground"
            >
              <td className="py-3.5 px-3 font-mono text-muted-foreground font-bold whitespace-nowrap">
                {dateStr}
              </td>
              <td className="py-3.5 px-3 font-mono text-muted-foreground font-bold whitespace-nowrap">
                {timeStr}
              </td>
              <td className="py-3.5 px-3 font-bold text-foreground whitespace-nowrap">
                {log.operator_name || "Operatör"}
              </td>
              <td className="py-3.5 px-3 font-mono font-black text-foreground whitespace-nowrap">
                #{log.parti_no}
              </td>
              <td className="py-3.5 px-3 font-mono font-bold text-foreground whitespace-nowrap">
                {log.alt_parti}
              </td>
              <td className="py-3.5 px-3 font-bold text-foreground whitespace-nowrap">
                {(() => {
                  const st = getStageById(log.islem_id);
                  return (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-black text-[11px]",
                        st ? st.chipBg : "bg-secondary border-border text-foreground"
                      )}
                    >
                      {st && <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", st.dotBg)} />}
                      {log.islem_label || st?.label || `İşlem ${log.islem_id}`}
                    </span>
                  );
                })()}
              </td>
              <td className="py-3.5 px-3 text-right whitespace-nowrap">
                {actionTypeNum === PARTI_ACTION_TYPES.BASLA || String(log.action_type) === "BASLA" ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-black uppercase tracking-wider bg-emerald-600 text-white shadow-xs">
                    <Play size={10} className="fill-current" />
                    {log.action_label || "BAŞLADI"}
                  </span>
                ) : actionTypeNum === PARTI_ACTION_TYPES.BITIR || String(log.action_type) === "BITIR" ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-black uppercase tracking-wider bg-red-600 text-white shadow-xs">
                    <Square size={10} className="fill-current" />
                    {log.action_label || "BİTTİ"}
                  </span>
                ) : actionTypeNum === PARTI_ACTION_TYPES.DURDUR ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-black uppercase tracking-wider bg-amber-600 text-white shadow-xs">
                    {log.action_label || "DURDURULDU"}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-black uppercase tracking-wider bg-zinc-600 text-white shadow-xs">
                    {log.action_label || `Durum ${log.action_type}`}
                  </span>
                )}
              </td>
            </tr>
          );
        }}
      />

    </div>
  );
}
