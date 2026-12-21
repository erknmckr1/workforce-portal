import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Mail,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  XCircle,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import SmartGridTable, {
  type SmartGridColumn,
} from "@/components/common/SmartGridTable";
import { cn } from "@/lib/utils";
import type {
  MilyemDeviationCase,
  MilyemMailConfig,
  MilyemMailLogRecord,
} from "@/types/milyem";
import { formatDiff, formatMilyem } from "@/services/milyemService";

interface MilyemMailLogsTabProps {
  cases: MilyemDeviationCase[];
  logs: MilyemMailLogRecord[];
  mailConfig?: MilyemMailConfig;
  isLoadingCases: boolean;
  isLoadingLogs: boolean;
  isResolving?: boolean;
  onRefresh: () => void;
  onResolveCase: (
    caseId: number,
    payload: { resolutionType: string; resolutionNote: string }
  ) => Promise<void>;
  onReopenCase: (caseId: number) => Promise<void>;
}

const RESOLUTION_OPTIONS = [
  { value: "IFRAZ_MELT", label: "İfraz / Yeniden Eritmeye Alındı" },
  { value: "RETEST_REQUESTED", label: "Tekrar Numune Alındı — Takip Ediliyor" },
  { value: "CONDITIONAL_OK", label: "Kalite Onayı ile Şartlı Kabul" },
  { value: "WRONG_SAMPLE", label: "Hatalı Numune / Ölçüm İptali" },
  { value: "OTHER", label: "Diğer (Açıklamada Belirtildi)" },
];

const RESOLUTION_LABEL: Record<string, string> = {
  RETEST_NORMAL: "Tekrar Ölçüm (Normal)",
  IFRAZ_MELT: "İfraz / Yeniden Eritme",
  RETEST_REQUESTED: "Tekrar Numune",
  CONDITIONAL_OK: "Şartlı Kabul",
  WRONG_SAMPLE: "Hatalı Numune",
  OTHER: "Manuel Kapanış",
};

function formatTrDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type CaseColKey =
  | "orderNo"
  | "materialNo"
  | "labMilyem"
  | "fark"
  | "status"
  | "reminders"
  | "firstNotifiedAt"
  | "resolution"
  | "actions";

type LogColKey =
  | "createdAt"
  | "orderNo"
  | "materialNo"
  | "labMilyem"
  | "mailKind"
  | "deliveryStatus"
  | "recipientsTo"
  | "sentBy";

