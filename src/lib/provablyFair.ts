/**
 * Zero-dependency Web Crypto SHA-256 & HMAC-SHA256 Provably Fair engine.
 * Works identically in browsers (crypto.subtle) and Node 22+ (globalThis.crypto.subtle).
 */

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateRandomHex(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function hmacSha256Hex(secretKey: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(secretKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await globalThis.crypto.subtle.sign('HMAC', key, enc.encode(message));
  return bytesToHex(new Uint8Array(sig));
}

export interface ProvablyFairRoll {
  clientSeed: string;
  serverSeedHash: string;
  nonce: number;
  hmacHex: string;
  diceValue: number; // 1..6
  normalizedFloat: number; // [0, 1)
}

/**
 * Deterministic dice roll (1..6) derived strictly from HMAC-SHA256(serverSeed, `${clientSeed}:${nonce}`).
 */
export async function computeProvablyFairDice(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  serverSeedHash?: string
): Promise<ProvablyFairRoll> {
  const hash = serverSeedHash ?? (await sha256Hex(serverSeed));
  const hmacHex = await hmacSha256Hex(serverSeed, `${clientSeed}:${nonce}`);
  // Use first 8 hex chars (32 bits unsigned) for uniform mapping
  const intVal = parseInt(hmacHex.slice(0, 8), 16);
  const normalizedFloat = intVal / 0x100000000;
  const diceValue = (intVal % 6) + 1;
  return {
    clientSeed,
    serverSeedHash: hash,
    nonce,
    hmacHex,
    diceValue,
    normalizedFloat,
  };
}

/** Verify a revealed serverSeed against its previously committed hash and recompute the roll */
export async function verifyProvablyFairRoll(params: {
  serverSeed: string;
  expectedServerSeedHash: string;
  clientSeed: string;
  nonce: number;
  expectedDice: number;
}): Promise<{ hashValid: boolean; diceValid: boolean; computedDice: number; hmacHex: string }> {
  const actualHash = await sha256Hex(params.serverSeed);
  const hashValid = actualHash === params.expectedServerSeedHash;
  const roll = await computeProvablyFairDice(params.serverSeed, params.clientSeed, params.nonce, actualHash);
  return {
    hashValid,
    diceValid: roll.diceValue === params.expectedDice,
    computedDice: roll.diceValue,
    hmacHex: roll.hmacHex,
  };
}
