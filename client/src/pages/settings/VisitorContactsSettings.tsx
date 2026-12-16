import { useState, useMemo, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import apiClient from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  Building2,
  Star,
  Phone,
  CheckCircle2,
  Briefcase,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/providers/ConfirmProvider";
import type { IVisitorContact, CreateVisitorContactDTO, VisitorSuggestionsResponse } from "@/types/visitorContact";
import SmartGridTable, { type SmartGridColumn } from "@/components/common/SmartGridTable";
import { cn } from "@/lib/utils";

type VisitorContactColumnKey =
  | "departmentName"
  | "fullName"
  | "title"
  | "phoneExtension"
  | "isDefault"
  | "actions";

function normalizeText(str: string): string {
  if (!str) return "";
  return str
    .replace(/İ/g, "i").replace(/I/g, "ı").replace(/ı/g, "i")
    .replace(/ğ/g, "g").replace(/Ğ/g, "g")
    .replace(/ü/g, "u").replace(/Ü/g, "u")
    .replace(/ş/g, "s").replace(/Ş/g, "s")
    .replace(/ö/g, "o").replace(/Ö/g, "o")
    .replace(/ç/g, "c").replace(/Ç/g, "c")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ""); // Boşluk, tire vb. kaldırır (Satın Alma === Satınalma)
}

function getApiErrorMessage(err: unknown, fallback: string): string {
  const e = err as { response?: { data?: { message?: string } } };
  return e?.response?.data?.message || fallback;
}

