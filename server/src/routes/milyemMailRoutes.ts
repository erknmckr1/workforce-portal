import { Router } from "express";
import {
  getMilyemMailConfigHandler,
  getMilyemDeviationCases,
  getMilyemMailLogs,
  previewMilyemMailHandler,
  sendMilyemMailHandler,
  resolveMilyemDeviationCase,
  reopenMilyemDeviationCase,
} from "../controllers/milyemMailController";
import { requireAuth, requirePermission } from "../middlewares/authMiddleware";

const router = Router();

router.use(requireAuth, requirePermission("reports.milyem"));

// Mail motoru yapılandırması (varsayılan alıcılar, zamanlama, hatırlatma limitleri)
router.get("/config", getMilyemMailConfigHandler);

// Sapma takip kayıtları (OPEN / RESOLVED_RETEST / RESOLVED_MANUAL)
router.get("/cases", getMilyemDeviationCases);

// Malzeme & sipariş bazlı gönderim logları
router.get("/logs", getMilyemMailLogs);

// Dry-run önizleme (Bölüm 1 Yeni + Bölüm 2 Hatırlatma)
router.post("/preview", previewMilyemMailHandler);

// Gerçek SMTP gönderimi + DB loglama
router.post("/send", sendMilyemMailHandler);

// Açık sapmayı manuel neticelendirip kapatma (hatırlatmayı durdurur)
router.post("/cases/:id/resolve", resolveMilyemDeviationCase);

// Kapatılmış sapmayı yeniden açma
router.post("/cases/:id/reopen", reopenMilyemDeviationCase);

export default router;
