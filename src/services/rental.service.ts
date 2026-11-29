import pool, { withTransaction } from "../db/index.ts";
import type { AuthUser } from "../types/auth.ts";
import type {
  RentalReplacementStatus,
  RentalStatus,
  ReturnCondition,
} from "../types/rental.ts";
import { AppError } from "../utils/app-error.ts";
import {
  differenceInDays,
  rentalDurationDays,
} from "../utils/date.ts";
import { buildFileUrl } from "../utils/file.ts";
import {
  formatCents,
  formatMoney,
  multiplyCents,
  sumCents,
  toCents,
} from "../utils/money.ts";
import type {
  CreateRentalInput,
  RentalQueryInput,
  UpdateRentalStatusInput,
} from "../validations/rental.validation.ts";
import type { ReturnRentalInput } from "../validations/return.validation.ts";

interface RentalRow {
  id_rental: number;
  id_user: number;
  nama_user: string;
  email_user: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  tanggal_kembali_aktual: string | null;
  bukti_transfer: string | null;
  identity_image: string | null;
  metode_pembayaran: string;
  qr_code_payload: string | null;
  paid_at: Date | null;
  status: RentalStatus;
  kondisi_pengembalian: ReturnCondition | null;
  catatan_pengembalian: string | null;
  rejection_reason: string | null;
  created_at: Date;
}

interface RentalListRow extends RentalRow {
  jumlah_item: number;
  total_sewa_dasar: string;
  denda_per_hari_total: string;
}

interface RentalDetailRow {
  id_detail_penyewaan: number;
  id_items: number;
  nama_item: string;
  jumlah: number;
  harga_perhari: string;
  denda_perhari: string;
  original_price_at_rental: string | null;
}

