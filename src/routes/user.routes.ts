import { Router } from "express";
import userController from "../controllers/user.controller.ts";
import { verifyToken } from "../middlewares/auth.middleware.ts";
import { uploadProfileImage } from "../middlewares/upload.middleware.ts";

const router = Router();

router.patch("/me", verifyToken, userController.updateProfile);

router.patch(
  "/me/profile-image",
  verifyToken,
  uploadProfileImage,
  userController.updateProfileImage,
);

router.delete(
  "/me/profile-image",
  verifyToken,
  userController.removeProfileImage,
);

export default router;
