import { Router } from "express";
import reportController from "../controllers/report.controller.ts";
import { verifyToken } from "../middlewares/auth.middleware.ts";
import { requireRole } from "../middlewares/role.middleware.ts";

const router = Router();

/**
 * @swagger
 * components:
 *   schemas:
 *     ReportSummary:
 *       type: object
 *       properties:
 *         ringkasan:
 *           type: object
 *           properties:
 *             total_rentals:
 *               type: integer
 *             total_pendapatan:
 *               type: string
 *             total_barang:
 *               type: integer
 *             total_pelanggan:
 *               type: integer
 *             total_denda:
 *               type: string
 *         rentals:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/Rental'
 */

/**
 * @swagger
 * /api/reports/summary:
 *   get:
 *     tags:
 *       - Laporan
 *     summary: Mendapatkan ringkasan laporan (Admin only)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: start_date
 *         schema:
 *           type: string
 *           format: date
 *         description: Filter tanggal mulai (YYYY-MM-DD)
 *       - in: query
 *         name: end_date
 *         schema:
 *           type: string
 *           format: date
 *         description: Filter tanggal akhir (YYYY-MM-DD)
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [pending, approved, ongoing, completed, rejected]
 *         description: Filter status rental
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *           maximum: 100
 *     responses:
 *       200:
 *         description: Ringkasan laporan berhasil diambil
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/ReportSummary'
 *                 pagination:
 *                   $ref: '#/components/schemas/Pagination'
 *       403:
 *         description: Tidak memiliki akses admin
 */
router.get("/summary", verifyToken, requireRole("admin"), reportController.summary);

export default router;