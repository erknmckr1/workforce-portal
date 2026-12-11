import { Router } from "express";
import {
  getQualityReportSummary,
  getQualityReportDetails,
} from "../controllers/qualityReportController";
import { requireAuth, requirePermission } from "../middlewares/authMiddleware";

const router = Router();

router.get(
  "/summary",
  requireAuth,
  requirePermission("reports.quality_control"),
  getQualityReportSummary,
);
router.get(
  "/details",
  requireAuth,
  requirePermission("reports.quality_control"),
  getQualityReportDetails,
);

export default router;
