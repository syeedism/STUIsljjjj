# HourDrop Studio — Real-Money Crypto Casino & Neon PostgreSQL Integration Guide

HourDrop Studio ships all 8 games with a server-authoritative **HMAC-SHA256 Provably Fair engine**, an atomic **Neon PostgreSQL wallet ledger**, and an optional **seamless host wallet webhook bridge** designed for deployment on **Render** and embedding inside `hourdrop.online`.

---

## 1. Included Games (`gameId`)

| `gameId` | Title | Engine |
|---|---|---|
| `iron-megaways` | Iron Verdict | 6-reel dynamic Megaways + top tracker + Avalanche |
| `solar-hive` | Solar Hive | 19-tile hexagonal cluster honeycomb |
| `vault-breaker` | Vault Breaker | 5×3 Hold & Win Cash Vault |
| `forge-reactor` | Forge Reactor | 7×7 Mega-Cluster + Reactor Charge |
| `neon-drum` | Neon Drum | 3×3 Arcade Stepper + Multiplier Drum |
| `golden-keno` | Golden Keno | 20/30/40/50/60/70 tiles + Golden Bonus Ball |
| `snakes-ladders` | Snakes & Ladders | 10×10 board, Classic/Viper/Inferno, Shields & Cash Out |
| `ludo-arena` | Ludo Arena | 15×15 board with real-time WebSocket multiplayer (`/ws/ludo`) |

---

## 2. Neon PostgreSQL Setup on Render

1. Create a **Neon PostgreSQL** project and copy the pooled connection string (`sslmode=require`).
2. In your **Render Web Service**, configure these Environment Variables:
   - `DATABASE_URL` — Neon PostgreSQL connection string (`postgresql://...neon.tech/neondb?sslmode=require`)
   - `CASINO_JWT_SECRET` — Strong random string (e.g. `openssl rand -hex 32`)
   - `WALLET_WEBHOOK_SECRET` — Shared HMAC-SHA256 secret between `hourdrop.online` and this service
   - `WALLET_WEBHOOK_URL` — *(Optional)* Seamless wallet webhook endpoint on your main casino backend
   - `ALLOWED_ORIGINS` — Comma-separated allowlist (e.g. `https://hourdrop.online,https://www.hourdrop.online`)
   - `MIN_BET` — Minimum wager (`0.1`)
   - `MAX_BET` — Maximum wager (`10000`)
3. Run the idempotent schema migration once (also configured automatically via `preDeployCommand` in `render.yaml`):
   ```bash
   npm run db:migrate
   ```
   This creates:
   - `hd_users` — Host user mapping (`external_user_id`, currency)
   - `hd_wallets` — `NUMERIC(20,8)` balances with `CHECK (balance >= 0)`
   - `hd_wallet_ledger` — Double-entry ledger with `idempotency_key UNIQUE`
   - `hd_fairness_seeds` — Committed server seed hash, client seed, nonce, revealed seed
   - `hd_game_rounds` — Permanent round proof records for every game
   - `hd_ludo_rooms` — Multiplayer room snapshot metadata

---

## 3. Launching a Real-Money Player Session

Your main crypto casino backend creates a signed launch request to:

`POST https://<your-render-service>.onrender.com/api/v1/session/launch`

**Headers:**
- `Content-Type: application/json`
- `X-HourDrop-Signature: sha256=<hex HMAC-SHA256 of raw request body using WALLET_WEBHOOK_SECRET>`

**Body:**
```json
{
  "userId": "user_98421",
  "username": "CryptoKing",
  "currency": "USDT",
  "balance": 250.00
}
```

**Response:**
```json
{
  "token": "<bearer-session-token>",
  "currency": "USDT",
  "balance": 250.00
}
```

