import {
  AlertCircle,
  ArrowRight,
  GitMerge,
  ShieldCheck,
  RefreshCw,
  UserCheck,
  Info,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface ApprovalGuideModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const CHAIN_RULES = [
  {
    who: "Personel (Ustabaşı + Yönetici var)",
    steps: ["Ustabaşı", "Yönetici"],
    note: "Müdüre çıkmaz, 2. onayda tamamlanır.",
    badgeClass: "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/25",
  },
  {
    who: "Personel (Sadece Yönetici var)",
    steps: ["Yönetici", "Bölüm Müdürü"],
    note: "Ustabaşı opsiyoneldir; boşsa Yönetici → Müdür işler.",
    badgeClass: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/25",
  },
  {
    who: "Personel (Sadece Ustabaşı var)",
    steps: ["Ustabaşı", "Bölüm Müdürü"],
    note: "Yönetici boşsa 2. onay Bölüm Müdürüne gider.",
    badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25",
  },
  {
    who: "Personel (Ustabaşı & Yönetici boş)",
    steps: ["Bölüm Müdürü"],
    note: "Bölüm Müdürü 1. onaycıya yükselir, tek onayda tamamlanır.",
    badgeClass: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/25",
  },
  {
    who: "Ustabaşı izin aldığında",
    steps: ["Yönetici", "Bölüm Müdürü"],
    note: "Yönetici boşsa doğrudan Bölüm Müdürü onaylar.",
    badgeClass: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/25",
  },
  {
    who: "Birim Yöneticisi izin aldığında",
    steps: ["Bölüm Müdürü"],
    note: "Tek aşamada Bölüm Müdürü onaylar.",
    badgeClass: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/25",
  },
  {
    who: "Bölüm Müdürü / Müdür rolü",
    steps: ["Otomatik Onay"],
    note: "Üst onay zinciri gerekmez, talep doğrudan onaylanır.",
    badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  },
];

export function ApprovalGuideModal({ open, onOpenChange }: ApprovalGuideModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl w-[94vw] rounded-2xl p-0 border border-border/60 bg-card flex flex-col max-h-[85vh] overflow-hidden gap-0">
        {/* Başlık */}
        <DialogHeader className="px-6 py-4 border-b border-border/60 bg-muted/20 flex flex-row items-center gap-3 pr-12 space-y-0">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
            <AlertCircle size={18} />
          </div>
          <div className="text-left">
            <DialogTitle className="text-base font-black tracking-tight">
              Onay Hiyerarşisi Nasıl Çalışır?
            </DialogTitle>
            <p className="text-[11px] font-medium text-muted-foreground mt-0.5">
              İzin onay zinciri kuralları, otomatik senkronizasyon ve yetki mantığı
            </p>
          </div>
        </DialogHeader>

        {/* İçerik */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 custom-scrollbar space-y-5">
          {/* 1. Onay Zinciri Kuralları */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-foreground">
              <GitMerge size={14} className="text-primary" />
              1. Kademeli Onay Zinciri Kuralları
            </div>
            <div className="rounded-xl border border-border/60 divide-y divide-border/50 overflow-hidden bg-muted/10">
              {CHAIN_RULES.map((rule) => (
                <div
                  key={rule.who}
                  className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-foreground">{rule.who}</div>
                    <div className="text-[11px] text-muted-foreground font-medium">{rule.note}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {rule.steps.map((step, idx) => (
                      <div key={step} className="flex items-center gap-1.5">
                        {idx > 0 && <ArrowRight size={12} className="text-muted-foreground" />}
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-black whitespace-nowrap ${rule.badgeClass}`}
                        >
                          {step}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 2. Otomatik Senkronizasyon & Bekleyen İzinler */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-4 rounded-xl border border-border/60 bg-muted/15 space-y-2">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-foreground">
                <RefreshCw size={14} className="text-blue-500" />
                2. Otomatik Senkronizasyon
              </div>
              <ul className="space-y-1.5 text-xs text-muted-foreground font-medium list-disc pl-4 leading-relaxed">
                <li>
                  Müdür, Yönetici, Ustabaşı, birimin bölümü veya personelin rolü/birimi değiştiğinde onay zinciri <strong className="text-foreground">otomatik</strong> güncellenir.
                </li>
                <li>
                  O an <strong className="text-foreground">onay bekleyen izinler</strong> eski onaycıda kalmaz; yeni onaycıya aktarılır ve bildirim gönderilir.
                </li>
                <li>
                  Bir onaycı pasife çekildiğinde (işten ayrıldığında) tüm atamaları otomatik kaldırılır ve bağlı personeller bir üst onaycıya taşınır.
                </li>
              </ul>
            </div>

            <div className="p-4 rounded-xl border border-border/60 bg-muted/15 space-y-2">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-foreground">
                <UserCheck size={14} className="text-emerald-500" />
                3. Kimler Onaycı Seçilebilir?
              </div>
              <ul className="space-y-1.5 text-xs text-muted-foreground font-medium list-disc pl-4 leading-relaxed">
                <li>
                  Listelerde Rol & Yetki Matrisi üzerinden <strong className="text-foreground">İzin Onay Bekleyenler</strong> (<code className="text-[11px] px-1 py-0.2 rounded bg-muted text-foreground">leave.approve</code>) yetkisi verilmiş aktif personeller görünür.
                </li>
                <li>
                  <strong className="text-foreground">Ustabaşı</strong> rolü opsiyonel kutuda ayrı listelenir; ofis birimlerinde boş bırakılabilir.
                </li>
                <li>
                  Başkası adına onay/red yetkisi yalnızca <strong className="text-foreground">Admin</strong> ve <strong className="text-foreground">İK</strong> rollerindedir (<strong className="text-foreground">Revir</strong> başkası adına onay veremez).
                </li>
              </ul>
            </div>
          </section>

          {/* 4. Hızlı Kullanım İpuçları */}
          <section className="p-3.5 rounded-xl border border-primary/20 bg-primary/5 flex items-start gap-2.5">
            <Info size={16} className="text-primary shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground font-medium space-y-1 leading-relaxed">
              <div className="font-black text-foreground flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-primary" />
                Hızlı İpuçları
              </div>
              <p>
                Sol panelden bir <strong className="text-foreground">Bölüm</strong> satırına tıklayarak sağ panelde yalnızca o bölüme bağlı birimleri filtreleyebilirsiniz. Üst arama kutusu bölüm adı, birim adı ve atanmış kişi adına/ID&apos;sine göre arama yapar. <strong className="text-foreground">Yetkileri Senkronize Et</strong> butonu tüm organizasyonun onay zincirini mevcut şemaya göre toplu olarak yeniler.
              </p>
            </div>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
