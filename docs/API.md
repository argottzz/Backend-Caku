# Dokumentasi API Caku

Backend REST API untuk sistem penyewaan perlengkapan camping **Caku**.
Dibangun dengan Node.js, Express 5, TypeScript, PostgreSQL, Zod, JWT, Multer, dan Cloudinary.

- Base URL lokal: `http://localhost:8000`
- Semua endpoint aplikasi berada di bawah `/api`
- Gambar disimpan di Cloudinary; response berisi URL `https://res.cloudinary.com/...`

---

## 1. Menjalankan

Isi `.env` (salin dari `.env.example`) termasuk:

```
DB_HOST=localhost
DB_PASS=...
JWT_SECRET=...

CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
```

```bash
npm install
npm run seed      # membuat 5 kategori + akun admin & customer
npm run dev       # server dengan watch
```

Perintah lain:

```bash
npm run typecheck
npm start
npm run seed
```

Akun seed (dapat diubah di `.env`):

| Role     | Email                | Password            |
| -------- | -------------------- | ------------------- |
| admin    | `admin@caku.test`    | `AdminCaku123!`     |
| customer | `customer@caku.test` | `CustomerCaku123!`  |

Untuk database yang sudah berjalan, perubahan struktur terbaru diterapkan dengan
migration di `database/migrations/` secara berurutan:

- `001_add_admin_application_columns.sql` — kolom pengajuan admin.
- `002_add_profile_image_and_item_replacement.sql` — kolom foto profil, harga asli,
  snapshot harga asli pada detail rental, dan tabel `rental_replacements`.

Keduanya idempotent. Migration 002 **sudah dijalankan** pada database yang
digunakan saat implementasi; tidak ada data lama yang diisi otomatis.

---

## 2. Format Response

Sukses:

```json
{ "success": true, "message": "...", "data": {} }
```

Sukses dengan daftar:

```json
{
  "success": true,
  "message": "...",
  "data": [],
  "pagination": { "page": 1, "limit": 10, "total": 25, "totalPages": 3 }
}
```

Gagal:

```json
{ "success": false, "message": "..." }
```

Gagal validasi menambahkan `error` berisi daftar masalah:

```json
{
  "success": false,
  "message": "Data tidak valid",
  "error": [{ "path": ["email"], "message": "Format email tidak valid" }]
}
```

Login dan register menambahkan `token` di level atas:

```json
{
  "success": true,
  "message": "Login berhasil",
  "data": { "id": 2, "nama": "Customer Caku", "email": "customer@caku.test", "role": "customer", "profile_image": null, "phone_number": null },
  "token": "<jwt>"
}
```

---

## 3. Autentikasi dan Otorisasi

Endpoint privat membutuhkan header:

```
Authorization: Bearer <token>
```

| Kode | Makna |
| ---- | ----- |
| 401  | Token tidak ada / tidak valid / kadaluarsa |
| 403  | Role tidak diizinkan atau bukan pemilik data |

Role:

- `admin` — mengelola kategori, mengelola barang, memproses transaksi, memproses pengembalian, melihat laporan, memeriksa pengajuan admin.
- `customer` — mengajukan penyewaan, melihat transaksi miliknya, membatalkan pengajuan `pending`, mengajukan perubahan role menjadi admin.

Role dan identitas pengguna selalu dibaca ulang dari tabel `users` pada setiap request.
Klaim `role` di dalam JWT tidak dipakai untuk otorisasi, sehingga:

- Perubahan role langsung berlaku pada token yang masih aktif.
- Token lama yang masih berisi `role: customer` tidak dapat mengakses endpoint admin
  setelah role di database berubah, dan sebaliknya token lama milik pengguna yang baru
  disetujui langsung memperoleh akses admin.
- Token milik pengguna yang sudah tidak ada di database ditolak dengan `401`.

---

## 4. Aturan Penting

### 4.1 Uang

- Disimpan sebagai `NUMERIC(12,2)`.
- Semua nilai uang pada response berupa **string dua desimal**, contoh `"75000.00"`.
- Perhitungan dilakukan dalam satuan sen (integer) agar tidak ada galat pembulatan.
- Field uang pada request menerima angka atau string, maksimal 2 angka desimal dan tidak boleh negatif.

### 4.2 Tanggal

- Format `YYYY-MM-DD`.
- Durasi sewa inklusif: `tanggal_selesai - tanggal_mulai + 1`.
- `tanggal_mulai` tidak boleh sebelum hari ini.
- `tanggal_selesai` tidak boleh sebelum `tanggal_mulai`.
- `tanggal_kembali_aktual` harus antara `tanggal_mulai` dan hari ini.

### 4.3 Unggahan File

- Field gambar barang: `image`.
- Field bukti transfer: `bukti_transfer`.
- Field foto profil: `profile_image`.
- Field foto KTP (jaminan): `identity_image`.
- Format: JPG, JPEG, PNG, WEBP.
- Ukuran maksimal: 5 MB.
- File disimpan ke **Cloudinary**, bukan ke disk server.
- Nama file asli tidak dipakai; `public_id` Cloudinary berupa UUID
  (`caku/items/<uuid>`, `caku/bukti-transfer/<uuid>`, `caku/profile-images/<uuid>`,
  atau `caku/identity/<uuid>`).
- Isi file divalidasi (magic bytes), bukan hanya ekstensi.
- Bukti transfer **wajib** saat mengajukan rental.
- Kolom `image` dan `bukti_transfer` menyimpan **URL Cloudinary lengkap**.
  Field `image_url` dan `bukti_transfer_url` berisi URL yang sama.
- `users.profile_image` menyimpan URL Cloudinary lengkap dan
  `users.profile_image_public_id` menyimpan public_id untuk keperluan hapus.
  Public ID tidak pernah dikirim ke client.
- Saat gambar diganti atau barang dihapus, aset Cloudinary lama ikut dihapus
  setelah perubahan database berhasil. Jika database gagal, aset baru dibersihkan.

