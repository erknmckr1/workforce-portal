import { Router } from "express";
import {
  getVisitors,
  createVisitor,
  exitVisitor,
} from "../controllers/visitorController";
import { requireAuth, requirePermission } from "../middlewares/authMiddleware";
import { visitorCreateLimiter } from "../middlewares/rateLimitMiddleware";

const router = Router();

// Ziyaretçi listesi (İçeridekiler & Geçmiş) - Yetkili kullanıcılar
router.get("/", requireAuth, requirePermission("security.visitors"), getVisitors);

// Yeni Ziyaretçi Kaydı (QR ile dış ziyaretçiler veya Güvenlik Manuel) - Herkese Açık (Public, hız sınırlı)
router.post("/", visitorCreateLimiter, createVisitor);

// Ziyaretçi Çıkış İşlemi - Yetkili kullanıcılar
router.put("/:id/exit", requireAuth, requirePermission("security.visitors"), exitVisitor);

export default router;
