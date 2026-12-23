export interface PermissionDefinition {
  code: string;
  module: string;
  moduleLabel: string;
  label: string;
  description: string;
}

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  // 1. RAPORLAR & ANALİZ
  {
    code: "reports.quality_control",
    module: "reports",
    moduleLabel: "Raporlar & Analiz",
    label: "Kalite Kontrol & Tamir Analizi",
    description: "Kalite kontrol raporu özet ve detay ekranları (/kalite-kontrol-raporu)",
  },
  {
    code: "reports.milyem",
    module: "reports",
    moduleLabel: "Raporlar & Analiz",
    label: "Atölye Günlük Milyem Kontrolü",
    description: "Milyem kontrol ekranı ve malzeme tolerans kuralları (/milyem-kontrol)",
  },
  {
    code: "reports.leave_kpis",
    module: "reports",
    moduleLabel: "Raporlar & Analiz",
    label: "İzin & Devamsızlık Analizi",
    description: "Departman bazlı izin ve devamsızlık KPI ekranı (/reports/leave-kpis)",
  },
  {
    code: "reports.personnel_movement",
    module: "reports",
    moduleLabel: "Raporlar & Analiz",
    label: "Personel Hareket Analizi",
    description: "Personel giriş-çıkış hareket raporu (/reports/personnel-movement)",
  },
  {
    code: "reports.scrap",
    module: "reports",
    moduleLabel: "Raporlar & Analiz",
    label: "Hurda Raporu",
    description: "Hurda ve ramat analiz raporu (/hurda-raporu)",
  },
  {
    code: "reports.parti_takibi",
    module: "reports",
    moduleLabel: "Raporlar & Analiz",
    label: "Parti Süre Raporu",
    description: "Tambır, Çt1, Kurutma ve Eritme aşama süre raporu (/parti-raporu)",
  },
  {
    code: "reports.orme_isyuku",
    module: "reports",
    moduleLabel: "Raporlar & Analiz",
    label: "Örme İş Yükü",
    description: "SAP açık sipariş işyeri yükü, 347 makine doluluk şeması ve örme set yönetimi (/reports/orme-isyuku)",
  },
  {
    code: "reports.export_data",
    module: "reports",
    moduleLabel: "Raporlar & Analiz",
    label: "Veri Dışa Aktarma Merkezi",
    description: "Excel / veri dışa aktarma ekranı ve indirme servisleri (/export-data)",
  },

  // 2. GÜVENLİK & ZİYARETÇİ
  {
    code: "security.exits",
    module: "security",
    moduleLabel: "Güvenlik & Ziyaretçi",
    label: "Personel Çıkışları (Güvenlik)",
    description: "İzinli personel kapı çıkış onay ekranı (/security)",
  },
  {
    code: "security.visitors",
    module: "security",
    moduleLabel: "Güvenlik & Ziyaretçi",
    label: "Ziyaretçi Takibi",
    description: "Ziyaretçi canlı takip listesi, manuel kayıt ve çıkış (/visitors)",
  },

  // 3. ÜRETİM & MES
  {
    code: "mes.screens",
    module: "mes",
    moduleLabel: "Üretim & MES",
    label: "Üretim Ekranları Gezgini",
    description: "Atölye/MES ekranlarına geçiş gezgini (/mes-screens)",
  },
  {
    code: "mes.scrap_tracking",
    module: "mes",
    moduleLabel: "Üretim & MES",
    label: "Hurda Takibi",
    description: "Hurda kayıt ve takip ekranı (/hurda-takibi)",
  },

  // 4. PORTAL, İZİN & REVİR
  {
    code: "portal.dashboard",
    module: "leave",
    moduleLabel: "Portal, İzin & Revir",
    label: "Panel (Dashboard)",
    description: "Kişisel özet paneli (/panel)",
  },
  {
    code: "leave.own",
    module: "leave",
    moduleLabel: "Portal, İzin & Revir",
    label: "İzinlerim",
    description: "Kendi izin taleplerini görme ve oluşturma (/leaves)",
  },
  {
    code: "leave.approve",
    module: "leave",
    moduleLabel: "Portal, İzin & Revir",
    label: "İzin Onay Bekleyenler",
    description: "Hiyerarşideki bekleyen izinleri onaylama ekranı (/leave-approvals)",
  },
  {
    code: "leave.view_all",
    module: "leave",
    moduleLabel: "Portal, İzin & Revir",
    label: "Tüm İzinler",
    description: "Şirket genelindeki tüm izin kayıtları (/all-leaves)",
  },
  {
    code: "infirmary.manage",
    module: "leave",
    moduleLabel: "Portal, İzin & Revir",
    label: "Revir İşlemleri",
    description: "Revir sevk ve istirahat kayıt ekranı (/infirmary)",
  },

  // 5. PERSONEL & IT DESTEK
  {
    code: "personnel.manage",
    module: "personnel",
    moduleLabel: "Personel & IT Destek",
    label: "Personel Yönetimi",
    description: "Personel, bölüm/birim ekleme, düzenleme ve bakiye aktarımı (/management)",
  },
  {
    code: "it.requests",
    module: "personnel",
    moduleLabel: "Personel & IT Destek",
    label: "IT Destek Taleplerim",
    description: "Kullanıcının kendi IT destek talepleri (/it-requests)",
  },
  {
    code: "it.manage",
    module: "personnel",
    moduleLabel: "Personel & IT Destek",
    label: "IT Talep Yönetimi Paneli",
    description: "Tüm IT destek taleplerini yönetme ekranı (/settings/it-support)",
  },

  // 6. ARAÇLAR
  {
    code: "tools.yearly_plan",
    module: "tools",
    moduleLabel: "Araçlar",
    label: "Senelik Plan",
    description: "Kurumsal senelik takvim görünümü (/yearly-plan)",
  },
  {
    code: "tools.food_menu",
    module: "tools",
    moduleLabel: "Araçlar",
    label: "Yemek Menüsü",
    description: "Aylık yemek menüsü görünümü (/food-menu)",
  },
  {
    code: "tools.phone_directory",
    module: "tools",
    moduleLabel: "Araçlar",
    label: "Telefon Rehberi",
    description: "Şirket içi dahili telefon rehberi (/phone-directory)",
  },

  // 7. AYARLAR & YÖNETİM
  {
    code: "settings.general",
    module: "settings",
    moduleLabel: "Ayarlar & Yönetim",
    label: "Genel Ayarlar",
    description: "Sistem genel ayarları ve denetim logları (/settings/general)",
  },
  {
    code: "settings.roles",
    module: "settings",
    moduleLabel: "Ayarlar & Yönetim",
    label: "Rol & Yetki Matrisi",
    description: "Rol tanımlama ve ekran/rapor yetki yönetimi (/settings/roles)",
  },
  {
    code: "settings.approvals",
    module: "settings",
    moduleLabel: "Ayarlar & Yönetim",
    label: "Onay Hiyerarşisi",
    description: "Bölüm/birim izin onay hiyerarşisi yönetimi (/settings/approvals)",
  },
  {
    code: "settings.calendar",
    module: "settings",
    moduleLabel: "Ayarlar & Yönetim",
    label: "Takvim Yönetimi",
    description: "Kurumsal etkinlik ve tatil takvimi düzenleme (/calendar-manager)",
  },
  {
    code: "settings.password_resets",
    module: "settings",
    moduleLabel: "Ayarlar & Yönetim",
    label: "Şifre Talepleri",
    description: "Personel şifre sıfırlama talepleri (/password-resets)",
  },
  {
    code: "settings.food_menu",
    module: "settings",
    moduleLabel: "Ayarlar & Yönetim",
    label: "Yemek Yönetimi",
    description: "Yemek menüsü ekleme ve güncelleme (/settings/food-menu)",
  },
  {
    code: "settings.phone_directory",
    module: "settings",
    moduleLabel: "Ayarlar & Yönetim",
    label: "Rehber Yönetimi",
    description: "Telefon rehberi ekleme, düzenleme ve silme (/settings/phone-directory)",
  },
  {
    code: "settings.documents",
    module: "settings",
    moduleLabel: "Ayarlar & Yönetim",
    label: "Döküman Yönetimi",
    description: "İntranet PDF döküman yükleme ve silme (/settings/documents)",
  },
  {
    code: "settings.visitor_contacts",
    module: "settings",
    moduleLabel: "Ayarlar & Yönetim",
    label: "Ziyaretçi Görüşme Ayarları",
    description: "Ziyarete açık departman ve görüşülecek personel yönetimi (/settings/visitor-contacts)",
  },
  {
    code: "settings.surveys",
    module: "settings",
    moduleLabel: "Ayarlar & Yönetim",
    label: "Anket Yönetimi",
    description: "Anket oluşturma, düzenleme ve yayınlama (/settings/surveys)",
  },
];

