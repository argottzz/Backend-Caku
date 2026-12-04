import { Router } from "express";
import userController from "../controllers/user.controller.ts";
import { verifyToken } from "../middlewares/auth.middleware.ts";
import { uploadProfileImage } from "../middlewares/upload.middleware.ts";

const router = Router();

/**
 * @swagger
 * /api/users/me:
 *   patch:
 *     tags:
 *       - Profil
 *     summary: Memperbarui profil pengguna yang sedang login
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               nama:
 *                 type: string
 *                 minLength: 3
 *                 maxLength: 100
 *               phone_number:
 *                 type: string
 *                 pattern: '^\+?[0-9]{8,15}$'
 *     responses:
 *       200:
 *         description: Profil berhasil diperbarui
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/User'
 *       400:
 *         description: Data tidak valid
 *       401:
 *         description: Token tidak valid
 */
router.patch("/me", verifyToken, userController.updateProfile);

/**
 * @swagger
 * /api/users/me/profile-image:
 *   patch:
 *     tags:
 *       - Profil
 *     summary: Mengunggah foto profil
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - profile_image
 *             properties:
 *               profile_image:
 *                 type: string
 *                 format: binary
 *                 description: File gambar profil (JPG/PNG/WEBP, maks 5MB)
 *     responses:
 *       200:
 *         description: Foto profil berhasil diperbarui
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/User'
 *       400:
 *         description: File tidak valid
 *       401:
 *         description: Token tidak valid
 */
router.patch(
  "/me/profile-image",
  verifyToken,
  uploadProfileImage,
  userController.updateProfileImage,
);

/**
 * @swagger
 * /api/users/me/profile-image:
 *   delete:
 *     tags:
 *       - Profil
 *     summary: Menghapus foto profil
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Foto profil berhasil dihapus
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/User'
 *       401:
 *         description: Token tidak valid
 */
router.delete(
  "/me/profile-image",
  verifyToken,
  userController.removeProfileImage,
);

export default router;