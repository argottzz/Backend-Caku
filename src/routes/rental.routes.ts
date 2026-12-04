import { Router } from "express";
import rentalController from "../controllers/rental.controller.ts";
import { verifyToken } from "../middlewares/auth.middleware.ts";
import { requireRole } from "../middlewares/role.middleware.ts";
import { uploadRentalCheckout } from "../middlewares/upload.middleware.ts";

const router = Router();

/**
 * @swagger
 * components:
 *   schemas:
 *     Pagination:
 *       type: object
 *       properties:
 *         total_items:
 *           type: integer
 *         total_pages:
 *           type: integer
 *         current_page:
 *           type: integer
 *         limit:
 *           type: integer
 *     RentalItem:
 *       type: object
 *       properties:
 *         id_items:
 *           type: integer
 *         nama_item:
 *           type: string
 *         jumlah:
 *           type: integer
 *         harga_sewa_harian:
 *           type: string
 *         subtotal:
 *           type: string
 *     Rental:
 *       type: object
 *       properties:
 *         id_rental:
 *           type: integer
 *         id_user:
 *           type: integer
 *         user_nama:
 *           type: string
 *         tanggal_mulai:
 *           type: string
 *           format: date
 *         tanggal_selesai:
 *           type: string
 *           format: date
 *         total_biaya:
 *           type: string
 *         status:
 *           type: string
 *           enum: [pending, awaiting_payment, approved, ongoing, completed, rejected]
 *         rejection_reason:
 *           type: string
 *           nullable: true
 *         metode_pembayaran:
 *           type: string
 *           enum: [transfer, qr_code]
 *         bukti_transfer:
 *           type: string
 *           nullable: true
 *         identity_image:
 *           type: string
 *           nullable: true
 *         created_at:
 *           type: string
 *           format: date-time
 *         items:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/RentalItem'
 *     CreateRentalInput:
 *       type: object
 *       required:
 *         - tanggal_mulai
 *         - tanggal_selesai
 *         - items
 *       properties:
 *         tanggal_mulai:
 *           type: string
 *           format: date
 *           description: Tanggal mulai sewa (YYYY-MM-DD)
 *         tanggal_selesai:
 *           type: string
 *           format: date
 *           description: Tanggal selesai sewa (YYYY-MM-DD)
 *         metode_pembayaran:
 *           type: string
 *           enum: [transfer, qr_code]
 *           default: transfer
 *         items:
 *           type: string
 *           description: JSON string dari array item
 *     RentalItemObject:
 *       type: object
 *       properties:
 *         id_items:
 *           type: integer
 *         jumlah:
 *           type: integer
 *           minimum: 1
 *     UpdateRentalStatusInput:
 *       type: object
 *       required:
 *         - status
 *       properties:
 *         status:
 *           type: string
 *           enum: [approved, ongoing, rejected]
 *         rejection_reason:
 *           type: string
 *           maxLength: 500
 *           description: Wajib diisi jika status rejected
 *     PayQrInput:
 *       type: object
 *       required:
 *         - qr_code_payload
 *       properties:
 *         qr_code_payload:
 *           type: string
 *     ReturnRentalInput:
 *       type: object
 *       required:
 *         - tanggal_kembali_aktual
 *         - kondisi_pengembalian
 *       properties:
 *         tanggal_kembali_aktual:
 *           type: string
 *           format: date
 *           description: Tanggal pengembalian aktual (YYYY-MM-DD)
 *         kondisi_pengembalian:
 *           type: string
 *           enum: [Baik, Rusak, Hilang]
 *         catatan_pengembalian:
 *           type: string
 *           maxLength: 5000
 *     ReplacementInput:
 *       type: object
 *       required:
 *         - status
 *       properties:
 *         status:
 *           type: string
 *           enum: [Completed]
 */

/**
 * @swagger
 * /api/rentals:
 *   get:
 *     tags:
 *       - Penyewaan
 *     summary: Mendapatkan daftar penyewaan
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [pending, approved, ongoing, completed, rejected, awaiting_payment]
 *         description: Filter berdasarkan status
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
 *         description: Daftar rental berhasil diambil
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
 *                     $ref: '#/components/schemas/Rental'
 *                 pagination:
 *                   $ref: '#/components/schemas/Pagination'
 */
router.get("/", verifyToken, rentalController.findAll);

