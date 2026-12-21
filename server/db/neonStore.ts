import crypto from 'node:crypto';
import pg from 'pg';

export interface WalletRecord {
  userId: string;
  currency: string;
  balance: number;
}

export interface LedgerEntry {
  id: string;
  userId: string;
  currency: string;
  txType: 'bet' | 'win' | 'refund' | 'deposit' | 'withdrawal' | 'ludo_buyin' | 'ludo_payout';
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  idempotencyKey: string;
  roundId: string | null;
  createdAt: string;
}

export interface FairnessSeedRecord {
  id: string;
  userId: string;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  active: boolean;
  createdAt: string;
  revealedAt: string | null;
}

export interface GameRoundRecord {
  id: string;
  userId: string;
  gameId: string;
  currency: string;
  betAmount: number;
  payoutAmount: number;
  multiplier: number;
  seedId: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  hmacHex: string;
  params: Record<string, unknown>;
  outcome: Record<string, unknown>;
  status: 'pending' | 'settled' | 'refunded';
  idempotencyKey: string;
  createdAt: string;
}

function round8(val: number): number {
  return Math.round(val * 1e8) / 1e8;
}

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function makeSeedPair(userId: string, clientSeed?: string): FairnessSeedRecord {
  const serverSeed = crypto.randomBytes(32).toString('hex');
  return {
    id: crypto.randomUUID(),
    userId,
    serverSeed,
    serverSeedHash: sha256Hex(serverSeed),
    clientSeed: clientSeed && clientSeed.trim().length > 0 ? clientSeed.trim().slice(0, 64) : crypto.randomBytes(8).toString('hex'),
    nonce: 0,
    active: true,
    createdAt: new Date().toISOString(),
    revealedAt: null,
  };
}

let poolInstance: pg.Pool | null = null;

function getPool(): pg.Pool | null {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) return null;
  if (!poolInstance) {
    const isLocal = databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1');
    poolInstance = new pg.Pool({
      connectionString: databaseUrl,
      ssl: isLocal ? false : { rejectUnauthorized: true },
      max: Number(process.env.PG_POOL_MAX || 10),
      idleTimeoutMillis: 30_000,
    });
  }
  return poolInstance;
}

export function getStorageMode(): 'neon-postgres' | 'memory-preview' {
  return process.env.DATABASE_URL ? 'neon-postgres' : 'memory-preview';
}

// ─── In-memory preview fallback (strictly used when DATABASE_URL is absent) ───
const memUsers = new Map<string, { id: string; username: string; currency: string; isDemo: boolean }>();
const memWallets = new Map<string, WalletRecord>();
const memLedger: LedgerEntry[] = [];
const memIdempotency = new Set<string>();
const memSeeds = new Map<string, FairnessSeedRecord[]>();
const memRounds = new Map<string, GameRoundRecord>();

function walletKey(userId: string, currency: string): string {
  return `${userId}::${currency.toUpperCase()}`;
}