### 4.4 Siklus Status dan Stok

```
pending ──approve──> approved ──ongoing──> ongoing ──return──> completed
   │
   ├──reject──> rejected
   └──delete──> (baris dihapus)
```

| Aksi | Efek stok |
| ---- | --------- |
| Buat rental (`pending`) | Tidak berubah, hanya validasi ketersediaan |
| `approved` | Stok dikurangi |
| `ongoing` | Tidak berubah |
| `rejected` | Tidak berubah |
| `completed` kondisi `Baik`/`Rusak` | Stok dikembalikan seperti perilaku lama |
| `completed` kondisi `Hilang` | Stok **tidak** dikembalikan |
| Batalkan `pending` | Tidak berubah |

Transisi status di luar diagram menghasilkan `409`.

### 4.5 Kondisi Pengembalian

`kondisi_pengembalian` bernilai `Baik`, `Rusak`, atau `Hilang`.

Database menyimpan satu kondisi per transaksi (bukan per item), sehingga:

- `Baik`: semua stok detail dikembalikan.
- `Rusak`: semua stok detail dikembalikan seperti perilaku lama; Admin perlu
  menyesuaikan stok unit rusak secara manual melalui `PUT /api/items/:id`.
- `Hilang`: stok detail **tidak** dikembalikan karena unit tidak lagi tersedia.
  Sistem juga mencatat kewajiban penggantian pada tabel `rental_replacements`
  berdasarkan snapshot harga asli (lihat 4.9).
- `perlu_penyesuaian_stok` bernilai `true` jika kondisi bukan `Baik`
  (dipertahankan untuk kompatibilitas response lama).
- Jika snapshot harga asli tidak tersedia (data lama), pengembalian tetap
  diproses tetapi `penggantian` bernilai `null`,
  `penggantian_perlu_ditinjau` bernilai `true`, dan
  `item_tanpa_harga_asli` berisi daftar barang yang perlu ditinjau.
  Sistem tidak memakai harga terbaru dan tidak mengarang nominal.

### 4.6 Denda

```
hari_terlambat = max(0, tanggal_kembali_aktual - tanggal_selesai)
total_denda    = Σ(jumlah × denda_perhari) × hari_terlambat
total_bayar    = total_sewa + total_denda
```

Harga dan denda disimpan sebagai snapshot di `rental_details`, sehingga perubahan harga barang tidak mengubah transaksi lama.

### 4.7 Pengajuan Menjadi Admin

Pengajuan disimpan pada tabel `users` (tanpa tabel terpisah). Satu pengguna hanya
memiliki status pengajuan terbaru.

```
NULL ──ajukan──> pending ──approve──> approved (role admin)
                    │
                    └──reject──> rejected (role customer) ──ajukan ulang──> pending
```

- Hanya `customer` yang dapat mengajukan.
- Pengajuan kedua saat status `pending` ditolak `409`.
- Mengajukan ulang hanya boleh dari status `rejected`; tanggal pengajuan diperbarui
  dan `admin_reviewed_at`, `admin_reviewed_by`, serta `admin_rejection_reason` dikosongkan.
- Approve/reject berjalan dalam satu transaksi PostgreSQL dengan `SELECT ... FOR UPDATE`,
  sehingga dua admin tidak dapat memproses pengajuan yang sama secara bersamaan.
- Approve mengubah `role` menjadi `admin` sekaligus status menjadi `approved`.
- Reject mempertahankan `role` `customer`, menyimpan status `rejected` dan alasan opsional.
- Pengajuan yang sudah diproses tidak dapat diproses ulang (`409`).

### 4.8 Kepemilikan Aset Gambar

- Hanya backend yang dapat mengunggah, mengganti, dan menghapus aset Cloudinary.
- Client tidak pernah mengirim URL atau `public_id` untuk disimpan/dihapus; field `image`
  pada body JSON diabaikan.
- Nama aset dibuat server: `caku/items/<uuid>` dan `caku/bukti-transfer/<uuid>`.
- Penggantian gambar item: unggah aset baru → simpan ke DB → hapus aset lama yang
  tercatat pada baris item tersebut.
- Penghapusan item: hapus baris → hapus aset yang tercatat pada baris tersebut.
- Pembatalan rental: hanya pemilik dan status `pending`; aset bukti transfer diambil
  dari baris rental, bukan dari request.
- Otorisasi (role/pemilik) diperiksa sebelum aksi; percobaan tanpa hak tidak menghapus aset.

### 4.9 Harga Asli dan Penggantian Barang Hilang

Harga asli (`items.original_price`) berbeda dari harga sewa
(`items.harga_sewa_harian`). Harga asli hanya menjadi dasar penggantian jika
barang hilang.

- Tipe `NUMERIC(12,2)`, boleh `NULL` untuk barang lama yang belum diisi Admin.
- Nilai negatif atau bukan angka ditolak `400`.
- Jika field tidak dikirim saat update barang, nilai lama dipertahankan.
- Barang dengan `original_price` `NULL` **tidak dapat dipakai pada transaksi
  baru** dan menghasilkan `409` sampai Admin mengisi harga aslinya.
- Saat rental dibuat, backend membaca `original_price` langsung dari database
  (row dikunci `FOR UPDATE`) lalu menyimpan snapshot ke
  `rental_details.original_price_at_rental` dalam transaksi database yang sama.
  Nilai `original_price` atau `original_price_at_rental` yang dikirim client
  diabaikan.
- Perubahan harga asli setelah transaksi dibuat tidak mengubah snapshot
  transaksi lama.
- Saat pengembalian dengan kondisi `Hilang`:

  ```
  Total Penggantian = SUM(jumlah × original_price_at_rental)
  ```

  Nominal dihitung server-side dari snapshot, bukan dari Flutter dan bukan dari
  harga sewa. Contoh: Tenda 1 × Rp600.000 + Sleeping Bag 2 × Rp150.000 =
  Rp900.000.
