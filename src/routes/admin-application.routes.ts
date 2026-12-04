import { Router } from "express";
import adminApplicationController from "../controllers/admin-application.controller.ts";
import { verifyToken } from "../middlewares/auth.middleware.ts";
import { requireRole } from "../middlewares/role.middleware.ts";

const router = Router();

/**
 * @swagger
 * components:
 *   schemas:
 *     AdminApplication:
 *       type: object
 *       properties:
 *         id_admin_application:
 *           type: integer
 *         id_user:
 *           type: integer
 *         user_nama:
 *           type: string
 *         user_email:
 *           type: string
 *         status:
 *           type: string
 *           enum: [pending, approved, rejected]
 *         admin_rejection_reason:
 *           type: string
 *           nullable: true
 *         reviewed_by:
 *           type: integer
 *           nullable: true
 *         created_at:
 *           type: string
 *           format: date-time
 *         updated_at:
 *           type: string
 *           format: date-time
 *     RejectAdminApplicationInput:
 *       type: object
 *       properties:
 *         admin_rejection_reason:
 *           type: string
 *           maxLength: 1000
 */

/**
 * @swagger
 * /api/admin-applications:
 *   post:
 *     tags:
 *       - Admin Applications
 *     summary: Mengajukan menjadi admin (Customer only)
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       201:
 *         description: Pengajuan menjadi admin berhasil dibuat
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/AdminApplication'
 *       403:
 *         description: Tidak memiliki akses customer
 */
router.post(
  "/",
  verifyToken,
  requireRole("customer"),
  adminApplicationController.apply,
);

/**
 * @swagger
 * /api/admin-applications/me:
 *   get:
 *     tags:
 *       - Admin Applications
 *     summary: Mendapatkan status pengajuan admin milik sendiri
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Status pengajuan berhasil diambil
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/AdminApplication'
 *       404:
 *         description: User tidak ditemukan / belum pernah mengajukan
 */
router.get("/me", verifyToken, adminApplicationController.me);

/**
 * @swagger
 * /api/admin-applications:
 *   get:
 *     tags:
 *       - Admin Applications
 *     summary: Mendapatkan daftar pengajuan admin (Admin only)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [pending, approved, rejected]
 *         description: Filter status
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
 *         description: Daftar pengajuan admin berhasil diambil
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/AdminApplication'
 *                 pagination:
 *                   $ref: '#/components/schemas/Pagination'
 *       403:
 *         description: Tidak memiliki akses admin
 */
router.get(
  "/",
  verifyToken,
  requireRole("admin"),
  adminApplicationController.findAll,
);

/**
 * @swagger
 * /api/admin-applications/{id}:
 *   get:
 *     tags:
 *       - Admin Applications
 *     summary: Mendapatkan detail pengajuan admin (Admin only)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID pengajuan
 *     responses:
 *       200:
 *         description: Detail pengajuan admin berhasil diambil
 *       400:
 *         description: Id pengajuan tidak valid
 *       403:
 *         description: Tidak memiliki akses admin
 *       404:
 *         description: Pengajuan tidak ditemukan
 */
router.get(
  "/:id",
  verifyToken,
  requireRole("admin"),
  adminApplicationController.findById,
);

/**
 * @swagger
 * /api/admin-applications/{id}/approve:
 *   patch:
 *     tags:
 *       - Admin Applications
 *     summary: Menyetujui pengajuan admin (Admin only)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID pengajuan
 *     responses:
 *       200:
 *         description: Pengajuan menjadi admin berhasil disetujui
 *       400:
 *         description: Id pengajuan tidak valid
 *       403:
 *         description: Tidak memiliki akses admin
 */
router.patch(
  "/:id/approve",
  verifyToken,
  requireRole("admin"),
  adminApplicationController.approve,
);

/**
 * @swagger
 * /api/admin-applications/{id}/reject:
 *   patch:
 *     tags:
 *       - Admin Applications
 *     summary: Menolak pengajuan admin (Admin only)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID pengajuan
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RejectAdminApplicationInput'
 *     responses:
 *       200:
 *         description: Pengajuan menjadi admin berhasil ditolak
 *       400:
 *         description: Data tidak valid
 *       403:
 *         description: Tidak memiliki akses admin
 */
router.patch(
  "/:id/reject",
  verifyToken,
  requireRole("admin"),
  adminApplicationController.reject,
);

export default router;