export const ALL_CATALOG_PERMISSION_CODES: string[] = PERMISSION_CATALOG.map((p) => p.code);

const BASE_COMMON_PERMS = [
  "portal.dashboard",
  "leave.own",
  "it.requests",
  "tools.yearly_plan",
  "tools.food_menu",
  "tools.phone_directory",
];

/**
 * Mevcut rollerin bugünkü erişim haklarıyla birebir uyumlu varsayılan başlangıç matrisi.
 * Sadece ilgili rolün role_permissions tablosunda henüz hiçbir katalog yetkisi yoksa uygulanır;
 * panelden yapılan özelleştirmelerin üzerine asla yazılmaz.
 */
export const DEFAULT_ROLE_PERMISSIONS_BY_NAME: Record<string, string[]> = {
  Admin: [...ALL_CATALOG_PERMISSION_CODES],
  Personel: [...BASE_COMMON_PERMS, "mes.screens"],
  Ustabasi: [...BASE_COMMON_PERMS, "leave.approve", "mes.screens"],
  Yönetici: [
    ...BASE_COMMON_PERMS,
    "leave.approve",
    "security.exits",
    "security.visitors",
    "mes.screens",
    "mes.scrap_tracking",
    "reports.quality_control",
    "reports.leave_kpis",
    "reports.personnel_movement",
    "reports.scrap",
    "reports.parti_takibi",
    "reports.orme_isyuku",
    "reports.export_data",
    "settings.food_menu",
    "settings.phone_directory",
    "settings.documents",
    "settings.visitor_contacts",
    "settings.surveys",
  ],
  Müdür: [
    ...BASE_COMMON_PERMS,
    "leave.approve",
    "security.exits",
    "security.visitors",
    "mes.screens",
    "mes.scrap_tracking",
    "reports.quality_control",
    "reports.milyem",
    "reports.leave_kpis",
    "reports.personnel_movement",
    "reports.scrap",
    "reports.parti_takibi",
    "reports.orme_isyuku",
    "reports.export_data",
    "settings.food_menu",
    "settings.phone_directory",
    "settings.documents",
    "settings.visitor_contacts",
    "settings.surveys",
  ],
  İK: [
    ...BASE_COMMON_PERMS,
    "leave.approve",
    "leave.view_all",
    "personnel.manage",
    "reports.quality_control",
    "reports.leave_kpis",
    "reports.personnel_movement",
    "settings.calendar",
    "settings.food_menu",
    "settings.phone_directory",
    "settings.documents",
    "settings.visitor_contacts",
    "settings.surveys",
  ],
  Revir: [...BASE_COMMON_PERMS, "infirmary.manage", "reports.leave_kpis"],
  Güvenlik: [
    ...BASE_COMMON_PERMS,
    "security.exits",
    "security.visitors",
    "settings.food_menu",
    "settings.phone_directory",
    "settings.documents",
    "settings.visitor_contacts",
    "settings.surveys",
  ],
  "Kalite Mühendisi": [
    ...BASE_COMMON_PERMS,
    "security.visitors",
    "mes.screens",
    "mes.scrap_tracking",
    "reports.quality_control",
    "reports.milyem",
    "reports.personnel_movement",
    "reports.scrap",
    "reports.parti_takibi",
    "settings.documents",
    "settings.visitor_contacts",
    "settings.surveys",
  ],
  Mühendis: [
    ...BASE_COMMON_PERMS,
    "mes.screens",
    "mes.scrap_tracking",
    "reports.quality_control",
    "reports.milyem",
    "reports.personnel_movement",
    "reports.scrap",
    "reports.parti_takibi",
    "reports.orme_isyuku",
    "reports.export_data",
  ],
  "Bilgi İşlem": [
    ...BASE_COMMON_PERMS,
    "it.manage",
    "reports.milyem",
    "reports.personnel_movement",
  ],
};
