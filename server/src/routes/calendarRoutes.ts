import { Router } from "express";
import { getCalendarEvents, createCalendarEvent, deleteCalendarEvent } from "../controllers/calendarController";
import { requireAuth, requirePermission } from "../middlewares/authMiddleware";

const router = Router();

// Takvimi herkes (giriş yapmayanlar dahil) ana sayfada görebilsin diye GET rotası herkese açık.
router.get("/", getCalendarEvents);

// Korumalı Rotalar - Sadece Takvim Yönetimi yetkisi olanlar ekleme ve silme yapabilir.
router.post("/", requireAuth, requirePermission("settings.calendar"), createCalendarEvent);
router.delete("/:id", requireAuth, requirePermission("settings.calendar"), deleteCalendarEvent);

export default router;
