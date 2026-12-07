import { Request } from "express";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.SECRET_KEY || "super_secret_jwt_key_degistir";

/**
 * Geçerli personel/güvenlik oturumu (auth_token JWT) olan istekleri tespit eder.
 * Böylece güvenlik kulübesinden arka arkaya manuel kayıt giren yetkili personel
 * hız sınırlamasına takılmaz.
 */
export const hasValidStaffSession = (req: Request): boolean => {
  const token = req.cookies?.auth_token;
  if (!token || typeof token !== "string") return false;
  try {
    jwt.verify(token, JWT_SECRET);
    return true;
  } catch {
    return false;
  }
};

/**
 * Dış ziyaretçi QR kayıt formu (POST /api/visitors) hız sınırlaması:
 * Aynı IP'den 15 dakika içinde en fazla 15 kayıt oluşturma isteğine izin verir.
 * Oturumlu personel (Güvenlik / Admin vb.) muaftır.
 */
export const visitorCreateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 dakika
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  skip: hasValidStaffSession,
  message: {
    message:
      "Çok fazla ziyaretçi kaydı denemesi yapıldı. Lütfen birkaç dakika sonra tekrar deneyiniz.",
  },
});

/**
 * Dış ziyaretçi formu departman/kişi listesi (GET /api/visitor-contacts/active) hız sınırlaması:
 * Aynı IP'den 1 dakika içinde en fazla 60 isteğe izin verir.
 * Oturumlu personel muaftır.
 */
export const visitorContactsLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 dakika
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  skip: hasValidStaffSession,
  message: {
    message:
      "Çok fazla istek gönderildi. Lütfen kısa bir süre sonra tekrar deneyiniz.",
  },
});
