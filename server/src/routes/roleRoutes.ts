import { Router } from "express";
import {
  getRoleMatrix,
  createRole,
  updateRole,
  updateRolePermissions,
  deleteRole,
} from "../controllers/roleController";
import { requireAuth, requirePermission } from "../middlewares/authMiddleware";

const router = Router();

router.use(requireAuth, requirePermission("settings.roles"));

router.get("/matrix", getRoleMatrix);
router.post("/", createRole);
router.put("/:id", updateRole);
router.put("/:id/permissions", updateRolePermissions);
router.delete("/:id", deleteRole);

export default router;
