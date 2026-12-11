import { Router } from "express";
import {
  getPhoneDirectory,
  createPhoneEntry,
  updatePhoneEntry,
  deletePhoneEntry,
} from "../controllers/phoneDirectoryController";
import { requireAuth, requirePermission } from "../middlewares/authMiddleware";

const router = Router();

// Telefon rehberini okuma serbesttir
router.get("/", getPhoneDirectory);

// Ekleme, düzenleme ve silme işlemleri Rehber Yönetimi yetkisi gerektirir
router.post("/", requireAuth, requirePermission("settings.phone_directory"), createPhoneEntry);
router.put("/:id", requireAuth, requirePermission("settings.phone_directory"), updatePhoneEntry);
router.delete("/:id", requireAuth, requirePermission("settings.phone_directory"), deletePhoneEntry);

export default router;
