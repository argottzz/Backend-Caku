import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createCategorySchema,
  updateCategorySchema,
} from "../src/validations/category.validation.ts";

// `icon_name` wajib diisi. Setiap input di bawah menyertakannya agar
// kegagalan tes benar-benar berasal dari aturan `nama` yang sedang diuji,
// bukan dari `icon_name` yang tidak dikirim.
const validIcon = "tent";

test("nama kategori valid diterima dan spasinya di-trim", () => {
  const result = createCategorySchema.parse({ nama: "  Tenda dan Shelter  ", icon_name: "tent" });
  assert.equal(result.nama, "Tenda dan Shelter");
  assert.equal(result.icon_name, "tent");
});

test("nama kategori kosong ditolak", () => {
  assert.equal(
    createCategorySchema.safeParse({ nama: "", icon_name: validIcon }).success,
    false,
  );
});

test("nama kategori hanya spasi ditolak", () => {
  assert.equal(
    createCategorySchema.safeParse({ nama: "    ", icon_name: validIcon }).success,
    false,
  );
});

test("field nama tidak dikirim ditolak", () => {
  const result = createCategorySchema.safeParse({ icon_name: validIcon });
  assert.equal(result.success, false);

  if (!result.success) {
    assert.equal(result.error.issues[0].message, "Nama kategori wajib diisi");
  }
});

test("nama kategori bukan teks ditolak", () => {
  assert.equal(
    createCategorySchema.safeParse({ nama: 12, icon_name: validIcon }).success,
    false,
  );
});

test("nama kategori lebih dari 100 karakter ditolak", () => {
  const result = createCategorySchema.safeParse({
    nama: "a".repeat(101),
    icon_name: validIcon,
  });
  assert.equal(result.success, false);
});

test("nama kategori tepat 100 karakter diterima", () => {
  assert.equal(
    createCategorySchema.safeParse({
      nama: "a".repeat(100),
      icon_name: validIcon,
    }).success,
    true,
  );
});

test("icon_name kosong ditolak", () => {
  assert.equal(
    createCategorySchema.safeParse({ nama: "Tenda", icon_name: "" }).success,
    false,
  );
});

test("ubah kategori memakai aturan validasi yang sama", () => {
  assert.equal(updateCategorySchema.parse({ nama: " Penerangan ", icon_name: "lamp" }).nama, "Penerangan");
  assert.equal(updateCategorySchema.parse({ icon_name: "lamp" }).icon_name, "lamp");
  assert.equal(updateCategorySchema.safeParse({ nama: "   ", icon_name: "lamp" }).success, false);
  assert.equal(updateCategorySchema.safeParse({}).success, false);
});
