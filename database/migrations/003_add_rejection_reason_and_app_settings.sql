
ALTER TABLE rentals
    ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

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
