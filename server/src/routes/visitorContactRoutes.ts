import { Router } from "express";
import {
  getAllContacts,
  getActiveContacts,
  createContact,
  updateContact,
  setDefaultContact,
  deleteContact,
  getSuggestions,
} from "../controllers/visitorContactController";
import { requireAuth, requirePermission } from "../middlewares/authMiddleware";
import { visitorContactsLimiter } from "../middlewares/rateLimitMiddleware";

const router = Router();

//Express'te rota tanımına yazdığınız fonksiyonlar soldan sağa sırayla çalışan bir kontrol zinciri (pipeline) gibi işler
// Ziyaretçi formları için aktif kişiler (Public / Güvenlik - auth gerektirmez, hız sınırlı)
router.get("/active", visitorContactsLimiter, getActiveContacts);

// Ayarlar ekranında personel & departman önerileri
router.get("/suggestions", requireAuth, requirePermission("settings.visitor_contacts"), getSuggestions);

// Tüm tanımlı kişiler (Ayarlar ekranı)
router.get("/", requireAuth, requirePermission("settings.visitor_contacts"), getAllContacts);

// Yeni kişi ekleme
router.post("/", requireAuth, requirePermission("settings.visitor_contacts"), createContact);

// Kişi güncelleme
router.put("/:id", requireAuth, requirePermission("settings.visitor_contacts"), updateContact);

// Tek tıkla departman varsayılanı yapma
router.patch("/:id/set-default", requireAuth, requirePermission("settings.visitor_contacts"), setDefaultContact);

// Kişi silme
router.delete("/:id", requireAuth, requirePermission("settings.visitor_contacts"), deleteContact);

export default router;
