import { Router } from "express";
import {
  getAllMilyemRules,
  createMilyemRule,
  updateMilyemRule,
  toggleMilyemRuleActive,
  deleteMilyemRule,
  bulkUpsertMilyemRules,
} from "../controllers/milyemRuleController";
import { requireAuth, requirePermission } from "../middlewares/authMiddleware";

const router = Router();

router.use(requireAuth, requirePermission("reports.milyem"));

// Tüm malzeme tolerans kurallarını listele
router.get("/", getAllMilyemRules);

// Yeni malzeme kuralı ekle
router.post("/", createMilyemRule);

// Excel'den toplu MATNR / ZMIN / ZMAX aktarımı (upsert)
router.post("/bulk-import", bulkUpsertMilyemRules);

// Kural güncelle
router.put("/:id", updateMilyemRule);

// Kural aktif/pasif geçişi
router.patch("/:id/toggle", toggleMilyemRuleActive);

// Kural sil
router.delete("/:id", deleteMilyemRule);

export default router;