- Hasil disimpan pada `rental_replacements` (satu baris per rental, `UNIQUE
  (id_rental)`) dengan status `Pending`. Admin menyelesaikannya melalui
  `PATCH /api/rentals/:id/replacement` menjadi `Completed`.
- `Completed` hanya menandai kewajiban penggantian selesai dicatat. Tidak ada
  bukti pembayaran online dan status rental `completed` tidak berarti Customer
  sudah membayar penggantian.
- Kondisi `Hilang` tidak mengembalikan stok ke persediaan.
- Untuk transaksi lama tanpa snapshot, backend tidak membuat catatan penggantian
  otomatis dan tidak memakai harga terbaru. Response pengembalian menandai
  `penggantian_perlu_ditinjau: true` beserta daftar `item_tanpa_harga_asli`.
  Admin harus meninjau transaksi tersebut secara manual (lihat 7).

---

## 5. Endpoint

Ringkasan 34 endpoint:

| No | Method | Endpoint | Akses |
| -- | ------ | -------- | ----- |
| 1 | POST | `/api/auth/register` | Publik |
| 2 | POST | `/api/auth/login` | Publik |
| 3 | GET | `/api/auth/me` | Auth |
| 4 | GET | `/api/categories` | Auth |
| 5 | GET | `/api/items` | Auth |
| 6 | GET | `/api/items/:id` | Auth |
| 7 | POST | `/api/items` | Admin |
| 8 | PUT | `/api/items/:id` | Admin |
| 9 | DELETE | `/api/items/:id` | Admin |
| 10 | GET | `/api/rentals` | Auth |
| 11 | GET | `/api/rentals/:id` | Auth |
| 12 | POST | `/api/rentals` | Customer |
| 13 | DELETE | `/api/rentals/:id` | Customer |
| 14 | PATCH | `/api/rentals/:id/status` | Admin |
| 15 | POST | `/api/rentals/:id/return` | Admin |
| 16 | PATCH | `/api/rentals/:id/replacement` | Admin |
| 17 | GET | `/api/reports/summary` | Admin |
| 18 | POST | `/api/admin-applications` | Customer |
| 19 | GET | `/api/admin-applications/me` | Auth |
| 20 | GET | `/api/admin-applications` | Admin |
| 21 | GET | `/api/admin-applications/:id` | Admin |
| 22 | PATCH | `/api/admin-applications/:id/approve` | Admin |
| 23 | PATCH | `/api/admin-applications/:id/reject` | Admin |
| 24 | PATCH | `/api/users/me/profile-image` | Auth |
| 25 | DELETE | `/api/users/me/profile-image` | Auth |
| 26 | PATCH | `/api/users/me` | Auth |
| 27 | PATCH | `/api/auth/change-password` | Auth |
| 28 | POST | `/api/categories` | Admin |
| 29 | PATCH/PUT | `/api/categories/:id` | Admin |
| 30 | DELETE | `/api/categories/:id` | Admin |
| 31 | POST | `/api/rentals/pay-qr` | Auth |
| 32 | GET | `/api/categories/icons` | Auth |
| 33 | GET | `/api/settings/payment` | Publik |
| 34 | PUT | `/api/settings/payment` | Admin |

Endpoint kategori ditambahkan setelah implementasi CRUD, sehingga penomoran
tabel tetap dipertahankan dan bagiannya dijelaskan pada 5.28–5.31.

---

### 5.1 POST `/api/auth/register`

Body JSON:

```json
{ "nama": "Budi", "email": "budi@example.com", "phone_number": "081234567890", "password": "Rahasia123" }
```

Validasi: `nama` 3–100 karakter, `email` valid dan unik, `phone_number` 8–15 digit (boleh diawali `+`), `password` 6–72 karakter.
Email dinormalisasi menjadi huruf kecil. Nomor telepon wajib untuk registrasi baru. Nomor telepon duplikat → `409`.

Response `201` + token. Email duplikat → `409`.

---

### 5.2 POST `/api/auth/login`

Body JSON:

```json
{ "email": "customer@caku.test", "password": "CustomerCaku123!" }
```

Response `200` + token. Kredensial salah → `401`.
Dibatasi 20 percobaan per 15 menit per IP.

---

### 5.3 GET `/api/auth/me`

Response `200`:

```json
{
  "success": true,
  "message": "Profil berhasil diambil",
  "data": {
    "id": 2,
    "nama": "Customer Caku",
    "email": "customer@caku.test",
    "role": "customer",
    "profile_image": "https://res.cloudinary.com/<cloud>/image/upload/v123/caku/profile-images/<uuid>.png"
  }
}
```

`profile_image` bernilai `null` jika pengguna belum memiliki foto. Field ini juga
tersedia pada response login dan register. Nilai terbaru selalu dibaca dari
database pada setiap request.

---

### 5.4 GET `/api/categories`

Daftar seluruh kategori, diurutkan berdasarkan `id_kategori`. Dapat dibaca
semua pengguna yang sudah login (dipakai filter katalog dan form barang).

Response `200`:

```json
{
  "success": true,
  "message": "Daftar kategori berhasil diambil",
  "data": [
    { "id_kategori": 1, "nama": "Tenda dan Shelter", "icon_name": "tent" }
  ]
}
```

Tidak ada pagination: jumlah kategori kecil dan seluruhnya dibutuhkan untuk
pilihan pada form barang. Pengelolaan kategori (tambah/ubah/hapus) hanya untuk
Admin — lihat 5.28–5.30. Tanpa token → `401`.

---

### 5.5 GET `/api/items`

Query:

| Parameter | Keterangan |
| --------- | ---------- |
| `search` | Cari pada nama dan deskripsi (case-insensitive) |
| `id_kategori` | Filter kategori |
| `page` | Default 1 |
| `limit` | Default 10, maksimal 100 |

Response `200` + `pagination`. Setiap item berisi:

