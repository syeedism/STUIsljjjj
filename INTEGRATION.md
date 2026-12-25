# HourDrop Studio — Stateless Game Provider & Multi-Operator API Guide

HourDrop Studio operates as a **standalone Game Provider** with **zero database required**:
- **Direct visitors** land in pure in-memory **Demo Mode** (no database setup needed).
- **Authorized mother casinos** connect via API key + HMAC-SHA256 signature (`/api/v1/provider/*`) and bind their own **wallet**, **provably fair engine**, and **database**.
- While a mother casino session is connected, every bet, seed, balance check, and round record stays **strictly locked** to that mother casino's API and pauses cleanly (never switching to demo balance) if disconnected or revoked.

---

## 0. Multi-Operator Provider Endpoints

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/provider/games` | Public | Complete catalog of all 9 games, launch URL & SDK metadata |
| `POST` | `/api/v1/provider/handshake` | `X-HourDrop-API-Key` + HMAC v2 | Verify authority & test two-way callback reachability before launching players |
| `POST` | `/api/v1/provider/session/launch` | `X-HourDrop-API-Key` + HMAC v2 | Launch a locked real-money session bound to the mother site's wallet, fairness & DB |

**Authorizing Mother Casinos (Zero DB):**
- **Live (Admin Console):** Open **Admin → Operators**, enter the mother casino name, HTTPS callback base URL, allowed website origins, and scope checkboxes (`Wallet`, `Fairness`, `Database`), then click **Issue API Key**. Copy the one-time API Secret.
- **Permanent on Render:** Set `PROVIDER_OPERATORS_JSON` as a JSON array of operators in Render Environment Variables (see `.env.example`). No `DATABASE_URL` needed!

**Required Launch Headers:**
- `X-HourDrop-API-Key: <operator-api-key>`
- `X-HourDrop-Signature-V2: t=<unix_ms>,v1=<HMAC_SHA256(apiSecret, timestamp + "." + rawBody)>`

**Launch Body (`POST /api/v1/provider/session/launch`):**
```json
{
  "userId": "player_42",
  "username": "CryptoKing",
  "currency": "USDT",
  "gameId": "iron-megaways",
  "callbackBaseUrl": "https://mother-casino.com/api/hourdrop",
  "permissions": { "wallet": true, "fairness": true, "database": true }
}
```
Response returns `{ token, launchUrl, sessionMode: "provider", strictHostOnly: true, operatorName, balance, scopes, modes }`.

---

## 0b. HourDrop live engine (`/api/v1/live/*`)

hourdrop.online plays every slot package in `src/slots` through this engine, so a new slot shows up for HourDrop-wallet players as soon as the studio is deployed.

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/v1/live/games` | `{ games: [{ id, title, maxWin, rtp, gridLabel }] }`, built from `GUIDE_SLOT_IDS` |
| `POST` | `/api/v1/live/evaluate` | `{ gameId, roundHex, clientSeed, nonce }` → `{ gameId, multiplier, maxWin, round }` |

`roundHex` is HourDrop's `HMAC_SHA256(serverSeed, clientSeed + ":" + nonce + ":0")`. The round is played from `createSeededRng(roundHex, clientSeed, nonce)`, so it can be replayed by anyone once the seed is revealed, and the studio never sees the server seed. HourDrop keeps the wallet, limits and bet records. Set `LIVE_ENGINE_SECRET` here and `STUDIO_ENGINE_SECRET` on HourDrop to the same value to require a signed `X-HourDrop-Signature-V2` on evaluate calls.

---

## 1. Included Games (`gameId`)

| `gameId` | Title | Engine |
|---|---|---|
| `iron-megaways` | Iron Verdict | 6-reel dynamic Megaways + top tracker + Avalanche |
| `solar-hive` | Solar Hive | 19-tile hexagonal cluster honeycomb |
| `vault-breaker` | Vault Breaker | 5×3 Hold & Win Cash Vault |
| `forge-reactor` | Forge Reactor | 7×7 Mega-Cluster + Reactor Charge |
| `neon-drum` | Neon Drum | 3×3 Arcade Stepper + Multiplier Drum |
| `spore-canopy` | Spore Canopy | 5×5 cascading clusters + spreading wilds |
| `abyssal-vault` | Abyssal Vault | 6×5 clusters + sticky wilds + multiplier wheel |
| `duskwind-lanterns` | Duskwind Lanterns | 5×4 1024 ways + rising multiplier wilds + drift free spins |
| `reefline-rush` | Reefline Rush | 6 shifting reels, up to 117,649 ways + tumbles + rising multiplier free spins |
| `frostvein-ways` | Frostvein Ways | 6 shifting reels, up to 117,649 ways + multiplying ice wilds + growing reels |
| `brassbell-vault` | Brassbell Vault | 5×3 20 lines + Hold and Win with Mini/Minor/Major/Grand + doubling bell |
| `emberforge-coins` | Emberforge Coins | 5×3 243 ways + Forge Respins that grow to 5×6 + collecting crucibles |
| `starfall-spire` | Starfall Spire | 6×5 pays anywhere + tumbles + nova multipliers that grow in free spins |
| `golden-keno` | Golden Keno | 20/30/40/50/60/70 tiles + Golden Bonus Ball |
| `snakes-ladders` | Snakes & Ladders | 10×10 board, Classic/Viper/Inferno, Shields & Cash Out |
| `ludo-arena` | Ludo Arena | 15×15 board with real-time WebSocket multiplayer (`/ws/ludo`) |
| `poker-arena` | Phenom Poker Room | Multi-table Texas Hold'em + MTT Tournaments (`/ws/poker`) |

---

## 2. Optional Local Database (Only if NOT Running Pure Provider Mode)

`DATABASE_URL` is **completely optional**. If you ever want local round storage on this server instead of delegating to mother casinos, create a Neon PostgreSQL database and run `npm run db:migrate`. Otherwise, leave `DATABASE_URL` blank on Render and use:
   - `CASINO_JWT_SECRET` — Strong random string (e.g. `openssl rand -hex 32`)
   - `PROVIDER_OPERATORS_JSON` — JSON array of authorized mother casino operators (permanent across deploys)
   - `ADMIN_USERNAME` / `ADMIN_PASSWORD_HASH` — Salted `scrypt` admin console credentials
   - `ALLOWED_ORIGINS` — Optional comma-separated global CORS allowlist (each operator also brings its own allowed origins)
   - `MIN_BET` / `MAX_BET` — Stake boundaries (`0.1` / `10000`)

---

## 3. Launching a Real-Money Player Session

Your main crypto casino backend creates a signed launch request to:

`POST https://<your-render-service>.onrender.com/api/v1/session/launch`

**Headers:**
- `Content-Type: application/json`
- `X-HourDrop-Signature-V2: t=<ms>,v1=<hex HMAC_SHA256(secret, timestamp + "." + rawBody)>` *(recommended)* or `X-HourDrop-Signature: sha256=<hex HMAC_SHA256(secret, rawBody)>`

**Body:**
```json
{
  "userId": "user_98421",
  "username": "CryptoKing",
  "currency": "USDT",
  "balance": 250.00,
  "permissions": {
    "wallet": true,
    "fairness": true,
    "database": true
  }
}
```

**Response:**
```json
{
  "token": "<bearer-session-token>",
  "currency": "USDT",
  "balance": 250.00,
  "scopes": { "wallet": true, "fairness": true, "database": true },
  "modes": { "wallet": "host", "fairness": "host", "database": "host" }
}
```

### Embedding with the Drop-In JavaScript SDK (`hourdrop-sdk.js`)
```html
<script src="https://<your-render-service>.onrender.com/hourdrop-sdk.js"></script>
<div id="hourdrop-game" style="width:100%;height:720px;"></div>
<script>
  HourDropSDK.mount({
    container: '#hourdrop-game',
    baseUrl: 'https://<your-render-service>.onrender.com',
    game: 'iron-megaways',
    token: '<bearer-session-token>',
    onBalanceUpdate: (data) => console.log('Balance:', data.balance),
    onSpinResult: (data) => console.log('Round settled:', data)
  });
</script>
```
- The client reads `?token=...`, immediately removes it from the browser address bar via `history.replaceState`, and keeps the token strictly in JS memory (never `localStorage` or `sessionStorage`).
- For multiplayer Ludo invites, pass `room: 'ABCD'`.

---

## 4. Universal Mother-Site Bridge Contract (`/handshake`, `/wallet`, `/fairness`, `/database`)

When `HOST_CASINO_API_URL` and `HOST_CASINO_SECRET` are configured, HourDrop Studio checks which subsystems your mother website permits and automatically delegates ONLY those subsystems. Every outgoing POST request is signed with:
- `X-HourDrop-Timestamp: <unix_ms>`
- `X-HourDrop-Signature-V2: t=<unix_ms>,v1=<HMAC_SHA256(secret, timestamp + "." + rawBody)>`
- `X-HourDrop-Signature: sha256=<HMAC_SHA256(secret, rawBody)>`
- `Idempotency-Key: <unique-key>`

### Minimal Express Reference Adapter on Your Mother Casino Server

```js
import crypto from 'node:crypto';
import express from 'express';

const router = express.Router();
const SECRET = process.env.HOST_CASINO_SECRET;

function verifyBridgeSignature(req, res, next) {
  const sigV2 = req.get('X-HourDrop-Signature-V2') || '';
  const parts = Object.fromEntries(sigV2.split(',').map((kv) => kv.split('=')));
  const ts = Number(parts.t);
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 5 * 60_000) {
    return res.status(401).json({ ok: false, error: 'Stale signature' });
  }
  const expected = crypto.createHmac('sha256', SECRET).update(`${ts}.${req.rawBody}`).digest('hex');
  const a = Buffer.from(parts.v1 || '', 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ ok: false, error: 'Invalid signature' });
  }
  next();
}

// 1. Permission handshake (toggle any scope to false to keep it local on HourDrop)
router.post('/handshake', verifyBridgeSignature, (req, res) => {
  res.json({
    permitted: true,
    siteName: 'My Mother Casino',
    scopes: { wallet: true, fairness: true, database: true },
  });
});

// 2. Seamless wallet actions: balance | debit | credit | refund
router.post('/wallet', verifyBridgeSignature, async (req, res) => {
  const { action, externalUserId, currency, amount, idempotencyKey, roundId, gameId } = req.body;
  // Use DB transaction + UNIQUE(idempotencyKey) in your casino DB:
  // If insufficient funds on debit, return HTTP 402: { ok: false, error: 'INSUFFICIENT_FUNDS' }
  res.json({ ok: true, balance: 240.00 });
});

// 3. Provably fair actions: get_seed | update_client_seed | rotate_seed | consume_seed
// On consume_seed, return EITHER `serverSeed` (so HourDrop verifies & evaluates identically)
// OR `randomFloats: number[]` in [0, 1) if your site keeps its serverSeed strictly private.
router.post('/fairness', verifyBridgeSignature, async (req, res) => {
  const { action, externalUserId, clientSeed } = req.body;
  if (action === 'consume_seed') {
    return res.json({
      ok: true,
      seedId: 'seed_1',
      serverSeed: '<active-server-seed>',
      serverSeedHash: '<sha256-of-server-seed>',
      clientSeed: '<player-client-seed>',
      nonce: 42,
    });
  }
  res.json({
    ok: true,
    active: { id: 'seed_1', serverSeedHash: '<sha256>', clientSeed: clientSeed || 'default', nonce: 42 },
    revealed: [],
  });
});

// 4. Database round persistence: record_round | get_rounds
router.post('/database', verifyBridgeSignature, async (req, res) => {
  const { action, externalUserId, round, limit } = req.body;
  if (action === 'record_round') {
    // INSERT round proof record with idempotencyKey UNIQUE
    return res.json({ ok: true });
  }
  res.json({ ok: true, rounds: [] });
});
```

---

## 5. REST API Reference (`/api/v1`)

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/health` | Public | Health check, storage mode, wallet mode & active bridge modes |
| `GET` | `/api/v1/bridge/manifest` | Public | Self-describing portable integration contract & scopes |
| `GET` | `/api/v1/bridge/status` | Public | Read-only live bridge status (`host` vs `local`, zero secrets) |
| `GET` | `/api/v1/meta` | Public | Supported games, bet limits, algorithm metadata |
| `POST` | `/api/v1/session/demo` | Public | Create a free-play demo session |
| `POST` | `/api/v1/session/launch` | HMAC header | Create a real-money player session with optional `permissions` |
| `GET` | `/api/v1/wallet` | Bearer | Fetch balance (mother site or local) and ledger entries |
| `POST` | `/api/v1/bet` | Bearer | Execute an atomic provably fair bet with `idempotencyKey` |
| `GET` | `/api/v1/fairness` | Bearer | Fetch active `serverSeedHash`, `clientSeed`, `nonce` |
| `POST` | `/api/v1/fairness/client-seed` | Bearer | Update player `clientSeed` |
| `POST` | `/api/v1/fairness/rotate` | Bearer | Reveal previous `serverSeed` & commit a new pair |
| `POST` | `/api/v1/fairness/verify` | Public | Re-verify any past round deterministically |
| `GET` | `/api/v1/rounds` | Bearer | Fetch past rounds (mother site DB or local) |
| `GET` | `/api/v1/admin/bridge` | Admin Bearer | Inspect bridge status & manifest inside Admin Console |
| `POST` | `/api/v1/admin/bridge/handshake` | Admin Bearer | Re-run live permission handshake with the mother site |

Idempotency keys are scoped to the player. Retrying `POST /api/v1/bet` with the key of a settled round returns that round with `"idempotentReplay": true` without a new debit (without a local or host round store, this replay memory is in-process and is lost on restart). A retry of a bet that was refunded runs as a new bet with new wallet keys. Your wallet endpoint **must** dedupe on `idempotencyKey`, because a failed payout is retried with the same key.

`/api/v1/bet` accepts base-game spins and keno only: client-sent bonus flags and multipliers are ignored, and `snakes-ladders` / `ludo-arena` bets are rejected until the server tracks their game state. All external webhook URLs must use public HTTPS endpoints in production (private/loopback/metadata IPs are blocked).

---

## 6. Independent Provably Fair Verification

Every bet outcome across all games (when evaluated with a seed) is derived from a deterministic byte stream:

```text
digest(cursor) = HMAC_SHA256(key = serverSeed, message = "${clientSeed}:${nonce}:${cursor}")
```

1. **Before betting**, the server commits `serverSeedHash = SHA256(serverSeed)`.
2. **After rotating seeds** (via the in-app **Provably Fair** modal or `POST /api/v1/fairness/rotate`), the server reveals the plaintext `serverSeed`.
3. Anyone can verify:
   - `SHA256(serverSeed) === serverSeedHash`
   - Re-running `POST /api/v1/fairness/verify` with `{ serverSeed, clientSeed, nonce, gameId, params }` reproduces the exact dice/tiles/reel stops and payout multiplier.
