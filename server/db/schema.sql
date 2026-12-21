-- HourDrop Studio — Neon PostgreSQL Schema
-- Run via: npm run db:migrate (idempotent — safe to run on every Render deploy)
-- Designed for real-money crypto casino wallets with atomic double-entry ledger
-- and HMAC-SHA256 provably fair seed commitment & round verification.

CREATE TABLE IF NOT EXISTS hd_users (
  id TEXT PRIMARY KEY,
  external_user_id TEXT UNIQUE,
  username TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hd_wallets (
  user_id TEXT NOT NULL REFERENCES hd_users(id) ON DELETE CASCADE,
  currency TEXT NOT NULL,
  balance NUMERIC(20, 8) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, currency)
);

CREATE TABLE IF NOT EXISTS hd_wallet_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES hd_users(id) ON DELETE CASCADE,
  currency TEXT NOT NULL,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('bet', 'win', 'refund', 'deposit', 'withdrawal', 'ludo_buyin', 'ludo_payout')),
  amount NUMERIC(20, 8) NOT NULL,
  balance_before NUMERIC(20, 8) NOT NULL,
  balance_after NUMERIC(20, 8) NOT NULL CHECK (balance_after >= 0),
  idempotency_key TEXT NOT NULL UNIQUE,
  round_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hd_ledger_user_created ON hd_wallet_ledger (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS hd_fairness_seeds (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES hd_users(id) ON DELETE CASCADE,
  server_seed TEXT NOT NULL,
  server_seed_hash TEXT NOT NULL,
  client_seed TEXT NOT NULL,
  nonce BIGINT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revealed_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_hd_one_active_seed_per_user
  ON hd_fairness_seeds (user_id)
  WHERE active = TRUE;

CREATE TABLE IF NOT EXISTS hd_game_rounds (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES hd_users(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL,
  currency TEXT NOT NULL,
  bet_amount NUMERIC(20, 8) NOT NULL CHECK (bet_amount >= 0),
  payout_amount NUMERIC(20, 8) NOT NULL DEFAULT 0 CHECK (payout_amount >= 0),
  multiplier NUMERIC(16, 4) NOT NULL DEFAULT 0,
  seed_id TEXT NOT NULL REFERENCES hd_fairness_seeds(id),
  server_seed_hash TEXT NOT NULL,
  client_seed TEXT NOT NULL,
  nonce BIGINT NOT NULL,
  hmac_hex TEXT NOT NULL,
  params_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  outcome_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'settled' CHECK (status IN ('pending', 'settled', 'refunded')),
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hd_rounds_user_created ON hd_game_rounds (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hd_rounds_seed ON hd_game_rounds (seed_id, nonce);

CREATE TABLE IF NOT EXISTS hd_ludo_rooms (
  room_code TEXT PRIMARY KEY,
  host_user_id TEXT REFERENCES hd_users(id) ON DELETE SET NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  stake NUMERIC(20, 8) NOT NULL DEFAULT 0,
  max_players INTEGER NOT NULL DEFAULT 4 CHECK (max_players IN (2, 4)),
  pot NUMERIC(20, 8) NOT NULL DEFAULT 0,
  winner_user_id TEXT REFERENCES hd_users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby', 'playing', 'finished', 'cancelled')),
  state_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
