import { Router, Request, Response } from "express";
import { requireAuth, requirePermission } from "../middlewares/authMiddleware";
import { getMilyemDataset } from "../services/milyemDataService";

const router = Router();

router.get(
  "/",
  requireAuth,
  requirePermission("reports.milyem"),
  async (_req: Request, res: Response) => {
    try {
      const dataset = getMilyemDataset();
      return res.status(200).json({
        success: true,
        data: dataset,
      });
    } catch (error) {
      console.error("[MILYEM-DATA] Dosya okuma hatası:", error);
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