```json
{
  "id_items": 1,
  "id_kategori": 1,
  "nama_kategori": "Tenda dan Shelter",
  "nama_item": "Tenda Dome 4P",
  "deskripsi": "Tenda kapasitas 4 orang",
  "image": "https://res.cloudinary.com/<cloud>/image/upload/v123/caku/items/<uuid>.png",
  "image_url": "https://res.cloudinary.com/<cloud>/image/upload/v123/caku/items/<uuid>.png",
  "stok": 5,
  "harga_sewa_harian": "50000.00",
  "denda_harian": "10000.00",
  "original_price": "500000.00",
  "created_at": "2026-11-17T10:00:00.000Z",
  "updated_at": "2026-11-17T10:00:00.000Z"
}
```

`original_price` bernilai `null` untuk barang yang belum diisi Admin.

---

### 5.6 GET `/api/items/:id`

Response `200` detail item. Tidak ditemukan → `404`, id bukan angka → `400`.

---

### 5.7 POST `/api/items` (admin)

`multipart/form-data`:

| Field | Tipe | Wajib |
| ----- | ---- | ----- |
| `id_kategori` | text | ya |
| `nama_item` | text | ya |
| `deskripsi` | text | tidak |
| `stok` | text (integer ≥ 0) | ya |
| `harga_sewa_harian` | text (uang) | ya |
| `denda_harian` | text (uang) | ya |
| `original_price` | text (uang, boleh kosong) | tidak |
| `image` | file | tidak |

Response `201`. Kategori tidak ada → `404`. File tidak valid → `400`.
`original_price` negatif atau bukan angka → `400`. Jika tidak dikirim, nilainya
`NULL` dan barang belum dapat dipakai pada transaksi baru.

---

### 5.8 PUT `/api/items/:id` (admin)

Full update: semua field wajib sama seperti create, `image` opsional.
Jika gambar baru diunggah, gambar lama dihapus **setelah** update database berhasil.
`original_price` boleh dikirim untuk mengisi/memperbarui harga asli; jika tidak
dikirim, nilai lama dipertahankan.

Response `200`. Tidak ditemukan → `404`.

---

### 5.9 DELETE `/api/items/:id` (admin)

Response `200`. Barang yang pernah dipakai rental tidak dapat dihapus → `409`.
File gambar dihapus setelah database berhasil.

---

### 5.10 GET `/api/rentals`

Customer hanya melihat rental miliknya; admin melihat semua.

Query: `status` (`pending|approved|ongoing|completed|rejected`), `page`, `limit`.

Response `200` + `pagination`. Ringkasan tiap rental:

```json
{
  "id_rental": 1,
  "id_user": 2,
  "nama_user": "Customer Caku",
  "email_user": "customer@caku.test",
  "tanggal_mulai": "2026-11-17",
  "tanggal_selesai": "2026-11-19",
  "tanggal_kembali_aktual": null,
  "durasi_hari": 3,
  "bukti_transfer": "https://res.cloudinary.com/<cloud>/image/upload/v123/caku/bukti-transfer/<uuid>.png",
  "bukti_transfer_url": "https://res.cloudinary.com/<cloud>/image/upload/v123/caku/bukti-transfer/<uuid>.png",
  "identity_image": "https://res.cloudinary.com/<cloud>/image/upload/v123/caku/identity/<uuid>.png",
  "identity_image_url": "https://res.cloudinary.com/<cloud>/image/upload/v123/caku/identity/<uuid>.png",
  "metode_pembayaran": "transfer",
  "qr_code_payload": null,
  "paid_at": null,
  "status": "pending",
  "kondisi_pengembalian": null,
  "catatan_pengembalian": null,
  "rejection_reason": null,
  "jumlah_item": 2,
  "total_sewa": "360000.00",
  "hari_terlambat": 0,
  "total_denda": "0.00",
  "total_bayar": "360000.00",
  "created_at": "2026-11-17T10:00:00.000Z"
}
```

---

### 5.11 GET `/api/rentals/:id`

Response `200` berisi ringkasan di atas ditambah `items` dan `penggantian`.
Setiap item:

```json
{
  "id_detail_penyewaan": 1,
  "id_items": 1,
  "nama_item": "Tenda Dome 4P",
  "jumlah": 2,
  "harga_perhari": "50000.00",
  "denda_perhari": "10000.00",
  "original_price_at_rental": "500000.00",
  "subtotal": "300000.00"
}
```

`original_price_at_rental` adalah snapshot harga asli saat rental dibuat dan
bernilai `null` untuk transaksi lama yang belum memilikinya.

`penggantian` bernilai `null` jika tidak ada kewajiban penggantian, atau:

```json
{
  "id_replacement": 1,
  "id_rental": 1,
  "total_amount": "900000.00",
  "status": "Pending",
  "recorded_by": 1,
  "completed_by": null,
  "completed_at": null,
  "created_at": "2026-11-26T10:00:00.000Z",
  "updated_at": "2026-11-26T10:00:00.000Z"
}
```

Customer hanya dapat melihat rental miliknya; rental milik pengguna lain → `403`.

---

### 5.12 POST `/api/rentals` (customer)

`multipart/form-data`:

| Field | Tipe | Wajib |
| ----- | ---- | ----- |
| `tanggal_mulai` | text | ya |
| `tanggal_selesai` | text | ya |
| `items` | text JSON | ya |
| `bukti_transfer` | file | ya |

Contoh `items`:

```json
[{ "id_items": 1, "jumlah": 2 }, { "id_items": 4, "jumlah": 1 }]
```

Aturan:

- Minimal 1 item, maksimal 50 jenis item.
- Item tidak boleh duplikat.
- Stok divalidasi; jumlah melebihi stok → `409`.
- Item tidak ditemukan → `400`.
- Item dengan `original_price` `NULL` → `409` (belum memiliki dasar penggantian).
- Bukti transfer tidak ada → `400`.
- Foto KTP tidak ada → `400`.
- Harga asli diambil dari database dan disimpan sebagai snapshot
  `original_price_at_rental` dalam transaksi yang sama. Nilai harga yang dikirim
  client diabaikan.
