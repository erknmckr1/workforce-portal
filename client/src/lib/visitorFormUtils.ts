export function normalizeVisitorSearch(str: string): string {
  if (!str) return "";
  return str
    .replace(/İ/g, "i")
    .replace(/I/g, "ı")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/Ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/Ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/Ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/Ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/Ç/g, "c")
    .toLowerCase()
    .trim();
}

export function formatLicensePlate(raw: string): string {
  return raw
    .replace(/ı/g, "I")
    .replace(/İ/g, "I")
    .replace(/i/g, "I")
    .replace(/ğ/g, "G")
    .replace(/Ğ/g, "G")
    .replace(/ü/g, "U")
    .replace(/Ü/g, "U")
    .replace(/ş/g, "S")
    .replace(/Ş/g, "S")
    .replace(/ö/g, "O")
    .replace(/Ö/g, "O")
    .replace(/ç/g, "C")
    .replace(/Ç/g, "C")
    .toLocaleUpperCase("en-US")
    .replace(/[^A-Z0-9\s-]/g, "");
}

export const COMMON_DEPARTMENTS = [
  "Satınalma",
  "İnsan Kaynakları",
  "Bilgi İşlem",
  "Muhasebe & Finans",
  "Kalite Güvence",
  "Üretim",
  "Planlama & Lojistik",
  "Teknik Bakım",
  "Yönetim",
];

export const COMMON_PURPOSES = [
  "Toplantı / Görüşme",
  "Mal Kabul / Teslimat",
  "Teknik Servis / Bakım",
  "İş Görüşmesi / Mülakat",
  "Denetim / Kontrol",
  "Ziyaret",
  "Diğer",
];
