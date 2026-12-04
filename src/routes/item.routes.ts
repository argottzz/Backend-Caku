import { Router } from "express";
import itemController from "../controllers/item.controller.ts";
import { verifyToken } from "../middlewares/auth.middleware.ts";
import { requireRole } from "../middlewares/role.middleware.ts";
import { uploadItemImage } from "../middlewares/upload.middleware.ts";

const router = Router();

/**
 * @swagger
 * components:
 *   schemas:
 *     Item:
 *       type: object
 *       properties:
 *         id_items:
 *           type: integer
 *         nama_item:
 *           type: string
 *         deskripsi:
 *           type: string
 *           nullable: true
 *         stok:
 *           type: integer
 *         harga_sewa_harian:
 *           type: string
 *           description: Harga sewa per hari dalam format Rupiah
 *         denda_harian:
 *           type: string
 *           description: Denda per hari keterlambatan dalam format Rupiah
 *         original_price:
 *           type: string
 *           nullable: true
 *           description: Harga asli barang (untuk penggantian hilang)
 *         image:
 *           type: string
 *           nullable: true
 *           description: URL gambar item
 *         id_kategori:
 *           type: integer
 *         created_at:
 *           type: string
 *           format: date-time
 *         kategori_nama:
 *           type: string
 *     CreateItemInput:
 *       type: object
 *       required:
 *         - id_kategori
 *         - nama_item
 *         - stok
 *         - harga_sewa_harian
 *         - denda_harian
 *       properties:
 *         id_kategori:
 *           type: integer
 *         nama_item:
 *           type: string
 *           minLength: 1
 *           maxLength: 100
 *         deskripsi:
 *           type: string
 *           maxLength: 5000
 *         stok:
 *           type: integer
 *           minimum: 0
 *         harga_sewa_harian:
 *           type: string
 *           description: Harga sewa per hari (contoh "50000" atau 50000)
 *         denda_harian:
 *           type: string
 *           description: Denda per hari (contoh "25000" atau 25000)
 *         original_price:
 *           type: string
 *           nullable: true
 *           description: Harga asli barang (contoh "150000")
 */

/**
 * @swagger
 * /api/items:
 *   get:
 *     tags:
 *       - Perlengkapan
 *     summary: Mendapatkan daftar semua perlengkapan
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Kata kunci pencarian
 *       - in: query
 *         name: id_kategori
 *         schema:
 *           type: integer
 *         description: Filter berdasarkan ID kategori
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Halaman
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *           maximum: 100
 *         description: Jumlah data per halaman
 *     responses:
 *       200:
 *         description: Daftar item berhasil diambil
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
 *                     $ref: '#/components/schemas/Item'
 *                 pagination:
 *                   $ref: '#/components/schemas/Pagination'
 */
router.get("/", verifyToken, itemController.findAll);

/**
 * @swagger
 * /api/items/{id}:
 *   get:
 *     tags:
 *       - Perlengkapan
 *     summary: Mendapatkan detail perlengkapan berdasarkan ID
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID item
 *     responses:
 *       200:
 *         description: Detail item berhasil diambil
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/Item'
 *       404:
 *         description: Item tidak ditemukan
 */
router.get("/:id", verifyToken, itemController.findById);

/**
 * @swagger
 * /api/items:
 *   post:
 *     tags:
 *       - Perlengkapan
 *     summary: Menambahkan perlengkapan baru (Admin only)
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - id_kategori
 *               - nama_item
 *               - stok
 *               - harga_sewa_harian
 *               - denda_harian
 *             properties:
 *               id_kategori:
 *                 type: integer
 *               nama_item:
 *                 type: string
 *               deskripsi:
 *                 type: string
 *               stok:
 *                 type: integer
 *               harga_sewa_harian:
 *                 type: string
 *               denda_harian:
 *                 type: string
 *               original_price:
 *                 type: string
 *               image:
 *                 type: string
 *                 format: binary
 *                 description: File gambar item (JPG/PNG/WEBP, maks 5MB)
 *     responses:
 *       201:
 *         description: Item berhasil ditambahkan
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/Item'
 *       400:
 *         description: Data tidak valid
 *       403:
 *         description: Tidak memiliki akses admin
 */
router.post(
  "/",
  verifyToken,
  requireRole("admin"),
  uploadItemImage,
  itemController.create,
);

/**
 * @swagger
 * /api/items/{id}:
 *   put:
 *     tags:
 *       - Perlengkapan
 *     summary: Memperbarui perlengkapan (Admin only)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID item
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               id_kategori:
 *                 type: integer
 *               nama_item:
 *                 type: string
 *               deskripsi:
 *                 type: string
 *               stok:
 *                 type: integer
 *               harga_sewa_harian:
 *                 type: string
 *               denda_harian:
 *                 type: string
 *               original_price:
 *                 type: string
 *               image:
 *                 type: string
 *                 format: binary
 *                 description: File gambar baru (JPG/PNG/WEBP, maks 5MB)
 *     responses:
 *       200:
 *         description: Item berhasil diperbarui
 *       400:
 *         description: Data tidak valid
 *       403:
 *         description: Tidak memiliki akses admin
 *       404:
 *         description: Item tidak ditemukan
 */
router.put(
  "/:id",
  verifyToken,
  requireRole("admin"),
  uploadItemImage,
  itemController.update,
);

/**
 * @swagger
 * /api/items/{id}:
 *   delete:
 *     tags:
 *       - Perlengkapan
 *     summary: Menghapus perlengkapan (Admin only)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID item
 *     responses:
 *       200:
 *         description: Item berhasil dihapus
 *       400:
 *         description: Id item tidak valid
 *       403:
 *         description: Tidak memiliki akses admin
 *       404:
 *         description: Item tidak ditemukan
 */
router.delete("/:id", verifyToken, requireRole("admin"), itemController.remove);

export default router;