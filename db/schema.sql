-- =====================================================================
-- LankaLife Vault — Zero-Knowledge Encrypted PostgreSQL Schema
-- Compatible with: Neon Postgres (Vercel Marketplace), Supabase, PG 15+
--
-- SECURITY DESIGN:
--   * Zero plaintext personal data (no tasks, diary, finances, stocks, or
--     2FA secrets) is ever stored in PostgreSQL.
--   * Only client-side AES-256-GCM encrypted envelopes are persisted.
--   * The server never receives your master passphrase, recovery key, or
--     raw DEK (Data Encryption Key).
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Primary encrypted vault storage (single-row per vault_id)
CREATE TABLE IF NOT EXISTS vaults (
  vault_id          TEXT PRIMARY KEY,
  version           INTEGER NOT NULL DEFAULT 2 CHECK (version = 2),
  cipher            TEXT NOT NULL CHECK (cipher = 'AES-256-GCM'),
  kdf               TEXT NOT NULL CHECK (kdf = 'PBKDF2-SHA256'),
  iterations        INTEGER NOT NULL CHECK (iterations >= 600000),
  key_fingerprint   TEXT NOT NULL,
  totp_enabled      BOOLEAN NOT NULL DEFAULT FALSE,
  envelope_json     JSONB NOT NULL,
  ciphertext_bytes  INTEGER NOT NULL CHECK (ciphertext_bytes > 0 AND ciphertext_bytes <= 5242880),
  revision          BIGINT NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vaults_updated_at ON vaults (updated_at DESC);

-- 2. Append-only encrypted snapshot history (rollback protection)
CREATE TABLE IF NOT EXISTS vault_backups (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_id          TEXT NOT NULL REFERENCES vaults(vault_id) ON DELETE CASCADE,
  revision          BIGINT NOT NULL,
  key_fingerprint   TEXT NOT NULL,
  envelope_json     JSONB NOT NULL,
  ciphertext_bytes  INTEGER NOT NULL CHECK (ciphertext_bytes > 0 AND ciphertext_bytes <= 5242880),
  reason            TEXT NOT NULL DEFAULT 'manual_snapshot',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vault_backups_vault_created
  ON vault_backups (vault_id, created_at DESC);

-- 3. Server-side security audit telemetry (stores salted/hashed IP only)
CREATE TABLE IF NOT EXISTS vault_audit_events (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_id          TEXT,
  event_type        TEXT NOT NULL,
  severity          TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  ip_hash           TEXT,
  user_agent        TEXT,
  detail            TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vault_audit_created
  ON vault_audit_events (created_at DESC);

-- 4. Durable API rate limiting (defends serverless endpoints without Redis)
CREATE TABLE IF NOT EXISTS api_rate_limits (
  bucket_key        TEXT PRIMARY KEY,
  attempt_count     INTEGER NOT NULL DEFAULT 1,
  window_start      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  blocked_until     TIMESTAMPTZ
);

-- Automatically maintain updated_at on vaults
CREATE OR REPLACE FUNCTION set_vaults_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_vaults_updated_at ON vaults;
CREATE TRIGGER trg_vaults_updated_at
  BEFORE UPDATE ON vaults
  FOR EACH ROW
  EXECUTE FUNCTION set_vaults_updated_at();

-- Enable Row Level Security (RLS) by default so accidental anon access fails closed
ALTER TABLE vaults ENABLE ROW LEVEL SECURITY;
ALTER TABLE vault_backups ENABLE ROW LEVEL SECURITY;
ALTER TABLE vault_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_rate_limits ENABLE ROW LEVEL SECURITY;