export async function ensureUserAndWallet(params: {
  userId: string;
  username: string;
  currency?: string;
  isDemo?: boolean;
  initialBalance?: number;
  externalUserId?: string | null;
}): Promise<WalletRecord> {
  const currency = (params.currency || 'USD').toUpperCase();
  const initialBalance = params.initialBalance ?? (params.isDemo ? 1000 : 0);
  const pool = getPool();

  if (pool) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO hd_users (id, external_user_id, username, currency, is_demo)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO UPDATE SET username = EXCLUDED.username, updated_at = NOW()`,
        [params.userId, params.externalUserId ?? null, params.username.slice(0, 64), currency, Boolean(params.isDemo)]
      );
      await client.query(
        `INSERT INTO hd_wallets (user_id, currency, balance)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, currency) DO NOTHING`,
        [params.userId, currency, initialBalance]
      );
      const wRes = await client.query<{ user_id: string; currency: string; balance: string }>(
        `SELECT user_id, currency, balance FROM hd_wallets WHERE user_id = $1 AND currency = $2`,
        [params.userId, currency]
      );
      await client.query('COMMIT');
      const row = wRes.rows[0];
      return { userId: row.user_id, currency: row.currency, balance: Number(row.balance) };
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('Neon ensureUserAndWallet failed:', err);
      throw new Error('Wallet initialization failed', { cause: err });
    } finally {
      client.release();
    }
  }

  if (!memUsers.has(params.userId)) {
    memUsers.set(params.userId, {
      id: params.userId,
      username: params.username.slice(0, 64),
      currency,
      isDemo: Boolean(params.isDemo),
    });
  }
  const key = walletKey(params.userId, currency);
  if (!memWallets.has(key)) {
    memWallets.set(key, { userId: params.userId, currency, balance: round8(initialBalance) });
  }
  return { ...memWallets.get(key)! };
}

export async function getWalletBalance(userId: string, currency = 'USD'): Promise<WalletRecord> {
  const curr = currency.toUpperCase();
  const pool = getPool();
  if (pool) {
    try {
      const res = await pool.query<{ user_id: string; currency: string; balance: string }>(
        `SELECT user_id, currency, balance FROM hd_wallets WHERE user_id = $1 AND currency = $2`,
        [userId, curr]
      );
      if (res.rows.length === 0) {
        return { userId, currency: curr, balance: 0 };
      }
      return { userId: res.rows[0].user_id, currency: res.rows[0].currency, balance: Number(res.rows[0].balance) };
    } catch (err) {
      console.error('Neon getWalletBalance failed:', err);
      throw new Error('Failed to load wallet balance', { cause: err });
    }
  }
  const rec = memWallets.get(walletKey(userId, curr));
  return rec ? { ...rec } : { userId, currency: curr, balance: 0 };
}

export async function getRecentLedger(userId: string, limit = 25): Promise<LedgerEntry[]> {
  const safeLimit = Math.max(1, Math.min(100, limit));
  const pool = getPool();
  if (pool) {
    try {
      const res = await pool.query(
        `SELECT id, user_id, currency, tx_type, amount, balance_before, balance_after, idempotency_key, round_id, created_at
         FROM hd_wallet_ledger
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT $2`,
        [userId, safeLimit]
      );
      return res.rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        currency: r.currency,
        txType: r.tx_type,
        amount: Number(r.amount),
        balanceBefore: Number(r.balance_before),
        balanceAfter: Number(r.balance_after),
        idempotencyKey: r.idempotency_key,
        roundId: r.round_id,
        createdAt: new Date(r.created_at).toISOString(),
      }));
    } catch (err) {
      console.error('Neon getRecentLedger failed:', err);
      throw new Error('Failed to load ledger history', { cause: err });
    }
  }
  return memLedger.filter((e) => e.userId === userId).slice(0, safeLimit);
}

/** Atomic debit inside PostgreSQL transaction with SELECT ... FOR UPDATE + idempotency key */
export async function atomicWalletAdjust(params: {
  userId: string;
  currency: string;
  txType: LedgerEntry['txType'];
  delta: number; // negative for debit, positive for credit
  idempotencyKey: string;
  roundId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<{ balance: number; duplicate: boolean }> {
  const curr = params.currency.toUpperCase();
  const delta = round8(params.delta);
  const pool = getPool();

  if (pool) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // Check idempotency key first
      const dupRes = await client.query<{ balance_after: string }>(
        `SELECT balance_after FROM hd_wallet_ledger WHERE idempotency_key = $1`,
        [params.idempotencyKey]
      );
      if (dupRes.rows.length > 0) {
        await client.query('COMMIT');
        return { balance: Number(dupRes.rows[0].balance_after), duplicate: true };
      }

      const lockRes = await client.query<{ balance: string }>(
        `SELECT balance FROM hd_wallets WHERE user_id = $1 AND currency = $2 FOR UPDATE`,
        [params.userId, curr]
      );
      if (lockRes.rows.length === 0) {
        await client.query('ROLLBACK');
        throw new Error('INSUFFICIENT_FUNDS');
      }
      const before = Number(lockRes.rows[0].balance);
      const after = round8(before + delta);
      if (after < 0) {
        await client.query('ROLLBACK');
        throw new Error('INSUFFICIENT_FUNDS');
      }

      await client.query(
        `UPDATE hd_wallets SET balance = $1, updated_at = NOW() WHERE user_id = $2 AND currency = $3`,
        [after, params.userId, curr]
      );
      await client.query(
        `INSERT INTO hd_wallet_ledger (id, user_id, currency, tx_type, amount, balance_before, balance_after, idempotency_key, round_id, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)`,
        [
          crypto.randomUUID(),
          params.userId,
          curr,
          params.txType,
          Math.abs(delta),
          before,
          after,
          params.idempotencyKey,
          params.roundId ?? null,
          JSON.stringify(params.metadata ?? {}),
        ]
      );
      await client.query('COMMIT');
      return { balance: after, duplicate: false };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      if (err instanceof Error && err.message === 'INSUFFICIENT_FUNDS') {
        throw err;
      }
      console.error('Neon atomicWalletAdjust failed:', err);
      throw new Error('Wallet transaction failed', { cause: err });
    } finally {
      client.release();
    }
  }

  if (memIdempotency.has(params.idempotencyKey)) {
    const existing = memLedger.find((e) => e.idempotencyKey === params.idempotencyKey);
    return { balance: existing?.balanceAfter ?? 0, duplicate: true };
  }
  const key = walletKey(params.userId, curr);
  const w = memWallets.get(key);
  if (!w) throw new Error('INSUFFICIENT_FUNDS');
  const before = w.balance;
  const after = round8(before + delta);
  if (after < 0) throw new Error('INSUFFICIENT_FUNDS');
  w.balance = after;
  memIdempotency.add(params.idempotencyKey);
  memLedger.unshift({
    id: crypto.randomUUID(),
    userId: params.userId,
    currency: curr,
    txType: params.txType,
    amount: Math.abs(delta),
    balanceBefore: before,
    balanceAfter: after,
    idempotencyKey: params.idempotencyKey,
    roundId: params.roundId ?? null,
    createdAt: new Date().toISOString(),
  });
  if (memLedger.length > 500) memLedger.pop();
  return { balance: after, duplicate: false };
}

export async function getOrCreateActiveSeed(userId: string): Promise<FairnessSeedRecord> {
  const pool = getPool();
  if (pool) {
    try {
      const existing = await pool.query(
        `SELECT id, user_id, server_seed, server_seed_hash, client_seed, nonce, active, created_at, revealed_at
         FROM hd_fairness_seeds
         WHERE user_id = $1 AND active = TRUE
         LIMIT 1`,
        [userId]
      );
      if (existing.rows.length > 0) {
        const r = existing.rows[0];
        return {
          id: r.id,
          userId: r.user_id,
          serverSeed: r.server_seed,
          serverSeedHash: r.server_seed_hash,
          clientSeed: r.client_seed,
          nonce: Number(r.nonce),
          active: r.active,
          createdAt: new Date(r.created_at).toISOString(),
          revealedAt: r.revealed_at ? new Date(r.revealed_at).toISOString() : null,
        };
      }
      const created = makeSeedPair(userId);
      await pool.query(
        `INSERT INTO hd_fairness_seeds (id, user_id, server_seed, server_seed_hash, client_seed, nonce, active)
         VALUES ($1, $2, $3, $4, $5, 0, TRUE)
         ON CONFLICT DO NOTHING`,
        [created.id, userId, created.serverSeed, created.serverSeedHash, created.clientSeed]
      );
      return getOrCreateActiveSeed(userId);
    } catch (err) {
      console.error('Neon getOrCreateActiveSeed failed:', err);
      throw new Error('Failed to load fairness seed', { cause: err });
    }
  }

  let list = memSeeds.get(userId);
  if (!list) {
    list = [];
    memSeeds.set(userId, list);
  }
  let active = list.find((s) => s.active);
  if (!active) {
    active = makeSeedPair(userId);
    list.unshift(active);
  }
  return { ...active };
}

export async function consumeNextNonce(userId: string): Promise<{ seed: FairnessSeedRecord; usedNonce: number }> {
  const pool = getPool();
  if (pool) {
    await getOrCreateActiveSeed(userId);
    try {
      const res = await pool.query(
        `UPDATE hd_fairness_seeds
         SET nonce = nonce + 1
         WHERE user_id = $1 AND active = TRUE
         RETURNING id, user_id, server_seed, server_seed_hash, client_seed, nonce, active, created_at, revealed_at`,
        [userId]
      );
      const r = res.rows[0];
      const newNonce = Number(r.nonce);
      return {
        seed: {
          id: r.id,
          userId: r.user_id,
          serverSeed: r.server_seed,
          serverSeedHash: r.server_seed_hash,
          clientSeed: r.client_seed,
          nonce: newNonce,
          active: r.active,
          createdAt: new Date(r.created_at).toISOString(),
          revealedAt: r.revealed_at ? new Date(r.revealed_at).toISOString() : null,
        },
        usedNonce: newNonce - 1,
      };
    } catch (err) {
      console.error('Neon consumeNextNonce failed:', err);
      throw new Error('Failed to advance fairness nonce', { cause: err });
    }
  }

  const active = await getOrCreateActiveSeed(userId);
  const list = memSeeds.get(userId)!;
  const target = list.find((s) => s.id === active.id)!;
  const usedNonce = target.nonce;
  target.nonce += 1;
  return { seed: { ...target }, usedNonce };
}

export async function updateClientSeed(userId: string, newClientSeed: string): Promise<FairnessSeedRecord> {
  const clean = newClientSeed.trim().slice(0, 64);
  if (!clean) throw new Error('INVALID_CLIENT_SEED');
  const pool = getPool();
  if (pool) {
    await getOrCreateActiveSeed(userId);
    try {
      const res = await pool.query(
        `UPDATE hd_fairness_seeds
         SET client_seed = $1
         WHERE user_id = $2 AND active = TRUE
         RETURNING id, user_id, server_seed, server_seed_hash, client_seed, nonce, active, created_at, revealed_at`,
        [clean, userId]
      );
      const r = res.rows[0];
      return {
        id: r.id,
        userId: r.user_id,
        serverSeed: r.server_seed,
        serverSeedHash: r.server_seed_hash,
        clientSeed: r.client_seed,
        nonce: Number(r.nonce),
        active: r.active,
        createdAt: new Date(r.created_at).toISOString(),
        revealedAt: null,
      };
    } catch (err) {
      console.error('Neon updateClientSeed failed:', err);
      throw new Error('Failed to update client seed', { cause: err });
    }
  }

  await getOrCreateActiveSeed(userId);
  const target = memSeeds.get(userId)!.find((s) => s.active)!;
  target.clientSeed = clean;
  return { ...target };
}

export async function rotateServerSeed(userId: string, nextClientSeed?: string): Promise<{
  revealed: FairnessSeedRecord;
  active: FairnessSeedRecord;
}> {
  const current = await getOrCreateActiveSeed(userId);
  const fresh = makeSeedPair(userId, nextClientSeed || current.clientSeed);
  const revealedAt = new Date().toISOString();
  const pool = getPool();

  if (pool) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `UPDATE hd_fairness_seeds SET active = FALSE, revealed_at = NOW() WHERE id = $1`,
        [current.id]
      );
      await client.query(
        `INSERT INTO hd_fairness_seeds (id, user_id, server_seed, server_seed_hash, client_seed, nonce, active)
         VALUES ($1, $2, $3, $4, $5, 0, TRUE)`,
        [fresh.id, userId, fresh.serverSeed, fresh.serverSeedHash, fresh.clientSeed]
      );
      await client.query('COMMIT');
      return {
        revealed: { ...current, active: false, revealedAt },
        active: fresh,
      };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('Neon rotateServerSeed failed:', err);
      throw new Error('Failed to rotate server seed', { cause: err });
    } finally {
      client.release();
    }
  }

  const list = memSeeds.get(userId)!;
  const target = list.find((s) => s.id === current.id)!;
  target.active = false;
  target.revealedAt = revealedAt;
  list.unshift(fresh);
  return { revealed: { ...target }, active: { ...fresh } };
}

export async function getRevealedSeeds(userId: string, limit = 15): Promise<FairnessSeedRecord[]> {
  const safeLimit = Math.max(1, Math.min(50, limit));
  const pool = getPool();
  if (pool) {
    try {
      const res = await pool.query(
        `SELECT id, user_id, server_seed, server_seed_hash, client_seed, nonce, active, created_at, revealed_at
         FROM hd_fairness_seeds
         WHERE user_id = $1 AND active = FALSE
         ORDER BY revealed_at DESC
         LIMIT $2`,
        [userId, safeLimit]
      );
      return res.rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        serverSeed: r.server_seed,
        serverSeedHash: r.server_seed_hash,
        clientSeed: r.client_seed,
        nonce: Number(r.nonce),
        active: r.active,
        createdAt: new Date(r.created_at).toISOString(),
        revealedAt: r.revealed_at ? new Date(r.revealed_at).toISOString() : null,
      }));
    } catch (err) {
      console.error('Neon getRevealedSeeds failed:', err);
      throw new Error('Failed to load revealed seeds', { cause: err });
    }
  }

  return (memSeeds.get(userId) || []).filter((s) => !s.active).slice(0, safeLimit);
}

export async function recordGameRound(round: GameRoundRecord): Promise<void> {
  const pool = getPool();
  if (pool) {
    try {
      await pool.query(
        `INSERT INTO hd_game_rounds (
          id, user_id, game_id, currency, bet_amount, payout_amount, multiplier,
          seed_id, server_seed_hash, client_seed, nonce, hmac_hex,
          params_json, outcome_json, status, idempotency_key
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12,
          $13::jsonb, $14::jsonb, $15, $16
        ) ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          round.id,
          round.userId,
          round.gameId,
          round.currency,
          round.betAmount,
          round.payoutAmount,
          round.multiplier,
          round.seedId,
          round.serverSeedHash,
          round.clientSeed,
          round.nonce,
          round.hmacHex,
          JSON.stringify(round.params),
          JSON.stringify(round.outcome),
          round.status,
          round.idempotencyKey,
        ]
      );
      return;
    } catch (err) {
      console.error('Neon recordGameRound failed:', err);
      throw new Error('Failed to save game round', { cause: err });
    }
  }

  memRounds.set(round.id, round);
}

