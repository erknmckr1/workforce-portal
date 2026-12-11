import { Router } from "express";
import * as foodMenuController from "../controllers/foodMenuController";
import { requireAuth, requirePermission } from "../middlewares/authMiddleware";

const router = Router();

// Herkese Açık Rotalar (Ana Sayfa İçin)
router.get("/monthly", foodMenuController.getMonthlyMenu);
router.get("/today", foodMenuController.getTodayMenu);

// Korumalı Rotalar (Yemek Yönetimi Yetkisi)
router.post("/update", requireAuth, requirePermission("settings.food_menu"), foodMenuController.updateDailyMenu);
router.post("/bulk-update", requireAuth, requirePermission("settings.food_menu"), foodMenuController.bulkUpdateMenu);

export default router;
