import { Router } from "express";
import {
  createQuiz,
  deleteQuiz,
  downloadExplorationTemplate,
  downloadTemplate,
  duplicateQuiz,
  listQuizzes,
  updateQuiz,
  uploadQuiz,
} from "../controllers/quizController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { uploadQuizFile } from "../middleware/uploadMiddleware.js";

const router = Router();

// Seluruh manajemen paket kuis hanya boleh diakses oleh guru yang sudah login
router.use(requireAuth);

router.get("/", listQuizzes);
router.post("/", createQuiz);
router.get("/template-download", downloadTemplate);
router.get("/template/exploration", downloadExplorationTemplate);
router.post("/upload", uploadQuizFile, uploadQuiz);
router.post("/:id/duplicate", duplicateQuiz);
router.put("/:id", updateQuiz);
router.delete("/:id", deleteQuiz);

export default router;
