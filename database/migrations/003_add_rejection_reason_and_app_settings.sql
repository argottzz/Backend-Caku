-- ============================================================
-- 003: Alasan penolakan transaksi dan pengaturan aplikasi
--      (data rekening pembayaran).
--
-- Catatan penting:
-- - Kedua perubahan ini sudah diterapkan langsung pada database
--   yang berjalan. Berkas ini menuliskannya kembali agar database
--   baru dapat dibangun ulang dengan struktur yang sama.
-- - Aman dijalankan berulang (idempotent) dan tidak mengubah data
--   lama.
-- ============================================================

-- Alasan penolakan diisi Admin saat status berubah menjadi
-- 'rejected'. NULL berarti transaksi tidak ditolak.
ALTER TABLE rentals
    ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

-- Pengaturan aplikasi berbentuk key-value. Nilai awal dibiarkan
-- kosong agar Admin mengisinya lewat PUT /api/settings/payment.
CREATE TABLE IF NOT EXISTS app_settings (
    key VARCHAR(50) PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO app_settings (key, value)
VALUES
    ('bank_name', ''),
    ('bank_account_number', ''),
    ('bank_account_holder', '')
ON CONFLICT (key) DO NOTHING;