### Embedding in `hourdrop.online`
Open the game in an iframe (or redirect) passing the session token and optional target game / Ludo room:
```html
<iframe
  src="https://<your-render-service>.onrender.com/?game=iron-megaways&token=<bearer-session-token>"
  allow="autoplay; fullscreen"
  style="width:100%;height:100vh;border:0;"
></iframe>
```
- The client reads `?token=...`, immediately removes it from the browser address bar via `history.replaceState`, and keeps the token strictly in JS memory (never `localStorage` or `sessionStorage`).
- For multiplayer Ludo invites, append `&room=ABCD`.

---

## 4. Seamless Host Wallet Webhook Contract (Optional)

If `WALLET_WEBHOOK_URL` is configured, HourDrop Studio calls your main wallet server instead of relying solely on the local Neon wallet balance.

Every POST request includes:
- `Content-Type: application/json`
- `X-HourDrop-Signature: <hex HMAC-SHA256 of raw JSON body using WALLET_WEBHOOK_SECRET>`

**Payload:**
```json
{
  "action": "debit",
  "externalUserId": "user_98421",
  "currency": "USDT",
  "amount": 10.00,
  "roundId": "uuid",
  "gameId": "golden-keno",
  "idempotencyKey": "uuid"
}
```
Supported `action` values: `balance`, `debit`, `credit`, `refund`.

**Expected JSON Response (`200 OK`):**
```json
{ "ok": true, "balance": 240.00 }
```
If your webhook returns `ok: false` or HTTP `4xx/5xx`, the bet is rejected (or refunded automatically on execution failure). All webhook URLs must use HTTPS public hosts in production (private/loopback/metadata IPs are rejected).

---

## 5. REST API Reference (`/api/v1`)

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/health` | Public | Health check, storage mode (`neon-postgres` / `memory-preview`), wallet mode |
| `GET` | `/api/v1/meta` | Public | Supported games, bet limits, algorithm metadata |
| `POST` | `/api/v1/session/demo` | Public | Create a free-play demo session |
| `POST` | `/api/v1/session/launch` | HMAC header | Create a real-money player session |
| `GET` | `/api/v1/wallet` | Bearer | Fetch balance and recent ledger entries |
| `POST` | `/api/v1/bet` | Bearer | Execute an atomic provably fair bet with `idempotencyKey` |
| `GET` | `/api/v1/fairness` | Bearer | Fetch active `serverSeedHash`, `clientSeed`, `nonce` |
| `POST` | `/api/v1/fairness/client-seed` | Bearer | Update player `clientSeed` |
| `POST` | `/api/v1/fairness/rotate` | Bearer | Reveal previous `serverSeed` & commit a new pair |
| `POST` | `/api/v1/fairness/verify` | Public | Re-verify any past round deterministically |
| `GET` | `/api/v1/rounds` | Bearer | Fetch past rounds with fairness proofs |

**`POST /api/v1/bet` example:**
```json
{
  "gameId": "golden-keno",
  "amount": 5.00,
  "idempotencyKey": "unique-request-uuid",
  "params": { "boardSize": 40, "mode": "bonus", "picks": [3, 7, 12, 18, 25, 33] }
}
```
Retrying with the same `idempotencyKey` safely returns the original settled round with `"idempotentReplay": true` and never double-debits or consumes another nonce.

---

## 6. Independent Provably Fair Verification

Every bet outcome across all 8 games is derived from a deterministic byte stream:

```text
digest(cursor) = HMAC_SHA256(key = serverSeed, message = "${clientSeed}:${nonce}:${cursor}")
```

1. **Before betting**, the server commits `serverSeedHash = SHA256(serverSeed)`.
2. **After rotating seeds** (via the in-app **Provably Fair** modal or `POST /api/v1/fairness/rotate`), the server reveals the plaintext `serverSeed`.
3. Anyone can verify:
   - `SHA256(serverSeed) === serverSeedHash`
   - Re-running `POST /api/v1/fairness/verify` with `{ serverSeed, clientSeed, nonce, gameId, params }` reproduces the exact dice/tiles/reel stops and payout multiplier.
