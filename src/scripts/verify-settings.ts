/**
 * Verifikasi end-to-end pengaturan pembayaran dan alasan penolakan.
 *
 * Script ini membuat admin & customer sementara, menguji:
 * - GET/PUT /api/settings/payment (termasuk penolakan tanpa token dan
 *   validasi field kosong);
 * - PATCH /api/rentals/:id/status dengan `rejection_reason`, baik yang
 *   ditolak validasi maupun yang tersimpan;
 * - `rejection_reason` pada GET /api/rentals dan GET /api/rentals/:id.
 *
 * Data uji dibuat dan dihapus lagi, termasuk nilai `app_settings` yang
 * dikembalikan ke string kosong. Tidak mengubah struktur database.
 *
 * Jalankan: npx tsx src/scripts/verify-settings.ts
 */
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import app from "../app.ts";
import pool from "../db/index.ts";

interface CheckResult {
  name: string;
  ok: boolean;
  detail?: string;
}

interface ApiResult {
  status: number;
  body: any;
}

const results: CheckResult[] = [];

async function check(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS - ${name}`);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    results.push({ name, ok: false, detail });
    console.log(`FAIL - ${name} (${detail})`);
  }
}

const server = app.listen(0, "127.0.0.1");

await new Promise<void>((resolveListen) => {
  if (server.listening) {
    resolveListen();
    return;
  }

  server.once("listening", () => resolveListen());
});

const address = server.address();
const baseUrl =
  typeof address === "object" && address
    ? `http://127.0.0.1:${address.port}`
    : "";

async function api(
  path: string,
  options: { method?: string; token?: string; json?: unknown } = {},
): Promise<ApiResult> {
  const headers: Record<string, string> = {};
  let body: BodyInit | undefined;

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  if (options.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.json);
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? "GET",
    headers,
    body,
  });

  const text = await response.text();
  let parsed: unknown = null;

  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }

  return { status: response.status, body: parsed };
}

async function login(email: string, password: string): Promise<string> {
  const result = await api("/api/auth/login", {
    method: "POST",
    json: { email, password },
  });

  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal(typeof result.body.token, "string");
  return result.body.token as string;
}

const SETTING_KEYS = ["bank_name", "bank_account_number", "bank_account_holder"];

const stamp = Date.now();
const password = "TestCaku123!";
const userIds: number[] = [];
const rentalIds: number[] = [];

async function createUser(
  nama: string,
  email: string,
  role: "admin" | "customer",
): Promise<number> {
  const hash = await bcrypt.hash(password, 4);
  // `users.phone_number` unik, jadi setiap pengguna uji memakai nomor sendiri.
  const phone = `08${String(stamp).slice(-9)}${userIds.length}`;
  const { rows } = await pool.query<{ id_user: number }>(
    `INSERT INTO users (nama, email, password_hash, role, phone_number)
     VALUES ($1, $2, $3, $4::role_type, $5)
     RETURNING id_user`,
    [nama, email, hash, role, phone],
  );
  userIds.push(rows[0].id_user);
  return rows[0].id_user;
}

async function storedSettings(): Promise<Map<string, string>> {
  const { rows } = await pool.query<{ key: string; value: string }>(
    "SELECT key, value FROM app_settings WHERE key = ANY($1::text[])",
    [SETTING_KEYS],
  );
  return new Map(rows.map((row) => [row.key, row.value]));
}

async function resetSettings(): Promise<void> {
  await pool.query(
    `UPDATE app_settings
     SET value = '', updated_at = CURRENT_TIMESTAMP
     WHERE key = ANY($1::text[])`,
    [SETTING_KEYS],
  );
}

/**
 * Rental dibuat langsung lewat service karena endpoint checkout memerlukan
 * dua file multipart; yang diuji di sini adalah perubahan statusnya.
 */
async function createRental(userId: number, itemId: number): Promise<number> {
  const rentalService = await import("../services/rental.service.ts");
  const today = new Date().toISOString().slice(0, 10);

  const rental = await rentalService.createRental(
    userId,
    {
      tanggal_mulai: today,
      tanggal_selesai: today,
      items: [{ id_items: itemId, jumlah: 1 }],
      metode_pembayaran: "transfer",
    },
    "transfer",
    "https://example.com/bukti-verifikasi.png",
    "https://example.com/ktp-verifikasi.png",
    `caku/identity/verifikasi-${stamp}`,
  );

  rentalIds.push(rental.id_rental);
  return rental.id_rental;
}

