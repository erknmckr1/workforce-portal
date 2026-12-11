import { Router } from "express";
import {
  getAllSurveys,
  getActiveSurveys,
  createSurvey,
  updateSurvey,
  toggleSurveyStatus,
  deleteSurvey,
} from "../controllers/surveyController";
import { requireAuth, requirePermission } from "../middlewares/authMiddleware";

const router = Router();

// MES, Kiosk ve Portal için aktif anketler (Auth gerektirmez)
router.get("/active", getActiveSurveys);

// Ayarlar Paneli: Tüm anketler
router.get("/", requireAuth, requirePermission("settings.surveys"), getAllSurveys);

// Yeni anket ekleme
router.post("/", requireAuth, requirePermission("settings.surveys"), createSurvey);

// Anket güncelleme
router.put("/:id", requireAuth, requirePermission("settings.surveys"), updateSurvey);

// Durum değiştirme (Aktif / Pasif)
router.patch("/:id/toggle", requireAuth, requirePermission("settings.surveys"), toggleSurveyStatus);

// Anket silme
router.delete("/:id", requireAuth, requirePermission("settings.surveys"), deleteSurvey);

export default router;
