import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  CalendarDays,
  Check,
  ClipboardCheck,
  Clock,
  Download,
  FileBarChart2,
  FileText,
  FlaskConical,
  Headphones,
  HeartPulse,
  Layers,
  Loader2,
  Monitor,
  Palmtree,
  Pencil,
  Phone,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  UserCheck,
  Users,
  UtensilsCrossed,
  ClipboardList,
  X,
  BarChart3,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";
import apiClient from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { hasPermission, REPORT_PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface ShortcutOption {
  id: string;
  category: string;
  title: string;
  description: string;
  path: string;
  permission: string | string[];
  icon: LucideIcon;
  accentBg: string;
  accentText: string;
  cardTint: string;
}

const SHORTCUT_CATALOG: ShortcutOption[] = [
  // Raporlar & Analiz
  {
    id: "reports.center",
    category: "Raporlar & Analiz",
    title: "Raporlar Merkezi",
    description: "Yetkili olduğunuz tüm analiz ve performans raporları",
    path: "/reports",
    permission: REPORT_PERMISSIONS,
    icon: BarChart3,
    accentBg: "bg-amber-500/15",
    accentText: "text-amber-600 dark:text-amber-400",
    cardTint: "hover:border-amber-500/40 bg-amber-500/[0.03]",
  },
  {
    id: "reports.milyem",
    category: "Raporlar & Analiz",
    title: "Atölye Milyem Kontrolü",
    description: "Günlük milyem kontrolü, tolerans kuralları ve mail logları",
    path: "/milyem-kontrol",
    permission: "reports.milyem",
    icon: FlaskConical,
    accentBg: "bg-amber-500/15",
    accentText: "text-amber-600 dark:text-amber-400",
    cardTint: "hover:border-amber-500/40 bg-amber-500/[0.03]",
  },
  {
    id: "reports.quality_control",
    category: "Raporlar & Analiz",
    title: "Kalite Kontrol Raporu",
    description: "Montaj, kalite kontrol, kusur Pareto ve tamir analizi",
    path: "/kalite-kontrol-raporu",
    permission: "reports.quality_control",
    icon: ShieldCheck,
    accentBg: "bg-emerald-500/15",
    accentText: "text-emerald-600 dark:text-emerald-400",
    cardTint: "hover:border-emerald-500/40 bg-emerald-500/[0.03]",
  },
  {
    id: "reports.parti_takibi",
    category: "Raporlar & Analiz",
    title: "Parti Süre Raporu",
    description: "Tambır, Çt1, kurutma ve eritme aşama süre matrisi",
    path: "/parti-raporu",
    permission: "reports.parti_takibi",
    icon: Layers,
    accentBg: "bg-indigo-500/15",
    accentText: "text-indigo-600 dark:text-indigo-400",
    cardTint: "hover:border-indigo-500/40 bg-indigo-500/[0.03]",
  },
  {
    id: "reports.scrap",
    category: "Raporlar & Analiz",
    title: "Hurda & Kalite Raporu",
    description: "Lokasyon, neden ve ayar bazlı hurda/ramat analizi",
    path: "/hurda-raporu",
    permission: "reports.scrap",
    icon: AlertTriangle,
    accentBg: "bg-rose-500/15",
    accentText: "text-rose-600 dark:text-rose-400",
    cardTint: "hover:border-rose-500/40 bg-rose-500/[0.03]",
  },
  {
    id: "reports.leave_kpis",
    category: "Raporlar & Analiz",
    title: "İzin & Devamsızlık KPI",
    description: "Departman bazlı izin yoğunluğu ve onay süreleri",
    path: "/reports/leave-kpis",
    permission: "reports.leave_kpis",
    icon: FileBarChart2,
    accentBg: "bg-indigo-500/15",
    accentText: "text-indigo-600 dark:text-indigo-400",
    cardTint: "hover:border-indigo-500/40 bg-indigo-500/[0.03]",
  },
  {
    id: "reports.personnel_movement",
    category: "Raporlar & Analiz",
    title: "Personel Hareket Analizi",
    description: "Giriş-çıkış saatleri ve devamlılık çizelgesi",
    path: "/reports/personnel-movement",
    permission: "reports.personnel_movement",
    icon: Clock,
    accentBg: "bg-amber-500/15",
    accentText: "text-amber-600 dark:text-amber-400",
    cardTint: "hover:border-amber-500/40 bg-amber-500/[0.03]",
  },
  {
    id: "reports.export_data",
    category: "Raporlar & Analiz",
    title: "Veri Dışa Aktarma",
    description: "Excel ve veri dışa aktarma merkezi",
    path: "/export-data",
    permission: "reports.export_data",
    icon: Download,
    accentBg: "bg-sky-500/15",
    accentText: "text-sky-600 dark:text-sky-400",
    cardTint: "hover:border-sky-500/40 bg-sky-500/[0.03]",
  },

  // İzin & Portal
  {
    id: "leave.own",
    category: "İzin & Portal",
    title: "İzinlerim",
    description: "Yeni izin talebi oluştur ve kendi izinlerini takip et",
    path: "/leaves",
    permission: "leave.own",
    icon: Palmtree,
    accentBg: "bg-emerald-500/15",
    accentText: "text-emerald-600 dark:text-emerald-400",
    cardTint: "hover:border-emerald-500/40 bg-emerald-500/[0.03]",
  },
  {
    id: "leave.approve",
    category: "İzin & Portal",
    title: "İzin Onay Bekleyenler",
    description: "Ekibinizin onay bekleyen izin taleplerini yönetin",
    path: "/leave-approvals",
    permission: "leave.approve",
    icon: ClipboardCheck,
    accentBg: "bg-orange-500/15",
    accentText: "text-orange-600 dark:text-orange-400",
    cardTint: "hover:border-orange-500/40 bg-orange-500/[0.03]",
  },
  {
    id: "leave.view_all",
    category: "İzin & Portal",
    title: "Tüm İzinler",
    description: "Şirket genelindeki tüm izin kayıtlarını görüntüle",
    path: "/all-leaves",
    permission: "leave.view_all",
    icon: CalendarDays,
    accentBg: "bg-teal-500/15",
    accentText: "text-teal-600 dark:text-teal-400",
    cardTint: "hover:border-teal-500/40 bg-teal-500/[0.03]",
  },
  {
    id: "infirmary.manage",
    category: "İzin & Portal",
    title: "Revir İşlemleri",
    description: "Revir sevk ve istirahat kayıt ekranı",
    path: "/infirmary",
    permission: "infirmary.manage",
    icon: HeartPulse,
    accentBg: "bg-rose-500/15",
    accentText: "text-rose-600 dark:text-rose-400",
    cardTint: "hover:border-rose-500/40 bg-rose-500/[0.03]",
  },

  // Üretim & MES
  {
    id: "mes.screens",
    category: "Üretim & MES",
    title: "Üretim Ekranları",
    description: "Atölye ve MES terminal ekranları gezgini",
    path: "/mes-screens",
    permission: "mes.screens",
    icon: Monitor,
    accentBg: "bg-blue-500/15",
    accentText: "text-blue-600 dark:text-blue-400",
    cardTint: "hover:border-blue-500/40 bg-blue-500/[0.03]",
  },
  {
    id: "mes.scrap_tracking",
    category: "Üretim & MES",
    title: "Hurda Takibi",
    description: "Hurda kayıt ve takip terminali",
    path: "/hurda-takibi",
    permission: "mes.scrap_tracking",
    icon: AlertTriangle,
    accentBg: "bg-rose-500/15",
    accentText: "text-rose-600 dark:text-rose-400",
    cardTint: "hover:border-rose-500/40 bg-rose-500/[0.03]",
  },

  // Güvenlik & Ziyaretçi
  {
    id: "security.visitors",
    category: "Güvenlik & Ziyaretçi",
    title: "Ziyaretçi Takibi",
    description: "Canlı ziyaretçi listesi, kayıt ve çıkış işlemleri",
    path: "/visitors",
    permission: "security.visitors",
    icon: UserCheck,
    accentBg: "bg-cyan-500/15",
    accentText: "text-cyan-600 dark:text-cyan-400",
    cardTint: "hover:border-cyan-500/40 bg-cyan-500/[0.03]",
  },
  {
    id: "security.exits",
    category: "Güvenlik & Ziyaretçi",
    title: "Personel Çıkışları",
    description: "İzinli personel kapı çıkış onay ekranı",
    path: "/security",
    permission: "security.exits",
    icon: Shield,
    accentBg: "bg-slate-500/15",
    accentText: "text-slate-600 dark:text-slate-300",
    cardTint: "hover:border-slate-500/40 bg-slate-500/[0.03]",
  },

  // Personel & IT Destek
  {
    id: "it.requests",
    category: "Personel & IT Destek",
    title: "IT Destek Taleplerim",
    description: "Bilgi İşlem destek talebi aç ve mesajlaş",
    path: "/it-requests",
    permission: "it.requests",
    icon: Headphones,
    accentBg: "bg-sky-500/15",
    accentText: "text-sky-600 dark:text-sky-400",
    cardTint: "hover:border-sky-500/40 bg-sky-500/[0.03]",
  },
  {
    id: "it.manage",
    category: "Personel & IT Destek",
    title: "IT Talep Yönetimi",
    description: "Tüm IT destek taleplerini üstlen ve çözümle",
    path: "/settings/it-support",
    permission: "it.manage",
    icon: Headphones,
    accentBg: "bg-indigo-500/15",
    accentText: "text-indigo-600 dark:text-indigo-400",
    cardTint: "hover:border-indigo-500/40 bg-indigo-500/[0.03]",
  },
  {
    id: "personnel.manage",
    category: "Personel & IT Destek",
    title: "Personel Yönetimi",
    description: "Personel, bölüm/birim ve izin bakiyesi yönetimi",
    path: "/management",
    permission: "personnel.manage",
    icon: Users,
    accentBg: "bg-violet-500/15",
    accentText: "text-violet-600 dark:text-violet-400",
    cardTint: "hover:border-violet-500/40 bg-violet-500/[0.03]",
  },

  // Araçlar
  {
    id: "tools.yearly_plan",
    category: "Araçlar",
    title: "Senelik Plan",
    description: "Kurumsal senelik etkinlik ve tatil takvimi",
    path: "/yearly-plan",
    permission: "tools.yearly_plan",
    icon: CalendarDays,
    accentBg: "bg-primary/15",
    accentText: "text-primary",
    cardTint: "hover:border-primary/40 bg-primary/[0.03]",
  },
  {
    id: "tools.food_menu",
    category: "Araçlar",
    title: "Yemek Menüsü",
    description: "Aylık yemek listesi görünümü",
    path: "/food-menu",
    permission: "tools.food_menu",
    icon: UtensilsCrossed,
    accentBg: "bg-orange-500/15",
    accentText: "text-orange-600 dark:text-orange-400",
    cardTint: "hover:border-orange-500/40 bg-orange-500/[0.03]",
  },
  {
    id: "tools.phone_directory",
    category: "Araçlar",
    title: "Telefon Rehberi",
    description: "Şirket içi dahili telefon ve departman rehberi",
    path: "/phone-directory",
    permission: "tools.phone_directory",
    icon: Phone,
    accentBg: "bg-emerald-500/15",
    accentText: "text-emerald-600 dark:text-emerald-400",
    cardTint: "hover:border-emerald-500/40 bg-emerald-500/[0.03]",
  },

  // Ayarlar & Yönetim
  {
    id: "settings.roles",
    category: "Ayarlar & Yönetim",
    title: "Rol & Yetki Matrisi",
    description: "Rol tanımları ve ekran/rapor yetki yönetimi",
    path: "/settings/roles",
    permission: "settings.roles",
    icon: ShieldCheck,
    accentBg: "bg-purple-500/15",
    accentText: "text-purple-600 dark:text-purple-400",
    cardTint: "hover:border-purple-500/40 bg-purple-500/[0.03]",
  },
  {
    id: "settings.documents",
    category: "Ayarlar & Yönetim",
    title: "Döküman Yönetimi",
    description: "İntranet PDF döküman yükleme ve yönetimi",
    path: "/settings/documents",
    permission: "settings.documents",
    icon: FileText,
    accentBg: "bg-sky-500/15",
    accentText: "text-sky-600 dark:text-sky-400",
    cardTint: "hover:border-sky-500/40 bg-sky-500/[0.03]",
  },
  {
    id: "settings.surveys",
    category: "Ayarlar & Yönetim",
    title: "Anket Yönetimi",
    description: "Kurumsal anket oluşturma ve yayınlama",
    path: "/settings/surveys",
    permission: "settings.surveys",
    icon: ClipboardList,
    accentBg: "bg-pink-500/15",
    accentText: "text-pink-600 dark:text-pink-400",
    cardTint: "hover:border-pink-500/40 bg-pink-500/[0.03]",
  },
];

type ShortcutSlots = [string | null, string | null];

export default function QuickShortcutsWidget() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [editingSlot, setEditingSlot] = useState<0 | 1 | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  // Kullanıcının yetkili olduğu tüm kısayollar
  const allowedOptions = useMemo(
    () => SHORTCUT_CATALOG.filter((item) => hasPermission(user, item.permission)),
    [user],
  );

  const optionById = useMemo(() => {
    const map = new Map<string, ShortcutOption>();
    for (const opt of allowedOptions) {
      map.set(opt.id, opt);
    }
    return map;
  }, [allowedOptions]);

  // DB'den kullanıcının 2 kısayol slotunu çek
  const { data: savedSlots = [null, null] as ShortcutSlots, isLoading } =
    useQuery<ShortcutSlots>({
      queryKey: ["dashboard-shortcuts", user?.id_dec],
      enabled: Boolean(user?.id_dec),
      staleTime: 1000 * 60 * 5,
      queryFn: async () => {
        const res = await apiClient.get<{
          success: boolean;
          data: ShortcutSlots;
        }>("/auth/dashboard-shortcuts");
        const arr = res.data?.data;
        if (Array.isArray(arr)) {
          return [arr[0] ?? null, arr[1] ?? null];
        }
        return [null, null];
      },
    });

  // DB'ye kaydet
  const saveMutation = useMutation({
    mutationFn: async (nextSlots: ShortcutSlots) => {
      const res = await apiClient.put<{
        success: boolean;
        data: ShortcutSlots;
      }>("/auth/dashboard-shortcuts", { shortcuts: nextSlots });
      return res.data.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(["dashboard-shortcuts", user?.id_dec], updated);
      toast.success("Kısayollarınız güncellendi.");
    },
    onError: () => {
      toast.error("Kısayol kaydedilirken bir hata oluştu.");
    },
  });

  // Yetkisi kaldırılmış eski bir kısayol varsa otomatik boş görünür
  const resolvedSlots: [ShortcutOption | null, ShortcutOption | null] = [
    savedSlots[0] ? optionById.get(savedSlots[0]) ?? null : null,
    savedSlots[1] ? optionById.get(savedSlots[1]) ?? null : null,
  ];

  const handleOpenPicker = (slotIndex: 0 | 1) => {
    setSearchTerm("");
    setEditingSlot(slotIndex);
  };

  const handleSelectShortcut = (shortcutId: string) => {
    if (editingSlot === null) return;
    const next: ShortcutSlots = [savedSlots[0], savedSlots[1]];
    // Aynı kısayol diğer slotta ise taşıma yerine diğer slotu temizle
    const otherSlot: 0 | 1 = editingSlot === 0 ? 1 : 0;
    if (next[otherSlot] === shortcutId) {
      next[otherSlot] = null;
    }
    next[editingSlot] = shortcutId;
    setEditingSlot(null);
    saveMutation.mutate(next);
  };

  const handleClearSlot = (slotIndex: 0 | 1) => {
    const next: ShortcutSlots = [savedSlots[0], savedSlots[1]];
    next[slotIndex] = null;
    saveMutation.mutate(next);
  };

  // Modal için kategoriye göre gruplanmış ve filtrelenmiş seçenekler
  const groupedOptions = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const filtered = term
      ? allowedOptions.filter(
          (o) =>
            o.title.toLowerCase().includes(term) ||
            o.description.toLowerCase().includes(term) ||
            o.category.toLowerCase().includes(term),
        )
      : allowedOptions;

    const groups = new Map<string, ShortcutOption[]>();
    for (const item of filtered) {
      const list = groups.get(item.category) || [];
      list.push(item);
      groups.set(item.category, list);
    }
    return Array.from(groups.entries());
  }, [allowedOptions, searchTerm]);

  const filledCount = resolvedSlots.filter(Boolean).length;

  return (
    <div className="h-full rounded-2xl bg-card border border-border flex flex-col overflow-hidden">
      {/* Başlık */}
      <div className="flex items-center justify-between p-4 border-b border-border shrink-0">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-primary/10">
            <Bookmark size={16} className="text-primary" />
          </div>
          <div>
            <h3 className="font-black text-sm text-foreground">
              Hızlı Kısayollarım
            </h3>
            <p className="text-[10px] text-muted-foreground">
              Sık kullandığınız 2 ekranı buraya sabitleyebilirsiniz
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {saveMutation.isPending && (
            <Loader2 size={14} className="animate-spin text-primary" />
          )}
          <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground py-1 px-2 bg-muted rounded-md">
            {filledCount} / 2 Dolu
          </span>
        </div>
      </div>

      {/* 2 Slotlu Alan */}
      <div className="flex-1 min-h-0 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {([0, 1] as const).map((slotIdx) => {
          const item = resolvedSlots[slotIdx];

          if (isLoading) {
            return (
              <div
                key={slotIdx}
                className="h-full min-h-[120px] rounded-2xl border border-border bg-muted/20 animate-pulse p-4"
              />
            );
          }

          if (!item) {
            return (
              <button
                key={slotIdx}
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => handleOpenPicker(slotIdx)}
                className="group h-full min-h-[120px] rounded-2xl border-2 border-dashed border-border/80 hover:border-primary/50 hover:bg-primary/[0.03] transition-all flex flex-col items-center justify-center gap-2 p-4 cursor-pointer disabled:opacity-50"
              >
                <div className="w-12 h-12 rounded-2xl bg-muted group-hover:bg-primary/10 group-hover:text-primary text-muted-foreground flex items-center justify-center transition-all group-hover:scale-105">
                  <Plus size={22} />
                </div>
                <div className="text-center">
                  <p className="text-sm font-black text-foreground group-hover:text-primary transition-colors">
                    Kısayol Ekle
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {slotIdx + 1}. slot için ekran seçin
                  </p>
                </div>
              </button>
            );
          }

          const Icon = item.icon;
          return (
            <div
              key={slotIdx}
              role="button"
              tabIndex={0}
              onClick={() => navigate(item.path)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  navigate(item.path);
                }
              }}
              className={cn(
                "group relative h-full min-h-[120px] rounded-2xl border border-border p-4 flex flex-col justify-between transition-all cursor-pointer hover:shadow-md overflow-hidden",
                item.cardTint,
              )}
            >
              {/* Sağ üst: Değiştir / Kaldır */}
              <div
                className="flex items-start justify-between gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  className={cn(
                    "w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 shadow-sm",
                    item.accentBg,
                    item.accentText,
                  )}
                >
                  <Icon size={22} />
                </div>
                <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => handleOpenPicker(slotIdx)}
                    disabled={saveMutation.isPending}
                    title="Kısayolu değiştir"
                    className="p-1.5 rounded-lg hover:bg-background/90 border border-transparent hover:border-border text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleClearSlot(slotIdx)}
                    disabled={saveMutation.isPending}
                    title="Kısayolu kaldır"
                    className="p-1.5 rounded-lg hover:bg-destructive/10 border border-transparent hover:border-destructive/30 text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>

              {/* Alt: Başlık, açıklama ve ok */}
              <div className="mt-4">
                <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">
                  {item.category}
                </span>
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <h4 className="text-base font-black text-foreground tracking-tight truncate">
                    {item.title}
                  </h4>
                  <ArrowRight
                    size={16}
                    className="text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all shrink-0"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2 leading-snug">
                  {item.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* KISAYOL SEÇİM MODALI */}
      <Dialog
        open={editingSlot !== null}
        onOpenChange={(open) => {
          if (!open) setEditingSlot(null);
        }}
      >
        <DialogContent className="sm:max-w-xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-black">
              <Bookmark className="w-4 h-4 text-primary" />
              {editingSlot !== null ? `${editingSlot + 1}. Slot İçin ` : ""}
              Kısayol Seç
            </DialogTitle>
            <DialogDescription>
              Yalnızca yetkili olduğunuz ekranlar listelenir. Seçiminiz
              hesabınıza kaydedilir ve tüm cihazlarınızda görünür.
            </DialogDescription>
          </DialogHeader>

          <div className="relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Ekran veya rapor ara..."
              className="pl-9 h-9 text-sm"
            />
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-1 min-h-[240px]">
            {groupedOptions.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground font-semibold">
                Aramanızla eşleşen yetkili ekran bulunamadı.
              </div>
            ) : (
              groupedOptions.map(([category, items]) => (
                <div key={category} className="space-y-1.5">
                  <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground px-1">
                    {category}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {items.map((opt) => {
                      const Icon = opt.icon;
                      const isCurrent =
                        editingSlot !== null && savedSlots[editingSlot] === opt.id;
                      const isOther =
                        editingSlot !== null &&
                        savedSlots[editingSlot === 0 ? 1 : 0] === opt.id;

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectShortcut(opt.id)}
                          className={cn(
                            "flex items-start gap-2.5 p-2.5 rounded-xl border text-left transition-all cursor-pointer",
                            isCurrent
                              ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                              : "border-border bg-card hover:bg-muted/50 hover:border-primary/40",
                          )}
                        >
                          <div
                            className={cn(
                              "w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5",
                              opt.accentBg,
                              opt.accentText,
                            )}
                          >
                            <Icon size={15} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-foreground truncate">
                                {opt.title}
                              </span>
                              {isCurrent && (
                                <Check
                                  size={13}
                                  className="text-primary shrink-0"
                                />
                              )}
                              {isOther && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                                  Diğer Slotta
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-muted-foreground line-clamp-1 mt-0.5">
                              {opt.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex justify-end pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditingSlot(null)}
            >
              Kapat
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
