import { Router } from "express";
import multer from "multer";
import { 
    getAllPersonnel, 
    createPersonnel, 
    updatePersonnel, 
    deletePersonnel,
    getPersonnelLookups,
    updateSectionManager,
    updateDepartmentSupervisor,
    updateDepartmentUstabasi,
    syncAllApprovals,
    syncLeaveBalances,
    syncLeaveBalancesLocal,
    createSection,
    updateSection,
    createDepartment,
    updateDepartment,
    getApprovalAuditLogs,
    getSystemAuditLogs,
    getPersonnelById
} from "../controllers/personnelController";
import { requireAuth, requirePermission } from "../middlewares/authMiddleware";
import { requireKioskOrAuth } from "../middlewares/kioskMiddleware";

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

// Yardımcı verileri (roles, sections vs) getir (Kiosk veya Giriş Yapmış Kullanıcı)
router.get("/lookups", requireKioskOrAuth, getPersonnelLookups);

// Denetim (audit) loglarını listele (Yetki matrisi korumalı)
router.get("/approval-audit-logs", requireAuth, requirePermission("settings.approvals"), getApprovalAuditLogs);
router.get("/audit-logs", requireAuth, requirePermission(["settings.general", "settings.roles", "personnel.manage"]), getSystemAuditLogs);

// Tüm personelleri listele (Kiosk veya Giriş Yapmış Kullanıcı)
router.get("/", requireKioskOrAuth, getAllPersonnel);

// Yeni personel kaydet (Personel Yönetimi yetkisi)
router.post("/", requireAuth, requirePermission("personnel.manage"), createPersonnel);

// Excel'den İzin Bakiyesi Senkronizasyonu (Personel Yönetimi yetkisi)
router.post("/sync-leaves", requireAuth, requirePermission("personnel.manage"), upload.single("file"), syncLeaveBalances);
router.post("/sync-leaves-local", requireAuth, requirePermission("personnel.manage"), syncLeaveBalancesLocal);

// Hiyerarşi (Approvals) işlemleri (Onay Hiyerarşisi yetkisi)
router.post("/sync-approvals", requireAuth, requirePermission("settings.approvals"), syncAllApprovals);
router.put("/section-manager/:id", requireAuth, requirePermission("settings.approvals"), updateSectionManager);
router.put("/department-supervisor/:id", requireAuth, requirePermission("settings.approvals"), updateDepartmentSupervisor);
router.put("/department-ustabasi/:id", requireAuth, requirePermission("settings.approvals"), updateDepartmentUstabasi);

// Bölüm & Birim Ekleme / Güncelleme (Personel Yönetimi yetkisi)
router.post("/sections", requireAuth, requirePermission("personnel.manage"), createSection);
router.put("/sections/:id", requireAuth, requirePermission("personnel.manage"), updateSection);
router.post("/departments", requireAuth, requirePermission("personnel.manage"), createDepartment);
router.put("/departments/:id", requireAuth, requirePermission("personnel.manage"), updateDepartment);

// Personel bilgilerini güncelle (Personel Yönetimi yetkisi)
router.put("/:id_dec", requireAuth, requirePermission("personnel.manage"), updatePersonnel);

// Personel sil (Soft Delete) (Personel Yönetimi yetkisi)
router.delete("/:id_dec", requireAuth, requirePermission("personnel.manage"), deletePersonnel);

// Tekil personel getir (Kiosk / Barkod okutma veya Giriş Yapmış Kullanıcı)
router.get("/by-id/:id", requireKioskOrAuth, getPersonnelById);
router.get("/:id", requireKioskOrAuth, getPersonnelById);

export default router;

