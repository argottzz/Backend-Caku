import pool from "../db/index.ts";
import { AppError } from "../utils/app-error.ts";

export interface CategoryRecord {
  id_kategori: number;
  nama: string;
  icon_name: string;
}

export interface CategoryIconOption {
  icon_name: string;
  label: string;
}

/**
 * Pilihan ikon yang ditampilkan pada form kategori di aplikasi.
 *
 * `icon_name` pada request tetap berupa teks bebas (maksimal 50 karakter) dan
 * tidak dibatasi ke daftar ini. Pembatasan ketat akan menolak kategori lama
 * serta ikon lain yang sudah dipakai aplikasi, jadi daftar ini berfungsi
 * sebagai acuan pilihan, bukan pagar validasi.
 */
export const CATEGORY_ICON_OPTIONS: CategoryIconOption[] = [
  { icon_name: "tent", label: "Tenda" },
  { icon_name: "bed", label: "Perlengkapan Tidur" },
  { icon_name: "cook", label: "Peralatan Masak" },
  { icon_name: "utensils", label: "Peralatan Makan" },
  { icon_name: "fire", label: "Api dan Penerangan" },
  { icon_name: "flashlight", label: "Senter" },
  { icon_name: "backpack", label: "Ransel dan Tas" },
  { icon_name: "clothes", label: "Pakaian" },
  { icon_name: "water", label: "Air dan Kebersihan" },
  { icon_name: "hiking", label: "Perlengkapan Mendaki" },
  { icon_name: "box", label: "Wadah dan Kotak" },
  { icon_name: "medical_services", label: "Peralatan P3K" },
  { icon_name: "grid_view", label: "Umum" },
];

// Kode error PostgreSQL: 23505 = unique_violation, 23503 = foreign_key_violation,
// 23001 = restrict_violation.
function hasDatabaseCode(error: unknown, ...codes: string[]): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const code = (error as { code?: string }).code;
  return code !== undefined && codes.includes(code);
}

export async function findAllCategories(): Promise<CategoryRecord[]> {
  const { rows } = await pool.query<CategoryRecord>(
    `SELECT id_kategori, nama, icon_name
     FROM categories
     ORDER BY id_kategori ASC`,
  );

  return rows;
}

export async function findCategoryById(
  id: number,
): Promise<CategoryRecord | null> {
  const { rows } = await pool.query<CategoryRecord>(
    `SELECT id_kategori, nama, icon_name
     FROM categories
     WHERE id_kategori = $1
     LIMIT 1`,
    [id],
  );

  return rows[0] ?? null;
}

export async function categoryExists(id: number): Promise<boolean> {
  const { rowCount } = await pool.query(
    "SELECT 1 FROM categories WHERE id_kategori = $1",
    [id],
  );

  return (rowCount ?? 0) > 0;
}

/**
 * Jumlah barang yang masih memakai kategori ini. Dipakai sebelum menghapus
 * agar Admin mendapat pesan yang jelas, bukan hanya penolakan dari database.
 */
export async function countItemsInCategory(id: number): Promise<number> {
  const { rows } = await pool.query<{ total: number }>(
    "SELECT COUNT(*)::int AS total FROM items WHERE id_kategori = $1",
    [id],
  );

  return rows[0]?.total ?? 0;
}

export async function createCategory(
  nama: string,
  iconName: string,
): Promise<CategoryRecord> {
  try {
    const { rows } = await pool.query<CategoryRecord>(
      `INSERT INTO categories (nama, icon_name)
       VALUES ($1, $2)
       RETURNING id_kategori, nama, icon_name`,
      [nama, iconName],
    );

    return rows[0];
  } catch (error) {
    if (hasDatabaseCode(error, "23505")) {
      throw new AppError("Nama kategori sudah digunakan", 409);
    }

    throw error;
  }
}

export async function updateCategory(
  id: number,
  input: { nama?: string; icon_name?: string },
): Promise<CategoryRecord | null> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  if (input.nama !== undefined) {
    fields.push(`nama = $${idx++}`);
    values.push(input.nama);
  }

  if (input.icon_name !== undefined) {
    fields.push(`icon_name = $${idx++}`);
    values.push(input.icon_name);
  }

  if (fields.length === 0) {
    return findCategoryById(id);
  }

  values.push(id);
  try {
    const { rows } = await pool.query<CategoryRecord>(
      `UPDATE categories
       SET ${fields.join(", ")}
       WHERE id_kategori = $${idx}
       RETURNING id_kategori, nama, icon_name`,
      values,
    );

    return rows[0] ?? null;
  } catch (error) {
    if (hasDatabaseCode(error, "23505")) {
      throw new AppError("Nama kategori sudah digunakan", 409);
    }

    throw error;
  }
}

/**
 * ON DELETE RESTRICT pada `items.fk_items_categories` membuat penghapusan
 * kategori yang masih dipakai gagal di level database. Error itu diterjemahkan
 * menjadi 409 agar response tetap konsisten walau ada permintaan bersamaan.
 */
export async function deleteCategory(id: number): Promise<boolean> {
  try {
    const { rowCount } = await pool.query(
      "DELETE FROM categories WHERE id_kategori = $1",
      [id],
    );

    return (rowCount ?? 0) > 0;
  } catch (error) {
    if (hasDatabaseCode(error, "23503", "23001")) {
      throw new AppError(
        "Kategori masih digunakan oleh barang sehingga tidak dapat dihapus",
        409,
      );
    }

    throw error;
  }
}
