import { Router } from "express";
import {
  exportSessionExcel,
  getSessionAnalytics,
  listSessions,
} from "../controllers/analyticsController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

// Seluruh riwayat sesi dan analitik hanya boleh diakses oleh guru pemilik sesi
router.use(requireAuth);

router.get("/", listSessions);
router.get("/:id/analytics", getSessionAnalytics);
router.get("/:id/export", exportSessionExcel);

export default router;
