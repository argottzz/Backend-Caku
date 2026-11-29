import { z } from "zod";

/**
 * Nama kategori mengikuti kolom `categories.nama VARCHAR(100) UNIQUE NOT NULL`.
 * `trim()` berjalan sebelum `min`, sehingga input yang hanya berisi spasi
 * ditolak sebagai nama kosong.
 */
const categoryNameField = z
  .string("Nama kategori wajib diisi")
  .trim()
  .min(1, "Nama kategori wajib diisi")
  .max(100, "Nama kategori maksimal 100 karakter");

const iconNameField = z
  .string("Nama ikon wajib diisi")
  .trim()
  .min(1, "Nama ikon wajib diisi")
  .max(50, "Nama ikon maksimal 50 karakter");

export const createCategorySchema = z.object({
  nama: categoryNameField,
  icon_name: iconNameField,
});

export const updateCategorySchema = z.object({
  nama: categoryNameField.optional(),
  icon_name: iconNameField.optional(),
}).refine(
  (data) => data.nama !== undefined || data.icon_name !== undefined,
  { message: "Minimal satu field harus diisi" },
);

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
