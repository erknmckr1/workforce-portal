import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { History, Loader2, RefreshCw, ShieldCheck, Clock, User, Search } from "lucide-react";
import apiClient from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface ApprovalAuditLog {
  id: number;
  actionType: string;
  description: string;
  operatorName?: string | null;
  operatorId?: string | null;
  createdAt?: string;
  created_at?: string;
}

const ACTION_BADGE_MAP: Record<string, { label: string; className: string }> = {
  UPDATE_MANAGER: {
    label: "Bölüm Müdürü",
    className: "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/25",
  },
  UPDATE_SUPERVISOR: {
    label: "Birim Yöneticisi",
    className: "bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/25",
  },
  UPDATE_USTABASI: {
    label: "Ustabaşı",
    className: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/25",
  },
  UPDATE_DEPARTMENT_SECTION: {
    label: "Bölüm Değişimi",
    className: "bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/25",
  },
  UPDATE_OPERATOR_AUTH: {
    label: "Özel Onaycı",
    className: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/25",
  },
  SYNC_APPROVALS: {
    label: "Toplu Senkronizasyon",
    className: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
  },
};

const FILTER_OPTIONS = [
  { key: "ALL", label: "Tümü" },
  { key: "UPDATE_MANAGER", label: "Müdür" },
  { key: "UPDATE_SUPERVISOR", label: "Yönetici" },
  { key: "UPDATE_USTABASI", label: "Ustabaşı" },
  { key: "UPDATE_OPERATOR_AUTH", label: "Özel Onaycı" },
  { key: "SYNC_APPROVALS", label: "Senkronizasyon" },
] as const;

const formatDateTime = (raw?: string) => {
  if (!raw) return "-";
  const d = new Date(raw);
  if (isNaN(d.getTime())) return raw;
  return d.toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

interface ApprovalHistoryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ApprovalHistoryModal({ open, onOpenChange }: ApprovalHistoryModalProps) {
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState<string>("ALL");

  const { data, isLoading, isFetching, refetch } = useQuery<{ logs: ApprovalAuditLog[] }>({
    queryKey: ["approval-audit-logs"],
    queryFn: async () => {
      const res = await apiClient.get("/personnel/approval-audit-logs", {
        params: { limit: 100 },
      });
      return res.data;
    },
    enabled: open,
    staleTime: 1000 * 30,
  });

  const filteredLogs = useMemo(() => {
    const raw = data?.logs || [];
    const q = search.trim().toLocaleLowerCase("tr-TR");
    return raw.filter((log) => {
      if (actionFilter !== "ALL" && log.actionType !== actionFilter) return false;
      if (!q) return true;
      const haystack = `${log.description || ""} ${log.operatorName || ""} ${log.operatorId || ""}`.toLocaleLowerCase("tr-TR");
      return haystack.includes(q);
    });
  }, [data?.logs, search, actionFilter]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl w-[94vw] rounded-2xl p-0 border border-border/60 bg-card flex flex-col max-h-[84vh] overflow-hidden gap-0">
        {/* Başlık */}
        <DialogHeader className="px-6 py-4 border-b border-border/60 bg-muted/20 flex flex-row items-center justify-between gap-3 pr-12 space-y-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
              <History size={18} />
            </div>
            <div className="text-left">
              <DialogTitle className="text-base font-black tracking-tight">
                Onay Hiyerarşisi Değişiklik Geçmişi
              </DialogTitle>
              <p className="text-[11px] font-medium text-muted-foreground mt-0.5">
                Toplam {filteredLogs.length} kayıt gösteriliyor
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-8 px-3 rounded-lg text-xs font-bold gap-1.5"
          >
            <RefreshCw size={13} className={cn(isFetching && "animate-spin")} />
            Yenile
          </Button>
        </DialogHeader>

        {/* Filtre Şeridi */}
        <div className="px-6 py-3 border-b border-border/50 bg-card flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setActionFilter(opt.key)}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border",
                  actionFilter === opt.key
                    ? "bg-primary text-primary-foreground border-primary shadow-xs"
                    : "bg-muted/30 text-muted-foreground border-border/50 hover:text-foreground hover:bg-muted/60"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-56">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Birim, kişi veya açıklama ara..."
              className="h-8 pl-8 text-xs rounded-lg bg-muted/30 border-border/50"
            />
          </div>
        </div>

        {/* Kayıt Listesi */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 custom-scrollbar space-y-2">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-14 text-muted-foreground gap-2">
              <Loader2 size={24} className="animate-spin text-primary" />
              <span className="text-xs font-bold">Geçmiş kayıtları yükleniyor...</span>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-muted-foreground gap-2">
              <ShieldCheck size={28} className="opacity-30" />
              <span className="text-sm font-bold">Eşleşen değişiklik kaydı bulunamadı.</span>
            </div>
          ) : (
            filteredLogs.map((log) => {
              const badge = ACTION_BADGE_MAP[log.actionType] || {
                label: log.actionType,
                className: "bg-secondary text-foreground border-border",
              };
              const ts = log.createdAt || log.created_at;

              return (
                <div
                  key={log.id}
                  className="px-4 py-3 rounded-xl border border-border/50 bg-muted/15 hover:bg-muted/35 transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-2.5"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-black uppercase tracking-wider shrink-0",
                          badge.className
                        )}
                      >
                        {badge.label}
                      </span>
                      {log.operatorName && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-muted-foreground">
                          <User size={11} />
                          {log.operatorName}
                          {log.operatorId ? ` (${log.operatorId})` : ""}
                        </span>
                      )}
                    </div>
                    <p className="text-[13px] font-semibold text-foreground leading-snug">
                      {log.description}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-muted-foreground shrink-0 sm:pt-0.5">
                    <Clock size={11} />
                    {formatDateTime(ts)}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
