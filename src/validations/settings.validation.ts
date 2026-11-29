import { z } from "zod";

export const updatePaymentSettingsSchema = z.object({
  bank_name: z
    .string("Nama bank wajib diisi")
    .trim()
    .min(1, "Nama bank wajib diisi")
    .max(100, "Nama bank maksimal 100 karakter"),
  bank_account_number: z
    .string("Nomor rekening wajib diisi")
    .trim()
    .min(1, "Nomor rekening wajib diisi")
    .max(50, "Nomor rekening maksimal 50 karakter"),
  bank_account_holder: z
    .string("Nama pemilik wajib diisi")
    .trim()
    .min(1, "Nama pemilik wajib diisi")
    .max(100, "Nama pemilik maksimal 100 karakter"),
});

export type UpdatePaymentSettingsInput = z.infer<
  typeof updatePaymentSettingsSchema
>;