/**
 * @swagger
 * /api/rentals/{id}:
 *   get:
 *     tags:
 *       - Penyewaan
 *     summary: Mendapatkan detail penyewaan berdasarkan ID
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID rental
 *     responses:
 *       200:
 *         description: Detail rental berhasil diambil
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/Rental'
 *       400:
 *         description: Id rental tidak valid
 */
router.get("/:id", verifyToken, rentalController.findById);

/**
 * @swagger
 * /api/rentals:
 *   post:
 *     tags:
 *       - Penyewaan
 *     summary: Membuat pengajuan penyewaan baru (Customer only)
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - tanggal_mulai
 *               - tanggal_selesai
 *               - items
 *               - identity_image
 *             properties:
 *               tanggal_mulai:
 *                 type: string
 *                 format: date
 *               tanggal_selesai:
 *                 type: string
 *                 format: date
 *               metode_pembayaran:
 *                 type: string
 *                 enum: [transfer, qr_code]
 *                 default: transfer
 *               items:
 *                 type: string
 *                 description: JSON string array dari {id_items, jumlah}
 *               bukti_transfer:
 *                 type: string
 *                 format: binary
 *                 description: File bukti transfer (wajib jika metode=transfer)
 *               identity_image:
 *                 type: string
 *                 format: binary
 *                 description: File foto KTP (wajib)
 *     responses:
 *       201:
 *         description: Pengajuan penyewaan berhasil dibuat
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/Rental'
 *       400:
 *         description: Data tidak valid
 *       403:
 *         description: Tidak memiliki akses customer
 */
router.post(
  "/",
  verifyToken,
  requireRole("customer"),
  uploadRentalCheckout,
  rentalController.create,
);

/**
 * @swagger
 * /api/rentals/pay-qr:
 *   post:
 *     tags:
 *       - Penyewaan
 *     summary: Konfirmasi pembayaran via QR Code
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/PayQrInput'
 *     responses:
 *       200:
 *         description: Pembayaran berhasil dikonfirmasi
 *       400:
 *         description: Data tidak valid
 */
router.post(
  "/pay-qr",
  verifyToken,
  rentalController.payQr,
);

/**
 * @swagger
 * /api/rentals/{id}:
 *   delete:
 *     tags:
 *       - Penyewaan
 *     summary: Membatalkan pengajuan penyewaan (Customer only)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID rental
 *     responses:
 *       200:
 *         description: Pengajuan penyewaan berhasil dibatalkan
 *       400:
 *         description: Id rental tidak valid
 *       403:
 *         description: Tidak memiliki akses customer
 */
router.delete(
  "/:id",
  verifyToken,
  requireRole("customer"),
  rentalController.remove,
);

/**
 * @swagger
 * /api/rentals/{id}/status:
 *   patch:
 *     tags:
 *       - Penyewaan
 *     summary: Mengubah status penyewaan (Admin only)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID rental
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateRentalStatusInput'
 *     responses:
 *       200:
 *         description: Status rental berhasil diubah
 *       400:
 *         description: Data tidak valid
 *       403:
 *         description: Tidak memiliki akses admin
 *       404:
 *         description: Rental tidak ditemukan
 */
router.patch(
  "/:id/status",
  verifyToken,
  requireRole("admin"),
  rentalController.updateStatus,
);

/**
 * @swagger
 * /api/rentals/{id}/return:
 *   post:
 *     tags:
 *       - Penyewaan
 *     summary: Memproses pengembalian barang (Admin only)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID rental
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ReturnRentalInput'
 *     responses:
 *       200:
 *         description: Pengembalian berhasil diproses
 *       400:
 *         description: Data tidak valid
 *       403:
 *         description: Tidak memiliki akses admin
 */
router.post(
  "/:id/return",
  verifyToken,
  requireRole("admin"),
  rentalController.returnRental,
);

/**
 * @swagger
 * /api/rentals/{id}/replacement:
 *   patch:
 *     tags:
 *       - Penyewaan
 *     summary: Menandai penggantian barang hilang selesai (Admin only)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID rental
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ReplacementInput'
 *     responses:
 *       200:
 *         description: Status penggantian berhasil diperbarui
 *       400:
 *         description: Data tidak valid
 *       403:
 *         description: Tidak memiliki akses admin
 */
router.patch(
  "/:id/replacement",
  verifyToken,
  requireRole("admin"),
  rentalController.completeReplacement,
);

export default router;