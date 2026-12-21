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
import {
  SlidersHorizontal,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import type {
  MilyemEvaluatedOrder,
  MilyemMaterialRule,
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
  isSaving?: boolean;
  onSave: (
    rule: Omit<MilyemMaterialRule, "id" | "updatedAt">,
    existingId?: string
  ) => Promise<void> | void;
}

export default function MilyemRuleModal(props: MilyemRuleModalProps) {
  const { open, onOpenChange, initialRule, presetMaterial } = props;
  const formKey = `${initialRule?.id ?? "new"}:${presetMaterial?.materialNo ?? ""}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <MilyemRuleModalForm key={formKey} {...props} />}
    </Dialog>
  );
}

function MilyemRuleModalForm({
  onOpenChange,
  initialRule,
  presetMaterial,
  availableMaterials,
  orders,
  isSaving = false,
  onSave,
}: MilyemRuleModalProps) {
  const [materialNo, setMaterialNo] = useState(
    () => initialRule?.materialNo || presetMaterial?.materialNo || ""
  );
  const [materialDescription, setMaterialDescription] = useState(
    () =>
      initialRule?.materialDescription ||
      presetMaterial?.materialShortText ||
      ""
  );
  const [minLimit, setMinLimit] = useState(() =>
    initialRule ? String(initialRule.minLimit) : ""
  );
  const [maxLimit, setMaxLimit] = useState(() =>
    initialRule ? String(initialRule.maxLimit) : ""
  );
  const [isActive, setIsActive] = useState(() =>
    initialRule ? initialRule.isActive : true
  );
  const [note, setNote] = useState(() => initialRule?.note || "");
  const [error, setError] = useState<string | null>(null);

  const handleMaterialSelect = (selectedCode: string) => {
    setMaterialNo(selectedCode);
    const found = availableMaterials.find((m) => m.materialNo === selectedCode);
    if (found) {
      setMaterialDescription(found.materialShortText);
    }
  };

  // Canlı etki önizlemesi
  const previewOrders = useMemo(() => {
    if (!minLimit.trim() || !maxLimit.trim()) return [];
    const parsedMin = Number(minLimit.replace(",", "."));
    const parsedMax = Number(maxLimit.replace(",", "."));
    if (Number.isNaN(parsedMin) || Number.isNaN(parsedMax)) return [];

    const mockRule: MilyemMaterialRule = {
      id: "preview",
      materialNo: materialNo.trim(),
      ruleType: "ABSOLUTE",
      minLimit: parsedMin,
      maxLimit: parsedMax,
      isActive: true,
      updatedAt: "",
    };

    const targetOrders = orders.filter(
      (o) => o.materialNo.toUpperCase() === materialNo.trim().toUpperCase()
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
  }, [materialNo, minLimit, maxLimit, orders]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMat = materialNo.trim().toUpperCase();
    const parsedMin = Number(minLimit.replace(",", "."));
    const parsedMax = Number(maxLimit.replace(",", "."));

    if (!cleanMat || cleanMat === "*") {
      setError("Geçerli bir malzeme kodu (MATNR) giriniz.");
      return;
    }
    if (
      !minLimit.trim() ||
      !maxLimit.trim() ||
      Number.isNaN(parsedMin) ||
      Number.isNaN(parsedMax)
    ) {
      setError("Alt limit (ZMIN) ve üst limit (ZMAX) geçerli sayısal değer olmalıdır.");
      return;
    }
    if (parsedMin > parsedMax) {
      setError("Alt limit (ZMIN), üst limitten (ZMAX) büyük olamaz.");
      return;
    }

    setError(null);
    try {
      await onSave(
        {
          materialNo: cleanMat,
          materialDescription: materialDescription.trim(),
          ruleType: "ABSOLUTE",
          minLimit: parsedMin,
          maxLimit: parsedMax,
          isActive,
          note: note.trim(),
        },
        initialRule?.id
      );
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Kural kaydedilirken bir hata oluştu."
      );
    }
  };

  return (
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-black">
            <SlidersHorizontal className="w-5 h-5 text-amber-500" />
            {initialRule
              ? `Kuralı Düzenle: ${initialRule.materialNo}`
              : "Yeni Malzeme Toleransı Kaydet (DB)"}
          </DialogTitle>
          <DialogDescription>
            Malzemeye özgü milyem alt ve üst sınırlarını (<code>MATNR / ZMIN / ZMAX</code>) MSSQL veritabanına kaydedin.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="rule-mat-select">Rapordaki Malzemeden Seç</Label>
              <select
                id="rule-mat-select"
                value={
                  availableMaterials.some((m) => m.materialNo === materialNo)
                    ? materialNo
                    : ""
                }
                onChange={(e) => handleMaterialSelect(e.target.value)}
                disabled={Boolean(initialRule)}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
              >
                <option value="">Listeden seçin veya elle yazın...</option>
                {availableMaterials.map((m) => (
                  <option key={m.materialNo} value={m.materialNo}>
                    {m.materialNo} — {m.materialShortText.slice(0, 30)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rule-mat-code">Malzeme Kodu (MATNR) *</Label>
              <Input
                id="rule-mat-code"
                value={materialNo}
                onChange={(e) => setMaterialNo(e.target.value)}
                placeholder="Örn: YS000441-14Y"
                disabled={Boolean(initialRule)}
                className="font-mono uppercase font-bold"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rule-mat-desc">Malzeme Açıklaması (Opsiyonel)</Label>
            <Input
              id="rule-mat-desc"
              value={materialDescription}
              onChange={(e) => setMaterialDescription(e.target.value)}
              placeholder="Malzeme kısa metni"
            />
          </div>

          {/* Limit Değerleri (ZMIN - ZMAX) */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/5 space-y-1.5">
              <Label
                htmlFor="rule-min"
                className="flex items-center gap-1.5 text-red-600 dark:text-red-400 font-bold text-xs"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                Alt Limit — ZMIN (Kırmızı)
              </Label>
              <Input
                id="rule-min"
                type="number"
                step="0.1"
                placeholder="Örn: 584,7"
                value={minLimit}
                onChange={(e) => setMinLimit(e.target.value)}
                className="font-mono font-bold"
              />
              <p className="text-[10px] text-muted-foreground">
                {minLimit.trim()
                  ? `Lab Milyem < ${minLimit} ise satır KIRMIZI olur`
                  : "Laboratuvar alt sınır değeri"}
              </p>
            </div>

            <div className="p-3 rounded-xl border border-blue-500/30 bg-blue-500/5 space-y-1.5">
              <Label
                htmlFor="rule-max"
                className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-bold text-xs"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                Üst Limit — ZMAX (Mavi)
              </Label>
              <Input
                id="rule-max"
                type="number"
                step="0.1"
                placeholder="Örn: 587,0"
                value={maxLimit}
                onChange={(e) => setMaxLimit(e.target.value)}
                className="font-mono font-bold"
              />
              <p className="text-[10px] text-muted-foreground">
                {maxLimit.trim()
                  ? `Lab Milyem > ${maxLimit} ise satır MAVİ olur`
                  : "Laboratuvar üst sınır değeri"}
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
              placeholder="Örn: SAP Z-tablosu / Kalite Güvence onayı..."
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted/30">
            <div>
              <div className="text-sm font-semibold">Kural Aktif</div>
              <div className="text-xs text-muted-foreground">
                Pasif yapılırsa bu malzeme için standart tolerans (-0,3 / +2,0)
                uygulanır.
              </div>
            </div>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>

          {/* Canlı Önizleme */}
          {previewOrders.length > 0 && (
            <div className="rounded-xl border border-border bg-muted/20 p-3 space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                Mevcut Veride Canlı Önizleme ({previewOrders.length} ölçüm)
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
                      {formatMilyem(p.lab, 1)} | Fark: {formatDiff(p.fark)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        p.nextStatus === "LOW"
                          ? "bg-red-600 text-white"
                          : p.nextStatus === "HIGH"
                            ? "bg-blue-600 text-white"
                            : p.nextStatus === "TOLERABLE"
                              ? "bg-violet-600 text-white"
                              : p.nextStatus === "PENDING_LAB"
                                ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                                : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {p.nextStatus === "LOW"
                        ? "Kırmızı"
                        : p.nextStatus === "HIGH"
                          ? "Mavi"
                          : p.nextStatus === "TOLERABLE"
                            ? "Tolere"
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
              disabled={isSaving}
              onClick={() => onOpenChange(false)}
            >
              İptal
            </Button>
            <Button
              type="submit"
              disabled={isSaving}
              className="bg-amber-600 hover:bg-amber-700 text-white font-bold gap-1.5"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              Veritabanına Kaydet
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
  );
}