interface ReplacementRow {
  id_replacement: number;
  id_rental: number;
  total_amount: string;
  status: RentalReplacementStatus;
  recorded_by: number | null;
  completed_by: number | null;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface StockRow {
  id_items: number;
  nama_item: string;
  stok: number;
  harga_sewa_harian: string;
  denda_harian: string;
  original_price: string | null;
}

export interface RentalItemDetail {
  id_detail_penyewaan: number;
  id_items: number;
  nama_item: string;
  jumlah: number;
  harga_perhari: string;
  denda_perhari: string;
  original_price_at_rental: string | null;
  subtotal: string;
}

export interface RentalReplacement {
  id_replacement: number;
  id_rental: number;
  total_amount: string;
  status: RentalReplacementStatus;
  recorded_by: number | null;
  completed_by: number | null;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface RentalSummary {
  id_rental: number;
  id_user: number;
  nama_user: string;
  email_user: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  tanggal_kembali_aktual: string | null;
  durasi_hari: number;
  bukti_transfer: string | null;
  bukti_transfer_url: string | null;
  identity_image: string | null;
  identity_image_url: string | null;
  metode_pembayaran: string;
  qr_code_payload: string | null;
  paid_at: Date | null;
  status: RentalStatus;
  kondisi_pengembalian: ReturnCondition | null;
  catatan_pengembalian: string | null;
  rejection_reason: string | null;
  jumlah_item: number;
  total_sewa: string;
  hari_terlambat: number;
  total_denda: string;
  total_bayar: string;
  created_at: Date;
}

export interface RentalDetail extends RentalSummary {
  items: RentalItemDetail[];
  penggantian: RentalReplacement | null;
}

export interface MissingOriginalPriceItem {
  id_items: number;
  nama_item: string;
  jumlah: number;
}

export interface ReturnRentalResult extends RentalDetail {
  perlu_penyesuaian_stok: boolean;
  penggantian_perlu_ditinjau: boolean;
  item_tanpa_harga_asli: MissingOriginalPriceItem[];
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface RentalListResult {
  rentals: RentalSummary[];
  pagination: Pagination;
}

const RENTAL_LIST_SELECT = `
  SELECT
    r.id_rental,
    r.id_user,
    u.nama AS nama_user,
    u.email AS email_user,
    r.tanggal_mulai,
    r.tanggal_selesai,
    r.tanggal_kembali_aktual,
    r.bukti_transfer,
    r.identity_image,
    r.metode_pembayaran,
    r.qr_code_payload,
    r.paid_at,
    r.status,
    r.kondisi_pengembalian,
    r.catatan_pengembalian,
    r.rejection_reason,
    r.created_at,
    (SELECT COUNT(*)::int FROM rental_details rd WHERE rd.id_rental = r.id_rental) AS jumlah_item,
    (SELECT COALESCE(SUM(rd.harga_perhari * rd.jumlah), 0)::text
       FROM rental_details rd WHERE rd.id_rental = r.id_rental) AS total_sewa_dasar,
    (SELECT COALESCE(SUM(rd.denda_perhari * rd.jumlah), 0)::text
       FROM rental_details rd WHERE rd.id_rental = r.id_rental) AS denda_per_hari_total
  FROM rentals r
  INNER JOIN users u ON u.id_user = r.id_user
`;

function lateDays(row: {
  tanggal_selesai: string;
  tanggal_kembali_aktual: string | null;
}): number {
  if (!row.tanggal_kembali_aktual) {
    return 0;
  }

  return Math.max(
    0,
    differenceInDays(row.tanggal_selesai, row.tanggal_kembali_aktual),
  );
}

function toReplacement(row: ReplacementRow): RentalReplacement {
  return {
    id_replacement: row.id_replacement,
    id_rental: row.id_rental,
    total_amount: formatMoney(row.total_amount),
    status: row.status,
    recorded_by: row.recorded_by,
    completed_by: row.completed_by,
    completed_at: row.completed_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * Total penggantian = SUM(jumlah x original_price_at_rental).
 * Mengembalikan null jika ada detail yang belum memiliki snapshot harga
 * asli. Nilai terbaru dari tabel items tidak pernah dipakai sebagai
 * pengganti snapshot yang hilang.
 */
export function computeReplacementTotalCents(
  details: Array<{
    jumlah: number;
    original_price_at_rental: string | null;
  }>,
): number | null {
  if (details.some((detail) => detail.original_price_at_rental === null)) {
    return null;
  }

  return sumCents(
    ...details.map((detail) =>
      multiplyCents(
        toCents(detail.original_price_at_rental as string),
        detail.jumlah,
      ),
    ),
  );
}

function toSummary(row: RentalListRow): RentalSummary {
  const durasi = rentalDurationDays(row.tanggal_mulai, row.tanggal_selesai);
  const totalSewa = multiplyCents(toCents(row.total_sewa_dasar), durasi);
  const hariTerlambat = lateDays(row);
  const totalDenda = multiplyCents(
    toCents(row.denda_per_hari_total),
    hariTerlambat,
  );

  return {
    id_rental: row.id_rental,
    id_user: row.id_user,
    nama_user: row.nama_user,
    email_user: row.email_user,
    tanggal_mulai: row.tanggal_mulai,
    tanggal_selesai: row.tanggal_selesai,
    tanggal_kembali_aktual: row.tanggal_kembali_aktual,
    durasi_hari: durasi,
    bukti_transfer: row.bukti_transfer,
    bukti_transfer_url: buildFileUrl(row.bukti_transfer),
    identity_image: row.identity_image,
    identity_image_url: buildFileUrl(row.identity_image),
    metode_pembayaran: row.metode_pembayaran,
    qr_code_payload: row.qr_code_payload,
    paid_at: row.paid_at,
    status: row.status,
    kondisi_pengembalian: row.kondisi_pengembalian,
    catatan_pengembalian: row.catatan_pengembalian,
    rejection_reason: row.rejection_reason,
    jumlah_item: row.jumlah_item,
    total_sewa: formatCents(totalSewa),
    hari_terlambat: hariTerlambat,
    total_denda: formatCents(totalDenda),
    total_bayar: formatCents(sumCents(totalSewa, totalDenda)),
    created_at: row.created_at,
  };
}

function toDetail(
  row: RentalRow,
  details: RentalDetailRow[],
  penggantian: RentalReplacement | null,
): RentalDetail {
  const durasi = rentalDurationDays(row.tanggal_mulai, row.tanggal_selesai);

  const items = details.map((detail) => ({
    id_detail_penyewaan: detail.id_detail_penyewaan,
    id_items: detail.id_items,
    nama_item: detail.nama_item,
    jumlah: detail.jumlah,
    harga_perhari: formatMoney(detail.harga_perhari),
    denda_perhari: formatMoney(detail.denda_perhari),
    original_price_at_rental:
      detail.original_price_at_rental === null
        ? null
        : formatMoney(detail.original_price_at_rental),
    subtotal: formatCents(
      multiplyCents(toCents(detail.harga_perhari), detail.jumlah, durasi),
    ),
  }));

  const totalSewa = sumCents(...items.map((item) => toCents(item.subtotal)));
  const hariTerlambat = lateDays(row);
  const totalDenda = multiplyCents(
    sumCents(
      ...details.map((detail) =>
        multiplyCents(toCents(detail.denda_perhari), detail.jumlah),
      ),
    ),
    hariTerlambat,
  );

  return {
    id_rental: row.id_rental,
    id_user: row.id_user,
    nama_user: row.nama_user,
    email_user: row.email_user,
    tanggal_mulai: row.tanggal_mulai,
    tanggal_selesai: row.tanggal_selesai,
    tanggal_kembali_aktual: row.tanggal_kembali_aktual,
    durasi_hari: durasi,
    bukti_transfer: row.bukti_transfer,
    bukti_transfer_url: buildFileUrl(row.bukti_transfer),
    identity_image: row.identity_image,
    identity_image_url: buildFileUrl(row.identity_image),
    metode_pembayaran: row.metode_pembayaran,
    qr_code_payload: row.qr_code_payload,
    paid_at: row.paid_at,
    status: row.status,
    kondisi_pengembalian: row.kondisi_pengembalian,
    catatan_pengembalian: row.catatan_pengembalian,
    rejection_reason: row.rejection_reason,
    jumlah_item: items.length,
    total_sewa: formatCents(totalSewa),
    hari_terlambat: hariTerlambat,
    total_denda: formatCents(totalDenda),
    total_bayar: formatCents(sumCents(totalSewa, totalDenda)),
    created_at: row.created_at,
    items,
    penggantian,
  };
}

export interface RentalSummaryFilters {
  userId?: number;
  startDate?: string;
  endDate?: string;
  status?: RentalStatus;
  page: number;
  limit: number;
}

export async function findRentals(
  requester: AuthUser,
  query: RentalQueryInput,
): Promise<RentalListResult> {
  return findRentalSummaries({
    userId: requester.role === "customer" ? requester.id : undefined,
    status: query.status,
    page: query.page,
    limit: query.limit,
  });
}

export async function findRentalSummaries(
  filters: RentalSummaryFilters,
): Promise<RentalListResult> {
  const values: unknown[] = [];
  const conditions: string[] = [];

  if (filters.userId) {
    values.push(filters.userId);
    conditions.push(`r.id_user = $${values.length}`);
  }

  if (filters.status) {
    values.push(filters.status);
    conditions.push(`r.status = $${values.length}::rental_status`);
  }

  if (filters.startDate) {
    values.push(filters.startDate);
    conditions.push(`r.tanggal_mulai >= $${values.length}`);
  }

  if (filters.endDate) {
    values.push(filters.endDate);
    conditions.push(`r.tanggal_mulai <= $${values.length}`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countResult = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM rentals r ${where}`,
    values,
  );

  const total = countResult.rows[0]?.total ?? 0;
  const offset = (filters.page - 1) * filters.limit;

  const { rows } = await pool.query<RentalListRow>(
    `${RENTAL_LIST_SELECT}
     ${where}
     ORDER BY r.created_at DESC, r.id_rental DESC
     LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    [...values, filters.limit, offset],
  );

  return {
    rentals: rows.map(toSummary),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / filters.limit),
    },
  };
}

export async function findRentalById(
  id: number,
): Promise<RentalDetail | null> {
  const rentalResult = await pool.query<RentalRow>(
    `SELECT
       r.id_rental,
       r.id_user,
       u.nama AS nama_user,
       u.email AS email_user,
       r.tanggal_mulai,
       r.tanggal_selesai,
       r.tanggal_kembali_aktual,
       r.bukti_transfer,
       r.identity_image,
       r.metode_pembayaran,
       r.qr_code_payload,
       r.paid_at,
       r.status,
       r.kondisi_pengembalian,
       r.catatan_pengembalian,
       r.rejection_reason,
       r.created_at
     FROM rentals r
     INNER JOIN users u ON u.id_user = r.id_user
     WHERE r.id_rental = $1
     LIMIT 1`,
    [id],
  );

  const rental = rentalResult.rows[0];

  if (!rental) {
    return null;
  }

  const detailResult = await pool.query<RentalDetailRow>(
    `SELECT
       rd.id_detail_penyewaan,
       rd.id_items,
       i.nama_item,
       rd.jumlah,
       rd.harga_perhari,
       rd.denda_perhari,
       rd.original_price_at_rental
     FROM rental_details rd
     INNER JOIN items i ON i.id_items = rd.id_items
     WHERE rd.id_rental = $1
     ORDER BY rd.id_detail_penyewaan ASC`,
    [id],
  );

  const replacementResult = await pool.query<ReplacementRow>(
    `SELECT
       id_replacement,
       id_rental,
       total_amount,
       status,
       recorded_by,
       completed_by,
       completed_at,
       created_at,
       updated_at
     FROM rental_replacements
     WHERE id_rental = $1
     LIMIT 1`,
    [id],
  );

  const replacement = replacementResult.rows[0];

  return toDetail(
    rental,
    detailResult.rows,
    replacement ? toReplacement(replacement) : null,
  );
}

export async function getRentalForUser(
  id: number,
  requester: AuthUser,
): Promise<RentalDetail> {
  const rental = await findRentalById(id);

  if (!rental) {
    throw new AppError("Rental tidak ditemukan", 404);
  }

  if (requester.role === "customer" && rental.id_user !== requester.id) {
    throw new AppError("Anda tidak berhak melihat rental ini", 403);
  }

  return rental;
}

export async function createRental(
  userId: number,
  input: CreateRentalInput,
  metodePembayaran: string,
  buktiTransfer: string | null,
  identityImage: string,
  identityImagePublicId: string,
): Promise<RentalDetail> {
  const rentalId = await withTransaction(async (client) => {
    const itemIds = input.items.map((item) => item.id_items);

    const stockResult = await client.query<StockRow>(
      `SELECT id_items, nama_item, stok, harga_sewa_harian, denda_harian, original_price
       FROM items
       WHERE id_items = ANY($1::int[])
       ORDER BY id_items
       FOR UPDATE`,
      [itemIds],
    );

    const itemsById = new Map(
      stockResult.rows.map((row) => [row.id_items, row]),
    );

    for (const item of input.items) {
      const record = itemsById.get(item.id_items);

      if (!record) {
        throw new AppError(
          `Item dengan id ${item.id_items} tidak ditemukan`,
          400,
        );
      }

      if (item.jumlah > record.stok) {
        throw new AppError(
          `Stok ${record.nama_item} tidak mencukupi (tersedia ${record.stok})`,
          409,
        );
      }

      // Barang lama tanpa harga asli tidak boleh dipakai pada transaksi
      // baru karena tidak memiliki dasar penggantian jika hilang.
      if (record.original_price === null) {
        throw new AppError(
          `Harga asli ${record.nama_item} belum diisi admin sehingga barang belum dapat disewakan`,
          409,
        );
      }
    }

    const isQr = metodePembayaran === "qr_code";
    const statusSql = isQr ? "awaiting_payment" : "pending";

    const rentalResult = await client.query<{ id_rental: number }>(
      `INSERT INTO rentals
         (id_user, tanggal_mulai, tanggal_selesai, bukti_transfer, identity_image, identity_image_public_id, metode_pembayaran, qr_code_payload, paid_at, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, NULL, $8::rental_status)
       RETURNING id_rental`,
      [
        userId,
        input.tanggal_mulai,
        input.tanggal_selesai,
        isQr ? null : buktiTransfer,
        identityImage,
        identityImagePublicId,
        metodePembayaran,
        statusSql,
      ],
    );

    const newRentalId = rentalResult.rows[0].id_rental;

    if (isQr) {
      const payload = `CAKU-PAY-${newRentalId}-${Date.now()}`;
      await client.query(
        `UPDATE rentals SET qr_code_payload = $1 WHERE id_rental = $2`,
        [payload, newRentalId],
      );
    }

    for (const item of input.items) {
      const record = itemsById.get(item.id_items);

      if (!record) {
        throw new AppError(
          `Item dengan id ${item.id_items} tidak ditemukan`,
          400,
        );
      }

      await client.query(
        `INSERT INTO rental_details
           (id_rental, id_items, jumlah, harga_perhari, denda_perhari, original_price_at_rental)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          newRentalId,
          item.id_items,
          item.jumlah,
          record.harga_sewa_harian,
          record.denda_harian,
          record.original_price,
        ],
      );
    }

    return newRentalId;
  });

  const rental = await findRentalById(rentalId);

  if (!rental) {
    throw new Error("Gagal mengambil rental yang baru dibuat");
  }

  return rental;
}

const PREVIOUS_STATUS: Record<
  UpdateRentalStatusInput["status"],
  RentalStatus
> = {
  approved: "pending",
  ongoing: "approved",
  rejected: "pending",
};

export async function updateRentalStatus(
  id: number,
  nextStatus: UpdateRentalStatusInput["status"],
  rejectionReason?: string,
): Promise<RentalDetail> {
  await withTransaction(async (client) => {
    const rentalResult = await client.query<{
      id_rental: number;
      status: RentalStatus;
    }>(
      `SELECT id_rental, status
       FROM rentals
       WHERE id_rental = $1
       FOR UPDATE`,
      [id],
    );

    const rental = rentalResult.rows[0];

    if (!rental) {
      throw new AppError("Rental tidak ditemukan", 404);
    }

    if (rental.status !== PREVIOUS_STATUS[nextStatus]) {
      throw new AppError(
        `Status tidak dapat diubah dari ${rental.status} ke ${nextStatus}`,
        409,
      );
    }

    if (nextStatus === "approved") {
      const detailResult = await client.query<{
        id_items: number;
        jumlah: number;
        nama_item: string;
      }>(
        `SELECT rd.id_items, rd.jumlah, i.nama_item
         FROM rental_details rd
         INNER JOIN items i ON i.id_items = rd.id_items
         WHERE rd.id_rental = $1
         ORDER BY rd.id_items`,
        [id],
      );

      const itemIds = detailResult.rows.map((row) => row.id_items);

      const stockResult = await client.query<{
        id_items: number;
        stok: number;
        nama_item: string;
      }>(
        `SELECT id_items, stok, nama_item
         FROM items
         WHERE id_items = ANY($1::int[])
         ORDER BY id_items
         FOR UPDATE`,
        [itemIds],
      );

      const stockById = new Map(
        stockResult.rows.map((row) => [row.id_items, row]),
      );

      for (const detail of detailResult.rows) {
        const stock = stockById.get(detail.id_items);

        if (!stock) {
          throw new AppError(
            `Item ${detail.nama_item} tidak ditemukan`,
            409,
          );
        }

        if (stock.stok < detail.jumlah) {
          throw new AppError(
            `Stok ${detail.nama_item} tidak mencukupi (tersedia ${stock.stok})`,
            409,
          );
        }
      }

      for (const detail of detailResult.rows) {
        await client.query(
          `UPDATE items
           SET stok = stok - $1, updated_at = CURRENT_TIMESTAMP
           WHERE id_items = $2`,
          [detail.jumlah, detail.id_items],
        );
      }
    }

    await client.query(
      `UPDATE rentals
       SET status = $1::rental_status,
           rejection_reason = $3
       WHERE id_rental = $2`,
      [nextStatus, id, nextStatus === "rejected" ? (rejectionReason ?? null) : null],
    );
  });

  const rental = await findRentalById(id);

  if (!rental) {
    throw new Error("Gagal mengambil rental yang diperbarui");
  }

  return rental;
}

/**
 * Membatalkan pengajuan pending milik customer dengan menghapus baris rental.
 * Mengembalikan path bukti transfer agar file dapat dihapus setelah DB sukses.
 */
export async function deleteRental(
  id: number,
  userId: number,
): Promise<{ buktiTransfer: string | null; identityPublicId: string | null }> {
  const { rows } = await pool.query<{
    id_user: number;
    status: RentalStatus;
    bukti_transfer: string | null;
    identity_image_public_id: string | null;
  }>(
    `SELECT id_user, status, bukti_transfer, identity_image_public_id
     FROM rentals
     WHERE id_rental = $1`,
    [id],
  );

  const rental = rows[0];

  if (!rental) {
    throw new AppError("Rental tidak ditemukan", 404);
  }

  if (rental.id_user !== userId) {
    throw new AppError("Anda tidak berhak menghapus rental ini", 403);
  }

  if (rental.status !== "pending") {
    throw new AppError(
      "Hanya pengajuan dengan status pending yang dapat dibatalkan",
      409,
    );
  }

  const deleted = await pool.query(
    `DELETE FROM rentals
     WHERE id_rental = $1 AND status = 'pending'::rental_status`,
    [id],
  );

  if ((deleted.rowCount ?? 0) === 0) {
    throw new AppError("Pengajuan tidak dapat dibatalkan", 409);
  }

  return {
    buktiTransfer: rental.bukti_transfer,
    identityPublicId: rental.identity_image_public_id,
  };
}

/**
 * Memproses pengembalian rental berstatus ongoing.
 *
 * Aturan stok:
 * - Baik / Rusak: stok dikembalikan seperti perilaku sebelumnya.
 *   Untuk Rusak, Admin tetap perlu menyesuaikan stok rusak secara manual.
 * - Hilang: stok TIDAK dikembalikan karena unit tidak tersedia lagi.
 *
 * Untuk kondisi Hilang, kewajiban penggantian dihitung dari snapshot
 * `original_price_at_rental` pada rental_details dan dicatat pada
 * rental_replacements dalam transaksi database yang sama.
 */
export async function returnRental(
  id: number,
  input: ReturnRentalInput,
  adminId: number,
): Promise<ReturnRentalResult> {
  let missingOriginalPriceItems: MissingOriginalPriceItem[] = [];

  await withTransaction(async (client) => {
    const rentalResult = await client.query<{
      id_rental: number;
      status: RentalStatus;
      tanggal_mulai: string;
    }>(
      `SELECT id_rental, status, tanggal_mulai
       FROM rentals
       WHERE id_rental = $1
       FOR UPDATE`,
      [id],
    );

    const rental = rentalResult.rows[0];

    if (!rental) {
      throw new AppError("Rental tidak ditemukan", 404);
    }

    if (rental.status !== "ongoing") {
      throw new AppError(
        `Pengembalian hanya dapat diproses untuk rental berstatus ongoing (status saat ini ${rental.status})`,
        409,
      );
    }

    if (input.tanggal_kembali_aktual < rental.tanggal_mulai) {
      throw new AppError(
        "Tanggal kembali tidak boleh sebelum tanggal mulai",
        400,
      );
    }

    const detailResult = await client.query<{
      id_items: number;
      nama_item: string;
      jumlah: number;
      original_price_at_rental: string | null;
    }>(
      `SELECT
         rd.id_items,
         i.nama_item,
         rd.jumlah,
         rd.original_price_at_rental
       FROM rental_details rd
       INNER JOIN items i ON i.id_items = rd.id_items
       WHERE rd.id_rental = $1
       ORDER BY rd.id_items`,
      [id],
    );

    const isLost = input.kondisi_pengembalian === "Hilang";

    // Barang hilang tidak boleh otomatis dianggap tersedia kembali.
    if (!isLost) {
      for (const detail of detailResult.rows) {
        await client.query(
          `UPDATE items
           SET stok = stok + $1, updated_at = CURRENT_TIMESTAMP
           WHERE id_items = $2`,
          [detail.jumlah, detail.id_items],
        );
      }
    }

    if (isLost) {
      const totalCents = computeReplacementTotalCents(detailResult.rows);

      if (totalCents === null) {
        // Data lama tanpa snapshot: jangan memakai harga terbaru dan
        // jangan mengarang nominal. Admin harus meninjau transaksi ini.
        missingOriginalPriceItems = detailResult.rows
          .filter((detail) => detail.original_price_at_rental === null)
          .map((detail) => ({
            id_items: detail.id_items,
            nama_item: detail.nama_item,
            jumlah: detail.jumlah,
          }));
      } else {
        await client.query(
          `INSERT INTO rental_replacements
             (id_rental, total_amount, status, recorded_by)
           VALUES ($1, $2, 'Pending', $3)
           ON CONFLICT (id_rental) DO NOTHING`,
          [id, formatCents(totalCents), adminId],
        );
      }
    }

    await client.query(
      `UPDATE rentals
       SET
         status = 'completed'::rental_status,
         tanggal_kembali_aktual = $1,
         kondisi_pengembalian = $2::return_condition,
         catatan_pengembalian = $3
       WHERE id_rental = $4`,
      [
        input.tanggal_kembali_aktual,
        input.kondisi_pengembalian,
        input.catatan_pengembalian ?? null,
        id,
      ],
    );
  });

  const rental = await findRentalById(id);

  if (!rental) {
    throw new Error("Gagal mengambil rental yang dikembalikan");
  }

  return {
    ...rental,
    perlu_penyesuaian_stok: input.kondisi_pengembalian !== "Baik",
    penggantian_perlu_ditinjau: missingOriginalPriceItems.length > 0,
    item_tanpa_harga_asli: missingOriginalPriceItems,
  };
}

/**
 * Menandai kewajiban penggantian sebagai Completed.
 * Hanya dipanggil dari endpoint admin. Bersifat idempotent: memanggil
 * ulang untuk data yang sudah Completed mengembalikan data yang sama.
 */
export async function completeReplacement(
  rentalId: number,
  adminId: number,
): Promise<RentalReplacement> {
  const updated = await pool.query<ReplacementRow>(
    `UPDATE rental_replacements
     SET
       status = 'Completed',
       completed_by = $1,
       completed_at = CURRENT_TIMESTAMP,
       updated_at = CURRENT_TIMESTAMP
     WHERE id_rental = $2
       AND status <> 'Completed'
     RETURNING
       id_replacement,
       id_rental,
       total_amount,
       status,
       recorded_by,
       completed_by,
       completed_at,
       created_at,
       updated_at`,
    [adminId, rentalId],
  );

  if (updated.rows[0]) {
    return toReplacement(updated.rows[0]);
  }

  const existing = await pool.query<ReplacementRow>(
    `SELECT
       id_replacement,
       id_rental,
       total_amount,
       status,
       recorded_by,
       completed_by,
       completed_at,
       created_at,
       updated_at
     FROM rental_replacements
     WHERE id_rental = $1
     LIMIT 1`,
    [rentalId],
  );

  if (existing.rows[0]) {
    return toReplacement(existing.rows[0]);
  }

  throw new AppError(
    "Data penggantian tidak ditemukan untuk rental ini",
    404,
  );
}

export async function payQr(qrCodePayload: string): Promise<RentalDetail> {
  const { rows } = await pool.query<{
    id_rental: number;
    status: RentalStatus;
    paid_at: Date | null;
  }>(
    `SELECT id_rental, status, paid_at
     FROM rentals
     WHERE qr_code_payload = $1
     LIMIT 1`,
    [qrCodePayload],
  );

  const rental = rows[0];

  if (!rental) {
    throw new AppError("Kode QR tidak valid", 404);
  }

  if (rental.status !== "awaiting_payment" || rental.paid_at !== null) {
    throw new AppError("Pesanan ini sudah dibayar atau tidak berlaku", 400);
  }

  await pool.query(
    `UPDATE rentals
     SET status = 'pending'::rental_status, paid_at = NOW()
     WHERE id_rental = $1`,
    [rental.id_rental],
  );

  const updated = await findRentalById(rental.id_rental);

  if (!updated) {
    throw new Error("Gagal mengambil rental yang diperbarui");
  }

  return updated;
}
