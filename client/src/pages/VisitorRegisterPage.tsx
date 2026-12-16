import React, { useState, useMemo, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import apiClient from "@/lib/api";
import type { IVisitorContact } from "@/types/visitorContact";
import { PROVINCE_NAMES, getDistrictsByProvince } from "@/data/turkeyLocations";
import { 
  TRANSPORT_MODES, 
  VEHICLE_TRANSPORT_MODES,
  PASSENGER_COUNT_TRANSPORT_MODES,
} from "@/types/visitor";
import type { TransportMode, CreateVisitorDTO, CompanionDTO } from "@/types/visitor";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { 
  User, 
  Building2, 
  Phone, 
  ShieldCheck, 
  CheckCircle2, 
  Users,
  ArrowRight,
  FileText
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  normalizeVisitorSearch,
  formatLicensePlate,
  COMMON_DEPARTMENTS,
  COMMON_PURPOSES,
} from "@/lib/visitorFormUtils";

const SELECT_TRIGGER_CLASS =
  "w-full data-[size=default]:h-11 px-3 rounded-xl font-bold text-sm bg-background border-border/80";

export default function VisitorRegisterPage() {
  // Form State
  const [fullName, setFullName] = useState("");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");

  // İki Yönlü Bölüm & Kişi Eşleşmesi
  const [visitedDepartment, setVisitedDepartment] = useState("");
  const [visitedPerson, setVisitedPerson] = useState("");
  const [personSearchQuery, setPersonSearchQuery] = useState("");
  const [isPersonSearching, setIsPersonSearching] = useState(false);
  const [isPersonDropdownOpen, setIsPersonDropdownOpen] = useState(false);
  const personDropdownRef = useRef<HTMLDivElement>(null);

  const [visitPurpose, setVisitPurpose] = useState("");

  // Lokasyon & Ulaşım
  const [originProvince, setOriginProvince] = useState<string>("İstanbul");
  const [originDistrict, setOriginDistrict] = useState<string>("Bahçelievler");
  const [transportMode, setTransportMode] = useState<TransportMode>("Otomobil");
  const [vehiclePassengerCount, setVehiclePassengerCount] = useState<string>("1");
  const [licensePlate, setLicensePlate] = useState<string>("");
  const [companions, setCompanions] = useState<CompanionDTO[]>([]);

  // KVKK Onay & Modal
  const [kvkkAccepted, setKvkkAccepted] = useState(false);
  const [isKvkkModalOpen, setIsKvkkModalOpen] = useState(false);

  // Gönderim & Başarı Durumu
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedVisitor, setSubmittedVisitor] = useState<{
    fullName: string;
    visited: string;
    entryTime: string;
  } | null>(null);

  // Click/touch outside listener for dropdown (mobil ve masaüstü uyumlu)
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

  // Aktif Yetkili Kişileri ve Departmanları Getir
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
  });

  // İlk yükleme sırasında statik liste flash'ını önle; yalnızca DB boşsa fallback kullan
  const activeDepartments = useMemo(() => {
    const definedDepts = contactsData?.departments || [];
    if (definedDepts.length > 0) return definedDepts;
    if (isContactsLoading) return [];
    return COMMON_DEPARTMENTS;
  }, [contactsData?.departments, isContactsLoading]);

  const filteredPersonSuggestions = useMemo(() => {
    const all = contactsData?.contacts || [];
    const deptNorm = normalizeVisitorSearch(visitedDepartment);

    const list = deptNorm
      ? all.filter((c) => normalizeVisitorSearch(c.departmentName) === deptNorm)
      : all;

    // Bölüm seçilip varsayılan kişi otomatik dolduysa, kullanıcı yazmaya başlayana kadar o bölümdeki TÜM kişileri göster
    if (!isPersonSearching || !personSearchQuery.trim()) return list;

    const queryNorm = normalizeVisitorSearch(personSearchQuery);
    return list.filter(
      (c) =>
        normalizeVisitorSearch(c.fullName).includes(queryNorm) ||
        (c.phoneExtension && c.phoneExtension.includes(personSearchQuery.trim())) ||
        (!deptNorm && normalizeVisitorSearch(c.departmentName).includes(queryNorm))
    );
  }, [contactsData?.contacts, visitedDepartment, personSearchQuery, isPersonSearching]);

  // Departman seçimi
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

  // Kişi seçimi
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

  // İl / İlçe
  const availableDistricts = useMemo(
    () => getDistrictsByProvince(originProvince),
    [originProvince]
  );

  const handleProvinceChange = (newProvince: string) => {
    setOriginProvince(newProvince);
    const districts = getDistrictsByProvince(newProvince);
    setOriginDistrict(districts[0] || "");
  };

  // Ulaşım
  const isVehicleTransport = VEHICLE_TRANSPORT_MODES.includes(transportMode);
  const hasPassengerCount = PASSENGER_COUNT_TRANSPORT_MODES.includes(transportMode);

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

  // Gönderim
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!fullName.trim()) {
      toast.error("Lütfen Ad ve Soyadınızı giriniz.");
      return;
    }

    const finalVisited = [visitedDepartment.trim(), visitedPerson.trim()]
      .filter(Boolean)
      .join(" - ");

    if (!finalVisited) {
      toast.error("Lütfen Görüşülecek Kişi veya Bölüm bilgisini belirtiniz.");
      return;
    }

    if (isVehicleTransport && !licensePlate.trim()) {
      toast.error("Araçla gelen ziyaretçiler için Araç Plakası zorunludur.");
      return;
    }

    if (hasPassengerCount) {
      const count = parseInt(vehiclePassengerCount, 10);
      if (count > 1) {
        for (let i = 0; i < companions.length; i++) {
          if (!companions[i].fullName.trim()) {
            toast.error(`Lütfen araçtaki ${i + 2}. yolcunun Ad ve Soyadını giriniz.`);
            return;
          }
        }
      }
    }

    if (!kvkkAccepted) {
      toast.error("Lütfen KVKK Aydınlatma Metnini onaylayınız.");
      setIsKvkkModalOpen(true);
      return;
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
      source: "QR – Ziyaretçi Kaydı",
      kvkkApproved: true,
      companions: hasPassengerCount && companions.length > 0
        ? companions.map((c) => ({
            fullName: c.fullName.trim(),
            phone: c.phone?.trim() || undefined,
          }))
        : undefined,
    };

    try {
      setIsSubmitting(true);
      await apiClient.post("/visitors", payload);
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      setSubmittedVisitor({
        fullName: fullName.trim(),
        visited: finalVisited,
        entryTime: timeStr,
      });
      toast.success("Ziyaretçi kaydınız başarıyla oluşturuldu.");
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      toast.error(errorObj?.response?.data?.message || "Kayıt işlemi sırasında bir hata oluştu.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setFullName("");
    setCompany("");
    setPhone("");
    setVisitedDepartment("");
    setVisitedPerson("");
    setPersonSearchQuery("");
    setIsPersonSearching(false);
    setVisitPurpose("");
    setOriginProvince("İstanbul");
    setOriginDistrict("Bahçelievler");
    setTransportMode("Otomobil");
    setVehiclePassengerCount("1");
    setLicensePlate("");
    setCompanions([]);
    setKvkkAccepted(false);
    setSubmittedVisitor(null);
  };

  // ==========================================
  // BAŞARI EKRANI (KAYIT TAMAMLANDI)
  // ==========================================
  if (submittedVisitor) {
    return (
      <div className="space-y-6 text-center py-2 animate-in fade-in zoom-in-95 duration-200">
        <div className="w-16 h-16 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
          <CheckCircle2 size={36} />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-xl font-black text-foreground">Kayıt Başarıyla Alındı</h2>
          <p className="text-xs text-muted-foreground font-medium">
            Giriş bilginiz güvenlik terminaline iletildi.
          </p>
        </div>

        {/* Özet Kartı */}
        <div className="bg-muted/40 border border-border/80 rounded-2xl p-4 text-left space-y-2 text-xs">
          <div className="flex justify-between items-center py-1 border-b border-border/50">
            <span className="text-muted-foreground font-semibold">Ziyaretçi:</span>
            <span className="font-bold text-foreground">{submittedVisitor.fullName}</span>
          </div>
          <div className="flex justify-between items-center py-1 border-b border-border/50">
            <span className="text-muted-foreground font-semibold">Görüşülecek:</span>
            <span className="font-bold text-indigo-600 dark:text-indigo-400">{submittedVisitor.visited}</span>
          </div>
          <div className="flex justify-between items-center py-1">
            <span className="text-muted-foreground font-semibold">Giriş Saati:</span>
            <span className="font-mono font-bold text-foreground">{submittedVisitor.entryTime}</span>
          </div>
        </div>

        <Button
          onClick={handleReset}
          className="w-full h-11 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-xs uppercase tracking-wider gap-2 cursor-pointer"
        >
          <span>Yeni Ziyaretçi Kaydı Yap</span>
          <ArrowRight size={14} />
        </Button>
      </div>
    );
  }

  // ==========================================
  // KAYIT FORMU
  // ==========================================
  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Üst Bilgilendirme */}
      <div className="text-center pb-2 border-b border-border/60">
        <h2 className="text-lg font-black text-foreground">Ziyaretçi Giriş Formu</h2>
        <p className="text-xs text-muted-foreground font-medium mt-0.5">
          Lütfen tesisimize giriş için gerekli bilgileri doldurunuz.
        </p>
      </div>

      {/* 1. Ad Soyad */}
      <div className="space-y-1">
        <Label className="text-xs font-bold text-foreground flex items-center gap-1">
          Adınız Soyadınız <span className="text-destructive font-black">*</span>
        </Label>
        <div className="relative">
          <User className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60" size={15} />
          <Input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Örn: Ahmet Yılmaz"
            className="h-11 pl-9 rounded-xl font-bold text-sm bg-background border-border/80"
            required
          />
        </div>
      </div>

      {/* 2. Firma & Telefon (2 Sütun) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs font-bold text-muted-foreground flex items-center gap-1">
            Firma / Kurum <span className="text-[10px] font-normal">(Opsiyonel)</span>
          </Label>
          <div className="relative">
            <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60" size={15} />
            <Input
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Örn: ABC Ltd."
              className="h-11 pl-9 rounded-xl font-semibold text-sm bg-background border-border/80"
            />
          </div>
        </div>

        <div className="space-y-1">
          <Label className="text-xs font-bold text-muted-foreground flex items-center gap-1">
            Telefon <span className="text-[10px] font-normal">(Opsiyonel)</span>
          </Label>
          <div className="relative">
            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60" size={15} />
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="05XX XXX XX XX"
              type="tel"
              className="h-11 pl-9 rounded-xl font-semibold text-sm bg-background border-border/80"
            />
          </div>
        </div>
      </div>

      {/* 3. İKİ YÖNLÜ BÖLÜM VE GÖRÜŞÜLECEK KİŞİ */}
      <div className="space-y-2 p-3.5 rounded-2xl bg-muted/30 border border-border/70">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Bölüm / Departman */}
          <div className="space-y-1.5">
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
          <div className="space-y-1.5 relative" ref={personDropdownRef}>
            <div className="flex items-center justify-between h-4">
              <Label className="text-xs font-bold text-foreground flex items-center gap-1">
                Görüşülecek Kişi <span className="text-destructive font-black">*</span>
              </Label>
            </div>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60 pointer-events-none" size={15} />
              <Input
                value={personSearchQuery}
                onChange={(e) => handlePersonInputChange(e.target.value)}
                onFocus={() => {
                  setIsPersonSearching(false);
                  setIsPersonDropdownOpen(true);
                }}
                placeholder={visitedDepartment ? `${visitedDepartment} yetkilisi...` : "İsim ile arayın..."}
                className="h-11 pl-9 pr-8 rounded-xl font-bold text-sm bg-background border-border/80"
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

            {/* Öneri Listesi */}
            {isPersonDropdownOpen && filteredPersonSuggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-popover text-popover-foreground border border-border/80 rounded-xl shadow-xl z-50 overflow-hidden max-h-52 overflow-y-auto custom-scrollbar py-1">
                <div className="px-3 py-1 text-[10px] font-black uppercase tracking-wider text-muted-foreground bg-muted/30 border-b border-border/40">
                  <span>Yetkili Personeller</span>
                </div>
                {filteredPersonSuggestions.map((contact) => {
                  const isCurrent =
                    normalizeVisitorSearch(visitedPerson) === normalizeVisitorSearch(contact.fullName);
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
                          </div>
                        </div>
                      </div>
                      {contact.phoneExtension && (
                        <span className="text-[10px] font-mono font-bold text-muted-foreground bg-muted px-1.5 py-0.5 rounded shrink-0">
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
      </div>

      {/* 4. Ziyaret Amacı */}
      <div className="space-y-1.5">
        <Label className="text-xs font-bold text-muted-foreground flex items-center gap-1">
          Ziyaret Amacı <span className="text-[10px] font-normal">(Opsiyonel)</span>
        </Label>
        <Input
          value={visitPurpose}
          onChange={(e) => setVisitPurpose(e.target.value)}
          placeholder="Örn: Toplantı, Mal Kabul, Teknik Servis..."
          className="h-11 rounded-xl font-semibold text-sm bg-background border-border/80"
          list="qr-purposes"
        />
        <datalist id="qr-purposes">
          {COMMON_PURPOSES.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </div>

      {/* 5. Gelinen Lokasyon (İl ve İlçe) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs font-bold text-foreground flex items-center gap-1">
            Gelinen İl <span className="text-destructive font-black">*</span>
          </Label>
          <Select value={originProvince} onValueChange={handleProvinceChange}>
            <SelectTrigger className={SELECT_TRIGGER_CLASS}>
              <SelectValue placeholder="İl Seçiniz" />
            </SelectTrigger>
            <SelectContent className="max-h-60 rounded-xl">
              {PROVINCE_NAMES.map((prov) => (
                <SelectItem key={prov} value={prov} className="font-semibold text-xs">
                  {prov}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs font-bold text-foreground flex items-center gap-1">
            Gelinen İlçe <span className="text-destructive font-black">*</span>
          </Label>
          <Select value={originDistrict} onValueChange={setOriginDistrict}>
            <SelectTrigger className={SELECT_TRIGGER_CLASS}>
              <SelectValue placeholder="İlçe Seçiniz" />
            </SelectTrigger>
            <SelectContent className="max-h-60 rounded-xl">
              {availableDistricts.map((dist) => (
                <SelectItem key={dist} value={dist} className="font-semibold text-xs">
                  {dist}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* 6. Ulaşım Şekli */}
      <div className="space-y-1.5">
        <Label className="text-xs font-bold text-foreground flex items-center gap-1">
          Ulaşım Şekli <span className="text-destructive font-black">*</span>
        </Label>
        <Select
          value={transportMode}
          onValueChange={(val: TransportMode) => {
            setTransportMode(val);
            if (!VEHICLE_TRANSPORT_MODES.includes(val)) {
              setLicensePlate("");
            }
            if (!PASSENGER_COUNT_TRANSPORT_MODES.includes(val)) {
              setVehiclePassengerCount("1");
              setCompanions([]);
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

      {/* 7. Araç & Kişi Sayısı Bilgileri (Otomobil / Motosiklet / Servis + Taksi için kişi sayısı) */}
      {hasPassengerCount && (
        <div className="p-3.5 rounded-2xl bg-indigo-500/5 border border-indigo-500/20 space-y-3">
          <div className={cn("grid grid-cols-1 gap-3 items-start", isVehicleTransport && "sm:grid-cols-2")}>
            {isVehicleTransport && (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-foreground flex items-center gap-1">
                  Araç Plakası <span className="text-destructive font-black">*</span>
                </Label>
                <Input
                  value={licensePlate}
                  onChange={(e) => setLicensePlate(formatLicensePlate(e.target.value))}
                  placeholder="Örn: 34 ABC 123"
                  className="h-11 rounded-xl font-black text-sm tracking-wider bg-background border-border/80 placeholder:font-medium placeholder:tracking-normal"
                  required
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-foreground flex items-center gap-1">
                Araçtaki Kişi Sayısı <span className="text-destructive font-black">*</span>
              </Label>
              <Select value={vehiclePassengerCount} onValueChange={handlePassengerCountChange}>
                <SelectTrigger className={SELECT_TRIGGER_CLASS}>
                  <SelectValue placeholder="Kişi Sayısı" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {Array.from({ length: 8 }, (_, i) => i + 1).map((num) => (
                    <SelectItem key={num} value={String(num)} className="font-semibold text-xs">
                      {num} Kişi {num === 1 ? "(Sadece Siz)" : `(Siz + ${num - 1} Yolcu)`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Araçtaki Ek Yolcular */}
          {companions.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-indigo-500/10">
              <div className="flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                <Users size={13} />
                <span>Araçtaki Diğer Yolcular</span>
              </div>
              {companions.map((comp, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input
                    value={comp.fullName}
                    onChange={(e) => handleCompanionChange(idx, "fullName", e.target.value)}
                    placeholder={`${idx + 2}. Yolcu Adı Soyadı`}
                    className="h-10 text-xs font-semibold rounded-xl bg-background border-border/80"
                    required
                  />
                  <Input
                    value={comp.phone || ""}
                    onChange={(e) => handleCompanionChange(idx, "phone", e.target.value)}
                    placeholder="Telefon (Opsiyonel)"
                    type="tel"
                    className="h-10 text-xs font-semibold rounded-xl bg-background border-border/80"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 8. KVKK Onay Kutusu */}
      <div
        className={cn(
          "p-3.5 rounded-2xl border transition-all select-none",
          kvkkAccepted
            ? "bg-emerald-500/5 border-emerald-500/30 text-foreground"
            : "bg-muted/30 border-border/80 hover:border-indigo-500/40 text-muted-foreground"
        )}
      >
        <div className="flex items-start gap-3">
          <input
            type="checkbox"
            id="kvkk-checkbox"
            checked={kvkkAccepted}
            onChange={(e) => setKvkkAccepted(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-border text-indigo-600 focus:ring-indigo-500 shrink-0 cursor-pointer"
          />
          <label htmlFor="kvkk-checkbox" className="text-xs leading-relaxed cursor-pointer flex-1">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsKvkkModalOpen(true);
              }}
              className="font-bold underline text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>KVKK Aydınlatma Metni</span>
              <FileText size={12} className="inline" />
            </button>
            <span>'ni okudum, kişisel verilerimin işlenmesini anladım ve kabul ediyorum.</span>
          </label>
        </div>
      </div>

      {/* Kayıt Butonu */}
      <Button
        type="submit"
        disabled={isSubmitting}
        className="w-full h-12 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs uppercase tracking-wider shadow-lg shadow-indigo-600/20 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
      >
        {isSubmitting ? "Kaydediliyor..." : "Ziyaretçi Girişini Tamamla"}
      </Button>

      {/* KVKK Aydınlatma Metni Modalı */}
      <Dialog open={isKvkkModalOpen} onOpenChange={setIsKvkkModalOpen}>
        <DialogContent className="w-[94vw] sm:max-w-lg p-0 gap-0 rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
          <DialogHeader className="p-5 pb-4 border-b border-border/70 bg-muted/20">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center justify-center shrink-0">
                <ShieldCheck size={20} />
              </div>
              <div className="text-left">
                <DialogTitle className="text-sm font-black uppercase tracking-wider text-foreground">
                  Ziyaretçi KVKK Aydınlatma Metni
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  6698 Sayılı Kişisel Verilerin Korunması Kanunu Kapsamında Bilgilendirme
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Okuma Alanı */}
          <div className="p-5 space-y-3.5 max-h-[60vh] overflow-y-auto text-xs text-muted-foreground leading-relaxed custom-scrollbar">
            <div className="text-center pb-2.5 border-b border-border/50">
              <h3 className="font-bold text-sm text-foreground tracking-wide">
                KİŞİSEL VERİ AYDINLATMA METNİ
              </h3>
              <p className="text-[11px] font-semibold text-primary mt-0.5">
                MİDAS HEDİYELİK EŞYA SANAYİ VE TİCARET ANONİM ŞİRKETİ
              </p>
            </div>

            <p>
              Bu aydınlatma metni, 6698 sayılı Kişisel Verilerin Korunması Kanunu’nun (“KVKK”) 10. maddesi ile Aydınlatma Yükümlülüğünün Yerine Getirilmesinde Uyulacak Usul ve Esaslar Hakkında Tebliğ kapsamında veri sorumlusu sıfatıyla <strong>MİDAS HEDİYELİK EŞYA SANAYİ VE TİCARET ANONİM ŞİRKETİ</strong> (“MİDAS”) tarafından hazırlanmıştır.
            </p>

            <p>
              MİDAS, tesislerinin güvenliğinin sağlanması ve daha kaliteli hizmet verilebilmesi amacıyla, güvenlik kamerasıyla izleme, kayıt, giriş kartı verme ve kimlik kaydı faaliyeti ile misafir giriş çıkışlarının ve internet ağının kullanımının takibine yönelik veri toplamaktadır. Bu bilgileri temin etmeniz ve/veya tesislerimize girmeniz ile toplanan kişisel verilerinizin şirketimiz tarafından işlenmesine izin vermektesiniz.
            </p>

            <p>
              İşbu veriler KVKK gereğince, MİDAS’a sözlü olarak vermiş olduğunuz bilgiler, kamera görüntüleri, elektronik, dijital ve teknik kanallar ile otomatik ya da otomatik olmayan yollarla kanuna uygun olarak toplanmakta ve KVKK 5. maddesinde belirtilen kişisel veri işleme şartları ve kayıt oluşturma, giriş ve çıkışların tespit ve kontrolünün sağlanması, tesislerimizde gizlilik ve güvenliğin sağlanması ve yasal yükümlülüklerimizin yerine getirilmesi amaçları dahilinde işlenmektedir.
            </p>

            <p>
              Tesislerimiz içerisindeki giriş kapıları, bina dış cephesi, ziyaretçi bekleme salonu, otopark, güvenlik kulübesi ve kat koridorları hizmet alanında bulunan güvenlik kameraları vasıtasıyla ve tesislerimizin, şirketin, müşterilerin ve diğer kişilerin güvenliğinin sağlanması amacıyla görüntü kaydı yapılmakta ve kayıt işlemi MİDAS’ın ilgili birimleri tarafından izlenmektedir.
            </p>

            <p>
              Söz konusu kişisel veri, Kanunun 5. maddesinde yer alan <em>“veri sorumlusunun hukuki yükümlülüğünü yerine getirebilmesi için zorunlu olması”</em> ve <em>“ilgili kişinin temel hak ve özgürlüklerine zarar vermemek kaydıyla, veri sorumlusunun meşru menfaatleri için veri işlenmesinin zorunlu olması”</em> hukuki sebebine dayanarak otomatik yolla işlenmektedir.
            </p>

            <p>
              Söz konusu kişisel veriler hukuki uyuşmazlıkların çözümü, yetkili kamu kurum ve kuruluşlarının taleplerinin karşılanması amacıyla adli makamlar veya ilgili yetkili kamu kurum ve kuruluşlarına aktarılabilecektir.
            </p>

            <div className="p-3 rounded-xl bg-muted/40 border border-border/60 text-xs">
              <span className="font-semibold text-foreground">Hak Talepleri ve İletişim: </span>
              KVKK’nın 11. maddesi kapsamında tanınan haklarınıza ilişkin taleplerinizi, Aydınlatma Yükümlülüğünün Yerine Getirilmesinde Uyulacak Usul ve Esaslar Hakkında Tebliğ’e göre <strong>MİDAS HEDİYELİK EŞYA SANAYİ VE TİCARET ANONİM ŞİRKETİ</strong>’nin Yalçın Koreş Cad. No:18 Bahçelievler / İstanbul adresine veya elektronik posta üzerinden <a href="mailto:info@midas.com.tr" className="text-primary underline font-medium">info@midas.com.tr</a> adresine iletebilirsiniz.
            </div>
          </div>

          <DialogFooter className="p-4 border-t border-border/70 bg-muted/20 flex flex-row items-center justify-between sm:justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsKvkkModalOpen(false)}
              className="text-xs h-9 px-4 rounded-xl cursor-pointer"
            >
              Kapat
            </Button>
            <Button
              type="button"
              onClick={() => {
                setKvkkAccepted(true);
                setIsKvkkModalOpen(false);
                toast.success("KVKK Aydınlatma Metni onaylandı.");
              }}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold h-9 px-4 rounded-xl gap-1.5 shadow-sm cursor-pointer"
            >
              <CheckCircle2 size={14} />
              <span>Okudum, Onaylıyorum</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}