export default function MilyemMailLogsTab({
  cases,
  logs,
  mailConfig,
  isLoadingCases,
  isLoadingLogs,
  isResolving = false,
  onRefresh,
  onResolveCase,
  onReopenCase,
}: MilyemMailLogsTabProps) {
  const [subView, setSubView] = useState<"cases" | "logs">("cases");
  const [caseStatusFilter, setCaseStatusFilter] = useState<
    "ALL" | "OPEN" | "RESOLVED"
  >("ALL");

  // Sonuçlandırma modal state
  const [resolvingCase, setResolvingCase] =
    useState<MilyemDeviationCase | null>(null);
  const [resolutionType, setResolutionType] = useState("IFRAZ_MELT");
  const [resolutionNote, setResolutionNote] = useState("");
  const [resolveError, setResolveError] = useState<string | null>(null);

  const openCaseCount = useMemo(
    () => cases.filter((c) => c.status === "OPEN").length,
    [cases]
  );

  const filteredCases = useMemo(() => {
    if (caseStatusFilter === "OPEN") {
      return cases.filter((c) => c.status === "OPEN");
    }
    if (caseStatusFilter === "RESOLVED") {
      return cases.filter((c) => c.status !== "OPEN");
    }
    return cases;
  }, [cases, caseStatusFilter]);

  const handleOpenResolveModal = (c: MilyemDeviationCase) => {
    setResolvingCase(c);
    setResolutionType("IFRAZ_MELT");
    setResolutionNote("");
    setResolveError(null);
  };

  const handleConfirmResolve = async () => {
    if (!resolvingCase) return;
    if (!resolutionNote.trim()) {
      setResolveError("Lütfen netice / kapanış açıklaması giriniz.");
      return;
    }
    setResolveError(null);
    try {
      await onResolveCase(resolvingCase.id, {
        resolutionType,
        resolutionNote: resolutionNote.trim(),
      });
      setResolvingCase(null);
    } catch (err) {
      setResolveError(
        err instanceof Error ? err.message : "Kayıt kapatılamadı."
      );
    }
  };

  const caseColumns = useMemo<
    SmartGridColumn<MilyemDeviationCase, CaseColKey>[]
  >(
    () => [
      {
        key: "orderNo",
        label: "Sipariş",
        width: "110px",
        filterValue: (c) => `${c.orderNo} ${c.readingTag}`,
        sortValue: (c) => c.orderNo,
        renderCell: (c) => (
          <div className="flex items-center gap-1 font-mono font-black text-foreground">
            <span>#{c.orderNo}</span>
            {c.readingTag && (
              <span className="px-1 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[9px] font-black">
                {c.readingTag}
              </span>
            )}
          </div>
        ),
      },
      {
        key: "materialNo",
        label: "Malzeme",
        width: "180px",
        filterValue: (c) => `${c.materialNo} ${c.materialShortText}`,
        sortValue: (c) => c.materialNo,
        renderCell: (c) => (
          <div className="flex flex-col min-w-0">
            <span className="font-mono font-bold text-xs text-foreground truncate">
              {c.materialNo}
            </span>
            {c.materialShortText && (
              <span className="text-[10px] text-muted-foreground truncate">
                {c.materialShortText}
              </span>
            )}
          </div>
        ),
      },
      {
        key: "labMilyem",
        label: "Lab / Ayar",
        width: "120px",
        align: "right",
        filterValue: (c) => `${c.labMilyem} ${c.ayarlananMilyem}`,
        sortValue: (c) => c.labMilyem,
        renderCell: (c) => (
          <div className="flex flex-col items-end font-mono leading-tight">
            <span className="font-black text-foreground">
              {formatMilyem(c.labMilyem, 1)}
            </span>
            <span className="text-[10px] text-muted-foreground">
              Ayar: {formatMilyem(c.ayarlananMilyem, 1)}
            </span>
          </div>
        ),
      },
      {
        key: "fark",
        label: "Fark",
        width: "90px",
        align: "right",
        filterValue: (c) => formatDiff(c.fark),
        sortValue: (c) => c.fark,
        renderCell: (c) => (
          <div
            className={cn(
              "flex items-center justify-end font-mono font-black",
              c.evalStatus === "LOW"
                ? "text-red-600 dark:text-red-400"
                : "text-blue-600 dark:text-blue-400"
            )}
          >
            {formatDiff(c.fark)}
          </div>
        ),
      },
      {
        key: "status",
        label: "Takip Durumu",
        width: "155px",
        align: "center",
        filterValue: (c) =>
          c.status === "OPEN"
            ? "Açık Netice Bekliyor"
            : c.status === "RESOLVED_RETEST"
              ? "Tekrar Ölçümle Kapandı"
              : "Manuel Sonuçlandı",
        sortValue: (c) =>
          c.status === "OPEN" ? 1 : c.status === "RESOLVED_MANUAL" ? 2 : 3,
        renderCell: (c) => (
          <div className="flex items-center justify-center">
            {c.status === "OPEN" && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                <Clock className="w-3 h-3" />
                Açık
              </span>
            )}
            {c.status === "RESOLVED_RETEST" && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-3 h-3" />
                Normal (ZLABR)
              </span>
            )}
            {c.status === "RESOLVED_MANUAL" && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                <ShieldCheck className="w-3 h-3" />
                Sonuçlandı
              </span>
            )}
          </div>
        ),
      },
      {
        key: "reminders",
        label: "Hatırlatma",
        width: "95px",
        align: "center",
        filterValue: (c) => String(c.reminderCount),
        sortValue: (c) => c.reminderCount,
        renderCell: (c) => (
          <div className="flex items-center justify-center font-mono text-xs font-bold">
            {c.firstNotifiedAt ? (
              <Badge variant="outline" className="text-[10px] font-mono">
                {c.reminderCount} / {mailConfig?.maxReminders ?? 3}
              </Badge>
            ) : (
              <span className="text-[10px] text-muted-foreground">
                Gönderilmedi
              </span>
            )}
          </div>
        ),
      },
      {
        key: "firstNotifiedAt",
        label: "İlk / Son Mail",
        width: "145px",
        filterType: "dateRange",
        filterValue: (c) => (c.firstNotifiedAt || "").slice(0, 10),
        sortValue: (c) => c.lastNotifiedAt || c.firstNotifiedAt || "",
        renderCell: (c) => (
          <div className="flex flex-col text-[10px] font-mono text-muted-foreground leading-tight">
            <span>İlk: {formatTrDateTime(c.firstNotifiedAt)}</span>
            {c.lastNotifiedAt && c.lastNotifiedAt !== c.firstNotifiedAt && (
              <span>Son: {formatTrDateTime(c.lastNotifiedAt)}</span>
            )}
          </div>
        ),
      },
      {
        key: "resolution",
        label: "Netice / Açıklama",
        width: "minmax(180px, 1fr)",
        filterValue: (c) =>
          `${c.resolutionType || ""} ${c.resolutionNote} ${c.resolvedBy || ""}`,
        renderCell: (c) => (
          <div className="flex flex-col min-w-0">
            {c.resolutionType && (
              <span className="text-[10px] font-bold text-foreground truncate">
                {RESOLUTION_LABEL[c.resolutionType] || c.resolutionType}
              </span>
            )}
            <span
              className="text-[11px] text-muted-foreground truncate"
              title={c.resolutionNote || undefined}
            >
              {c.resolutionNote || "—"}
            </span>
          </div>
        ),
      },
      {
        key: "actions",
        label: "İşlem",
        width: "120px",
        align: "right",
        filterable: false,
        sortable: false,
        renderCell: (c) => (
          <div className="flex items-center justify-end">
            {c.status === "OPEN" ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => handleOpenResolveModal(c)}
                className="h-7 px-2 text-[11px] font-bold gap-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
              >
                <CheckCircle2 className="w-3 h-3" />
                Sonuçlandır
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => onReopenCase(c.id)}
                className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground gap-1"
                title="Yeniden açık duruma al"
              >
                <RotateCcw className="w-3 h-3" />
                Aç
              </Button>
            )}
          </div>
        ),
      },
    ],
    [mailConfig?.maxReminders, onReopenCase]
  );

  const logColumns = useMemo<SmartGridColumn<MilyemMailLogRecord, LogColKey>[]>(
    () => [
      {
        key: "createdAt",
        label: "Gönderim Tarihi",
        width: "145px",
        filterType: "dateRange",
        filterValue: (l) => (l.createdAt || "").slice(0, 10),
        sortValue: (l) => l.createdAt,
        renderCell: (l) => (
          <div className="font-mono text-[11px] text-foreground">
            {formatTrDateTime(l.createdAt)}
          </div>
        ),
      },
      {
        key: "orderNo",
        label: "Sipariş",
        width: "105px",
        filterValue: (l) => `${l.orderNo} ${l.readingTag}`,
        sortValue: (l) => l.orderNo,
        renderCell: (l) => (
          <div className="font-mono font-black text-foreground">
            #{l.orderNo}
          </div>
        ),
      },
      {
        key: "materialNo",
        label: "Malzeme",
        width: "160px",
        filterValue: (l) => `${l.materialNo} ${l.materialShortText}`,
        sortValue: (l) => l.materialNo,
        renderCell: (l) => (
          <div className="font-mono font-bold text-xs text-foreground truncate">
            {l.materialNo}
          </div>
        ),
      },
      {
        key: "labMilyem",
        label: "Lab / Fark",
        width: "120px",
        align: "right",
        filterValue: (l) => `${l.labMilyem ?? ""} ${l.fark ?? ""}`,
        sortValue: (l) => l.fark ?? 0,
        renderCell: (l) => (
          <div className="flex flex-col items-end font-mono leading-tight">
            <span className="font-bold text-foreground">
              {formatMilyem(l.labMilyem, 1)}
            </span>
            <span
              className={cn(
                "text-[10px] font-bold",
                l.evalStatus === "LOW"
                  ? "text-red-600 dark:text-red-400"
                  : "text-blue-600 dark:text-blue-400"
              )}
            >
              {formatDiff(l.fark)}
            </span>
          </div>
        ),
      },
      {
        key: "mailKind",
        label: "Bildirim Tipi",
        width: "145px",
        align: "center",
        filterValue: (l) => `${l.mailKind} ${l.triggerType}`,
        sortValue: (l) => l.mailKind,
        renderCell: (l) => (
          <div className="flex items-center justify-center gap-1">
            <Badge
              variant="outline"
              className={cn(
                "text-[10px] font-bold",
                l.mailKind === "REMINDER"
                  ? "border-amber-500/40 text-amber-700 dark:text-amber-300"
                  : l.mailKind === "INITIAL"
                    ? "border-indigo-500/40 text-indigo-700 dark:text-indigo-300"
                    : "border-border text-muted-foreground"
              )}
            >
              {l.mailKind === "INITIAL"
                ? "İlk Bildirim"
                : l.mailKind === "REMINDER"
                  ? "Hatırlatma"
                  : "Manuel"}
            </Badge>
            <span className="text-[9px] font-bold uppercase text-muted-foreground">
              {l.triggerType === "AUTO" ? "OTO" : "EL"}
            </span>
          </div>
        ),
      },
      {
        key: "deliveryStatus",
        label: "Durum",
        width: "105px",
        align: "center",
        filterValue: (l) =>
          l.deliveryStatus === "SENT" ? "Gönderildi SENT" : "Hata FAILED",
        sortValue: (l) => l.deliveryStatus,
        renderCell: (l) => (
          <div className="flex items-center justify-center">
            {l.deliveryStatus === "SENT" ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                <Send className="w-2.5 h-2.5" />
                Gönderildi
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-red-500/15 text-red-700 dark:text-red-400"
                title={l.errorMessage || "SMTP Hatası"}
              >
                <XCircle className="w-2.5 h-2.5" />
                Hata
              </span>
            )}
          </div>
        ),
      },
      {
        key: "recipientsTo",
        label: "Alıcılar",
        width: "minmax(180px, 1fr)",
        filterValue: (l) => `${l.recipientsTo} ${l.recipientsCc} ${l.subject}`,
        renderCell: (l) => (
          <div className="flex flex-col min-w-0">
            <span
              className="text-[11px] font-medium text-foreground truncate"
              title={`TO: ${l.recipientsTo}${l.recipientsCc ? ` | CC: ${l.recipientsCc}` : ""}`}
            >
              {l.recipientsTo}
            </span>
            {l.errorMessage && (
              <span
                className="text-[10px] text-red-600 dark:text-red-400 truncate"
                title={l.errorMessage}
              >
                {l.errorMessage}
              </span>
            )}
          </div>
        ),
      },
      {
        key: "sentBy",
        label: "Gönderen",
        width: "135px",
        filterValue: (l) => l.sentBy,
        sortValue: (l) => l.sentBy,
        renderCell: (l) => (
          <div className="text-[11px] text-muted-foreground truncate">
            {l.sentBy}
          </div>
        ),
      },
    ],
    []
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      {/* Üst Bilgi & Alt Görünüm Şeridi */}
      <div className="rounded-xl border border-border bg-card px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setSubView("cases")}
            className={cn(
              "px-2.5 py-1 rounded-md transition-colors cursor-pointer flex items-center gap-1.5",
              subView === "cases"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
            Sapma Takibi ({openCaseCount} Açık / {cases.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView("logs")}
            className={cn(
              "px-2.5 py-1 rounded-md transition-colors cursor-pointer flex items-center gap-1.5",
              subView === "logs"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Mail className="w-3.5 h-3.5 text-indigo-500" />
            Mail Gönderim Logları ({logs.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          {mailConfig && (
            <>
              <Badge
                variant="outline"
                className={cn(
                  "text-[10px] font-bold",
                  mailConfig.schedulerEnabled
                    ? "border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                    : "border-border text-muted-foreground"
                )}
              >
                Otomatik ({mailConfig.scheduleHours.join(", ")}):{" "}
                {mailConfig.schedulerEnabled ? "Aktif" : "Beklemede"}
              </Badge>
              <span className="hidden md:inline font-mono text-[10px]">
                Hatırlatma: {mailConfig.reminderHours}s · Max{" "}
                {mailConfig.maxReminders}
              </span>
            </>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            className="h-7 px-2 text-[11px] gap-1 font-bold"
          >
            <RefreshCw className="w-3 h-3" />
            Yenile
          </Button>
        </div>
      </div>

      {/* Tablo İçeriği */}
      {subView === "cases" ? (
        <SmartGridTable
          title="Tolerans Dışı Sapma & Netice Takip Tablosu (MSSQL)"
          subtitle="Açık sapmalar yeni Normal ZLABR ölçümüyle otomatik veya Sonuçlandır butonuyla manuel kapanır"
          icon={<AlertTriangle size={16} className="text-amber-500" />}
          columns={caseColumns}
          data={filteredCases}
          getRowKey={(c) => String(c.id)}
          storageKeyPrefix="milyem_deviation_cases"
          loading={isLoadingCases}
          loadingText="Sapma takip kayıtları yükleniyor..."
          quickSearchPlaceholder="Sipariş, malzeme veya netice ara..."
          className="flex-1 min-h-0 h-full rounded-2xl p-3 sm:p-4"
          extraHeaderActions={
            <select
              value={caseStatusFilter}
              onChange={(e) =>
                setCaseStatusFilter(
                  e.target.value as "ALL" | "OPEN" | "RESOLVED"
                )
              }
              className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-semibold cursor-pointer"
            >
              <option value="ALL">Tüm Sapmalar ({cases.length})</option>
              <option value="OPEN">Açık / Netice Bekleyen ({openCaseCount})</option>
              <option value="RESOLVED">
                Sonuçlanan ({cases.length - openCaseCount})
              </option>
            </select>
          }
          pagination={{
            mode: "client",
            pageSize: 20,
            pageSizeOptions: [15, 20, 50, 100, 500],
          }}
        />
      ) : (
        <SmartGridTable
          title="Malzeme & Sipariş Bazlı Mail Gönderim Logları (MSSQL)"
          subtitle="Tüm ilk bildirim, hatırlatma ve manuel mail gönderimlerinin değiştirilemez denetim geçmişi"
          icon={<Mail size={16} className="text-indigo-500" />}
          columns={logColumns}
          data={logs}
          getRowKey={(l) => String(l.id)}
          storageKeyPrefix="milyem_mail_logs"
          loading={isLoadingLogs}
          loadingText="Mail logları yükleniyor..."
          quickSearchPlaceholder="Sipariş, malzeme, alıcı veya gönderen ara..."
          className="flex-1 min-h-0 h-full rounded-2xl p-3 sm:p-4"
          pagination={{
            mode: "client",
            pageSize: 20,
            pageSizeOptions: [15, 20, 50, 100, 500],
          }}
        />
      )}

      {/* MANUEL SONUÇLANDIRMA MODALI */}
      <Dialog
        open={Boolean(resolvingCase)}
        onOpenChange={(open) => {
          if (!open) setResolvingCase(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-black">
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              Sapmayı Sonuçlandır: #{resolvingCase?.orderNo}
            </DialogTitle>
            <DialogDescription>
              {resolvingCase?.materialNo} · Lab:{" "}
              {resolvingCase ? formatMilyem(resolvingCase.labMilyem, 1) : ""} ·
              Kapatıldığında bu sipariş için hatırlatma maili durdurulur.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="resolve-type" className="text-xs font-bold">
                Netice / Karar Tipi
              </Label>
              <select
                id="resolve-type"
                value={resolutionType}
                onChange={(e) => setResolutionType(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                {RESOLUTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="resolve-note" className="text-xs font-bold">
                Kapanış Açıklaması *
              </Label>
              <Textarea
                id="resolve-note"
                rows={3}
                value={resolutionNote}
                onChange={(e) => setResolutionNote(e.target.value)}
                placeholder="Örn: Atölye dönüşüne istinaden ifraz/yeniden eritmeye alındı."
              />
            </div>

            {resolveError && (
              <div className="text-xs font-semibold text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
                {resolveError}
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isResolving}
              onClick={() => setResolvingCase(null)}
            >
              İptal
            </Button>
            <Button
              type="button"
              onClick={handleConfirmResolve}
              disabled={isResolving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5"
            >
              {isResolving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              Sonuçlandır & Hatırlatmayı Kapat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
