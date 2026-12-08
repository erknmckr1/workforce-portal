import { useEffect, useState } from "react";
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
import { Mail, Send, Info } from "lucide-react";
import type { MilyemEvaluatedOrder } from "@/types/milyem";
import {
  formatDiff,
  formatMilyem,
  formatRuleSummary,
} from "@/services/milyemService";

interface MilyemMailPreviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orders: MilyemEvaluatedOrder[];
  onConfirmSend: (payload: {
    recipients: string[];
    cc: string[];
    subject: string;
    message: string;
    orderNos: string[];
  }) => void;
}

export default function MilyemMailPreviewModal({
  open,
  onOpenChange,
  orders,
  onConfirmSend,
}: MilyemMailPreviewModalProps) {
  const [toField, setToField] = useState("atolyemerkez@midas.com.tr");
  const [ccField, setCcField] = useState("uretimmuduru@midas.com.tr");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!open) return;
    const prodDate = orders[0]?.productionDate || "";
    setSubject(
      `Atölye Günlük Milyem Kontrolü — Tekrar Kontrol / Sorgulama (${prodDate})`
    );
    setMessage(
      "Merhaba,\n\nAşağıdaki üretim siparişlerinde laboratuvar milyem sonuçları tanımlı tolerans aralığının dışında çıkmıştır. Sorgulama ve tekrar numune kontrolü için geri dönüşünüzü rica ederiz."
    );
  }, [open, orders]);

  const handleSend = () => {
    const recipients = toField
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const cc = ccField
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    onConfirmSend({
      recipients,
      cc,
      subject: subject.trim(),
      message: message.trim(),
      orderNos: orders.map((o) => o.orderNo),
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-black">
            <Mail className="w-5 h-5 text-indigo-500" />
            Atölye Merkez Bildirim Maili Önizleme ({orders.length} Sipariş)
          </DialogTitle>
          <DialogDescription>
            SAP ve SMTP backend bağlantısı tamamlandığında bu ekran doğrudan
            kurumsal e-posta servisi üzerinden gönderim yapacaktır. Şu an
            prototip modunda gönderimi simüle edip sipariş aksiyon geçmişine
            işler.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 rounded-lg px-3 py-2">
            <Info className="w-4 h-4 shrink-0" />
            <span>
              Prototip Modu: &quot;Gönderimi Kaydet&quot; dediğinizde seçili
              siparişlerde <strong>Mail Gönderildi</strong> izi ve tarihçesi
              kaydedilir.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="mail-to">Alıcı (To)</Label>
              <Input
                id="mail-to"
                value={toField}
                onChange={(e) => setToField(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="mail-cc">Bilgi (CC)</Label>
              <Input
                id="mail-cc"
                value={ccField}
                onChange={(e) => setCcField(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="mail-subject">Konu</Label>
            <Input
              id="mail-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="mail-body">Giriş Metni</Label>
            <Textarea
              id="mail-body"
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>

          {/* HTML Tablo Önizleme */}
          <div className="rounded-xl border border-border overflow-hidden">
            <div className="px-3 py-2 bg-muted/50 border-b border-border text-[11px] font-black uppercase tracking-wider text-muted-foreground">
              Mail İçine Eklenecek FR.KL.76 Tablosu
            </div>
            <div className="overflow-x-auto max-h-60">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-muted/30 border-b border-border text-muted-foreground">
                    <th className="py-2 px-2.5 text-left">Sipariş</th>
                    <th className="py-2 px-2.5 text-left">Malzeme</th>
                    <th className="py-2 px-2.5 text-right">Ayarlanan</th>
                    <th className="py-2 px-2.5 text-right">Lab</th>
                    <th className="py-2 px-2.5 text-right">Fark</th>
                    <th className="py-2 px-2.5 text-left">Kural</th>
                    <th className="py-2 px-2.5 text-left">Açıklama</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {orders.map((o) => (
                    <tr
                      key={o.rowKey}
                      className={
                        o.evalStatus === "LOW"
                          ? "bg-red-500/15"
                          : o.evalStatus === "HIGH"
                            ? "bg-blue-500/15"
                            : ""
                      }
                    >
                      <td className="py-2 px-2.5 font-mono font-bold">
                        {o.orderNo}
                        {o.readingTag ? ` (${o.readingTag})` : ""}
                      </td>
                      <td className="py-2 px-2.5 font-mono">{o.materialNo}</td>
                      <td className="py-2 px-2.5 text-right font-mono">
                        {formatMilyem(o.ayarlananMilyem, 1)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono font-bold">
                        {formatMilyem(o.labMilyem, 1)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono font-bold">
                        {formatDiff(o.fark, 2)}
                      </td>
                      <td className="py-2 px-2.5 text-[11px] text-muted-foreground">
                        {formatRuleSummary(o.appliedRule)}
                      </td>
                      <td className="py-2 px-2.5">{o.note || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Kapat
          </Button>
          <Button
            type="button"
            onClick={handleSend}
            disabled={orders.length === 0}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold gap-1.5"
          >
            <Send className="w-4 h-4" />
            Gönderimi Kaydet (Simüle Et)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
