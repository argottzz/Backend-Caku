import pool from "../db/index.ts";
import type { UpdatePaymentSettingsInput } from "../validations/settings.validation.ts";

export interface PaymentSettings {
  bank_name: string;
  bank_account_number: string;
  bank_account_holder: string;
}

const KEYS = ["bank_name", "bank_account_number", "bank_account_holder"] as const;

export async function getPaymentSettings(): Promise<PaymentSettings> {
  const { rows } = await pool.query<{ key: string; value: string }>(
    `SELECT key, value FROM app_settings WHERE key = ANY($1::text[])`,
    [KEYS],
  );

  const map = new Map(rows.map((row) => [row.key, row.value]));

  return {
    bank_name: map.get("bank_name") ?? "",
    bank_account_number: map.get("bank_account_number") ?? "",
    bank_account_holder: map.get("bank_account_holder") ?? "",
  };
}

export async function updatePaymentSettings(
  input: UpdatePaymentSettingsInput,
): Promise<PaymentSettings> {
  const values: Record<string, string> = {
    bank_name: input.bank_name,
    bank_account_number: input.bank_account_number,
    bank_account_holder: input.bank_account_holder,
  };

  for (const key of KEYS) {
    await pool.query(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES ($1, $2, CURRENT_TIMESTAMP)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP`,
      [key, values[key]],
    );
  }

  return getPaymentSettings();
}
