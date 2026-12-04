import swaggerJsdoc from "swagger-jsdoc";

const swaggerDefinition = {
  openapi: "3.0.0",
  info: {
    title: "Backend CAKU - Sistem Manajemen Penyewaan Perlengkapan Camping",
    version: "1.0.0",
    description:
      "Dokumentasi API untuk Backend CAKU. Mencakup modul autentikasi, kategori, perlengkapan, penyewaan, pembayaran, pengaturan, laporan, dan lainnya.",
  },
  servers: [
    {
      url: "https://backend-caku-production.up.railway.app",
      description: "Railway Production",
    },
    {
      url: "http://localhost:8000",
      description: "Localhost Development",
    },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description:
          "Masukkan token JWT yang diperoleh dari endpoint /api/auth/login atau /api/auth/register",
      },
    },
  },
  security: [
    {
      BearerAuth: [],
    },
  ],
};

const options = {
  swaggerDefinition,
  apis: ["./src/routes/*.ts", "./src/app.ts"],
};

export const swaggerSpec = swaggerJsdoc(options);