async function main() {
  const customerId = await createUser(
    "Test Customer Penolakan",
    `reject-customer-${stamp}@caku.test`,
    "customer",
  );
  await createUser(
    "Test Admin Penolakan",
    `reject-admin-${stamp}@caku.test`,
    "admin",
  );

  const customerToken = await login(
    `reject-customer-${stamp}@caku.test`,
    password,
  );
  const adminToken = await login(`reject-admin-${stamp}@caku.test`, password);

  const { rows: itemRows } = await pool.query<{ id_items: number }>(
    "SELECT id_items FROM items ORDER BY id_items LIMIT 1",
  );
  assert.ok(itemRows.length > 0, "butuh minimal satu barang untuk diuji");
  const itemId = itemRows[0].id_items;

  // ================= PENGATURAN PEMBAYARAN =================
  await check("GET /api/settings/payment dapat dibaca tanpa token", async () => {
    const result = await api("/api/settings/payment");
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.deepEqual(Object.keys(result.body.data).sort(), [...SETTING_KEYS].sort());
  });

  await check("Nilai rekening yang belum diisi berupa string kosong", async () => {
    await resetSettings();
    const result = await api("/api/settings/payment");
    assert.equal(result.status, 200, JSON.stringify(result.body));

    for (const key of SETTING_KEYS) {
      assert.equal(typeof result.body.data[key], "string");
    }
  });

  await check("PUT /api/settings/payment tanpa token ditolak 401", async () => {
    const result = await api("/api/settings/payment", {
      method: "PUT",
      json: {
        bank_name: "Bank Uji",
        bank_account_number: "111",
        bank_account_holder: "Uji",
      },
    });
    assert.equal(result.status, 401, JSON.stringify(result.body));
  });

  await check("PUT /api/settings/payment oleh customer ditolak 403", async () => {
    const result = await api("/api/settings/payment", {
      method: "PUT",
      token: customerToken,
      json: {
        bank_name: "Bank Uji",
        bank_account_number: "111",
        bank_account_holder: "Uji",
      },
    });
    assert.equal(result.status, 403, JSON.stringify(result.body));
  });

  await check("PUT /api/settings/payment menolak field kosong 400", async () => {
    const result = await api("/api/settings/payment", {
      method: "PUT",
      token: adminToken,
      json: {
        bank_name: "   ",
        bank_account_number: "111",
        bank_account_holder: "Uji",
      },
    });
    assert.equal(result.status, 400, JSON.stringify(result.body));
  });

  await check("PUT /api/settings/payment menolak field kurang 400", async () => {
    const result = await api("/api/settings/payment", {
      method: "PUT",
      token: adminToken,
      json: { bank_name: "Bank Uji" },
    });
    assert.equal(result.status, 400, JSON.stringify(result.body));
  });

  await check("Admin mengubah rekening dan spasinya dipangkas", async () => {
    const result = await api("/api/settings/payment", {
      method: "PUT",
      token: adminToken,
      json: {
        bank_name: "  Bank Uji  ",
        bank_account_number: "  1234567890  ",
        bank_account_holder: "  Caku Uji  ",
      },
    });

    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.data.bank_name, "Bank Uji");
    assert.equal(result.body.data.bank_account_number, "1234567890");
    assert.equal(result.body.data.bank_account_holder, "Caku Uji");
  });

  await check("Perubahan rekening tersimpan di app_settings", async () => {
    const stored = await storedSettings();
    assert.equal(stored.get("bank_name"), "Bank Uji");
    assert.equal(stored.get("bank_account_number"), "1234567890");
    assert.equal(stored.get("bank_account_holder"), "Caku Uji");
  });

  await check("Perubahan rekening terbaca pada GET berikutnya", async () => {
    const result = await api("/api/settings/payment");
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.data.bank_name, "Bank Uji");
  });

  // ================= ALASAN PENOLAKAN =================
  const rentalId = await createRental(customerId, itemId);

  await check("Tolak rental tanpa alasan ditolak 400", async () => {
    const result = await api(`/api/rentals/${rentalId}/status`, {
      method: "PATCH",
      token: adminToken,
      json: { status: "rejected" },
    });

    assert.equal(result.status, 400, JSON.stringify(result.body));
    assert.match(JSON.stringify(result.body.error), /Alasan penolakan wajib diisi/i);
  });

  await check("Tolak rental dengan alasan hanya spasi ditolak 400", async () => {
    const result = await api(`/api/rentals/${rentalId}/status`, {
      method: "PATCH",
      token: adminToken,
      json: { status: "rejected", rejection_reason: "    " },
    });

    assert.equal(result.status, 400, JSON.stringify(result.body));
  });

  await check("Tolak rental dengan alasan lebih dari 500 karakter ditolak 400", async () => {
    const result = await api(`/api/rentals/${rentalId}/status`, {
      method: "PATCH",
      token: adminToken,
      json: { status: "rejected", rejection_reason: "a".repeat(501) },
    });

    assert.equal(result.status, 400, JSON.stringify(result.body));
  });

  await check("Status rental masih pending setelah penolakan gagal", async () => {
    const { rows } = await pool.query<{ status: string }>(
      "SELECT status FROM rentals WHERE id_rental = $1",
      [rentalId],
    );
    assert.equal(rows[0].status, "pending");
  });

  await check("Tolak rental dengan alasan berhasil dan alasan dipangkas", async () => {
    const result = await api(`/api/rentals/${rentalId}/status`, {
      method: "PATCH",
      token: adminToken,
      json: {
        status: "rejected",
        rejection_reason: "  Bukti transfer tidak valid  ",
      },
    });

    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.data.status, "rejected");
    assert.equal(result.body.data.rejection_reason, "Bukti transfer tidak valid");
  });

  await check("Alasan penolakan tersimpan pada tabel rentals", async () => {
    const { rows } = await pool.query<{
      status: string;
      rejection_reason: string | null;
    }>(
      "SELECT status, rejection_reason FROM rentals WHERE id_rental = $1",
      [rentalId],
    );

    assert.equal(rows[0].status, "rejected");
    assert.equal(rows[0].rejection_reason, "Bukti transfer tidak valid");
  });

  await check("GET /api/rentals/:id mengembalikan rejection_reason", async () => {
    const result = await api(`/api/rentals/${rentalId}`, {
      token: customerToken,
    });

    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.data.rejection_reason, "Bukti transfer tidak valid");
  });

  await check("GET /api/rentals memuat rejection_reason", async () => {
    const result = await api("/api/rentals?page=1&limit=100", {
      token: customerToken,
    });

    assert.equal(result.status, 200, JSON.stringify(result.body));
    const row = result.body.data.find(
      (rental: { id_rental: number }) => rental.id_rental === rentalId,
    );
    assert.ok(row, "rental uji harus muncul pada daftar");
    assert.equal(row.rejection_reason, "Bukti transfer tidak valid");
  });

  await check("Approve tidak mengisi rejection_reason", async () => {
    const approvedId = await createRental(customerId, itemId);
    const result = await api(`/api/rentals/${approvedId}/status`, {
      method: "PATCH",
      token: adminToken,
      json: { status: "approved" },
    });

    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.data.rejection_reason, null);

    const { rows } = await pool.query<{ rejection_reason: string | null }>(
      "SELECT rejection_reason FROM rentals WHERE id_rental = $1",
      [approvedId],
    );
    assert.equal(rows[0].rejection_reason, null);
  });
}

try {
  await main();
} catch (error) {
  console.error("Verifikasi berhenti:", error);
  process.exitCode = 1;
} finally {
  // Kembalikan stok barang yang sempat berkurang karena approve.
  if (rentalIds.length > 0) {
    await pool
      .query("DELETE FROM rentals WHERE id_rental = ANY($1::int[])", [rentalIds])
      .catch(() => undefined);
  }

  if (userIds.length > 0) {
    await pool
      .query("DELETE FROM users WHERE id_user = ANY($1::int[])", [userIds])
      .catch(() => undefined);
  }

  await resetSettings().catch(() => undefined);

  await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
  await pool.end();

  const failed = results.filter((result) => !result.ok);
  console.log(
    `\n${results.length - failed.length}/${results.length} pemeriksaan berhasil`,
  );

  if (failed.length > 0) {
    process.exitCode = 1;
  }
}
