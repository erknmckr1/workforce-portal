import { useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Mail,
  Send,
  AlertTriangle,
  Clock,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import type {
  MilyemDeviationCase,
  MilyemEvaluatedOrder,
  MilyemMailConfig,
} from "@/types/milyem";
import {
  formatDiff,
  formatMilyem,
  formatRuleSummary,
} from "@/services/milyemService";

interface MilyemMailPreviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orders: MilyemEvaluatedOrder[];
  openCases: MilyemDeviationCase[];
  mailConfig?: MilyemMailConfig;
  isSending?: boolean;
  onConfirmSend: (payload: {
    selectedOrders: MilyemEvaluatedOrder[];
    includeReminderCaseIds: number[];
    recipientsTo: string[];
    recipientsCc: string[];
    replyTo: string;
    subject: string;
    introMessage: string;
  }) => Promise<void> | void;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (!Number.isNaN(d.getTime())) {
    return d.toLocaleDateString("tr-TR");
  }
  return iso.slice(0, 10);
}

export default function MilyemMailPreviewModal(
  props: MilyemMailPreviewModalProps
) {
  const { open, onOpenChange, orders, mailConfig } = props;
  const formKey = `${orders.map((o) => o.rowKey).join(",")}:${mailConfig?.defaultTo.join(",") ?? ""}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <MilyemMailPreviewModalForm key={formKey} {...props} />}
    </Dialog>
  );
}

function MilyemMailPreviewModalForm({
  onOpenChange,
  orders,
  openCases,
  mailConfig,
  isSending = false,
  onConfirmSend,
}: MilyemMailPreviewModalProps) {
  const [toField, setToField] = useState(() =>
    mailConfig && mailConfig.defaultTo.length > 0
      ? mailConfig.defaultTo.join(", ")
      : ""
  );
  const [ccField, setCcField] = useState(() =>
    mailConfig && mailConfig.defaultCc.length > 0
      ? mailConfig.defaultCc.join(", ")
      : ""
  );
  const [replyToField, setReplyToField] = useState(
    () => mailConfig?.replyTo || ""
  );
  const [subject, setSubject] = useState(() => {
    const dateLabel =
      orders[0]?.productionDate || new Date().toISOString().slice(0, 10);
    return `[FR.KL.76] Atölye Günlük Milyem Sapma Bildirimi (${dateLabel})`;
  });
  const [message, setMessage] = useState(
    () =>
      "Merhaba,\n\nAşağıdaki üretim siparişlerinde laboratuvar milyem sonuçları tanımlı tolerans aralığının dışında çıkmıştır. Tekrar numune veya inceleme neticesini paylaşmanızı rica ederiz."
  );
  const [includeReminders, setIncludeReminders] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Önceki günlerde bildirilmiş ve hâlâ OPEN olan hatırlatma adayları
  // (Seçili Bölüm 1 siparişleriyle çakışmayanlar)
  const selectedOrderNos = useMemo(
    () => new Set(orders.map((o) => o.orderNo)),
    [orders]
  );

  const availableReminderCases = useMemo(() => {
    const maxRem = mailConfig?.maxReminders ?? 3;
    return openCases.filter(
      (c) =>
        c.status === "OPEN" &&
        Boolean(c.firstNotifiedAt) &&
        c.reminderCount < maxRem &&
        !selectedOrderNos.has(c.orderNo)
    );
  }, [openCases, selectedOrderNos, mailConfig?.maxReminders]);

  const activeReminders = includeReminders ? availableReminderCases : [];

  const escalationThreshold = mailConfig?.escalationAfterReminders ?? 2;
  const escalationTriggered = activeReminders.some(
    (c) => c.reminderCount + 1 >= escalationThreshold
  );

  const totalCount = orders.length + activeReminders.length;

  const handleSend = async () => {
    const recipientsTo = toField
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const recipientsCc = ccField
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (recipientsTo.length === 0) {
      setError("En az bir alıcı e-posta adresi (Kime / TO) giriniz.");
      return;
    }
    if (!subject.trim()) {
      setError("Mail konusu boş olamaz.");
      return;
    }
    if (totalCount === 0) {
      setError("Gönderilecek en az bir sapmalı sipariş bulunmalıdır.");
      return;
    }

    setError(null);
    try {
      await onConfirmSend({
        selectedOrders: orders,
        includeReminderCaseIds: activeReminders.map((c) => c.id),
        recipientsTo,
        recipientsCc,
        replyTo: replyToField.trim(),
        subject: subject.trim(),
        introMessage: message.trim(),
      });
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Mail gönderimi sırasında bir hata oluştu."
      );
    }
  };

  return (
      <DialogContent className="sm:max-w-4xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-black">
            <Mail className="w-5 h-5 text-indigo-500" />
            Atölye Milyem Özet Maili Önizleme ({totalCount} Sipariş)
          </DialogTitle>
          <DialogDescription>
            İzin onayından bağımsız kurumsal SMTP üzerinden gerçek mail gönderir
            ve her tolerans dışı siparişi malzeme bazında MSSQL{" "}
            <code>milyem_mail_logs</code> tablosuna kaydeder.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {/* Alıcı & Reply-To */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <Label htmlFor="mail-to" className="text-xs font-bold">
                Alıcı (To) *
              </Label>
              <Input
                id="mail-to"
                value={toField}
                onChange={(e) => setToField(e.target.value)}
                placeholder="ornek@midas.com.tr"
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="mail-cc" className="text-xs font-bold">
                Bilgi (CC)
              </Label>
              <Input
                id="mail-cc"
                value={ccField}
                onChange={(e) => setCcField(e.target.value)}
                placeholder="kalite@midas.com.tr"
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="mail-reply-to" className="text-xs font-bold">
                Yanıt Adresi (Reply-To)
              </Label>
              <Input
                id="mail-reply-to"
                value={replyToField}
                onChange={(e) => setReplyToField(e.target.value)}
                placeholder="kalite@midas.com.tr"
                className="h-8 text-xs"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="mail-subject" className="text-xs font-bold">
              Konu *
            </Label>
            <Input
              id="mail-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="h-8 text-xs font-semibold"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="mail-body" className="text-xs font-bold">
              Giriş Metni
            </Label>
            <Textarea
              id="mail-body"
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="text-xs"
            />
          </div>

          {/* Eskalasyon Uyarısı */}
          {escalationTriggered && (mailConfig?.escalationCc.length || 0) > 0 && (
            <div className="flex items-center gap-2 text-xs bg-amber-500/10 border border-amber-500/40 text-amber-800 dark:text-amber-300 rounded-lg px-3 py-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                <strong>Yönetici Eskalasyonu Aktif:</strong>{" "}
                {escalationThreshold}. hatırlatmaya ulaşan açık sapma olduğu
                için{" "}
                <strong className="font-mono">
                  {mailConfig?.escalationCc.join(", ")}
                </strong>{" "}
                otomatik CC&apos;ye eklenecek.
              </span>
            </div>
          )}

          {/* BÖLÜM 1: YENİ / SEÇİLİ SAPMALAR */}
          {orders.length > 0 && (
            <div className="rounded-xl border border-border overflow-hidden">
              <div className="px-3 py-2 bg-red-500/10 border-b border-border flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-foreground">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                  Bölüm 1 — Yeni / Seçili Tolerans Dışı Sapmalar ({orders.length})
                </div>
              </div>
              <div className="overflow-x-auto max-h-48">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-muted/30 border-b border-border text-muted-foreground">
                      <th className="py-1.5 px-2.5 text-left">Sipariş</th>
                      <th className="py-1.5 px-2.5 text-left">Malzeme</th>
                      <th className="py-1.5 px-2 text-right">Ayarlanan</th>
                      <th className="py-1.5 px-2 text-right">Lab</th>
                      <th className="py-1.5 px-2 text-right">Fark</th>
                      <th className="py-1.5 px-2 text-left">Kural</th>
                      <th className="py-1.5 px-2 text-left">Açıklama</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {orders.map((o) => (
                      <tr
                        key={o.rowKey}
                        className={
                          o.evalStatus === "LOW"
                            ? "bg-red-500/12"
                            : o.evalStatus === "HIGH"
                              ? "bg-blue-500/12"
                              : ""
                        }
                      >
                        <td className="py-1.5 px-2.5 font-mono font-bold whitespace-nowrap">
                          #{o.orderNo}
                          {o.readingTag ? ` (${o.readingTag})` : ""}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono whitespace-nowrap">
                          {o.materialNo}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono">
                          {formatMilyem(o.ayarlananMilyem, 1)}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono font-bold">
                          {formatMilyem(o.labMilyem, 1)}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono font-bold">
                          {formatDiff(o.fark, 2)}
                        </td>
                        <td className="py-1.5 px-2 text-[11px] text-muted-foreground whitespace-nowrap">
                          {formatRuleSummary(o.appliedRule)}
                        </td>
                        <td className="py-1.5 px-2 truncate max-w-[160px]">
                          {o.note || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* BÖLÜM 2: ÖNCEKİ GÜNLERDEN AÇIK KALANLAR (HATIRLATMA) */}
          {availableReminderCases.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 overflow-hidden">
              <div className="px-3 py-2 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  <Clock className="w-3.5 h-3.5" />
                  Bölüm 2 — Önceki Günlerden Açık Kalanlar / Hatırlatma (
                  {availableReminderCases.length})
                </div>
                <div className="flex items-center gap-2 text-[11px] font-semibold">
                  <span className="text-muted-foreground">Maile Dahil Et</span>
                  <Switch
                    checked={includeReminders}
                    onCheckedChange={setIncludeReminders}
                  />
                </div>
              </div>
              {includeReminders && (
                <div className="overflow-x-auto max-h-40">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-muted/30 border-b border-border text-muted-foreground">
                        <th className="py-1.5 px-2.5 text-left">Sipariş</th>
                        <th className="py-1.5 px-2.5 text-left">Malzeme</th>
                        <th className="py-1.5 px-2 text-right">Lab</th>
                        <th className="py-1.5 px-2 text-right">Fark</th>
                        <th className="py-1.5 px-2 text-left">İlk Mail</th>
                        <th className="py-1.5 px-2 text-center">Hatırlatma</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {availableReminderCases.map((c) => (
                        <tr key={c.id} className="bg-amber-500/5">
                          <td className="py-1.5 px-2.5 font-mono font-bold">
                            #{c.orderNo}
                          </td>
                          <td className="py-1.5 px-2.5 font-mono">
                            {c.materialNo}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono font-bold">
                            {formatMilyem(c.labMilyem, 1)}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono font-bold">
                            {formatDiff(c.fark, 2)}
                          </td>
                          <td className="py-1.5 px-2 font-mono text-[11px] text-muted-foreground">
                            {formatShortDate(c.firstNotifiedAt)}
                          </td>
                          <td className="py-1.5 px-2 text-center">
                            <Badge
                              variant="outline"
                              className="text-[10px] font-bold border-amber-500/40 text-amber-700 dark:text-amber-300"
                            >
                              {c.reminderCount + 1}. Hatırlatma
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="text-xs font-semibold text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
              {error}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={isSending}
            onClick={() => onOpenChange(false)}
          >
            Vazgeç
          </Button>
          <Button
            type="button"
            onClick={handleSend}
            disabled={totalCount === 0 || isSending}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold gap-1.5"
          >
            {isSending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            {isSending ? "Gönderiliyor..." : "Maili Gönder & Logla"}
          </Button>
        </DialogFooter>
      </DialogContent>
  );
}