- Checkout membutuhkan dua file multipart: `bukti_transfer` (bukti pembayaran)
  dan `identity_image` (foto KTP sebagai jaminan). Keduanya wajib.
- Field `metode_pembayaran` (`transfer` atau `qr_code`, default `transfer`).
  Jika `transfer`, `bukti_transfer` wajib. Jika `qr_code`, `bukti_transfer`
  tidak diperlukan dan sistem membuat `qr_code_payload` untuk discan.

Response `201` berisi detail rental, file bukti, dan foto KTP.

---

### 5.13 DELETE `/api/rentals/:id` (customer)

Menghapus permanen pengajuan berstatus `pending` milik sendiri.
Response `200`. Status bukan `pending` → `409`. Bukan pemilik → `403`.
File bukti transfer ikut dihapus setelah database berhasil.

---

### 5.14 PATCH `/api/rentals/:id/status` (admin)

Body JSON:

```json
{ "status": "approved" }
```

Untuk penolakan, sertakan `rejection_reason`:

```json
{ "status": "rejected", "rejection_reason": "Bukti transfer tidak valid" }
```

Nilai yang diterima: `approved`, `ongoing`, `rejected`. `rejection_reason` wajib
saat `status = rejected` (maks. 500 karakter) dan diabaikan (disimpan `NULL`)
pada status lain.

| Dari | Ke | Syarat |
| ---- | -- | ------ |
| `pending` | `approved` | Stok divalidasi ulang lalu dikurangi |
| `pending` | `rejected` | `rejection_reason` wajib diisi |
| `approved` | `ongoing` | — |

Transisi lain → `409`, termasuk approve dua kali.
Stok tidak mencukupi saat approve → `409` dan transaksi dibatalkan.
Menolak tanpa `rejection_reason` → `400` dengan pesan
`Alasan penolakan wajib diisi saat status ditolak`.

`rejection_reason` disimpan pada kolom `rentals.rejection_reason` dan ikut
dikembalikan oleh `GET /api/rentals`, `GET /api/rentals/:id`, serta response
endpoint ini, sehingga aplikasi dapat menampilkan alasan penolakan pada riwayat
pesanan customer. Nilainya `null` untuk transaksi yang tidak ditolak.

Response `200`:

```json
{
  "success": true,
  "message": "Status rental berhasil diperbarui",
  "data": {
    "id_rental": 12,
    "status": "rejected",
    "rejection_reason": "Bukti transfer tidak valid",
    "...": "field lain sama seperti GET /api/rentals/:id"
  }
}
```

---

### 5.15 POST `/api/rentals/:id/return` (admin)

Body JSON:

```json
{
  "tanggal_kembali_aktual": "2026-11-20",
  "kondisi_pengembalian": "Baik",
  "catatan_pengembalian": "Dikembalikan lengkap"
}
```

Aturan:

- Rental harus berstatus `ongoing`, jika tidak → `409`.
- Tanggal harus valid, tidak melebihi hari ini, dan tidak sebelum `tanggal_mulai`.
- `Baik`: semua stok detail dikembalikan.
- `Rusak`: semua stok detail dikembalikan (perilaku lama); Admin menyesuaikan
  stok rusak secara manual.
- `Hilang`: stok **tidak** dikembalikan. Total penggantian dihitung dari
  `SUM(jumlah × original_price_at_rental)` dan dicatat pada
  `rental_replacements` dengan status `Pending` dalam transaksi yang sama.
- `perlu_penyesuaian_stok` bernilai `true` jika kondisi bukan `Baik`.
- `penggantian_perlu_ditinjau` bernilai `true` jika ada detail tanpa snapshot
  harga asli; `item_tanpa_harga_asli` berisi `{ id_items, nama_item, jumlah }`.
  Pada kasus ini `penggantian` bernilai `null` dan tidak ada nominal yang dibuat.
- Nominal tidak pernah diterima dari client.

Response `200` berisi detail rental `completed` + `perlu_penyesuaian_stok` +
`penggantian_perlu_ditinjau` + `item_tanpa_harga_asli`. Objek `penggantian`
mengikuti format pada 5.11.

---

### 5.16 POST `/api/rentals/pay-qr` (auth)

Konfirmasi pembayaran dengan memindai QR Code transaksi.

Body JSON:

```json
{ "qr_code_payload": "CAKU-PAY-12-1732758400" }
```

Alur:
- Cari rental berdasarkan `qr_code_payload`.
- Jika tidak ditemukan → `404`.
- Jika status bukan `awaiting_payment` atau sudah `paid_at` → `400`.
- Update `status = pending`, `paid_at = NOW()`.

Response `200` berisi detail rental terbaru (status `pending`, `paid_at`, total).

---

### 5.16 GET `/api/reports/summary` (admin)

Query: `start_date`, `end_date` (berdasarkan `rentals.tanggal_mulai`), `status`, `page`, `limit`.

Response `200`:

```json
{
  "success": true,
  "message": "Ringkasan laporan berhasil diambil",
  "data": {
    "ringkasan": {
      "total_transaksi": 5,
      "transaksi_pending": 1,
      "transaksi_approved": 1,
      "transaksi_ongoing": 1,
      "transaksi_completed": 1,
      "transaksi_rejected": 1,
      "total_sewa": "750000.00",
      "total_denda": "20000.00",
      "total_pendapatan": "770000.00"
    },
    "rentals": []
  },
  "pagination": { "page": 1, "limit": 10, "total": 5, "totalPages": 1 }
}
```

Definisi:

- Pendapatan sewa dihitung dari transaksi `approved`, `ongoing`, dan `completed`.
- Denda hanya dihitung dari transaksi `completed` yang terlambat.
- `total_pendapatan = total_sewa + total_denda`.
- Transaksi `pending` dan `rejected` tidak menambah pendapatan.

---

### 5.17 POST `/api/admin-applications` (customer)

