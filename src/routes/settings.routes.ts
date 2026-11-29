import { Router } from "express";
import settingsController from "../controllers/settings.controller.ts";
import { verifyToken } from "../middlewares/auth.middleware.ts";
import { requireRole } from "../middlewares/role.middleware.ts";

const router = Router();

router.get("/payment", settingsController.getPayment);

router.put(
  "/payment",
  verifyToken,
  requireRole("admin"),
  settingsController.updatePayment,
);

export default router;
