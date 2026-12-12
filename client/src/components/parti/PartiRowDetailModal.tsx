import {
  Layers,
  AlertTriangle,
  Play,
  Square,
  User,
  Info,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  STAGES,
  formatDatePart,
  formatTimePart,
  formatDurationHMS,
  type PartiReportRow,
} from "./types";

interface PartiRowDetailModalProps {
  row: PartiReportRow | null;
  onClose: () => void;
}

export function PartiRowDetailModal({ row, onClose }: PartiRowDetailModalProps) {
  return (
    <Dialog open={!!row} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        onEscapeKeyDown={(e) => {
          e.stopPropagation();
        }}
        className="sm:max-w-3xl max-h-[88vh] overflow-hidden flex flex-col p-0 rounded-2xl border border-border bg-card"
      >
        {row && (
          <>
            <DialogHeader className="p-4 sm:p-5 border-b border-border bg-muted/20">
              <DialogTitle className="flex items-center justify-between gap-3 pr-6">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                    <Layers size={18} />
                  </div>
                  <div>
                    <div className="text-base font-black text-foreground font-mono">
                      Parti #{row.parti_no} — Alt Parti {row.alt_parti}
                    </div>
                    <div className="text-[11px] font-bold text-muted-foreground">
                      Tamamlanan Aşama: {row.completedStages}/4 • Toplam İşlem Süresi:{" "}
                      <span className="font-mono text-foreground">
                        {row.totalDurationSeconds > 0
                          ? formatDurationHMS(row.totalDurationSeconds)
                          : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              </DialogTitle>
            </DialogHeader>

            <div className="p-4 sm:p-5 overflow-y-auto custom-scrollbar grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {STAGES.map((st) => {
                const cell = row.stages[st.key];
                return (
                  <div
                    key={st.key}
                    className={cn(
                      "rounded-xl border p-3.5 flex flex-col gap-2.5",
                      st.cellBg,
                      st.borderColor
                    )}
                  >
                    <div className="flex items-center justify-between border-b border-border/60 pb-2">
                      <span className={cn("text-xs font-black uppercase tracking-wider", st.accentText)}>
                        {st.label}
                      </span>
                      <span className="font-mono text-xs font-black text-foreground">
                        {cell.durationSeconds !== null
                          ? formatDurationHMS(cell.durationSeconds)
                          : cell.status === "IN_PROGRESS"
                          ? "Devam Ediyor"
                          : "—"}
                      </span>
                    </div>

                    {cell.hasAnomaly && cell.anomalyReason && (
                      <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                        <AlertTriangle size={13} className="shrink-0" />
                        <span>{cell.anomalyReason}</span>
                      </div>
                    )}

                    {cell.logs.length === 0 ? (
                      <div className="py-4 text-center text-xs text-muted-foreground font-medium">
                        Bu aşama için henüz kayıt girilmemiş.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {cell.logs.map((log) => (
                          <div
                            key={log.id}
                            className="flex items-center justify-between gap-2 p-2 rounded-lg bg-card/90 border border-border/70 text-[11px]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {log.action_type === 1 ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-600 text-white font-black text-[10px] shrink-0">
                                  <Play size={9} className="fill-current" />
                                  BAŞLADI
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-600 text-white font-black text-[10px] shrink-0">
                                  <Square size={9} className="fill-current" />
                                  BİTTİ
                                </span>
                              )}
                              <span className="flex items-center gap-1 text-muted-foreground font-bold truncate">
                                <User size={11} className="shrink-0" />
                                {log.operator_name || log.operator_id}
                              </span>
                            </div>
                            <div className="font-mono font-bold text-foreground shrink-0">
                              {formatDatePart(log.record_date)} {formatTimePart(log.record_date)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="px-4 py-2.5 border-t border-border bg-muted/20 flex items-center justify-between text-[11px] text-muted-foreground font-medium">
              <span className="flex items-center gap-1.5">
                <Info size={13} className="text-indigo-500" />
                Süre hesabı ilk BAŞLADI ve sonrasındaki son BİTTİ kaydı arasındaki farktan alınır.
              </span>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