Membuat pengajuan menjadi admin. Tidak menerima body; identitas diambil dari JWT.

Digunakan untuk pengajuan pertama maupun pengajuan ulang setelah `rejected`.

Response `201`:

```json
{
  "success": true,
  "message": "Pengajuan menjadi admin berhasil dibuat",
  "data": {
    "id_user": 3,
    "nama": "Budi",
    "email": "budi@example.com",
    "role": "customer",
    "admin_application_status": "pending",
    "admin_application_date": "2026-11-19T10:00:00.000Z",
    "admin_reviewed_at": null,
    "admin_reviewed_by": null,
    "admin_rejection_reason": null,
    "admin_reviewer_nama": null
  }
}
```

Kemungkinan error:

- `403` — role bukan `customer` (sudah admin).
- `409` — pengajuan masih `pending`, atau pengajuan sudah `approved`.

---

### 5.18 GET `/api/admin-applications/me`

Status pengajuan milik pengguna yang sedang login.

Jika belum pernah mengajukan, response tetap `200` dengan
`admin_application_status: null` dan pesan
`"Anda belum pernah mengajukan menjadi admin"`.

---

### 5.19 GET `/api/admin-applications` (admin)

Query:

| Parameter | Keterangan |
| --------- | ---------- |
| `status` | `pending`, `approved`, atau `rejected` (opsional) |
| `page` | Default 1 |
| `limit` | Default 10, maksimal 100 |

Response `200` berisi daftar pengajuan dan `pagination`. Hanya pengguna yang memiliki
status pengajuan (tidak `NULL`) yang ditampilkan. `password_hash` tidak pernah dikirim.

---

### 5.20 GET `/api/admin-applications/:id` (admin)

`:id` adalah `users.id_user` pemohon, bukan id tabel pengajuan.

Response `200` berisi detail pengajuan. Pengguna tanpa pengajuan atau id tidak ada → `404`,
id bukan angka → `400`.

---

### 5.21 PATCH `/api/admin-applications/:id/approve` (admin)

Menyetujui pengajuan dalam satu transaksi PostgreSQL dengan row locking.

Efek:

- `users.role` → `admin`
- `admin_application_status` → `approved`
- `admin_reviewed_at` → waktu sekarang
- `admin_reviewed_by` → id admin dari JWT
- `admin_rejection_reason` → `NULL`

Response `200` berisi data pengajuan terbaru dengan `admin_reviewer_nama` terisi.

Error: `404` pengajuan tidak ada, `409` pengajuan sudah diproses / bukan `pending` /
pemohon bukan `customer`.

---

### 5.22 PATCH `/api/admin-applications/:id/reject` (admin)

Body JSON (opsional):

```json
{ "admin_rejection_reason": "Dokumen belum lengkap" }
```

Efek:

- `role` tetap `customer`
- `admin_application_status` → `rejected`
- `admin_reviewed_at` dan `admin_reviewed_by` diisi
- `admin_rejection_reason` disimpan bila dikirim, `NULL` bila tidak

Alasan maksimal 1000 karakter. Error mengikuti aturan approve (`404` / `409`).

---

### 5.23 PATCH `/api/rentals/:id/replacement` (admin)

Menandai kewajiban penggantian barang hilang pada rental sebagai `Completed`.
Hanya Admin yang dapat memanggil endpoint ini.

Body JSON:

```json
{ "status": "Completed" }
```

Nilai selain `Completed` → `400`. Nominal tidak dapat dikirim/diubah; field
`total_amount` pada body diabaikan.

Response `200`:

```json
{
  "success": true,
  "message": "Penggantian barang hilang berhasil diselesaikan",
  "data": {
    "id_replacement": 1,
    "id_rental": 1,
    "total_amount": "900000.00",
    "status": "Completed",
    "recorded_by": 1,
    "completed_by": 1,
    "completed_at": "2026-11-26T10:05:00.000Z",
    "created_at": "2026-11-26T10:00:00.000Z",
    "updated_at": "2026-11-26T10:05:00.000Z"
  }
}
```

- `404` — rental belum memiliki catatan penggantian.
- Pemanggilan ulang saat sudah `Completed` bersifat idempotent dan mengembalikan
  data yang sama.
- Endpoint ini hanya mencatat status penyelesaian, bukan pembayaran.

---

### 5.24 PATCH `/api/users/me/profile-image`

Mengunggah atau mengganti foto profil milik akun yang sedang login. Customer dan
Admin memakai endpoint yang sama.

`multipart/form-data`:

| Field | Tipe | Wajib |
| ----- | ---- | ----- |
| `profile_image` | file | ya |

- Identitas diambil dari JWT; `user_id` pada body/query diabaikan.
- Format JPG, JPEG, PNG, WEBP; maksimal 5 MB; isi file divalidasi magic bytes.
- Disimpan ke Cloudinary folder `caku/profile-images`.
- Jika sudah ada foto lama: unggah baru → simpan URL + public_id baru → hapus
  foto lama setelah database berhasil. Jika database gagal, aset baru
  dibersihkan dan foto lama tetap utuh.
- Response `200` berisi profil terbaru (termasuk `profile_image`).

Contoh response:

```json
{
  "success": true,
  "message": "Foto profil berhasil diperbarui",
  "data": {
    "id": 2,
    "nama": "Customer Caku",
    "email": "customer@caku.test",
    "role": "customer",
    "profile_image": "https://res.cloudinary.com/<cloud>/image/upload/v123/caku/profile-images/<uuid>.png"
  }
}
```

Error:

- `400` — file tidak ada, format tidak didukung, isi bukan gambar, atau > 5 MB.
- `401` — token tidak ada / tidak valid.
- `500` — Cloudinary belum dikonfigurasi atau penyimpanan database gagal.

---

### 5.25 DELETE `/api/users/me/profile-image`

Menghapus foto profil milik akun yang sedang login.

- Tidak menerima body.
- Database dikosongkan lebih dulu (`profile_image` dan
  `profile_image_public_id` menjadi `NULL`), lalu aset Cloudinary dihapus
  menggunakan public_id tersimpan.
