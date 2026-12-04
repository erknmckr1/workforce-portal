import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Save,
  RotateCcw,
  Search,
  History,
  Calculator,
  AlertCircle,
  Edit2,
} from "lucide-react";
import { toast } from "sonner";
import apiClient from "../../lib/api";
import { useAuthStore } from "../../store/authStore";

interface ScrapMeasurement {
  id: number;
  order_no: string;
  operator_id: string;
  area_name: string;
  entry_measurement: number;
  exit_measurement: number;
  gold_setting: number;
  gold_pure_scrap: number;
  measurement_diff: number;
  weighed_quantity?: number;
  weighed_weight?: number;
  result_weight?: number;
  zimpara_gram?: number | null;
  createdAt: string;
}

interface FirePopupProps {
  onClose: () => void;
  areaName: string;
  operatorId?: string;
}

const FirePopup: React.FC<FirePopupProps> = ({
  onClose,
  areaName,
  operatorId,
}) => {
  const isDokum = areaName.trim().toLowerCase() === "dokum";
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<ScrapMeasurement[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const orderInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    orderInputRef.current?.focus();
  }, []);

  const [orderInfo, setOrderInfo] = useState<{
    materialNo: string;
    description: string;
    systemWeight: number | null;
  } | null>(null);

  const [form, setForm] = useState<{
    orderId: string;
    goldSetting: number;
    entryGramage: number | string;
    exitGramage: number | string;
    gold_pure_scrap: number;
    diffirence: number;
    weighedQuantity: string;
    weighedWeight: string;
    resultWeight: string;
  }>({
    orderId: "",
    goldSetting: 0,
    entryGramage: 0,
    exitGramage: 0,
    gold_pure_scrap: 0,
    diffirence: 0,
    weighedQuantity: "",
    weighedWeight: "",
    resultWeight: "",
  });

  // Otomatik hesaplamalar
  useEffect(() => {
    const entry = Number(form.entryGramage) || 0;
    const exit = Number(form.exitGramage) || 0;
    const diff = entry - exit;

    const caratMultiplier: Record<number, number> = {
      8: 0.33,
      10: 0.416,
      14: 0.585,
      18: 0.75,
      21: 0.875,
      22: 0.916,
    };

    const multiplier = caratMultiplier[Number(form.goldSetting)] || 1;
    const pureScrap = diff * multiplier;

    setForm((prev) => ({
      ...prev,
      diffirence: Number(diff.toFixed(4)),
      gold_pure_scrap: Number(pureScrap.toFixed(4)),
    }));
  }, [form.entryGramage, form.exitGramage, form.goldSetting]);

  // Otomatik tartılan adet/gramaj sonuç hesaplaması
  useEffect(() => {
    const qty = parseFloat(form.weighedQuantity);
    const wt = parseFloat(form.weighedWeight);
    if (!isNaN(qty) && qty > 0 && !isNaN(wt) && wt > 0) {
      const res = wt / qty;
      setForm((prev) => ({ ...prev, resultWeight: res.toFixed(3) }));
    } else {
      setForm((prev) => ({ ...prev, resultWeight: "" }));
    }
  }, [form.weighedQuantity, form.weighedWeight]);


  const handleSearchOrder = async () => {
    if (!form.orderId) return;
    setLoading(true);
    try {
      const res = await apiClient.get(`/mes/order/${form.orderId}`);
      // CARAT bazen string içinde gelebilir (örn: "14K"), sadece rakamları alalım
      const rawCarat = res.data.CARAT || "0";
      const numericCarat = parseFloat(rawCarat.replace(/[^0-9.]/g, ""));

      const matNo = res.data.MATERIAL_NO || "";
      const desc = res.data.ITEM_DESCRIPTION || "";
      let sysWeight: number | null = null;

      if (matNo) {
        try {
          const limitRes = await apiClient.get(`/mes/measure-limits/${matNo}`);
          sysWeight = limitRes.data.weight_50cm || null;
        } catch (err) {
          console.log("Zincir limitleri çekilemedi:", err);
        }
      }

      setOrderInfo({
        materialNo: matNo,
        description: desc,
        systemWeight: sysWeight,
      });

      // Siparişe ait geçmişi (sadece ilgili bölüm için) çek
      const historyRes = await apiClient.get<ScrapMeasurement[]>(
        "/mes/scrap-measurements",
        { params: { order_no: form.orderId, area_name: areaName } },
      );
      const historyList: ScrapMeasurement[] = historyRes.data || [];
      setHistory(historyList);

      // Varsayılan olarak her zaman sıfır Giriş Modu ile açalım
      setSelectedId(null);
      setForm({
        orderId: form.orderId,
        goldSetting: numericCarat,
        entryGramage: 0,
        exitGramage: 0,
        gold_pure_scrap: 0,
        diffirence: 0,
        weighedQuantity: "",
        weighedWeight: "",
        resultWeight: "",
      });

      const hasOpenRecord = historyList.some((item: ScrapMeasurement) => !item.exit_measurement);
      if (hasOpenRecord) {
        toast.info("Sipariş getirildi. Yeni giriş yapabilir veya sağ listedeki açık kayda tıklayarak çıkış yapabilirsiniz.");
      } else {
        toast.success("Sipariş bilgileri getirildi. Giriş işlemini başlatabilirsiniz.");
      }
    } catch (error) {
      console.log(error);
      toast.error("Sipariş bulunamadı veya bir hata oluştu.");
      setOrderInfo(null);
      setSelectedId(null);
      setHistory([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!form.orderId) {
      toast.error("Lütfen önce geçerli bir sipariş barkodu okutunuz.");
      return;
    }

    const isExitMode = selectedId !== null;

    // Giriş modunda doğrulamalar: Giriş Gramajı 0'dan büyük olmalı
    if (!isExitMode) {
      const entryGram = parseFloat(String(form.entryGramage));
      if (isNaN(entryGram) || entryGram <= 0) {
        toast.error("Lütfen Giriş Gramajını sıfırdan büyük olacak şekilde giriniz.");
        return;
      }
    }

    // Çıkış modunda doğrulamalar: Çıkış Gramı, Tartılan Adet ve Tartılan Gram 0'dan büyük olmalı
    if (isExitMode) {
      const exitGram = parseFloat(String(form.exitGramage));
      const weighedQty = parseInt(form.weighedQuantity);
      const weighedWt = parseFloat(form.weighedWeight);

      if (isNaN(exitGram) || exitGram <= 0) {
        toast.error("Lütfen Çıkış Gramajını sıfırdan büyük olacak şekilde giriniz.");
        return;
      }

      if (isNaN(weighedQty) || weighedQty <= 0 || isNaN(weighedWt) || weighedWt <= 0) {
        toast.error("Lütfen Tartılan Adet ve Tartılan Gram alanlarını sıfırdan büyük olacak şekilde doldurunuz.");
        return;
      }
    }

    setLoading(true);
    try {
      const payloadFormState = {
        ...form,
        entryGramage: parseFloat(String(form.entryGramage)) || 0,
        exitGramage: parseFloat(String(form.exitGramage)) || 0,
        weighedQuantity: form.weighedQuantity ? parseInt(form.weighedQuantity) : null,
        weighedWeight: form.weighedWeight ? parseFloat(form.weighedWeight) : null,
        resultWeight: form.resultWeight ? parseFloat(form.resultWeight) : null,
      };

      if (selectedId) {
        await apiClient.put("/mes/scrap-measurements", {
          formState: payloadFormState,
          id: selectedId,
        });
        toast.success("Ölçüm tamamlandı ve güncellendi.");
      } else {
        await apiClient.post("/mes/scrap-measurements", {
          formState: payloadFormState,
          user_id: operatorId || user?.id_dec,
          areaName,
        });
        toast.success("Giriş ölçümü başarıyla kaydedildi.");
      }
      
      // Kaydedilen siparişin geçmişini güncelle (sağ listede anında görünsün)
      const currentOrderId = form.orderId;
      setSelectedId(null);
      
      const historyRes = await apiClient.get<ScrapMeasurement[]>(
        "/mes/scrap-measurements",
        { params: { order_no: currentOrderId, area_name: areaName } },
      );
      setHistory(historyRes.data || []);

      // Sipariş barkod kutusunu ve form girdilerini temizle, ancak sağdaki geçmiş kalsın (full = false)
      resetForm(false);
      setTimeout(() => {
        orderInputRef.current?.focus();
      }, 100);
    } catch (error: unknown) {
      const err = error as { message?: string; response?: { data?: { message?: string } } };
      toast.error("İşlem başarısız oldu.", {
        description: err?.message || err?.response?.data?.message || "Bilinmeyen bir hata oluştu.",
      });
    } finally {
      setLoading(false);
    }
  };

  const resetForm = (full = true) => {
    setForm((prev) => ({
      orderId: "", // Her zaman sipariş kutusunu temizle ki yeni barkod okutulabilsin
      goldSetting: full ? 0 : prev.goldSetting,
      entryGramage: 0,
      exitGramage: 0,
      gold_pure_scrap: 0,
      diffirence: 0,
      weighedQuantity: "",
      weighedWeight: "",
      resultWeight: "",
    }));
    setSelectedId(null); // Her zaman seçili ID'yi temizle (Yeni Giriş moduna dön)
    if (full) {
      setOrderInfo(null);
      setHistory([]);
    }
  };

  const handleEdit = async (item: ScrapMeasurement) => {
    setSelectedId(item.id);
    setForm({
      orderId: item.order_no,
      goldSetting: item.gold_setting,
      entryGramage: item.entry_measurement,
      exitGramage: item.exit_measurement,
      gold_pure_scrap: item.gold_pure_scrap,
      diffirence: item.measurement_diff,
      weighedQuantity: String(item.weighed_quantity ?? ""),
      weighedWeight: String(item.weighed_weight ?? ""),
      resultWeight: String((isDokum ? item.zimpara_gram : item.result_weight) ?? ""),
    });

    // Edit modunda sipariş detaylarını göster
    try {
      const res = await apiClient.get(`/mes/order/${item.order_no}`);
      const matNo = res.data.MATERIAL_NO || "";
      const desc = res.data.ITEM_DESCRIPTION || "";
      let sysWeight: number | null = null;
      if (matNo) {
        try {
          const limitRes = await apiClient.get(`/mes/measure-limits/${matNo}`);
          sysWeight = limitRes.data.weight_50cm || null;
        } catch (err) {
          console.log("Zincir limitleri çekilemedi:", err);
        }
      }
      setOrderInfo({
        materialNo: matNo,
        description: desc,
        systemWeight: sysWeight,
      });
    } catch (err) {
      console.log(err);
      setOrderInfo(null);
    }
  };

  return (
    <div className="fixed inset-0 z-100 flex items-center justify-center p-4 bg-background/60 backdrop-blur-sm animate-in fade-in duration-300">
      <div className="bg-card/80 backdrop-blur-xl border border-border w-full rounded-3xl shadow-2xl overflow-hidden flex flex-col h-full">
        {/* Header */}
        <div className="shrink-0 px-6 py-3.5 border-b border-border flex items-center justify-between bg-linear-to-r from-mds/10 to-transparent">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-mds/20 rounded-xl">
              <Calculator className="text-mds" size={20} />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight text-foreground uppercase leading-tight">
                {areaName === "taslama" ? "Veri Girişi" : "Fire Veri Girişi"}
              </h2>
              <p className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider">
                {areaName} Terminali
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-secondary rounded-full transition-colors text-muted-foreground hover:text-foreground"
          >
            <X size={22} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden p-5 lg:p-6 grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-1 gap-6">
          {/* Left Column: Form */}
          <div className="lg:col-span-5 lg:h-full min-h-0 lg:overflow-y-auto lg:pr-1 space-y-3.5">
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-mds uppercase tracking-[0.2em] ml-1">
                Sipariş No / Barkod
              </label>
              <div className="relative group">
                <input
                  ref={orderInputRef}
                  type="text"
                  value={form.orderId}
                  onChange={(e) =>
                    setForm({ ...form, orderId: e.target.value.toUpperCase() })
                  }
                  onKeyDown={(e) => e.key === "Enter" && handleSearchOrder()}
                  placeholder="OKUTUN VEYA YAZIN..."
                  className="w-full bg-secondary/50 border border-border rounded-xl px-4 py-2.5 pr-12 text-base font-mono tracking-widest focus:border-mds/50 outline-none transition-all placeholder:text-muted-foreground/30"
                />
                <button
                  onClick={handleSearchOrder}
                  disabled={loading}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 bg-mds text-primary-foreground rounded-lg hover:bg-mds/80 transition-colors shadow-md shadow-mds/20"
                >
                  <Search size={16} />
                </button>
              </div>
              {orderInfo && (
                <div className="mt-2 px-3.5 py-2.5 bg-secondary/40 rounded-xl border border-border space-y-1 animate-in fade-in duration-200">
                  <div className="flex justify-between items-center gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="text-xs font-mono font-black text-primary truncate">
                        {orderInfo.materialNo}
                      </div>
                      {selectedId !== null ? (
                        <span className="bg-amber-500/10 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-full font-black text-[9px] uppercase border border-amber-500/20 shrink-0">
                           ÇIKIŞ KAYDI
                        </span>
                      ) : (
                        <span className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded-full font-black text-[9px] uppercase border border-emerald-500/20 shrink-0">
                           YENİ GİRİŞ
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-[10px] font-bold uppercase text-muted-foreground leading-snug line-clamp-2">
                    {orderInfo.description}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider ml-1">
                  Ayar
                </label>
                <input
                  type="number"
                  value={form.goldSetting}
                  disabled
                  onChange={(e) =>
                    setForm({ ...form, goldSetting: Number(e.target.value) })
                  }
                  className="w-full bg-secondary/30 border border-border rounded-xl px-3.5 py-2 text-sm outline-none focus:border-border transition-all font-bold"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider ml-1">
                  Fark (Gr)
                </label>
                <div className="w-full bg-mds/10 border border-mds/20 rounded-xl px-3.5 py-2 text-sm font-black text-mds">
                  {form.diffirence}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider ml-1">
                  Giriş Ölçüsü
                </label>
                <input
                  type="text"
                  value={form.entryGramage || ""}
                  onChange={(e) => {
                    const val = e.target.value.replace(",", ".");
                    if (!isNaN(Number(val)) || val === "" || val === ".") {
                      setForm({ ...form, entryGramage: val });
                    }
                  }}
                  className="w-full bg-secondary/30 border border-border rounded-xl px-3.5 py-2 text-sm outline-none focus:border-success/50 transition-all font-bold text-success"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider ml-1">
                  Çıkış Ölçüsü
                </label>
                <input
                  type="text"
                  value={form.exitGramage || ""}
                  disabled={selectedId === null}
                  onChange={(e) => {
                    const val = e.target.value.replace(",", ".");
                    if (!isNaN(Number(val)) || val === "" || val === ".") {
                      setForm({ ...form, exitGramage: val });
                    }
                  }}
                  className="w-full bg-secondary/30 disabled:opacity-50 disabled:cursor-not-allowed border border-border rounded-xl px-3.5 py-2 text-sm outline-none focus:border-destructive/50 transition-all font-bold text-destructive"
                />
              </div>
            </div>

            {/* Tartım Alanları */}
            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-border/50">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider ml-1">
                  Tartılan Adet
                </label>
                <input
                  type="number"
                  value={form.weighedQuantity}
                  disabled={selectedId === null}
                  onChange={(e) =>
                    setForm({ ...form, weighedQuantity: e.target.value })
                  }
                  placeholder="0"
                  className="w-full bg-secondary/30 disabled:opacity-50 disabled:cursor-not-allowed border border-border rounded-xl px-3.5 py-2 text-sm outline-none focus:border-primary transition-all font-bold"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider ml-1">
                  Tartılan Gram
                </label>
                <input
                  type="number"
                  value={form.weighedWeight}
                  disabled={selectedId === null}
                  onChange={(e) => {
                    const val = e.target.value.replace(",", ".");
                    setForm({ ...form, weighedWeight: val });
                  }}
                  placeholder="0.00"
                  className="w-full bg-secondary/30 disabled:opacity-50 disabled:cursor-not-allowed border border-border rounded-xl px-3.5 py-2 text-sm outline-none focus:border-primary transition-all font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider ml-1">
                  {isDokum ? "Zımpara Gram" : "Sonuç Gram"}
                </label>
                <div className="w-full bg-primary/10 border border-primary/20 rounded-xl px-3.5 py-2 font-black text-primary text-sm h-9.5 flex items-center justify-center">
                  {form.resultWeight ? `${form.resultWeight} g` : "-"}
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider ml-1">
                  Sistem Gramı
                </label>
                <div className="w-full bg-secondary/30 border border-border rounded-xl px-3.5 py-2 font-black text-foreground text-sm h-9.5 flex items-center justify-center">
                  {orderInfo && orderInfo.systemWeight !== null ? `${orderInfo.systemWeight} g` : "Tanımsız"}
                </div>
              </div>
            </div>

            <div className="px-4 py-3 bg-linear-to-br from-mds/20 to-orange-500/5 rounded-2xl border border-mds/20 relative overflow-hidden group flex items-center justify-between">
              <div className="absolute -right-2 top-1/2 -translate-y-1/2 opacity-10 group-hover:scale-110 transition-transform pointer-events-none">
                <Calculator size={48} />
              </div>
              <div className="relative z-10 text-[10px] font-black text-mds uppercase tracking-[0.2em]">
                Has Fire Hesabı
              </div>
              <div className="relative z-10 text-2xl font-black text-foreground tabular-nums tracking-tight">
                {form.gold_pure_scrap}{" "}
                <span className="text-xs font-light text-muted-foreground ml-0.5">
                  gr
                </span>
              </div>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                onClick={handleSave}
                disabled={loading}
                className="flex-1 bg-mds hover:bg-mds/80 text-primary-foreground font-bold py-3 rounded-xl shadow-lg shadow-mds/20 transition-all flex items-center justify-center gap-2 group active:scale-95"
              >
                <Save
                  size={18}
                  className="transition-transform"
                />
                <span className="uppercase tracking-widest text-xs">
                  {selectedId ? "Güncelle" : "Kaydet"}
                </span>
              </button>
              <button
                onClick={() => resetForm(true)}
                className="p-3 bg-secondary hover:bg-secondary/70 rounded-xl border border-border transition-all text-muted-foreground hover:text-foreground active:scale-95"
                title="Sıfırla"
              >
                <RotateCcw size={18} />
              </button>
            </div>
          </div>

          {/* Right Column: History */}
          <div className="lg:col-span-7 flex flex-col gap-4 lg:h-full min-h-0">
            <div className="shrink-0 flex items-center justify-between px-2">
              <div className="flex items-center gap-2 text-muted-foreground">
                <History size={16} />
                <span className="text-[10px] font-bold uppercase tracking-widest">
                  Geçmiş Ölçümler
                </span>
              </div>
              {history.length > 0 && (
                <span className="text-[10px] font-bold bg-secondary px-2 py-1 rounded-lg text-muted-foreground uppercase">
                  {history.length} Kayıt
                </span>
              )}
            </div>

            <div className="flex-1 min-h-80 max-h-125 lg:min-h-0 lg:max-h-none bg-secondary/20 rounded-3xl border border-border overflow-hidden flex flex-col">
              {history.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
                  <div className="w-16 h-16 bg-secondary flex items-center justify-center mb-4 rounded-full">
                    <Search className="text-muted-foreground/30" size={32} />
                  </div>
                  <p className="text-sm text-muted-foreground font-medium uppercase tracking-wider">
                    {form.orderId
                      ? "Bu sipariş için kayıt bulunamadı"
                      : "Sipariş okutarak geçmişi görebilirsiniz"}
                  </p>
                </div>
              ) : (
                <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-card/95 backdrop-blur-md">
                      <tr className="border-b border-border bg-secondary/40">
                        <th className="px-4 py-3.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                          Tarih
                        </th>
                        <th className="px-4 py-3.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                          Bölüm
                        </th>
                        <th className="px-4 py-3.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                          Giriş / Çıkış
                        </th>
                        <th className="px-4 py-3.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                          {isDokum ? "Zımpara Gram" : "Sonuç Gram"}
                        </th>
                        <th className="px-4 py-3.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                          Has Fire
                        </th>
                        <th className="px-4 py-3.5 text-right"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {history.map((item) => {
                        const areaLabels: Record<string, string> = {
                          taslama: "Taşlama",
                          dokum: "Döküm",
                          döküm: "Döküm",
                          buzlama: "Buzlama",
                          kurutiras: "Kuru Tıraş",
                          cekic: "Çekiç",
                          cila: "Cila",
                          tezgah: "Tezgah",
                          telcekme: "Tel Çekme",
                          kalite: "Kalite",
                        };
                        const displayArea =
                          areaLabels[item.area_name?.toLowerCase()] ||
                          item.area_name ||
                          "-";

                        return (
                        <tr
                          key={item.id}
                          onClick={() => handleEdit(item)}
                          className={`transition-all group cursor-pointer border-l-4 ${
                            selectedId === item.id
                              ? "bg-mds/10 border-mds shadow-inner"
                              : "hover:bg-secondary/50 border-transparent"
                          }`}
                        >
                          <td className="px-4 py-3.5">
                            <div className="text-xs font-bold text-foreground">
                              {new Date(item.createdAt).toLocaleDateString(
                                "tr-TR",
                              )}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              {new Date(item.createdAt).toLocaleTimeString(
                                "tr-TR",
                                { hour: "2-digit", minute: "2-digit" },
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-secondary border border-border text-foreground whitespace-nowrap">
                              {displayArea}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono text-success font-bold">
                                {item.entry_measurement}
                              </span>
                              <span className="text-muted-foreground/30">
                                /
                              </span>
                              {item.exit_measurement ? (
                                <span className="text-xs font-mono text-destructive font-bold">
                                  {item.exit_measurement}
                                </span>
                              ) : (
                                <span className="text-[9px] font-black text-amber-500 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded shrink-0">
                                  Çıkış Bekliyor
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="text-xs font-mono font-bold text-foreground">
                              {(() => {
                                const displayWeight = isDokum ? item.zimpara_gram : item.result_weight;
                                return displayWeight
                                  ? `${Number(displayWeight) % 1 === 0 ? displayWeight : Number(displayWeight).toFixed(3)} g`
                                  : "-";
                              })()}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="text-sm font-black text-mds tracking-tighter">
                              {item.gold_pure_scrap !== undefined && item.gold_pure_scrap !== null ? (Number(item.gold_pure_scrap) % 1 === 0 ? item.gold_pure_scrap : Number(item.gold_pure_scrap).toFixed(3)) : "-"}{" "}
                              <span className="text-[10px] font-normal text-muted-foreground">
                                gr
                              </span>
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div
                              className={`p-2 rounded-lg transition-all ${
                                selectedId === item.id
                                  ? "text-mds bg-mds/20 scale-110"
                                  : "text-muted-foreground group-hover:text-mds"
                              }`}
                            >
                              <Edit2 size={16} />
                            </div>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="shrink-0 flex items-start gap-3 p-4 bg-blue-500/5 rounded-2xl border border-blue-500/10">
              <AlertCircle className="text-blue-500 shrink-0" size={18} />
              <p className="text-[10px] text-blue-500/70 font-medium leading-relaxed uppercase">
                Has fire hesabı otomatik olarak (Giriş - Çıkış) * Ayar / 1000
                formülü ile hesaplanır. Manuel müdahale gerekiyorsa Ayar veya
                Ölçü alanlarını güncelleyebilirsiniz.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FirePopup;
