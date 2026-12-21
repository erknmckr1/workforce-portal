import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  FlaskConical,
  Layers,
  Mail,
  SlidersHorizontal,
  Save,
  Clock,
  CheckCircle2,
  AlertTriangle,
  History,
} from "lucide-react";
import type { MilyemActionLog, MilyemEvaluatedOrder } from "@/types/milyem";
import {
  formatDiff,
  formatGram,
  formatMilyem,
  formatRuleSummary,
  getColorLabel,
} from "@/services/milyemService";

interface MilyemOrderDetailModalProps {
  order: MilyemEvaluatedOrder | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actionLogs: MilyemActionLog[];
  onSaveOverride: (
    orderNo: string,
    payload: {
      note: string;
    }
  ) => void;
  onOpenRuleEditor: (order: MilyemEvaluatedOrder) => void;
  onOpenMailForOrder: (order: MilyemEvaluatedOrder) => void;
}

export default function MilyemOrderDetailModal({
  order,
  open,
  onOpenChange,
  actionLogs,
  onSaveOverride,
  onOpenRuleEditor,
  onOpenMailForOrder,
}: MilyemOrderDetailModalProps) {
  const [noteDraft, setNoteDraft] = useState<{
    key: string;
    value: string;
  } | null>(null);

  if (!order) return null;

  const currentNoteKey = `${order.rowKey}:${open}`;
  const note =
    noteDraft && noteDraft.key === currentNoteKey ? noteDraft.value : order.note;
  const setNote = (value: string) =>
    setNoteDraft({ key: currentNoteKey, value });

  const orderLogs = actionLogs.filter((l) => l.orderNo === order.orderNo);

  const statusBanner = order.isSuperseded
    ? {
        bg: "bg-muted text-muted-foreground border border-border",
        text: "GİDERİLDİ — Bu Siparişin Daha Yeni Ölçümü Tolerans İçinde (Normal)",
      }
    : order.evalStatus === "LOW"
      ? {
          bg: "bg-red-600 text-white",
          text: "STANDART ALTI (KIRMIZI) — Tekrar Numune / Kontrol Gerekli",
        }
      : order.evalStatus === "HIGH"
        ? {
            bg: "bg-blue-600 text-white",
            text: "STANDART ÜSTÜ (MAVİ) — Tekrar Numune / Kontrol Gerekli",
          }
        : order.evalStatus === "TOLERABLE"
          ? {
              bg: "bg-violet-600 text-white",
              text: "TOLERE EDİLEBİLİR — Fark 0,5'ten Küçük",
            }
          : order.evalStatus === "PENDING_LAB"
          ? {
              bg: "bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30",
              text: "ANALİZ BEKLENİYOR — ZLABR Kaydı Henüz Girilmemiş",
            }
          : order.evalStatus === "NO_RULE"
            ? {
                bg: "bg-muted text-muted-foreground border border-border",
                text: "KURAL TANIMSIZ — Bu Malzeme İçin DB'de ZMIN–ZMAX Kaydı Yok",
              }
            : {
                bg: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30",
                text: order.hasResolvedPriorDeviation
                  ? "NORMAL — Son Ölçüm Tolerans Aralığında (Önceki Sapma Giderildi)"
                  : "NORMAL — Milyem Tolerans Aralığında",
              };

  const handleSave = () => {
    onSaveOverride(order.orderNo, {
      note: note.trim(),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div>
              <DialogTitle className="flex items-center gap-2 text-xl font-black">
                <span className="font-mono text-amber-600 dark:text-amber-400">
                  #{order.orderNo}
                </span>
                <span>{order.materialNo}</span>
                <Badge variant="outline" className="text-xs font-bold">
                  {order.carat} Ayar · {getColorLabel(order.color)}
                </Badge>
              </DialogTitle>
              <DialogDescription className="mt-1">
                {order.materialShortText} · Üretim Tarihi: {order.productionDate}
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenRuleEditor(order)}
                className="gap-1.5 text-xs font-bold"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-amber-500" />
                {order.isCustomRule ? "Kuralı Düzenle" : "Malzemeye Kural Ekle"}
              </Button>
              {order.evalStatus !== "TOLERABLE" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onOpenMailForOrder(order)}
                  className="gap-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Atölye Maili
                </Button>
              )}
            </div>
          </div>
        </DialogHeader>

        {/* Durum Şeridi */}
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-black tracking-wide flex flex-wrap items-center justify-between gap-2 ${statusBanner.bg}`}
        >
          <span className="flex items-center gap-2">
            {order.evalStatus === "NORMAL" ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : order.evalStatus === "PENDING_LAB" ? (
              <Clock className="w-4 h-4" />
            ) : (
              <AlertTriangle className="w-4 h-4" />
            )}
            {statusBanner.text}
          </span>
          <span className="opacity-90 font-mono text-[11px]">
            {order.isCustomRule
              ? `ZMIN–ZMAX: ${formatRuleSummary(order.appliedRule)}`
              : formatRuleSummary(order.appliedRule)}
          </span>
        </div>

        {/* 3 Özet Metrik */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl border border-border bg-card">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Ayarlanan Milyem (MB51)
            </div>
            <div className="text-2xl font-black font-mono mt-1">
              {formatMilyem(order.ayarlananMilyem, 2)}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1 font-mono">
              {formatGram(order.totalHasQty)} / {formatGram(order.totalQty)} × 1000
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-border bg-card">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Laboratuvar Milyem (ZLABR)
            </div>
            <div className="text-2xl font-black font-mono mt-1">
              {formatMilyem(order.labMilyem, 2)}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              {order.labReadings.length === 0
                ? "Henüz ölçüm yok"
                : `${order.labReadings.length} ölçüm · Son tarih: ${order.lastAnalysisDate || "-"}`}
            </div>
          </div>

          <div
            className={`p-3.5 rounded-xl border ${
              order.evalStatus === "LOW"
                ? "border-red-500/40 bg-red-500/10"
                : order.evalStatus === "HIGH"
                  ? "border-blue-500/40 bg-blue-500/10"
                  : order.evalStatus === "TOLERABLE"
                    ? "border-violet-500/40 bg-violet-500/10"
                    : "border-border bg-card"
            }`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Fark (Lab − Ayarlanan)
            </div>
            <div
              className={`text-2xl font-black font-mono mt-1 ${
                order.evalStatus === "LOW"
                  ? "text-red-600 dark:text-red-400"
                  : order.evalStatus === "HIGH"
                    ? "text-blue-600 dark:text-blue-400"
                    : order.evalStatus === "TOLERABLE"
                      ? "text-violet-600 dark:text-violet-400"
                      : "text-foreground"
              }`}
            >
              {formatDiff(order.fark)}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              {order.lastMailedAt ? (
                <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                  Atölye&apos;ye mail atıldı (
                  {new Date(order.lastMailedAt).toLocaleString("tr-TR", {
                    day: "2-digit",
                    month: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  )
                </span>
              ) : (
                <span>Henüz mail bildirimi yok</span>
              )}
            </div>
          </div>
        </div>

        {/* ZLAB Ölçümleri */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-2.5 bg-muted/40 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
              <FlaskConical className="w-4 h-4 text-amber-500" />
              Laboratuvar Ölçümleri (ZLABR — {order.labReadings.length} Kayıt)
            </div>
            {order.hasMultipleReadings && (
              <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                Her ölçüm ana tabloda kendi satırında gösterilir (vurgulu satır
                seçili ölçüm)
              </span>
            )}
          </div>
          {order.labReadings.length === 0 ? (
            <div className="p-4 text-sm text-muted-foreground text-center">
              Bu sipariş için henüz ZLABR analiz sonucu gelmemiş.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground bg-muted/20">
                    <th className="py-2 px-3 text-left font-bold">Analiz Tarihi</th>
                    <th className="py-2 px-3 text-left font-bold">
                      Etiket (BAŞI/SONU)
                    </th>
                    <th className="py-2 px-3 text-right font-bold">
                      Altın Milyem
                    </th>
                    <th className="py-2 px-3 text-right font-bold">Gümüş</th>
                    <th className="py-2 px-3 text-right font-bold">Fark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {order.labReadings.map((r) => {
                    const rowDiff = r.goldMilyem - order.ayarlananMilyem;
                    const isSelected = order.activeReading?.id === r.id;
                    return (
                      <tr
                        key={r.id}
                        className={isSelected ? "bg-amber-500/10" : ""}
                      >
                        <td className="py-2 px-3 font-mono">{r.analysisDate}</td>
                        <td className="py-2 px-3">
                          {r.tag ? (
                            <Badge
                              variant="secondary"
                              className="text-[10px] font-bold"
                            >
                              {r.tag}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold">
                          {formatMilyem(r.goldMilyem, 2)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-muted-foreground">
                          {formatMilyem(r.silverMilyem, 1)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold">
                          {formatDiff(rowDiff)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* MB51 Hammadde Reçetesi */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-2.5 bg-muted/40 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
              <Layers className="w-4 h-4 text-emerald-500" />
              MB51 Hammadde Tüketim Dökümü ({order.mb51Items.length} Kalem)
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              Depo: 100 · İşlem: Y53 · Üretim Yeri: 1001
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground bg-muted/20">
                  <th className="py-2 px-3 text-left font-bold">Malzeme Kodu</th>
                  <th className="py-2 px-3 text-left font-bold">
                    Malzeme Açıklaması
                  </th>
                  <th className="py-2 px-3 text-right font-bold">Miktar (g)</th>
                  <th className="py-2 px-3 text-right font-bold">
                    Has Miktarı (g)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {order.mb51Items.map((item, idx) => (
                  <tr key={`${item.materialCode}-${idx}`}>
                    <td className="py-2 px-3 font-mono font-semibold">
                      {item.materialCode}
                    </td>
                    <td className="py-2 px-3">{item.materialDescription}</td>
                    <td className="py-2 px-3 text-right font-mono">
                      {item.qty.toLocaleString("tr-TR", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 3,
                      })}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-amber-700 dark:text-amber-400">
                      {item.hasQty !== 0
                        ? item.hasQty.toLocaleString("tr-TR", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 3,
                          })
                        : "0,00"}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border bg-muted/30 font-bold">
                  <td
                    colSpan={2}
                    className="py-2 px-3 text-right uppercase text-[11px]"
                  >
                    Toplam
                  </td>
                  <td className="py-2 px-3 text-right font-mono">
                    {order.totalQty.toLocaleString("tr-TR", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 3,
                    })}
                  </td>
                  <td className="py-2 px-3 text-right font-mono text-amber-700 dark:text-amber-400">
                    {order.totalHasQty.toLocaleString("tr-TR", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 3,
                    })}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Açıklama (FR.KL.76 Rapor Notu) */}
        <div className="rounded-xl border border-border bg-card p-4 space-y-2.5">
          <label className="text-xs font-black uppercase tracking-wider text-foreground block">
            Açıklama (FR.KL.76 Rapor Notu)
          </label>
          <Textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Örn: Tekrar numune istendi, Atölye Merkez'e bildirildi..."
          />
          <div className="flex justify-end">
            <Button
              type="button"
              onClick={handleSave}
              className="bg-amber-600 hover:bg-amber-700 text-white font-bold gap-1.5"
            >
              <Save className="w-4 h-4" />
              Açıklamayı Kaydet
            </Button>
          </div>
        </div>

        {/* İşlem Geçmişi */}
        {orderLogs.length > 0 && (
          <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-muted-foreground">
              <History className="w-3.5 h-3.5" />
              Bildirim & Not Geçmişi ({orderLogs.length})
            </div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {orderLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between gap-2 text-xs bg-background border border-border/60 rounded-lg px-3 py-2"
                >
                  <div>
                    <div className="font-semibold text-foreground">
                      {log.summary}
                    </div>
                    {log.details && (
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {log.details}
                      </div>
                    )}
                  </div>
                  <div className="text-right shrink-0 text-[10px] text-muted-foreground font-mono">
                    <div>{log.performedBy}</div>
                    <div>
                      {new Date(log.createdAt).toLocaleString("tr-TR", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