export default function VisitorContactsSettings() {
  const queryClient = useQueryClient();
  const { confirm } = useConfirm();

  // Dialog State
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<IVisitorContact | null>(null);

  // Form State
  const [departmentName, setDepartmentName] = useState("");
  const [customDeptInput, setCustomDeptInput] = useState(false);
  const [fullName, setFullName] = useState("");
  const [title, setTitle] = useState("");
  const [phoneExtension, setPhoneExtension] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [isActive, setIsActive] = useState(true);

  // 1. Ziyaretçi İletişim Kişilerini Getir
  const { data: contactsData, isLoading } = useQuery({
    queryKey: ["visitor-contacts"],
    queryFn: async () => {
      const res = await apiClient.get("/visitor-contacts");
      return res.data;
    },
  });

  const contacts: IVisitorContact[] = useMemo(
    () => contactsData?.contacts || [],
    [contactsData?.contacts]
  );
  const existingDepartments: string[] = useMemo(
    () => contactsData?.departments || [],
    [contactsData?.departments]
  );

  // 2. Şirket Personeli ve Bölüm Önerilerini Getir
  const { data: suggestionsData } = useQuery<VisitorSuggestionsResponse>({
    queryKey: ["visitor-contact-suggestions"],
    queryFn: async () => {
      const res = await apiClient.get("/visitor-contacts/suggestions");
      return res.data;
    },
  });

  const companySections = useMemo(
    () => suggestionsData?.sections || [],
    [suggestionsData?.sections]
  );
  const companyStaff = useMemo(
    () => suggestionsData?.staff || [],
    [suggestionsData?.staff]
  );

  // Departman listesi birleşimi — normalize ederek tekilleştir (örn. "Üretim" ve "Uretim" çakışmaz)
  const allDepartmentOptions = useMemo(() => {
    const byNorm = new Map<string, string>();
    const addOption = (name: string) => {
      const trimmed = name.trim();
      const norm = normalizeText(trimmed);
      if (!norm) return;
      if (!byNorm.has(norm)) {
        byNorm.set(norm, trimmed);
      }
    };
    // Önce halihazırda tanımlı bölüm adlarını koru, sonra şirket önerilerini ekle
    existingDepartments.forEach(addOption);
    companySections.forEach(addOption);
    return Array.from(byNorm.values()).sort((a, b) => a.localeCompare(b, "tr"));
  }, [existingDepartments, companySections]);

  // Seçili departmana ait personeller (bölümü boş olanlar yanlışlıkla eşleşmez)
  const filteredStaffByDept = useMemo(() => {
    const targetDeptNorm = normalizeText(departmentName);
    if (!targetDeptNorm) {
      return companyStaff;
    }
    return companyStaff.filter((s) => {
      const secNorm = normalizeText(s.sectionName || "");
      const depNorm = normalizeText(s.departmentName || "");
      const secMatch =
        Boolean(secNorm) &&
        (secNorm === targetDeptNorm ||
          secNorm.includes(targetDeptNorm) ||
          targetDeptNorm.includes(secNorm));
      const depMatch =
        Boolean(depNorm) &&
        (depNorm === targetDeptNorm ||
          depNorm.includes(targetDeptNorm) ||
          targetDeptNorm.includes(depNorm));
      return secMatch || depMatch;
    });
  }, [companyStaff, departmentName]);

  // Arama filtresi (fullName ile sadece o bölümdeki personeller arasında filtreleme)
  const searchedStaff = useMemo(() => {
    if (!fullName.trim()) {
      return filteredStaffByDept;
    }
    const qNorm = normalizeText(fullName);
    return filteredStaffByDept.filter((s) =>
      normalizeText(s.fullName).includes(qNorm)
    );
  }, [filteredStaffByDept, fullName]);

  // Bölüm değiştiğinde çağrılan fonksiyon
  const handleDepartmentChange = (newDept: string) => {
    setDepartmentName(newDept);
    if (!editingContact) {
      setFullName("");
      setTitle("");
      setPhoneExtension("");
    }
  };

  // Ekleme / Güncelleme Mutasyonu
  const saveMutation = useMutation({
    mutationFn: async (dto: CreateVisitorContactDTO) => {
      if (editingContact) {
        const res = await apiClient.put(`/visitor-contacts/${editingContact.id}`, dto);
        return res.data;
      } else {
        const res = await apiClient.post("/visitor-contacts", dto);
        return res.data;
      }
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["visitor-contacts"] });
      queryClient.invalidateQueries({ queryKey: ["visitor-contacts-active"] });
      toast.success(data?.message || "Kayıt başarıyla kaydedildi.");
      closeDialog();
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, "Kaydetme işlemi başarısız oldu."));
    },
  });

  // Varsayılan Yap Mutasyonu
  const setDefaultMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiClient.patch(`/visitor-contacts/${id}/set-default`);
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["visitor-contacts"] });
      queryClient.invalidateQueries({ queryKey: ["visitor-contacts-active"] });
      toast.success(data?.message || "Varsayılan kişi güncellendi.");
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, "İşlem başarısız oldu."));
    },
  });

  // Silme Mutasyonu
  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiClient.delete(`/visitor-contacts/${id}`);
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["visitor-contacts"] });
      queryClient.invalidateQueries({ queryKey: ["visitor-contacts-active"] });
      toast.success(data?.message || "Kayıt silindi.");
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, "Silme işlemi başarısız oldu."));
    },
  });

  // Dialog Aç / Kapat
  const openCreateDialog = () => {
    setEditingContact(null);
    setDepartmentName(allDepartmentOptions[0] || "");
    setCustomDeptInput(false);
    setFullName("");
    setTitle("");
    setPhoneExtension("");
    setIsDefault(false);
    setIsActive(true);
    setIsDialogOpen(true);
  };

  const openEditDialog = useCallback((contact: IVisitorContact) => {
    setEditingContact(contact);
    setDepartmentName(contact.departmentName);
    setCustomDeptInput(!allDepartmentOptions.includes(contact.departmentName));
    setFullName(contact.fullName);
    setTitle(contact.title || "");
    setPhoneExtension(contact.phoneExtension || "");
    setIsDefault(contact.isDefault);
    setIsActive(contact.isActive);
    setIsDialogOpen(true);
  }, [allDepartmentOptions]);

  const closeDialog = () => {
    setIsDialogOpen(false);
    setEditingContact(null);
  };

  // Form Gönderimi
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!departmentName.trim()) {
      toast.error("Lütfen Bölüm / Departman seçiniz veya giriniz.");
      return;
    }
    if (!fullName.trim()) {
      toast.error("Lütfen Görüşülecek Kişi adını giriniz.");
      return;
    }

    saveMutation.mutate({
      departmentName: departmentName.trim(),
      fullName: fullName.trim(),
      title: title.trim() || undefined,
      phoneExtension: phoneExtension.trim() || undefined,
      isDefault,
      isActive,
    });
  };

  // Silme Onayı
  const handleDelete = useCallback(async (contact: IVisitorContact) => {
    const isConfirmed = await confirm({
      title: "Yetkiliyi Sil",
      description: `"${contact.fullName}" (${contact.departmentName}) ziyaretçi listesinden silinecek. Onaylıyor musunuz?`,
      confirmText: "Evet, Sil",
      cancelText: "İptal",
      variant: "destructive",
    });

    if (isConfirmed) {
      deleteMutation.mutate(contact.id);
    }
  }, [confirm, deleteMutation]);

  // SmartGridTable genel arama (Türkçe karakter duyarsız: ad, bölüm, unvan ve dahili no)
  const handleGlobalSearch = useCallback((c: IVisitorContact, term: string) => {
    const qNorm = normalizeText(term);
    if (!qNorm) return true;
    return (
      normalizeText(c.fullName).includes(qNorm) ||
      normalizeText(c.departmentName).includes(qNorm) ||
      normalizeText(c.title || "").includes(qNorm) ||
      normalizeText(c.phoneExtension || "").includes(qNorm)
    );
  }, []);

  // SmartGridTable sütun tanımları (/milyem-kontrol ile aynı tablo motoru)
  const columns = useMemo<SmartGridColumn<IVisitorContact, VisitorContactColumnKey>[]>(
    () => [
      {
        key: "departmentName",
        label: "Bölüm / Departman",
        width: "minmax(175px, 1fr)",
        filterValue: (c) => c.departmentName,
        sortValue: (c) => c.departmentName,
        renderCell: (contact) => (
          <div className="flex items-center min-w-0">
            <Badge
              variant="outline"
              className="bg-indigo-500/5 text-indigo-600 dark:text-indigo-400 border-indigo-500/20 font-bold text-xs px-2.5 py-0.5 rounded-lg truncate"
            >
              <Building2 size={12} className="mr-1 shrink-0" />
              <span className="truncate">{contact.departmentName}</span>
            </Badge>
          </div>
        ),
      },
      {
        key: "fullName",
        label: "Görüşülecek Kişi",
        width: "minmax(210px, 1.35fr)",
        filterValue: (c) => `${c.fullName} ${c.email || ""}`.trim(),
        sortValue: (c) => c.fullName,
        renderCell: (contact) => (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-full bg-primary/10 text-primary font-black text-xs flex items-center justify-center shrink-0">
              {contact.fullName.charAt(0).toLocaleUpperCase("tr-TR")}
            </div>
            <div className="min-w-0">
              <div className="font-bold text-xs text-foreground flex items-center gap-1.5 truncate">
                <span className="truncate">{contact.fullName}</span>
                {!contact.isActive && (
                  <span className="text-[10px] font-semibold text-muted-foreground bg-muted px-1.5 py-0.2 rounded shrink-0">
                    Pasif
                  </span>
                )}
              </div>
              {contact.email && (
                <div className="text-[10px] text-muted-foreground font-medium truncate">
                  {contact.email}
                </div>
              )}
            </div>
          </div>
        ),
      },
      {
        key: "title",
        label: "Unvan",
        width: "minmax(160px, 1fr)",
        filterValue: (c) => c.title || "",
        sortValue: (c) => c.title || "",
        renderCell: (contact) =>
          contact.title ? (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground min-w-0">
              <Briefcase size={12} className="text-muted-foreground shrink-0" />
              <span className="truncate">{contact.title}</span>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground/60 italic">—</span>
          ),
      },
      {
        key: "phoneExtension",
        label: "Dahili No",
        width: "120px",
        align: "center",
        filterValue: (c) => c.phoneExtension || "",
        sortValue: (c) => c.phoneExtension || "",
        renderCell: (contact) =>
          contact.phoneExtension ? (
            <div className="flex items-center justify-center gap-1 text-xs font-mono font-bold text-foreground">
              <Phone size={11} className="text-muted-foreground shrink-0" />
              <span>{contact.phoneExtension}</span>
            </div>
          ) : (
            <div className="flex items-center justify-center text-xs text-muted-foreground/60 italic">—</div>
          ),
      },
      {
        key: "isDefault",
        label: "Varsayılan Durumu",
        width: "165px",
        align: "center",
        filterValue: (c) => (c.isDefault ? "Varsayılan Muhatap" : "Standart"),
        sortValue: (c) => (c.isDefault ? 1 : 0),
        renderCell: (contact) => (
          <div className="flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
            {contact.isDefault ? (
              <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 border-emerald-500/20 font-black text-[10px] px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                <CheckCircle2 size={11} />
                Varsayılan Muhatap
              </Badge>
            ) : (
              <button
                type="button"
                onClick={() => setDefaultMutation.mutate(contact.id)}
                disabled={setDefaultMutation.isPending}
                className="text-[10px] font-bold text-muted-foreground hover:text-indigo-600 dark:hover:text-indigo-400 bg-muted/40 hover:bg-indigo-500/10 px-2 py-0.5 rounded-md border border-border/80 transition-all cursor-pointer inline-flex items-center gap-1"
                title="Bu bölüm seçildiğinde forma otomatik gelmesi için varsayılan yap"
              >
                <Star size={10} />
                Varsayılan Yap
              </button>
            )}
          </div>
        ),
      },
      {
        key: "actions",
        label: "İşlemler",
        width: "96px",
        align: "right",
        filterable: false,
        sortable: false,
        renderCell: (contact) => (
          <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => openEditDialog(contact)}
              className="h-7 w-7 rounded-lg text-primary hover:bg-primary/10 cursor-pointer"
              title="Düzenle"
            >
              <Pencil size={13} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => handleDelete(contact)}
              className="h-7 w-7 rounded-lg text-destructive hover:bg-destructive/10 cursor-pointer"
              title="Sil"
            >
              <Trash2 size={13} />
            </Button>
          </div>
        ),
      },
    ],
    [handleDelete, openEditDialog, setDefaultMutation]
  );

  // İstatistikler
  const totalDepartments = existingDepartments.length;
  const defaultCount = contacts.filter((c) => c.isDefault).length;

  return (
    <div className="space-y-4">
      {/* BAŞLIK & AÇIKLAMA */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-500/20 shrink-0">
            <UserCheck size={19} />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-black text-foreground tracking-tight leading-tight">
              Ziyaretçi Görüşme Ayarları
            </h3>
            <p className="text-xs font-medium text-muted-foreground mt-0.5 truncate">
              Dış ziyaretçilerin görüşebileceği departman ve yetkili personelleri yönetin.
            </p>
          </div>
        </div>

        <Button
          onClick={openCreateDialog}
          size="sm"
          className="h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider shadow-sm shadow-indigo-600/20 gap-1.5 cursor-pointer shrink-0"
        >
          <Plus size={15} />
          <span>Yeni Kişi Ekle</span>
        </Button>
      </div>

      {/* KOMPAKT ÖZET KARTLARI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="px-3.5 py-2.5 rounded-xl bg-muted/20 border border-border/70 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-500 flex items-center justify-center shrink-0">
            <Building2 size={16} />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider leading-tight">
              Ziyarete Açık Bölümler
            </div>
            <div className="text-base font-black text-foreground leading-tight mt-0.5">
              {totalDepartments} <span className="text-[11px] font-medium text-muted-foreground">Bölüm</span>
            </div>
          </div>
        </div>

        <div className="px-3.5 py-2.5 rounded-xl bg-muted/20 border border-border/70 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
            <Users size={16} />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider leading-tight">
              Görüşülecek Yetkililer
            </div>
            <div className="text-base font-black text-foreground leading-tight mt-0.5">
              {contacts.length} <span className="text-[11px] font-medium text-muted-foreground">Kişi</span>
            </div>
          </div>
        </div>

        <div className="px-3.5 py-2.5 rounded-xl bg-muted/20 border border-border/70 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
            <Star size={16} />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider leading-tight">
              Varsayılan Muhataplar
            </div>
            <div className="text-base font-black text-foreground leading-tight mt-0.5">
              {defaultCount} <span className="text-[11px] font-medium text-muted-foreground">Atandı</span>
            </div>
          </div>
        </div>
      </div>

      {/* SMART GRID TABLO (Sabit yükseklikli, iç scroll + sticky başlık) */}
      <SmartGridTable
        title="Görüşülecek Yetkili Listesi"
        subtitle={`Toplam ${contacts.length} kişi · Sütunları sürükleyerek sıralayabilir, başlıklardan filtreleyebilirsiniz`}
        icon={<Users size={16} className="text-indigo-500" />}
        columns={columns}
        data={contacts}
        getRowKey={(c) => c.id}
        storageKeyPrefix="visitor_contacts_table"
        loading={isLoading}
        loadingText="Görüşülecek kişiler yükleniyor..."
        quickSearchPlaceholder="Kişi, bölüm, unvan veya dahili no ara..."
        globalSearchFn={handleGlobalSearch}
        className="flex-none h-135 rounded-2xl p-3 sm:p-4"
        getRowClassName={(contact) =>
          cn(
            "py-2",
            contact.isActive
              ? "bg-background border-border hover:border-primary/50 text-foreground"
              : "bg-muted/30 border-border/50 text-muted-foreground opacity-70"
          )
        }
        pagination={{
          mode: "client",
          pageSize: 25,
          pageSizeOptions: [15, 25, 50, 100],
        }}
      />

      {/* YENİ EKLEME / DÜZENLEME MODALI */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="w-[92vw] sm:max-w-lg p-0 gap-0 rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
          <form onSubmit={handleSubmit} className="flex flex-col">
            <DialogHeader className="p-6 pb-4 border-b border-border/70 bg-muted/20">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-500/20">
                  <UserCheck size={20} />
                </div>
                <div className="space-y-0.5">
                  <DialogTitle className="text-lg font-black text-foreground">
                    {editingContact ? "Görüşülecek Kişiyi Düzenle" : "Yeni Görüşülecek Kişi Ekle"}
                  </DialogTitle>
                  <DialogDescription className="text-xs font-semibold text-muted-foreground">
                    Ziyaretçi kabulü yapacak yetkili personel ve bölüm bilgileri
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="p-6 space-y-4">
              {/* 1. BÖLÜM SEÇİMİ VEYA SERBEST GİRİŞ */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-bold text-foreground flex items-center gap-1">
                    Bölüm / Departman <span className="text-destructive font-black">*</span>
                  </Label>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomDeptInput(!customDeptInput);
                      if (!customDeptInput) {
                        setDepartmentName("");
                      } else {
                        setDepartmentName(allDepartmentOptions[0] || "");
                      }
                    }}
                    className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    {customDeptInput ? "Listeden Seç" : "+ Yeni Bölüm Yaz"}
                  </button>
                </div>

                {customDeptInput ? (
                  <Input
                    value={departmentName}
                    onChange={(e) => handleDepartmentChange(e.target.value)}
                    placeholder="Örn: Ar-Ge & Tasarım"
                    className="h-10 rounded-xl bg-background border-border/80 font-bold text-xs"
                    required
                  />
                ) : (
                  <select
                    value={departmentName}
                    onChange={(e) => handleDepartmentChange(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-background border border-border/80 font-bold text-xs text-foreground outline-none focus:border-indigo-500 transition-all cursor-pointer"
                    required
                  >
                    {allDepartmentOptions.length === 0 && (
                      <option value="">Lütfen bölüm seçiniz</option>
                    )}
                    {allDepartmentOptions.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* 2. KİŞİ ADI SOYADI */}
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-foreground flex items-center gap-1">
                  Görüşülecek Kişi (Ad Soyad) <span className="text-destructive font-black">*</span>
                </Label>
                <div className="relative">
                  <Input
                    value={fullName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFullName(val);
                      // Sadece seçili bölümdeki personeller içinde tam eşleşme kontrol et
                      const match = filteredStaffByDept.find(
                        (s) => normalizeText(s.fullName) === normalizeText(val)
                      );
                      if (match) {
                        if (match.phoneExtension) setPhoneExtension(match.phoneExtension);
                        if (match.title) setTitle(match.title);
                      }
                    }}
                    placeholder={
                      departmentName
                        ? `${departmentName} personel adı yazın veya aşağıdan seçin...`
                        : "Örn: Berkan Beyaz"
                    }
                    className="h-10 rounded-xl bg-background border-border/80 font-bold text-xs"
                    required
                  />
                </div>

                {/* HIZLI PERSONEL ÖNERİLERİ - SADECE SEÇİLİ BÖLÜM VE ARAMAYA GÖRE */}
                {!editingContact && (
                  <div className="pt-1">
                    <div className="flex items-center justify-between text-[10px] font-bold text-muted-foreground">
                      <span>
                        {departmentName
                          ? `${departmentName} Personelleri (${searchedStaff.length})`
                          : `Personel Listesi (${searchedStaff.length})`}
                        :
                      </span>
                      {fullName && (
                        <button
                          type="button"
                          onClick={() => setFullName("")}
                          className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Aramayı Temizle
                        </button>
                      )}
                    </div>
                    {searchedStaff.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground/70 italic mt-1 bg-muted/20 p-2 rounded-lg border border-border/50">
                        {departmentName
                          ? `"${departmentName}" bölümünde aramanıza uygun personel bulunamadı. İsmi doğrudan yukarıya yazabilirsiniz.`
                          : "Personel bulunamadı. İsmi doğrudan yazabilirsiniz."}
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 mt-1 max-h-28 overflow-y-auto">
                        {searchedStaff.slice(0, 10).map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setFullName(s.fullName);
                              if (s.phoneExtension) {
                                setPhoneExtension(s.phoneExtension);
                              }
                              if (s.title) {
                                setTitle(s.title);
                              }
                            }}
                            className={cn(
                              "text-[10px] font-semibold px-2 py-1 rounded-md border transition-all cursor-pointer inline-flex items-center gap-1",
                              fullName === s.fullName
                                ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                                : "bg-muted/60 hover:bg-indigo-500/10 hover:text-indigo-600 dark:hover:text-indigo-400 border-border/60"
                            )}
                          >
                            <span>{s.fullName}</span>
                            {s.phoneExtension && (
                              <span
                                className={cn(
                                  "font-mono text-[9px] font-bold",
                                  fullName === s.fullName
                                    ? "text-white/80"
                                    : "text-indigo-600 dark:text-indigo-400"
                                )}
                              >
                                • Dah: {s.phoneExtension}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 3. UNVAN & DAHİLİ TELEFON (2 SÜTUN) */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-muted-foreground">
                    Unvan <span className="text-[10px] font-normal">(Opsiyonel)</span>
                  </Label>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Örn: Satınalma Uzmanı"
                    className="h-10 rounded-xl bg-background border-border/80 text-xs font-semibold"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-muted-foreground">
                    Dahili No <span className="text-[10px] font-normal">(Opsiyonel)</span>
                  </Label>
                  <Input
                    value={phoneExtension}
                    onChange={(e) => setPhoneExtension(e.target.value)}
                    placeholder="Örn: 120"
                    className="h-10 rounded-xl bg-background border-border/80 text-xs font-mono font-bold"
                  />
                </div>
              </div>

              {/* 4. VARSAYILAN MUHATAP SWITCH */}
              <div className="p-3.5 rounded-xl bg-muted/20 border border-border/70 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <Star size={13} className="text-amber-500" />
                    Bölümün Varsayılan Muhatabı Yap
                  </div>
                  <p className="text-[11px] text-muted-foreground font-medium">
                    Ziyaretçi formunda bu bölüm seçildiğinde kişi alanına otomatik bu isim atanır.
                  </p>
                </div>
                <Switch
                  checked={isDefault}
                  onCheckedChange={setIsDefault}
                  className="data-[state=checked]:bg-indigo-600"
                />
              </div>

              {/* 5. AKTİF / PASİF DURUMU */}
              {editingContact && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-muted/10 border border-border/60">
                  <span className="text-xs font-bold text-foreground">Aktif Durumda</span>
                  <Switch
                    checked={isActive}
                    onCheckedChange={setIsActive}
                    className="data-[state=checked]:bg-emerald-600"
                  />
                </div>
              )}
            </div>

            <DialogFooter className="p-4 sm:p-6 border-t border-border/70 bg-muted/20 flex-row justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={closeDialog}
                className="h-10 px-5 rounded-xl font-bold text-xs uppercase tracking-wider"
              >
                İptal
              </Button>
              <Button
                type="submit"
                disabled={saveMutation.isPending}
                className="h-10 px-6 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider shadow-md shadow-indigo-600/20"
              >
                {editingContact ? "Güncelle" : "Kaydet"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
