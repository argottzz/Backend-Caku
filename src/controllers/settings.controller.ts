import type { NextFunction, Request, Response } from "express";
import {
  getPaymentSettings,
  updatePaymentSettings,
} from "../services/settings.service.ts";
import { updatePaymentSettingsSchema } from "../validations/settings.validation.ts";

class SettingsController {
  getPayment = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const settings = await getPaymentSettings();

      return res.json({
        success: true,
        message: "Pengaturan pembayaran berhasil diambil",
        data: settings,
      });
    } catch (error) {
      next(error);
    }
  };

  updatePayment = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const validation = updatePaymentSettingsSchema.safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          message: "Data tidak valid",
          error: validation.error.issues,
        });
      }

      const settings = await updatePaymentSettings(validation.data);

      return res.json({
        success: true,
        message: "Pengaturan pembayaran berhasil diperbarui",
        data: settings,
      });
    } catch (error) {
      next(error);
    }
  };
}

export default new SettingsController();
