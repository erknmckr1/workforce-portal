import { Router } from "express";
import { 
    getLeaves, 
    createLeave, 
    getLeaveLookups,
    approveLeave,
    rejectLeave,
    cancelLeave,
    updateLeave,
    confirmExit,
    handleEmailAction,
    getLeaveActivity,
    getLeaveKPIs,
    logLeaveKPIAudit
} from "../controllers/leaveController";
import { requireKioskOrAuth } from "../middlewares/kioskMiddleware";
import { requireAuth, requirePermission } from "../middlewares/authMiddleware";

const router = Router();

// --- E-posta Aksiyonu (Auth İstemez, Token yeterlidir) ---
router.get("/email-action", handleEmailAction);

// --- İzin İşlemleri & Raporlama ---
router.get("/lookups", requireKioskOrAuth, getLeaveLookups);
router.get("/kpis", requireAuth, requirePermission("reports.leave_kpis"), getLeaveKPIs);
router.post("/kpis/audit", requireAuth, requirePermission("reports.leave_kpis"), logLeaveKPIAudit);
router.get("/:id/activity", requireAuth, getLeaveActivity);
router.get("/", requireKioskOrAuth, getLeaves);
router.post("/", requireKioskOrAuth, createLeave);

router.put("/:id/approve", requireKioskOrAuth, approveLeave);
router.put("/:id/reject", requireKioskOrAuth, rejectLeave);
router.put("/:id/cancel", requireKioskOrAuth, cancelLeave);
router.put("/:id", requireKioskOrAuth, updateLeave);
router.put("/:id/confirm-exit", requireKioskOrAuth, confirmExit);

export default router;
