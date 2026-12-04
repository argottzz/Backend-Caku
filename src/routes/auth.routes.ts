import { Router } from "express";
import rateLimit from "express-rate-limit";
import authController from "../controllers/auth.controller.ts";
import { verifyToken } from "../middlewares/auth.middleware.ts";

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Terlalu banyak percobaan login, coba lagi nanti",
  },
});

/**
 * @swagger
 * components:
 *   schemas:
 *     RegisterInput:
 *       type: object
 *       required:
 *         - nama
 *         - email
 *         - phone_number
 *         - password
 *       properties:
 *         nama:
 *           type: string
 *           minLength: 3
 *           maxLength: 100
 *           description: Nama lengkap pengguna
 *         email:
 *           type: string
 *           format: email
 *           maxLength: 100
 *           description: Alamat email pengguna
 *         phone_number:
 *           type: string
 *           pattern: '^\+?[0-9]{8,15}$'
 *           description: Nomor telepon pengguna
 *         password:
 *           type: string
 *           minLength: 6
 *           maxLength: 72
 *           description: Password pengguna
 *     LoginInput:
 *       type: object
 *       required:
 *         - email
 *         - password
 *       properties:
 *         email:
 *           type: string
 *           format: email
 *         password:
 *           type: string
 *     ChangePasswordInput:
 *       type: object
 *       required:
 *         - current_password
 *         - new_password
 *         - confirm_password
 *       properties:
 *         current_password:
 *           type: string
 *           description: Password saat ini
 *         new_password:
 *           type: string
 *           minLength: 6
 *           maxLength: 72
 *           description: Password baru
 *         confirm_password:
 *           type: string
 *           description: Konfirmasi password baru
 *     AuthResponse:
 *       type: object
 *       properties:
 *         message:
 *           type: string
 *         data:
 *           $ref: '#/components/schemas/User'
 *         token:
 *           type: string
 *           description: JWT token
 *     User:
 *       type: object
 *       properties:
 *         id:
 *           type: integer
 *         nama:
 *           type: string
 *         email:
 *           type: string
 *         role:
 *           type: string
 *           enum: [admin, customer]
 *         phone_number:
 *           type: string
 *           nullable: true
 *         profile_image:
 *           type: string
 *           nullable: true
 *         created_at:
 *           type: string
 *           format: date-time
 */

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     tags:
 *       - Autentikasi
 *     summary: Mendaftarkan akun baru
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RegisterInput'
 *     responses:
 *       201:
 *         description: Register berhasil
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthResponse'
 *       400:
 *         description: Data tidak valid
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 error:
 *                   type: array
 *                   items:
 *                     type: object
 */
router.post("/register", authController.register);

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     tags:
 *       - Autentikasi
 *     summary: Login pengguna
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoginInput'
 *     responses:
 *       200:
 *         description: Login berhasil
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthResponse'
 *       401:
 *         description: Email atau password salah
 *       429:
 *         description: Terlalu banyak percobaan login
 */
router.post("/login", loginLimiter, authController.login);

/**
 * @swagger
 * /api/auth/me:
 *   get:
 *     tags:
 *       - Autentikasi
 *     summary: Mendapatkan profil pengguna yang sedang login
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Profil berhasil diambil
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
 *         description: Token tidak ditemukan / tidak valid
 */
router.get("/me", verifyToken, authController.me);

/**
 * @swagger
 * /api/auth/change-password:
 *   patch:
 *     tags:
 *       - Autentikasi
 *     summary: Mengubah password pengguna
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ChangePasswordInput'
 *     responses:
 *       200:
 *         description: Password berhasil diperbarui
 *       400:
 *         description: Data tidak valid
 *       401:
 *         description: Token tidak valid
 */
router.patch("/change-password", verifyToken, authController.changePassword);

export default router;