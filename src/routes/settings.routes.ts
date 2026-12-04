import { Router } from "express";
import settingsController from "../controllers/settings.controller.ts";
import { verifyToken } from "../middlewares/auth.middleware.ts";
import { requireRole } from "../middlewares/role.middleware.ts";

const router = Router();

/**
 * @swagger
 * components:
 *   schemas:
 *     PaymentSettings:
 *       type: object
 *       properties:
 *         id_payment_setting:
 *           type: integer
 *         bank_name:
 *           type: string
 *         bank_account_number:
 *           type: string
 *         bank_account_holder:
 *           type: string
 *         updated_at:
 *           type: string
 *           format: date-time
 *     UpdatePaymentSettingsInput:
 *       type: object
 *       required:
 *         - bank_name
 *         - bank_account_number
 *         - bank_account_holder
 *       properties:
 *         bank_name:
 *           type: string
 *           maxLength: 100
 *         bank_account_number:
 *           type: string
 *           maxLength: 50
 *         bank_account_holder:
 *           type: string
 *           maxLength: 100
 */

/**
 * @swagger
 * /api/settings/payment:
 *   get:
 *     tags:
 *       - Pengaturan
 *     summary: Mendapatkan pengaturan pembayaran
 *     security: []
 *     responses:
 *       200:
 *         description: Pengaturan pembayaran berhasil diambil
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/PaymentSettings'
 */
router.get("/payment", settingsController.getPayment);

/**
 * @swagger
 * /api/settings/payment:
 *   put:
 *     tags:
 *       - Pengaturan
 *     summary: Memperbarui pengaturan pembayaran (Admin only)
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdatePaymentSettingsInput'
 *     responses:
 *       200:
 *         description: Pengaturan pembayaran berhasil diperbarui
 *       400:
 *         description: Data tidak valid
 *       403:
 *         description: Tidak memiliki akses admin
 */
router.put(
  "/payment",
  verifyToken,
  requireRole("admin"),
  settingsController.updatePayment,
);

export default router;