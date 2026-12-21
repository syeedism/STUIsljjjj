import crypto from 'node:crypto';

export function generateServerSeed(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function hmacSha256Hex(secretKey: string, message: string): string {
  return crypto.createHmac('sha256', secretKey).update(message).digest('hex');
}

/**
 * Deterministic HMAC-SHA256 byte-stream PRNG.
 * Every call returns a uniform float in [0, 1) derived strictly from:
 *   HMAC-SHA256(serverSeed, `${clientSeed}:${nonce}:${cursor}`)
 * Reproducible identically in browser Web Crypto and Node.js.
 */
export function createSeededRng(serverSeed: string, clientSeed: string, nonce: number): {
  next: () => number;
  firstHmacHex: string;
} {
  let cursor = 0;
  let offset = 0;
  let currentBuf: Buffer = crypto
    .createHmac('sha256', serverSeed)
    .update(`${clientSeed}:${nonce}:0`)
    .digest();
  const firstHmacHex = currentBuf.toString('hex');

  const next = (): number => {
    if (offset + 4 > currentBuf.length) {
      cursor += 1;
      offset = 0;
      currentBuf = crypto
        .createHmac('sha256', serverSeed)
        .update(`${clientSeed}:${nonce}:${cursor}`)
        .digest();
    }
    const intVal = currentBuf.readUInt32BE(offset);
    offset += 4;
    return intVal / 0x100000000;
  };

  return { next, firstHmacHex };
}

/**
 * Standard 1..6 dice value mapped strictly from HMAC-SHA256(serverSeed, `${clientSeed}:${nonce}`).
 */
export function computeFairDice(serverSeed: string, clientSeed: string, nonce: number): {
  hmacHex: string;
  diceValue: number;
} {
  const hmacHex = hmacSha256Hex(serverSeed, `${clientSeed}:${nonce}`);
  const intVal = parseInt(hmacHex.slice(0, 8), 16);
  return { hmacHex, diceValue: (intVal % 6) + 1 };
}

export function verifyCommitment(serverSeed: string, expectedHash: string): boolean {
  const actual = sha256Hex(serverSeed);
  const aBuf = Buffer.from(actual, 'hex');
  const bBuf = Buffer.from(expectedHash, 'hex');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}
