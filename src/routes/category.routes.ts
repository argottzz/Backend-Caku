import { Router } from "express";
import categoryController from "../controllers/category.controller.ts";
import { verifyToken } from "../middlewares/auth.middleware.ts";
import { requireRole } from "../middlewares/role.middleware.ts";

const router = Router();

/**
 * @swagger
 * components:
 *   schemas:
 *     Category:
 *       type: object
 *       properties:
 *         id_kategori:
 *           type: integer
 *         nama:
 *           type: string
 *         icon_name:
 *           type: string
 *         created_at:
 *           type: string
 *           format: date-time
 *         total_items:
 *           type: integer
 *           description: Jumlah item dalam kategori (hanya muncul di GET /categories)
 *     CreateCategoryInput:
 *       type: object
 *       required:
 *         - nama
 *         - icon_name
 *       properties:
 *         nama:
 *           type: string
 *           minLength: 1
 *           maxLength: 100
 *         icon_name:
 *           type: string
 *           minLength: 1
 *           maxLength: 50
 *     UpdateCategoryInput:
 *       type: object
 *       properties:
 *         nama:
 *           type: string
 *           minLength: 1
 *           maxLength: 100
 *         icon_name:
 *           type: string
 *           minLength: 1
 *           maxLength: 50
 */

/**
 * @swagger
 * /api/categories:
 *   get:
 *     tags:
 *       - Kategori
 *     summary: Mendapatkan daftar semua kategori
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Daftar kategori berhasil diambil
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
 *                     $ref: '#/components/schemas/Category'
 */
router.get("/", verifyToken, categoryController.findAll);

/**
 * @swagger
 * /api/categories/icons:
 *   get:
 *     tags:
 *       - Kategori
 *     summary: Mendapatkan daftar pilihan ikon kategori
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Daftar ikon kategori berhasil diambil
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
 *                     type: string
 */
router.get("/icons", verifyToken, categoryController.findIcons);

/**
 * @swagger
 * /api/categories:
 *   post:
 *     tags:
 *       - Kategori
 *     summary: Menambahkan kategori baru (Admin only)
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateCategoryInput'
 *     responses:
 *       201:
 *         description: Kategori berhasil ditambahkan
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/Category'
 *       400:
 *         description: Data tidak valid
 *       401:
 *         description: Token tidak valid
 *       403:
 *         description: Tidak memiliki akses admin
 */
router.post(
  "/",
  verifyToken,
  requireRole("admin"),
  categoryController.create,
);

/**
 * @swagger
 * /api/categories/{id}:
 *   put:
 *     tags:
 *       - Kategori
 *     summary: Memperbarui kategori (Admin only)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID kategori
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateCategoryInput'
 *     responses:
 *       200:
 *         description: Kategori berhasil diperbarui
 *       400:
 *         description: Data tidak valid
 *       403:
 *         description: Tidak memiliki akses admin
 *       404:
 *         description: Kategori tidak ditemukan
 */
  router.patch(
  "/:id",
  verifyToken,
  requireRole("admin"),
  categoryController.update,
);

router.put(
  "/:id",
  verifyToken,
  requireRole("admin"),
  categoryController.update,
);

/**
 * @swagger
 * /api/categories/{id}:
 *   delete:
 *     tags:
 *       - Kategori
 *     summary: Menghapus kategori (Admin only)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID kategori
 *     responses:
 *       200:
 *         description: Kategori berhasil dihapus
 *       400:
 *         description: Id kategori tidak valid
 *       403:
 *         description: Tidak memiliki akses admin
 *       404:
 *         description: Kategori tidak ditemukan
 *       409:
 *         description: Kategori masih digunakan oleh barang
 */
router.delete(
  "/:id",
  verifyToken,
  requireRole("admin"),
  categoryController.remove,
);

export default router;