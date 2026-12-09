import { Router } from "express";
import {
  getAllMilyemRules,
  createMilyemRule,
  updateMilyemRule,
  toggleMilyemRuleActive,
  deleteMilyemRule,
  bulkUpsertMilyemRules,
} from "../controllers/milyemRuleController";
import { requireAuth } from "../middlewares/authMiddleware";

const router = Router();

// Tüm malzeme tolerans kurallarını listele
router.get("/", requireAuth, getAllMilyemRules);

// Yeni malzeme kuralı ekle
router.post("/", requireAuth, createMilyemRule);

// Excel'den toplu MATNR / ZMIN / ZMAX aktarımı (upsert)
router.post("/bulk-import", requireAuth, bulkUpsertMilyemRules);

// Kural güncelle
router.put("/:id", requireAuth, updateMilyemRule);

// Kural aktif/pasif geçişi
router.patch("/:id/toggle", requireAuth, toggleMilyemRuleActive);

// Kural sil
router.delete("/:id", requireAuth, deleteMilyemRule);

export default router;