export async function getRecentRounds(userId: string, limit = 30): Promise<GameRoundRecord[]> {
  const safeLimit = Math.max(1, Math.min(100, limit));
  const pool = getPool();
  if (pool) {
    try {
      const res = await pool.query(
        `SELECT id, user_id, game_id, currency, bet_amount, payout_amount, multiplier,
                seed_id, server_seed_hash, client_seed, nonce, hmac_hex,
                params_json, outcome_json, status, idempotency_key, created_at
         FROM hd_game_rounds
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT $2`,
        [userId, safeLimit]
      );
      return res.rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        gameId: r.game_id,
        currency: r.currency,
        betAmount: Number(r.bet_amount),
        payoutAmount: Number(r.payout_amount),
        multiplier: Number(r.multiplier),
        seedId: r.seed_id,
        serverSeedHash: r.server_seed_hash,
        clientSeed: r.client_seed,
        nonce: Number(r.nonce),
        hmacHex: r.hmac_hex,
        params: r.params_json ?? {},
        outcome: r.outcome_json ?? {},
        status: r.status,
        idempotencyKey: r.idempotency_key,
        createdAt: new Date(r.created_at).toISOString(),
      }));
    } catch (err) {
      console.error('Neon getRecentRounds failed:', err);
      throw new Error('Failed to load game rounds', { cause: err });
    }
  }

  return Array.from(memRounds.values())
    .filter((r) => r.userId === userId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, safeLimit);
}

