import { Router } from "express";
import {
  deleteQuiz,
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
router.get("/template-download", downloadTemplate);
router.post("/upload", uploadQuizFile, uploadQuiz);
router.post("/:id/duplicate", duplicateQuiz);
router.put("/:id", updateQuiz);
router.delete("/:id", deleteQuiz);

export default router;
