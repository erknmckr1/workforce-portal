import { Router, Request, Response } from "express";
import { requireAuth, requirePermission } from "../middlewares/authMiddleware";
import { getMilyemDataset } from "../services/milyemDataService";

const router = Router();

router.get(
  "/",
  requireAuth,
  requirePermission("reports.milyem"),
  async (req: Request, res: Response) => {
    try {
      const startDate =
        typeof req.query.startDate === "string"
          ? req.query.startDate.trim()
          : undefined;
      const endDate =
        typeof req.query.endDate === "string"
          ? req.query.endDate.trim()
          : undefined;
      const daysRaw =
        typeof req.query.days === "string" ? Number(req.query.days) : undefined;

      const dataset = await getMilyemDataset({
        startDate,
        endDate,
        days: Number.isFinite(daysRaw) ? daysRaw : undefined,
      });

      return res.status(200).json({
        success: true,
        data: dataset,
      });
    } catch (error) {
      console.error("[MILYEM-DATA] Canlı SAP veri okuma hatası:", error);
      return res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "MB51 / ZLABR verisi okunurken hata oluştu.",
      });
    }
  }
);

export default router;
