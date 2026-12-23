import { Router } from "express";
import {
  getAllOrmeTablo,
  getOrmeWorkload,
  createOrmeTabloRow,
  updateOrmeTabloRow,
  bulkUpdateWorkcenter,
  deleteOrmeTabloRow,
} from "../controllers/ormeTabloController";
import { requireAuth, requirePermission } from "../middlewares/authMiddleware";

const router = Router();

router.use(requireAuth, requirePermission("reports.orme_isyuku"));

router.get("/", getAllOrmeTablo);
router.get("/workload", getOrmeWorkload);
router.post("/", createOrmeTabloRow);
router.patch("/bulk-workcenter", bulkUpdateWorkcenter);
router.put("/:id", updateOrmeTabloRow);
router.delete("/:id", deleteOrmeTabloRow);

export default router;
