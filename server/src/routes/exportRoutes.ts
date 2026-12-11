import { Router } from "express";
import {
  getExportData,
  getAvailableAreas,
  logAndAuthorizeExport,
  downloadExcelFile,
} from "../controllers/ExportController";
import { requireAuth, requirePermission } from "../middlewares/authMiddleware";

const router = Router();

// Dışa veri aktarımı sadece yetki matrisinde izinli kullanıcılar içindir
router.use(requireAuth, requirePermission("reports.export_data"));

router.get("/data", getExportData);
router.get("/areas", getAvailableAreas);
router.post("/log-download", logAndAuthorizeExport);
router.post("/download-excel", downloadExcelFile);

export default router;
