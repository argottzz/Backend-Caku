import express from "express";
import cors from "cors";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { swaggerSpec } from "./config/swagger.ts";
import { env } from "./config/env.ts";
import { errorHandler } from "./middlewares/error.middleware.ts";
import { notFoundHandler } from "./middlewares/not-found.middleware.ts";
import routes from "./routes/index.ts";

const app = express();

// Swagger UI documentation endpoint
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customCss: ".swagger-ui .topbar { display: none }",
  customSiteTitle: "CAKU API Documentation",
}));

// Serve raw swagger JSON at /api-docs.json
app.get("/api-docs.json", (req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.send(swaggerSpec);
});

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);
const allowedOrigins = new Set(env.corsOrigins);

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true; // non-browser / same-origin requests
  if (allowedOrigins.has(origin)) return true;
  // Izinkan semua origin localhost/127.0.0.1 untuk pengembangan lokal
  // (flutter run -d chrome memakai port acak), agar tidak perlu --web-port.
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    return true;
  }
  return false;
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Origin tidak diizinkan oleh CORS"));
      }
    },
    credentials: true,
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

/**
 * @swagger
 * /api/health:
 *   get:
 *     tags:
 *       - Health Check
 *     summary: Memeriksa status server
 *     security: []
 *     responses:
 *       200:
 *         description: Server berjalan normal
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: ok
 */

app.use("/api", routes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