export async function getRoundByIdempotencyKey(
  userId: string,
  idempotencyKey: string
): Promise<GameRoundRecord | null> {
  const pool = getPool();
  if (pool) {
    try {
      const res = await pool.query(
        `SELECT id, user_id, game_id, currency, bet_amount, payout_amount, multiplier,
                seed_id, server_seed_hash, client_seed, nonce, hmac_hex,
                params_json, outcome_json, status, idempotency_key, created_at
         FROM hd_game_rounds
         WHERE user_id = $1 AND idempotency_key = $2
         LIMIT 1`,
        [userId, idempotencyKey]
      );
      if (res.rows.length === 0) return null;
      const r = res.rows[0];
      return {
        id: r.id,
        userId: r.user_id,
        gameId: r.game_id,
        currency: r.currency,
        betAmount: Number(r.bet_amount),
        payoutAmount: Number(r.payout_amount),
        multiplier: Number(r.multiplier),
        seedId: r.seed_id,
        serverSeedHash: r.server_seed_hash,
        clientSeed: r.client_seed,
        nonce: Number(r.nonce),
        hmacHex: r.hmac_hex,
        params: r.params_json ?? {},
        outcome: r.outcome_json ?? {},
        status: r.status,
        idempotencyKey: r.idempotency_key,
        createdAt: new Date(r.created_at).toISOString(),
      };
    } catch (err) {
      console.error('Neon getRoundByIdempotencyKey failed:', err);
      return null;
    }
  }

  for (const r of memRounds.values()) {
    if (r.userId === userId && r.idempotencyKey === idempotencyKey) return r;
  }
  return null;
}
