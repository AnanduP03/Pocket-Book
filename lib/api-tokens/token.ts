import "server-only";
import { randomBytes, createHash } from "node:crypto";

/**
 * Personal Access Token generation + hashing.
 *
 * Tokens are high-entropy random secrets, so we hash them with a fast
 * unsalted SHA-256 (NOT bcrypt): the digest is stored in a unique-indexed
 * column and looked up in O(1) on every API request. bcrypt's per-row salt
 * would make that lookup impossible.
 */

const TOKEN_PREFIX = "pb_";
const TOKEN_BYTES = 32; // 256 bits of entropy
const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

function toBase62(buf: Buffer): string {
  let num = BigInt("0x" + buf.toString("hex"));
  if (num === 0n) return "0";
  const base = 62n;
  let out = "";
  while (num > 0n) {
    out = BASE62[Number(num % base)] + out;
    num /= base;
  }
  return out;
}

export type GeneratedToken = {
  /** Plaintext token — shown to the user exactly once, never persisted. */
  raw: string;
  /** SHA-256 hex digest — what we store and look up by. */
  hash: string;
  /** Last 4 chars, stored for a masked display hint. */
  last4: string;
};

export function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export function generateToken(): GeneratedToken {
  const raw = TOKEN_PREFIX + toBase62(randomBytes(TOKEN_BYTES));
  return { raw, hash: hashToken(raw), last4: raw.slice(-4) };
}