- Aman dipanggil meskipun pengguna belum memiliki foto (tetap `200`).
- Kegagalan hapus Cloudinary hanya dicatat sebagai warning; akun tetap tanpa foto.
- Response `200` berisi profil terbaru dengan `profile_image: null`.
- `401` jika belum login.

---

### 5.26 PATCH `/api/users/me` (auth)

Memperbarui profil pengguna yang sedang login (saat ini: `phone_number`, dan opsional `nama`).

Body JSON:

```json
{ "phone_number": "081234567890" }
```

- Identitas diambil dari JWT; `user_id`/`id_user` di body diabaikan.
- `phone_number`: 8–15 digit, boleh diawali `+`. Duplikat → `409`.
- Jika field tidak dikirim, nilai lama dipertahankan.
- Response `200` berisi profil terbaru (termasuk `phone_number`).
- `400` validasi gagal, `401` belum login, `404` user tidak ditemukan.

---

### 5.27 PATCH `/api/auth/change-password` (auth)

Mengubah kata sandi pengguna yang sedang login.

Body JSON:

```json
{
  "current_password": "password_lama",
  "new_password": "password_baru",
  "confirm_password": "password_baru"
}
```

- Validasi JWT wajib.
- Password lama diverifikasi dengan bcrypt.
- `new_password` 6–72 karakter; harus sama dengan `confirm_password`.
- Response `200`: `{ "success": true, "message": "Password berhasil diperbarui" }`.
- Password lama salah → `400`. Konfirmasi tidak cocok → `400`. Token invalid → `401`.

---

### 5.28 POST `/api/categories` (admin)

Menambah kategori baru. Identitas Admin diambil dari JWT; body tidak memuat
`id_kategori` maupun data pengguna.

Body JSON:

```json
{ "nama": "Peralatan Memasak", "icon_name": "utensils" }
```

Validasi:

- `nama` wajib diisi, maksimal 100 karakter.
- `icon_name` wajib diisi, maksimal 50 karakter.
- Spasi di awal/akhir dipangkas sebelum disimpan, sehingga `"  Tenda  "`
  tersimpan sebagai `"Tenda"`.
- Nilai yang hanya berisi spasi ditolak `400` (sama seperti nama kosong).
- Nilai `icon_name` yang disarankan tersedia pada
  `GET /api/categories/icons`. Kolomnya tidak dibatasi ke daftar itu agar
  ikon lain tetap dapat dipakai; lihat 5.31.

Response `201`:

```json
{
  "success": true,
  "message": "Kategori berhasil ditambahkan",
  "data": { "id_kategori": 6, "nama": "Peralatan Memasak", "icon_name": "utensils" }
}
```

Error:

- `400` — nama kosong, hanya spasi, atau lebih dari 100 karakter.
- `401` — token tidak ada / tidak valid.
- `403` — role bukan `admin`.
- `409` — nama kategori sudah digunakan (`UNIQUE (nama)`).

---

### 5.29 PATCH `/api/categories/:id` (admin) (juga menerima PUT)

Mengubah nama dan/atau ikon kategori. Minimal satu field harus diisi.

Body JSON:

```json
{ "nama": "Peralatan Masak", "icon_name": "utensils" }
```

Response `200`:

```json
{
  "success": true,
  "message": "Kategori berhasil diperbarui",
  "data": { "id_kategori": 6, "nama": "Peralatan Masak", "icon_name": "utensils" }
}
```

Error:

- `400` — id bukan angka positif, nama kosong / hanya spasi / terlalu panjang.
- `401` — token tidak ada / tidak valid.
- `403` — role bukan `admin`.
- `404` — kategori tidak ditemukan.
- `409` — nama baru sudah dipakai kategori lain.

Perubahan nama langsung terlihat pada `GET /api/categories` dan pada
`nama_kategori` setiap barang yang memakai kategori tersebut, karena
`GET /api/items` membaca nama dari tabel `categories` melalui JOIN.

---

### 5.30 DELETE `/api/categories/:id` (admin)

Menghapus kategori yang tidak dipakai barang.

Response `200`:

```json
{
  "success": true,
  "message": "Kategori berhasil dihapus",
  "data": { "id_kategori": 6 }
}
```

Aturan:

- Kategori yang masih dipakai minimal satu barang **tidak dapat dihapus** →
  `409`. Pesan menyebutkan jumlah barang yang memakainya.
- `ON DELETE RESTRICT` pada `items.fk_items_categories` tetap dipertahankan;
  pelanggaran foreign key dari database juga diterjemahkan menjadi `409`
  dengan pesan yang sama.
- Data barang tidak berubah sama sekali saat penghapusan ditolak.
- Kategori tanpa barang dihapus permanen.

Error:

- `400` — id bukan angka positif.
- `401` — token tidak ada / tidak valid.
- `403` — role bukan `admin`.
- `404` — kategori tidak ditemukan.
- `409` — kategori masih digunakan oleh barang.

---

### 5.31 GET `/api/categories/icons`

Daftar pilihan ikon untuk form kategori pada aplikasi. Dipakai saat Admin
menambah atau mengubah kategori, sehingga aplikasi tidak perlu menyimpan
salinan daftar sendiri.

Dapat dibaca semua pengguna yang sudah login, sama seperti
`GET /api/categories`. Tanpa token → `401`.

Response `200`:

```json
{
  "success": true,
  "message": "Daftar ikon kategori berhasil diambil",
  "data": [
    { "icon_name": "tent", "label": "Tenda" },
    { "icon_name": "bed", "label": "Perlengkapan Tidur" },
    { "icon_name": "cook", "label": "Peralatan Masak" }
  ]
}
```

Daftar saat ini berisi 13 pilihan: `tent`, `bed`, `cook`, `utensils`, `fire`,
`flashlight`, `backpack`, `clothes`, `water`, `hiking`, `box`,
`medical_services`, dan `grid_view`.

