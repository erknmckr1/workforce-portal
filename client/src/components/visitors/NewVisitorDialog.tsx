import React, { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  UserPlus,
  MapPin,
  Clock,
  Building2,
  Phone,
  User,
  Users,
  ShieldCheck,
  CalendarDays,
  FileText,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import apiClient from "@/lib/api";
import type { IVisitorContact } from "@/types/visitorContact";
import { cn } from "@/lib/utils";
import { PROVINCE_NAMES, getDistrictsByProvince } from "@/data/turkeyLocations";
import {
  TRANSPORT_MODES,
  VEHICLE_TRANSPORT_MODES,
  PASSENGER_COUNT_TRANSPORT_MODES,
} from "@/types/visitor";
import type {
  TransportMode,
  CreateVisitorDTO,
  CompanionDTO,
} from "@/types/visitor";
import {
  normalizeVisitorSearch,
  formatLicensePlate,
  COMMON_DEPARTMENTS,
  COMMON_PURPOSES,
} from "@/lib/visitorFormUtils";
import { format } from "date-fns";
import { tr } from "date-fns/locale";
import { toast } from "sonner";

const SELECT_TRIGGER_CLASS =
  "w-full data-[size=default]:h-11 px-3 rounded-xl bg-background border-border/80 font-bold text-sm";

interface NewVisitorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (visitorData: CreateVisitorDTO) => Promise<unknown> | void;
  isSubmitting?: boolean;
}

