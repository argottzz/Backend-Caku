import assert from "node:assert/strict";
import { test } from "node:test";
import { updateRentalStatusSchema } from "../src/validations/rental.validation.ts";
import { updatePaymentSettingsSchema } from "../src/validations/settings.validation.ts";

test("approve tanpa rejection_reason diterima", () => {
  const result = updateRentalStatusSchema.parse({ status: "approved" });
  assert.equal(result.status, "approved");
  assert.equal(result.rejection_reason, undefined);
});

test("reject tanpa rejection_reason ditolak", () => {
  const result = updateRentalStatusSchema.safeParse({ status: "rejected" });
  assert.equal(result.success, false);

  if (!result.success) {
    assert.equal(
      result.error.issues[0].message,
      "Alasan penolakan wajib diisi saat status ditolak",
    );
    assert.deepEqual(result.error.issues[0].path, ["rejection_reason"]);
  }
});

test("reject dengan rejection_reason hanya spasi ditolak", () => {
  const result = updateRentalStatusSchema.safeParse({
    status: "rejected",
    rejection_reason: "    ",
  });

  assert.equal(result.success, false);
});

test("rejection_reason dipangkas spasinya", () => {
  const result = updateRentalStatusSchema.parse({
    status: "rejected",
    rejection_reason: "  Bukti transfer tidak valid  ",
  });

  assert.equal(result.rejection_reason, "Bukti transfer tidak valid");
});

test("rejection_reason lebih dari 500 karakter ditolak", () => {
  const result = updateRentalStatusSchema.safeParse({
    status: "rejected",
    rejection_reason: "a".repeat(501),
  });

  assert.equal(result.success, false);
});

test("status di luar approved/ongoing/rejected ditolak", () => {
  assert.equal(
    updateRentalStatusSchema.safeParse({ status: "completed" }).success,
    false,
  );
});

test("pengaturan rekening menerima tiga field wajib", () => {
  const result = updatePaymentSettingsSchema.parse({
    bank_name: "  Bank BCA  ",
    bank_account_number: "  1234567890  ",
    bank_account_holder: "  Caku Rental  ",
  });

  assert.equal(result.bank_name, "Bank BCA");
  assert.equal(result.bank_account_number, "1234567890");
  assert.equal(result.bank_account_holder, "Caku Rental");
});

test("pengaturan rekening menolak field yang kosong atau hanya spasi", () => {
  const base = {
    bank_name: "Bank BCA",
    bank_account_number: "1234567890",
    bank_account_holder: "Caku Rental",
  };

  for (const field of Object.keys(base)) {
    assert.equal(
      updatePaymentSettingsSchema.safeParse({ ...base, [field]: "" }).success,
      false,
      `${field} kosong harus ditolak`,
    );
    assert.equal(
      updatePaymentSettingsSchema.safeParse({ ...base, [field]: "   " }).success,
      false,
      `${field} hanya spasi harus ditolak`,
    );
  }
});

test("pengaturan rekening menolak field yang tidak dikirim", () => {
  const result = updatePaymentSettingsSchema.safeParse({
    bank_name: "Bank BCA",
  });

  assert.equal(result.success, false);
});