`icon_name` pada `POST`/`PATCH /api/categories` **tidak dibatasi** ke daftar
ini. Nilai lain tetap diterima selama berupa teks 1–50 karakter. Pembatasan
ketat sengaja dihindari karena:

- kategori yang sudah ada dapat memiliki ikon di luar daftar;
- penambahan ikon baru cukup mengubah daftar ini tanpa migration;
- `grid_view` tetap menjadi default kolom di database.

Konsekuensinya, aplikasi perlu menyediakan ikon cadangan untuk `icon_name`
yang tidak dikenali, agar kategori lama tetap tampil wajar.

---

### 5.32 GET `/api/settings/payment` (publik)

Mengambil data rekening pembayaran yang ditampilkan pada halaman pembayaran
customer. Tidak memerlukan token karena dipakai sebelum customer login pada
beberapa alur (mis. halaman instruksi transfer).

Data dibaca dari tabel `app_settings` (`bank_name`, `bank_account_number`,
`bank_account_holder`). Bila baris belum pernah diisi, ketiga field
dikembalikan sebagai string kosong — bukan `null` — sehingga aplikasi dapat
memeriksa `bank_account_number === ""` untuk menandai rekening belum diatur.

Response `200`:

```json
{
  "success": true,
  "message": "Pengaturan pembayaran berhasil diambil",
  "data": {
    "bank_name": "Bank BCA",
    "bank_account_number": "1234567890",
    "bank_account_holder": "Caku Rental"
  }
}
```

---

### 5.33 PUT `/api/settings/payment` (admin)

Mengubah data rekening pembayaran. Ketiga field wajib dikirim sekaligus agar
data rekening tidak pernah setengah terisi.

Body JSON:

```json
{
  "bank_name": "Bank BCA",
  "bank_account_number": "1234567890",
  "bank_account_holder": "Caku Rental"
}
```

Validasi:

- `bank_name` wajib, 1–100 karakter.
- `bank_account_number` wajib, 1–50 karakter (angka dan pemisah seperti `-`
  diperbolehkan, disimpan apa adanya setelah dipangkas).
- `bank_account_holder` wajib, 1–100 karakter.
- Spasi di awal/akhir dipangkas.

Response `200`:

```json
{
  "success": true,
  "message": "Pengaturan pembayaran berhasil diperbarui",
  "data": {
    "bank_name": "Bank BCA",
    "bank_account_number": "1234567890",
    "bank_account_holder": "Caku Rental"
  }
}
```

Error:

- `400` — ada field kosong, hanya spasi, atau melebihi batas karakter.
- `401` — token tidak ada / tidak valid.
- `403` — role bukan `admin`.

Perubahan langsung terlihat pada `GET /api/settings/payment`.

---

---

## 6. Status Code

| Kode | Kapan |
| ---- | ----- |
| 200 | GET/PUT/PATCH/DELETE berhasil |
| 201 | POST berhasil membuat data |
| 400 | Validasi gagal, file tidak valid, tanggal tidak valid, item duplikat |
| 401 | Token tidak ada / tidak valid / kadaluarsa |
| 403 | Role tidak diizinkan / bukan pemilik |
| 404 | Data tidak ditemukan |
| 409 | Email duplikat, nama kategori duplikat, kategori masih dipakai barang, stok kurang, transisi status tidak sah, data masih dipakai, pengajuan masih/sudah diproses, barang tanpa harga asli, pengembalian bukan `ongoing` |
| 500 | Kesalahan server, Cloudinary belum dikonfigurasi, atau kegagalan database saat upload foto |

---

## 7. Pengujian dengan Postman

1. Import `postman/Caku.postman_collection.json`.
2. Import `postman/Caku.postman_environment.json` lalu pilih environment **Caku Local**.
3. Jalankan server (`npm run dev`) dan seed (`npm run seed`).
4. Jalankan collection dengan Collection Runner sesuai urutan folder.

Koleksi menyimpan token dan id secara otomatis ke collection variable.
Fixture gambar tersedia di `postman/fixtures/`.

Folder **Pengajuan Admin** membuat akun pemohon baru, lalu menjalankan alur
ajukan → tolak → ajukan ulang → setujui sehingga akun seed tidak berubah role.

### 7.1 Pengujian otomatis fitur baru

```bash
npm test                  # unit test validasi & perhitungan penggantian
npm run verify:features   # end-to-end: DB + Cloudinary + HTTP
npm run verify:categories # end-to-end CRUD kategori: DB + HTTP
```

`verify:categories` membuat admin & customer sementara, menguji tambah, baca,
ubah, dan hapus kategori (termasuk duplikat, id tidak ditemukan, akses
Customer, dan kategori yang masih dipakai barang), lalu menghapus data uji.
Struktur database tidak diubah.

`verify:features` membuat user/item/rental sementara, menguji unggah/hapus foto
profil, snapshot harga asli, pengembalian `Hilang`/`Baik`, data lama tanpa
snapshot, kegagalan database yang disimulasikan, lalu membersihkan data uji.

### 7.2 Menangani transaksi lama tanpa snapshot

Rental yang dibuat sebelum migration 002 memiliki
`rental_details.original_price_at_rental = NULL`. Jika dikembalikan dengan
kondisi `Hilang`:

- rental tetap diselesaikan,
- stok tidak dikembalikan,
- `penggantian` bernilai `null`,
- `penggantian_perlu_ditinjau` bernilai `true`,
- `item_tanpa_harga_asli` berisi barang yang perlu ditinjau.

Backend tidak memakai harga terbaru dan tidak membuat nominal otomatis. Admin
harus meninjau transaksi tersebut secara manual (mis. berdasarkan bukti
transaksi/kesepakatan) sebelum mencatat kewajiban penggantian di luar alur
otomatis. Jika kebijakan resmi untuk data lama ditetapkan kemudian, mekanisme
khusus dapat ditambahkan tanpa mengubah data historis secara otomatis.