export default function NewVisitorDialog({
  open,
  onOpenChange,
  onSubmit,
  isSubmitting = false,
}: NewVisitorDialogProps) {
  // Form State
  const [fullName, setFullName] = useState("");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");

  // Ziyaret Edilen Bölüm & Kişi State (İki Yönlü Eşleşme)
  const [visitedDepartment, setVisitedDepartment] = useState("");
  const [visitedPerson, setVisitedPerson] = useState("");
  const [personSearchQuery, setPersonSearchQuery] = useState("");
  const [isPersonSearching, setIsPersonSearching] = useState(false);
  const [isPersonDropdownOpen, setIsPersonDropdownOpen] = useState(false);
  const personDropdownRef = React.useRef<HTMLDivElement>(null);

  const [visitPurpose, setVisitPurpose] = useState("");

  // Gelinen Lokasyon State (Varsayılan İstanbul)
  const [originProvince, setOriginProvince] = useState<string>("İstanbul");
  const [originDistrict, setOriginDistrict] = useState<string>("Bahçelievler");

  // Ulaşım State
  const [transportMode, setTransportMode] = useState<TransportMode>("Otomobil");
  const [vehiclePassengerCount, setVehiclePassengerCount] = useState<string>("1");
  const [licensePlate, setLicensePlate] = useState<string>("");

  // Ek Ziyaretçiler / Yolcular (Kişi Sayısı > 1 ise)
  const [companions, setCompanions] = useState<CompanionDTO[]>([]);

  // Güvenlik Notu (Opsiyonel)
  const [notes, setNotes] = useState<string>("");
  const [localSubmitting, setLocalSubmitting] = useState(false);

  // Otomatik Sistem Zamanı (Giriş) - Modal açıkken güncel saat
  const [currentDateTime, setCurrentDateTime] = useState<Date>(() => new Date());

  useEffect(() => {
    if (!open) return;
    const interval = setInterval(() => {
      setCurrentDateTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, [open]);

  // Dışarı tıklayınca kişi öneri açılır kutusunu kapat
  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      if (
        personDropdownRef.current &&
        !personDropdownRef.current.contains(event.target as Node)
      ) {
        setIsPersonDropdownOpen(false);
        setIsPersonSearching(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, []);

  // Tanımlı Ziyaretçi Görüşme Personellerini Getir
  const { data: contactsData, isLoading: isContactsLoading } = useQuery({
    queryKey: ["visitor-contacts-active"],
    queryFn: async () => {
      const res = await apiClient.get("/visitor-contacts/active");
      return res.data as {
        success: boolean;
        contacts: IVisitorContact[];
        departments: string[];
        defaultByDepartment: Record<string, string>;
      };
    },
    staleTime: 1000 * 60 * 2,
    enabled: open,
  });

  // İlk yüklemede statik liste flash'ını önle; yalnızca DB boşsa fallback kullan
  const activeDepartments = useMemo(() => {
    const definedDepts = contactsData?.departments || [];
    if (definedDepts.length > 0) return definedDepts;
    if (isContactsLoading) return [];
    return COMMON_DEPARTMENTS;
  }, [contactsData?.departments, isContactsLoading]);

  // Kişi Arama / Öneri Listesi (Türkçe karakter duyarsız; yazmaya başlayana kadar bölümün tüm kişileri görünür)
  const filteredPersonSuggestions = useMemo(() => {
    const all = contactsData?.contacts || [];
    const deptNorm = normalizeVisitorSearch(visitedDepartment);

    const list = deptNorm
      ? all.filter((c) => normalizeVisitorSearch(c.departmentName) === deptNorm)
      : all;

    if (!isPersonSearching || !personSearchQuery.trim()) {
      return list;
    }

    const queryNorm = normalizeVisitorSearch(personSearchQuery);
    return list.filter(
      (c) =>
        normalizeVisitorSearch(c.fullName).includes(queryNorm) ||
        (c.phoneExtension && c.phoneExtension.includes(personSearchQuery.trim())) ||
        (!deptNorm && normalizeVisitorSearch(c.departmentName).includes(queryNorm))
    );
  }, [contactsData?.contacts, visitedDepartment, personSearchQuery, isPersonSearching]);

  // 1. Departman Değiştiğinde: Varsayılan personeli otomatik ata
  const handleDepartmentChange = (dept: string) => {
    setVisitedDepartment(dept);
    const deptNorm = normalizeVisitorSearch(dept);

    const inDept = (contactsData?.contacts || []).filter(
      (c) => normalizeVisitorSearch(c.departmentName) === deptNorm
    );

    const defaultPerson = inDept.find((c) => c.isDefault) || inDept[0];
    if (defaultPerson) {
      setVisitedPerson(defaultPerson.fullName);
      setPersonSearchQuery(defaultPerson.fullName);
    } else {
      setVisitedPerson("");
      setPersonSearchQuery("");
    }
    setIsPersonSearching(false);
    setIsPersonDropdownOpen(false);
  };

  // 2. Kişi Seçildiğinde: Kişiyi ve bağlı departmanını ata
  const handlePersonSelect = (contact: IVisitorContact) => {
    setVisitedPerson(contact.fullName);
    setPersonSearchQuery(contact.fullName);
    setVisitedDepartment(contact.departmentName);
    setIsPersonSearching(false);
    setIsPersonDropdownOpen(false);
  };

  const handlePersonInputChange = (val: string) => {
    setPersonSearchQuery(val);
    setVisitedPerson(val);
    setIsPersonSearching(true);
    setIsPersonDropdownOpen(true);
  };

  // İl değiştikçe bağlı ilçeleri güncelle
  const availableDistricts = useMemo(
    () => getDistrictsByProvince(originProvince),
    [originProvince]
  );

  const handleProvinceChange = (newProvince: string) => {
    setOriginProvince(newProvince);
    const districts = getDistrictsByProvince(newProvince);
    setOriginDistrict(districts[0] || "");
  };

  // Ulaşım Kuralları (QR formu ile birebir uyumlu)
  const isVehicleTransport = VEHICLE_TRANSPORT_MODES.includes(transportMode);
  const hasPassengerCount = PASSENGER_COUNT_TRANSPORT_MODES.includes(transportMode);

  // Kişi sayısı değiştikçe ek yolcu alanlarını senkronize et
  const handlePassengerCountChange = (val: string) => {
    setVehiclePassengerCount(val);
    const count = parseInt(val, 10);
    if (!isNaN(count) && count > 1) {
      const needed = Math.min(count - 1, 49);
      setCompanions((prev) => {
        const next = [...prev];
        while (next.length < needed) {
          next.push({ fullName: "", phone: "" });
        }
        return next.slice(0, needed);
      });
    } else {
      setCompanions([]);
    }
  };

  const handleCompanionChange = (index: number, field: "fullName" | "phone", value: string) => {
    setCompanions((prev) => {
      const next = [...prev];
      if (next[index]) {
        next[index] = { ...next[index], [field]: value };
      }
      return next;
    });
  };

  // Form Sıfırlama
  const resetForm = () => {
    setFullName("");
    setCompany("");
    setPhone("");
    setVisitedDepartment("");
    setVisitedPerson("");
    setPersonSearchQuery("");
    setIsPersonSearching(false);
    setIsPersonDropdownOpen(false);
    setVisitPurpose("");
    setOriginProvince("İstanbul");
    setOriginDistrict("Bahçelievler");
    setTransportMode("Otomobil");
    setVehiclePassengerCount("1");
    setLicensePlate("");
    setNotes("");
    setCompanions([]);
  };

  const busy = isSubmitting || localSubmitting;

  // Form Gönderim (API başarısı beklenir; hata halinde veriler korunur)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;

    // 1. Zorunlu Alan Kontrolleri
    if (!fullName.trim()) {
      toast.error("Lütfen ziyaretçi Adı ve Soyadını giriniz.");
      return;
    }

    const finalVisited = [visitedDepartment.trim(), visitedPerson.trim()]
      .filter(Boolean)
      .join(" - ");

    if (!finalVisited) {
      toast.error("Lütfen Görüşülecek Kişi veya Bölüm bilgisini belirtiniz.");
      return;
    }

    if (!originProvince || !originDistrict) {
      toast.error("Lütfen hareket edilen İl ve İlçe bilgisini seçiniz.");
      return;
    }

    if (!transportMode) {
      toast.error("Lütfen ulaşım şeklini seçiniz.");
      return;
    }

    // 2. Plaka ve Kişi Sayısı Kontrolleri
    if (isVehicleTransport && !licensePlate.trim()) {
      toast.error("Araçla gelen ziyaretçiler için Araç Plakası zorunludur.");
      return;
    }

    if (hasPassengerCount) {
      const count = parseInt(vehiclePassengerCount, 10);
      if (isNaN(count) || count < 1 || count > 50) {
        toast.error("Araçtaki kişi sayısı 1 ile 50 arasında olmalıdır.");
        return;
      }
      if (count > 1) {
        for (let i = 0; i < companions.length; i++) {
          if (!companions[i].fullName.trim()) {
            toast.error(`Lütfen ${i + 2}. yolcunun Ad ve Soyadını giriniz.`);
            return;
          }
        }
      }
    }

    const payload: CreateVisitorDTO = {
      fullName: fullName.trim(),
      company: company.trim() || undefined,
      phone: phone.trim() || undefined,
      visitedPersonOrDept: finalVisited,
      visitPurpose: visitPurpose.trim() || undefined,
      originProvince,
      originDistrict,
      transportMode,
      vehiclePassengerCount: hasPassengerCount ? parseInt(vehiclePassengerCount, 10) : undefined,
      licensePlate: isVehicleTransport ? formatLicensePlate(licensePlate).trim() : undefined,
      notes: notes.trim() || undefined,
      source: "Güvenlik – Manuel Kayıt",
      companions:
        hasPassengerCount && companions.length > 0
          ? companions.map((c) => ({
              fullName: c.fullName.trim(),
              phone: c.phone?.trim() || undefined,
            }))
          : undefined,
    };

    try {
      setLocalSubmitting(true);
      await onSubmit(payload);
      resetForm();
      onOpenChange(false);
    } catch {
      // Hata toast'u parent mutation tarafından gösterilir; form verileri korunur
    } finally {
      setLocalSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] sm:max-w-4xl lg:max-w-5xl max-h-[90vh] overflow-y-auto custom-scrollbar p-0 gap-0 rounded-2xl border border-border bg-card shadow-2xl">
        <form onSubmit={handleSubmit} className="flex flex-col min-h-full">
          {/* STICKY HEADER */}
          <DialogHeader className="sticky top-0 z-20 px-6 py-4 sm:px-8 sm:py-4.5 border-b border-border/70 bg-card/95 backdrop-blur-md shrink-0">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-500/20">
                  <UserPlus size={22} />
                </div>
                <div className="space-y-0.5">
                  <DialogTitle className="text-lg sm:text-xl font-black text-foreground tracking-tight">
                    Yeni Ziyaretçi Ekle
                  </DialogTitle>
                  <DialogDescription className="text-xs font-semibold text-muted-foreground">
                    Güvenlik Manuel Kayıt Formu • Giriş & Ulaşım Bilgileri
                  </DialogDescription>
                </div>
              </div>

              {/* Otomatik Saat & Kayıt Bilgi Şeridi */}
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-background border border-border/80 text-xs shadow-sm">
                  <CalendarDays size={14} className="text-indigo-500" />
                  <span className="text-muted-foreground font-semibold">Tarih:</span>
                  <span className="font-bold text-foreground">
                    {format(currentDateTime, "d MMMM yyyy", { locale: tr })}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-background border border-border/80 text-xs shadow-sm">
                  <Clock size={14} className="text-indigo-500" />
                  <span className="text-muted-foreground font-semibold">Giriş Saati:</span>
                  <span className="font-black text-indigo-600 dark:text-indigo-400">
                    {format(currentDateTime, "HH:mm")}
                  </span>
                </div>
              </div>
            </div>
          </DialogHeader>

          {/* FORM BODY: 2 SÜTUNLU YAN YANA VE TAM DENGELİ */}
          <div className="p-5 sm:p-6 lg:p-7 space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-6 items-stretch">
              {/* SOL BLOK: ZİYARETÇİ VE GÖRÜŞME DETAYLARI */}
              <div className="bg-muted/15 border border-border/70 rounded-2xl p-5 flex flex-col justify-between">
                <div className="flex items-center gap-2.5 pb-2.5 border-b border-border/60">
                  <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <User size={16} />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-foreground uppercase tracking-wider">
                      Ziyaretçi & Görüşme Bilgileri
                    </h4>
                    <p className="text-[11px] text-muted-foreground font-medium">
                      Kişi, firma ve görüşülecek birim bilgileri
                    </p>
                  </div>
                </div>

                <div className="space-y-3 my-auto pt-3">
                  {/* 1. Satır: Ad Soyad (Tam Genişlik) */}
                  <div className="space-y-1">
                    <Label className="text-xs font-bold text-foreground flex items-center gap-1">
                      Ad Soyad <span className="text-destructive font-black">*</span>
                    </Label>
                    <Input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Örn: Ahmet Yılmaz"
                      className="h-11 rounded-xl bg-background border-border/80 font-bold text-sm"
                      required
                    />
                  </div>

                  {/* 2. Satır: Firma ve Telefon (2 Sütun) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs font-bold text-muted-foreground flex items-center gap-1">
                        Firma / Kurum <span className="text-[10px] font-normal">(Opsiyonel)</span>
                      </Label>
                      <div className="relative">
                        <Building2
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60"
                          size={15}
                        />
                        <Input
                          value={company}
                          onChange={(e) => setCompany(e.target.value)}
                          placeholder="Örn: ABC Ltd."
                          className="h-11 pl-9 rounded-xl bg-background border-border/80 font-semibold text-sm"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs font-bold text-muted-foreground flex items-center gap-1">
                        Telefon <span className="text-[10px] font-normal">(Opsiyonel)</span>
                      </Label>
                      <div className="relative">
                        <Phone
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60"
                          size={15}
                        />
                        <Input
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="05XX XXX XX XX"
                          type="tel"
                          className="h-11 pl-9 rounded-xl bg-background border-border/80 font-semibold text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 3. Satır: Görüşülecek Bölüm & Kişi (İki Yönlü Eşleşme) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Bölüm / Departman */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between h-4">
                        <Label className="text-xs font-bold text-foreground flex items-center gap-1">
                          Görüşülecek Bölüm <span className="text-destructive font-black">*</span>
                        </Label>
                        {visitedDepartment && (
                          <button
                            type="button"
                            onClick={() => {
                              setVisitedDepartment("");
                              setVisitedPerson("");
                              setPersonSearchQuery("");
                              setIsPersonSearching(false);
                            }}
                            className="text-[10px] text-muted-foreground hover:text-destructive font-semibold cursor-pointer"
                          >
                            Sıfırla
                          </button>
                        )}
                      </div>
                      <Select
                        value={visitedDepartment}
                        onValueChange={handleDepartmentChange}
                        disabled={isContactsLoading}
                      >
                        <SelectTrigger className={SELECT_TRIGGER_CLASS}>
                          <SelectValue
                            placeholder={isContactsLoading ? "Bölümler yükleniyor..." : "Bölüm Seçiniz"}
                          />
                        </SelectTrigger>
                        <SelectContent className="max-h-60 rounded-xl">
                          {activeDepartments.map((dept) => (
                            <SelectItem key={dept} value={dept} className="font-semibold text-xs">
                              {dept}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Görüşülecek Kişi */}
                    <div className="space-y-1 relative" ref={personDropdownRef}>
                      <div className="flex items-center justify-between h-4">
                        <Label className="text-xs font-bold text-foreground flex items-center gap-1">
                          Görüşülecek Kişi <span className="text-destructive font-black">*</span>
                        </Label>
                      </div>
                      <div className="relative">
                        <User
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60 pointer-events-none"
                          size={15}
                        />
                        <Input
                          value={personSearchQuery}
                          onChange={(e) => handlePersonInputChange(e.target.value)}
                          onFocus={() => {
                            setIsPersonSearching(false);
                            setIsPersonDropdownOpen(true);
                          }}
                          placeholder={
                            visitedDepartment ? `${visitedDepartment} yetkilisi...` : "İsim ile arayın..."
                          }
                          className="h-11 pl-9 pr-8 rounded-xl bg-background border-border/80 font-bold text-sm"
                          required
                        />
                        {personSearchQuery && (
                          <button
                            type="button"
                            onClick={() => {
                              setPersonSearchQuery("");
                              setVisitedPerson("");
                              setIsPersonSearching(true);
                              setIsPersonDropdownOpen(true);
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground/60 hover:text-foreground text-xs p-1 cursor-pointer"
                          >
                            ✕
                          </button>
                        )}
                      </div>

                      {/* Açılır Öneri Listesi */}
                      {isPersonDropdownOpen && filteredPersonSuggestions.length > 0 && (
                        <div className="absolute top-full left-0 right-0 mt-1 bg-popover text-popover-foreground border border-border/80 rounded-xl shadow-xl z-50 overflow-hidden max-h-56 overflow-y-auto custom-scrollbar py-1">
                          <div className="px-3 py-1 text-[10px] font-black uppercase tracking-wider text-muted-foreground bg-muted/30 border-b border-border/40">
                            <span>
                              {visitedDepartment
                                ? `${visitedDepartment} İlgilileri`
                                : "Yetkili Personeller"}
                            </span>
                          </div>
                          {filteredPersonSuggestions.map((contact) => {
                            const isCurrent =
                              normalizeVisitorSearch(visitedPerson) ===
                              normalizeVisitorSearch(contact.fullName);
                            return (
                              <button
                                key={contact.id}
                                type="button"
                                onClick={() => handlePersonSelect(contact)}
                                className={cn(
                                  "w-full text-left px-3 py-2 transition-colors flex items-center justify-between gap-2 border-b border-border/30 last:border-b-0 cursor-pointer",
                                  isCurrent ? "bg-indigo-500/10" : "hover:bg-muted/60"
                                )}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className="w-6 h-6 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 text-xs font-bold">
                                    {contact.fullName.charAt(0).toLocaleUpperCase("tr-TR")}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-foreground truncate">
                                      {contact.fullName}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground truncate">
                                      {contact.departmentName}
                                      {contact.title ? ` • ${contact.title}` : ""}
                                    </div>
                                  </div>
                                </div>
                                {contact.phoneExtension && (
                                  <span className="text-[11px] font-mono font-bold text-muted-foreground bg-muted px-1.5 py-0.5 rounded shrink-0">
                                    Dah: {contact.phoneExtension}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 4. Satır: Ziyaret Amacı */}
                  <div className="space-y-1">
                    <Label className="text-xs font-bold text-muted-foreground flex items-center gap-1">
                      Ziyaret Amacı <span className="text-[10px] font-normal">(Opsiyonel)</span>
                    </Label>
                    <Input
                      value={visitPurpose}
                      onChange={(e) => setVisitPurpose(e.target.value)}
                      placeholder="Örn: Toplantı, Mal Kabul, Teknik Servis..."
                      className="h-11 rounded-xl bg-background border-border/80 font-semibold text-sm"
                      list="common-purposes"
                    />
                    <datalist id="common-purposes">
                      {COMMON_PURPOSES.map((purp) => (
                        <option key={purp} value={purp} />
                      ))}
                    </datalist>
                  </div>
                </div>
              </div>

              {/* SAĞ BLOK: LOKASYON, ULAŞIM VE GÜVENLİK NOTU */}
              <div className="bg-muted/15 border border-border/70 rounded-2xl p-5 flex flex-col justify-between">
                <div className="flex items-center gap-2.5 pb-2.5 border-b border-border/60">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <MapPin size={16} />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-foreground uppercase tracking-wider">
                      Lokasyon & Ulaşım Bilgisi
                    </h4>
                  </div>
                </div>

                <div className="space-y-3 my-auto pt-3">
                  {/* 1. Satır: Gelinen İl ve İlçe */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs font-bold text-foreground flex items-center gap-1">
                        Gelinen İl <span className="text-destructive font-black">*</span>
                      </Label>
                      <Select value={originProvince} onValueChange={handleProvinceChange}>
                        <SelectTrigger className={SELECT_TRIGGER_CLASS}>
                          <SelectValue placeholder="İl Seçiniz" />
                        </SelectTrigger>
                        <SelectContent className="max-h-64 rounded-xl">
                          {PROVINCE_NAMES.map((prov) => (
                            <SelectItem key={prov} value={prov} className="font-semibold text-xs">
                              {prov}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs font-bold text-foreground flex items-center gap-1">
                        Gelinen İlçe <span className="text-destructive font-black">*</span>
                      </Label>
                      <Select value={originDistrict} onValueChange={setOriginDistrict}>
                        <SelectTrigger className={SELECT_TRIGGER_CLASS}>
                          <SelectValue placeholder="İlçe Seçiniz" />
                        </SelectTrigger>
                        <SelectContent className="max-h-64 rounded-xl">
                          {availableDistricts.map((dist) => (
                            <SelectItem key={dist} value={dist} className="font-semibold text-xs">
                              {dist}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* 2. Satır: Ulaşım Şekli */}
                  <div className="space-y-1">
                    <Label className="text-xs font-bold text-foreground flex items-center gap-1">
                      Ulaşım Şekli <span className="text-destructive font-black">*</span>
                    </Label>
                    <Select
                      value={transportMode}
                      onValueChange={(val) => {
                        const mode = val as TransportMode;
                        setTransportMode(mode);
                        if (!VEHICLE_TRANSPORT_MODES.includes(mode)) {
                          setLicensePlate("");
                        }
                        if (!PASSENGER_COUNT_TRANSPORT_MODES.includes(mode)) {
                          handlePassengerCountChange("1");
                        }
                      }}
                    >
                      <SelectTrigger className={SELECT_TRIGGER_CLASS}>
                        <SelectValue placeholder="Ulaşım Şekli Seçiniz" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {TRANSPORT_MODES.map((mode) => (
                          <SelectItem key={mode} value={mode} className="font-semibold text-xs">
                            {mode}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* 3. Satır: Koşullu Araç / Kişi Sayısı Bilgileri */}
                  {hasPassengerCount ? (
                    <div
                      className={cn(
                        "h-15.5 px-3.5 py-1.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 grid grid-cols-1 gap-3 items-center animate-in fade-in duration-200",
                        isVehicleTransport && "sm:grid-cols-2"
                      )}
                    >
                      {isVehicleTransport && (
                        <div className="space-y-0.5">
                          <Label className="text-[10px] font-bold text-foreground flex items-center gap-1">
                            Araç Plakası <span className="text-destructive font-black">*</span>
                          </Label>
                          <Input
                            value={licensePlate}
                            onChange={(e) => setLicensePlate(formatLicensePlate(e.target.value))}
                            placeholder="34 ABC 123"
                            className="h-8 rounded-lg bg-background border-border font-mono font-black text-xs tracking-wider text-foreground placeholder:font-sans placeholder:font-medium placeholder:tracking-normal"
                            required={isVehicleTransport}
                          />
                        </div>
                      )}

                      <div className="space-y-0.5">
                        <Label className="text-[10px] font-bold text-foreground flex items-center gap-1">
                          Araçtaki Kişi Sayısı <span className="text-destructive font-black">*</span>
                        </Label>
                        <Input
                          type="number"
                          min="1"
                          max="50"
                          value={vehiclePassengerCount}
                          onChange={(e) => handlePassengerCountChange(e.target.value)}
                          placeholder="1"
                          className="h-8 rounded-lg bg-background border-border font-bold text-xs"
                          required={hasPassengerCount}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="h-15.5 px-3.5 rounded-xl bg-muted/30 border border-border/50 flex items-center gap-2.5 text-xs text-muted-foreground">
                      <ShieldCheck size={16} className="text-muted-foreground/60 shrink-0" />
                      <span>Yaya veya toplu taşımada araç plakası ve kişi sayısı gerekmez.</span>
                    </div>
                  )}

                  {/* 4. Satır: Güvenlik Notu / Açıklama */}
                  <div className="space-y-1">
                    <Label className="text-xs font-bold text-muted-foreground flex items-center gap-1">
                      Not / Açıklama <span className="text-[10px] font-normal">(Opsiyonel)</span>
                    </Label>
                    <div className="relative">
                      <FileText
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60"
                        size={15}
                      />
                      <Input
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Örn: Ziyaretçi kartı no: 14 verildi, taşeron firma..."
                        className="h-11 pl-9 rounded-xl bg-background border-border/80 font-semibold text-sm"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ARAÇTAKİ DİĞER YOLCULAR / ZİYARETÇİLER (KİŞİ SAYISI > 1) */}
            {hasPassengerCount && companions.length > 0 && (
              <div className="rounded-2xl bg-indigo-500/5 border border-indigo-500/20 p-4 sm:p-5 space-y-3 animate-in fade-in duration-300">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-2 border-b border-indigo-500/15">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                      <Users size={15} />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-foreground uppercase tracking-wider">
                        Araçtaki Diğer Ziyaretçiler ({companions.length} Kişi)
                      </h4>
                      <p className="text-[11px] text-muted-foreground font-medium">
                        {isVehicleTransport
                          ? "Araç plakası, firma ve ziyaret bilgileri bu kişiler için otomatik ortak atanacaktır."
                          : "Ulaşım, firma ve ziyaret bilgileri bu kişiler için otomatik ortak atanacaktır."}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-2.5 py-0.5 rounded-md self-start sm:self-auto border border-indigo-500/20">
                    Bağlantılı Ziyaretçi Grubu
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {companions.map((comp, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-background border border-border/80 shadow-xs space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-foreground">
                        <span className="flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-[10px] font-black">
                            {idx + 2}
                          </span>
                          {idx + 2}. Yolcu
                        </span>
                        <span className="text-[10px] text-destructive font-black">* Zorunlu</span>
                      </div>

                      <div className="space-y-1.5">
                        <Input
                          value={comp.fullName}
                          onChange={(e) => handleCompanionChange(idx, "fullName", e.target.value)}
                          placeholder={`${idx + 2}. Yolcu Adı Soyadı *`}
                          className="h-9 rounded-lg bg-muted/20 font-bold text-xs"
                          required
                        />
                        <Input
                          value={comp.phone || ""}
                          onChange={(e) => handleCompanionChange(idx, "phone", e.target.value)}
                          placeholder="Telefon (Opsiyonel)"
                          className="h-9 rounded-lg bg-muted/20 text-xs"
                          type="tel"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* STICKY FOOTER */}
          <div className="sticky bottom-0 z-20 px-6 py-4 sm:px-8 border-t border-border/70 bg-card/95 backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 text-xs text-muted-foreground font-semibold self-start sm:self-auto">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>
                Kayıt Türü: <strong>Güvenlik – Manuel Kayıt</strong>
              </span>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={busy}
                className="h-11 px-5 rounded-xl font-bold text-xs uppercase tracking-wider"
              >
                İptal
              </Button>
              <Button
                type="submit"
                disabled={busy}
                className="h-11 px-7 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider shadow-md shadow-indigo-600/25 transition-all"
              >
                {busy ? "Kaydediliyor..." : "Ziyaretçiyi Kaydet"}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
