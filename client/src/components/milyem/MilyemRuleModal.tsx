import { useEffect, useMemo, useState } from "react";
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
import { SlidersHorizontal, ArrowDown, ArrowUp, CheckCircle2 } from "lucide-react";
import type {
  MilyemEvaluatedOrder,
  MilyemMaterialRule,
  MilyemRuleType,
} from "@/types/milyem";
import {
  evaluateOrderStatus,
  formatDiff,
  formatMilyem,
} from "@/services/milyemService";

interface MaterialOption {
  materialNo: string;
  materialShortText: string;
}

interface MilyemRuleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialRule: MilyemMaterialRule | null;
  presetMaterial?: MaterialOption | null;
  availableMaterials: MaterialOption[];
  orders: MilyemEvaluatedOrder[];
  onSave: (rule: Omit<MilyemMaterialRule, "id" | "updatedAt">, existingId?: string) => void;
}

export default function MilyemRuleModal({
  open,
  onOpenChange,
  initialRule,
  presetMaterial,
  availableMaterials,
  orders,
  onSave,
}: MilyemRuleModalProps) {
  const [materialNo, setMaterialNo] = useState("");
  const [materialDescription, setMaterialDescription] = useState("");
  const [ruleType, setRuleType] = useState<MilyemRuleType>("DIFF");
  const [minLimit, setMinLimit] = useState("-0.5");
  const [maxLimit, setMaxLimit] = useState("0.8");
  const [isActive, setIsActive] = useState(true);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const isGlobalRule = initialRule?.materialNo === "*";

  useEffect(() => {
    if (!open) return;
    setError(null);

    if (initialRule) {
      setMaterialNo(initialRule.materialNo);
      setMaterialDescription(initialRule.materialDescription || "");
      setRuleType(initialRule.ruleType);
      setMinLimit(String(initialRule.minLimit));
      setMaxLimit(String(initialRule.maxLimit));
      setIsActive(initialRule.isActive);
      setNote(initialRule.note || "");
    } else if (presetMaterial) {
      setMaterialNo(presetMaterial.materialNo);
      setMaterialDescription(presetMaterial.materialShortText);
      // İlgili malzemenin ayarlanan milyemine göre makul başlangıç değerleri
      const sampleOrder = orders.find(
        (o) => o.materialNo === presetMaterial.materialNo
      );
      setRuleType("DIFF");
      setMinLimit("-0.5");
      setMaxLimit("0.5");
      setIsActive(true);
      setNote(
        sampleOrder
          ? `Ayarlanan referans: ~${formatMilyem(sampleOrder.ayarlananMilyem, 1)} milyem`
          : ""
      );
    } else {
      setMaterialNo("");
      setMaterialDescription("");
      setRuleType("DIFF");
      setMinLimit("-0.5");
      setMaxLimit("0.5");
      setIsActive(true);
      setNote("");
    }
  }, [open, initialRule, presetMaterial, orders]);

  const handleRuleTypeSwitch = (nextType: MilyemRuleType) => {
    setRuleType(nextType);
    if (nextType === "ABSOLUTE") {
      const sampleOrder = orders.find(
        (o) => o.materialNo.toUpperCase() === materialNo.trim().toUpperCase()
      );
      if (sampleOrder && sampleOrder.ayarlananMilyem > 0) {
        const base = Math.round(sampleOrder.ayarlananMilyem * 10) / 10;
        setMinLimit((base - 0.5).toFixed(1));
        setMaxLimit((base + 0.5).toFixed(1));
      } else {
        setMinLimit("584.5");
        setMaxLimit("585.5");
      }
    } else {
      setMinLimit("-0.5");
      setMaxLimit("0.5");
    }
  };

  const handleMaterialSelect = (selectedCode: string) => {
    setMaterialNo(selectedCode);
    const found = availableMaterials.find((m) => m.materialNo === selectedCode);
    if (found) {
      setMaterialDescription(found.materialShortText);
      if (ruleType === "ABSOLUTE") {
        const sampleOrder = orders.find((o) => o.materialNo === selectedCode);
        if (sampleOrder && sampleOrder.ayarlananMilyem > 0) {
          const base = Math.round(sampleOrder.ayarlananMilyem * 10) / 10;
          setMinLimit((base - 0.5).toFixed(1));
          setMaxLimit((base + 0.5).toFixed(1));
        }
      }
    }
  };

  // Canlı etki önizlemesi
  const previewOrders = useMemo(() => {
    const parsedMin = Number(minLimit.replace(",", "."));
    const parsedMax = Number(maxLimit.replace(",", "."));
    if (Number.isNaN(parsedMin) || Number.isNaN(parsedMax)) return [];

    const mockRule: MilyemMaterialRule = {
      id: "preview",
      materialNo: materialNo.trim() || "*",
      ruleType,
      minLimit: parsedMin,
      maxLimit: parsedMax,
      isActive: true,
      updatedAt: "",
    };

    const targetOrders =
      materialNo.trim() === "*"
        ? orders.filter((o) => !o.isCustomRule).slice(0, 6)
        : orders.filter(
            (o) =>
              o.materialNo.toUpperCase() === materialNo.trim().toUpperCase()
          );

    return targetOrders.map((o) => ({
      rowKey: o.rowKey,
      orderNo: o.orderNo,
      readingTag: o.readingTag,
      ayarlanan: o.ayarlananMilyem,
      lab: o.labMilyem,
      fark: o.fark,
      nextStatus: evaluateOrderStatus(o.labMilyem, o.fark, mockRule),
    }));
  }, [materialNo, ruleType, minLimit, maxLimit, orders]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMat = materialNo.trim().toUpperCase();
    const parsedMin = Number(minLimit.replace(",", "."));
    const parsedMax = Number(maxLimit.replace(",", "."));

    if (!cleanMat) {
      setError("Malzeme kodu boş olamaz.");
      return;
    }
    if (Number.isNaN(parsedMin) || Number.isNaN(parsedMax)) {
      setError("Alt ve üst limit geçerli sayısal değer olmalıdır.");
      return;
    }
    if (parsedMin > parsedMax) {
      setError("Alt limit, üst limitten büyük olamaz.");
      return;
    }

    onSave(
      {
        materialNo: cleanMat,
        materialDescription: materialDescription.trim(),
        ruleType,
        minLimit: parsedMin,
        maxLimit: parsedMax,
        isActive,
        note: note.trim(),
      },
      initialRule?.id
    );
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-black">
            <SlidersHorizontal className="w-5 h-5 text-amber-500" />
            {initialRule
              ? isGlobalRule
                ? "Genel Varsayılan Kuralı Düzenle"
                : `Kuralı Düzenle: ${initialRule.materialNo}`
              : "Malzeme Özelinde Milyem Kuralı Ekle"}
          </DialogTitle>
          <DialogDescription>
            Malzeme bazlı alt limit (Kırmızı) ve üst limit (Mavi) eşiklerini
            belirleyin. Kaydettiğinizde tablodaki tüm siparişler anında yeniden
            değerlendirilir.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isGlobalRule && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="rule-mat-select">Mevcut Malzemeden Seç</Label>
                <select
                  id="rule-mat-select"
                  value={
                    availableMaterials.some((m) => m.materialNo === materialNo)
                      ? materialNo
                      : ""
                  }
                  onChange={(e) => handleMaterialSelect(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Listeden seçin veya elle yazın...</option>
                  {availableMaterials.map((m) => (
                    <option key={m.materialNo} value={m.materialNo}>
                      {m.materialNo} — {m.materialShortText.slice(0, 32)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rule-mat-code">Malzeme Kodu *</Label>
                <Input
                  id="rule-mat-code"
                  value={materialNo}
                  onChange={(e) => setMaterialNo(e.target.value)}
                  placeholder="Örn: YS000324-14Y"
                  disabled={Boolean(initialRule)}
                  className="font-mono uppercase"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="rule-mat-desc">Malzeme Açıklaması</Label>
            <Input
              id="rule-mat-desc"
              value={materialDescription}
              onChange={(e) => setMaterialDescription(e.target.value)}
              placeholder="Malzeme kısa metni"
            />
          </div>

          {/* Kural Tipi Seçimi */}
          <div className="space-y-2">
            <Label>Değerlendirme Yöntemi</Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleRuleTypeSwitch("DIFF")}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  ruleType === "DIFF"
                    ? "border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/30"
                    : "border-border bg-card hover:bg-muted/50"
                }`}
              >
                <div className="font-bold text-xs uppercase tracking-wider text-foreground">
                  Fark Bazlı (± Tolerans)
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  Lab − Ayarlanan farkına göre (örn. -0,5 / +0,5)
                </div>
              </button>

              <button
                type="button"
                disabled={isGlobalRule}
                onClick={() => handleRuleTypeSwitch("ABSOLUTE")}
                className={`p-3 rounded-xl border text-left transition-all ${
                  isGlobalRule
                    ? "opacity-40 cursor-not-allowed border-border"
                    : ruleType === "ABSOLUTE"
                      ? "border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/30 cursor-pointer"
                      : "border-border bg-card hover:bg-muted/50 cursor-pointer"
                }`}
              >
                <div className="font-bold text-xs uppercase tracking-wider text-foreground">
                  Sabit Milyem Aralığı
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  Doğrudan Lab milyemine göre (örn. 584,7 – 585,8)
                </div>
              </button>
            </div>
          </div>

          {/* Limit Değerleri */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/5 space-y-1.5">
              <Label
                htmlFor="rule-min"
                className="flex items-center gap-1.5 text-red-600 dark:text-red-400 font-bold text-xs"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                {ruleType === "DIFF"
                  ? "Alt Fark Limiti (Kırmızı)"
                  : "Minimum Milyem (Kırmızı)"}
              </Label>
              <Input
                id="rule-min"
                type="number"
                step="0.05"
                value={minLimit}
                onChange={(e) => setMinLimit(e.target.value)}
                className="font-mono font-bold"
              />
              <p className="text-[10px] text-muted-foreground">
                {ruleType === "DIFF"
                  ? `Fark < ${minLimit} ise satır KIRMIZI olur`
                  : `Lab < ${minLimit} ise satır KIRMIZI olur`}
              </p>
            </div>

            <div className="p-3 rounded-xl border border-blue-500/30 bg-blue-500/5 space-y-1.5">
              <Label
                htmlFor="rule-max"
                className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-bold text-xs"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                {ruleType === "DIFF"
                  ? "Üst Fark Limiti (Mavi)"
                  : "Maksimum Milyem (Mavi)"}
              </Label>
              <Input
                id="rule-max"
                type="number"
                step="0.05"
                value={maxLimit}
                onChange={(e) => setMaxLimit(e.target.value)}
                className="font-mono font-bold"
              />
              <p className="text-[10px] text-muted-foreground">
                {ruleType === "DIFF"
                  ? `Fark > ${maxLimit} ise satır MAVİ olur`
                  : `Lab > ${maxLimit} ise satır MAVİ olur`}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rule-note">Kural Notu (Opsiyonel)</Label>
            <Textarea
              id="rule-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Örn: Müşteri / standart spesifikasyonu gereği..."
            />
          </div>

          {!isGlobalRule && (
            <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted/30">
              <div>
                <div className="text-sm font-semibold">Kural Aktif</div>
                <div className="text-xs text-muted-foreground">
                  Pasif yapılırsa bu malzeme için Genel Varsayılan Kural devreye girer.
                </div>
              </div>
              <Switch checked={isActive} onCheckedChange={setIsActive} />
            </div>
          )}

          {/* Canlı Önizleme */}
          {previewOrders.length > 0 && (
            <div className="rounded-xl border border-border bg-muted/20 p-3 space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                Mevcut Veride Canlı Önizleme ({previewOrders.length} sipariş)
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {previewOrders.map((p) => (
                  <div
                    key={p.rowKey}
                    className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-background border border-border/60"
                  >
                    <span className="font-mono font-bold">
                      {p.orderNo}
                      {p.readingTag ? ` · ${p.readingTag}` : ""}
                    </span>
                    <span className="text-muted-foreground font-mono">
                      Ayar: {formatMilyem(p.ayarlanan, 1)} | Lab:{" "}
                      {formatMilyem(p.lab, 1)} | Fark: {formatDiff(p.fark, 2)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        p.nextStatus === "LOW"
                          ? "bg-red-600 text-white"
                          : p.nextStatus === "HIGH"
                            ? "bg-blue-600 text-white"
                            : p.nextStatus === "PENDING_LAB"
                              ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                              : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {p.nextStatus === "LOW"
                        ? "Kırmızı"
                        : p.nextStatus === "HIGH"
                          ? "Mavi"
                          : p.nextStatus === "PENDING_LAB"
                            ? "Bekliyor"
                            : "Normal"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="text-xs font-semibold text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              İptal
            </Button>
            <Button
              type="submit"
              className="bg-amber-600 hover:bg-amber-700 text-white font-bold gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              Kuralı Kaydet
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
