/**
 * Web-Standard Cryptography & Auth Validation Helpers (Zero Node Built-ins)
 * Works identically in Node.js (Express) and Cloudflare Workers (Edge).
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function normalizeUsername(raw: unknown): string {
  return String(raw ?? "").trim().toLowerCase();
}

export function normalizeEmail(raw: unknown): string {
  return String(raw ?? "").trim().toLowerCase();
}

/**
 * Standard global username validation for new signups: 3-32 chars [a-zA-Z0-9_-]
 */
export function isValidUsername(username: string): boolean {
  return /^[a-zA-Z0-9_-]{3,32}$/.test(username);
}

/**
 * Login username identifier validation (accepts legacy 2-char accounts as well as standard 3-32 char usernames)
 */
export function isValidLoginUsername(username: string): boolean {
  return /^[a-zA-Z0-9_-]{2,32}$/.test(username);
}

export function isValidEmail(email: string): boolean {
  if (!email || email.length > 120) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(b64Url: string): Uint8Array | null {
  try {
    const padLen = (4 - (b64Url.length % 4)) % 4;
    const b64 = b64Url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLen);
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", textEncoder.encode(input));
  return toHex(new Uint8Array(digest));
}

const PBKDF2_ITERATIONS = 100000;

export async function hashPasswordPBKDF2(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(new Uint8Array(derived))}`;
}

export async function verifyPasswordAny(
  password: string,
  storedHash: string
): Promise<{ valid: boolean; needsUpgrade: boolean }> {
  if (!storedHash || !password) {
    return { valid: false, needsUpgrade: false };
  }

  if (storedHash.startsWith("pbkdf2_sha256$")) {
    const parts = storedHash.split("$");
    if (parts.length !== 4) return { valid: false, needsUpgrade: false };
    const iterations = Number(parts[1]);
    const salt = fromHex(parts[2]);
    const expected = fromHex(parts[3]);
    if (!salt || !expected || !Number.isFinite(iterations) || iterations < 10000) {
      return { valid: false, needsUpgrade: false };
    }
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      textEncoder.encode(password),
      { name: "PBKDF2" },
      false,
      ["deriveBits"]
    );
    const derived = new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          salt: salt as BufferSource,
          iterations,
          hash: "SHA-256",
        },
        keyMaterial,
        expected.length * 8
      )
    );
    return { valid: constantTimeEqual(derived, expected), needsUpgrade: false };
  }

  // Legacy SHA-256 format verification (upgrades cleanly to PBKDF2 on login)
  if (/^[0-9a-f]{64}$/i.test(storedHash)) {
    const legacyDigest = await sha256Hex(`milkypy:${password}`);
    const matches = constantTimeEqual(
      textEncoder.encode(legacyDigest.toLowerCase()),
      textEncoder.encode(storedHash.toLowerCase())
    );
    return { valid: matches, needsUpgrade: matches };
  }

  // Legacy local migration only
  const legacyMatch = storedHash === password;
  return { valid: legacyMatch, needsUpgrade: legacyMatch };
}

export interface SessionTokenPayload {
  sub: string;
  email?: string;
  iat: number;
  exp: number;
}

const DEFAULT_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

async function getHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signSessionToken(
  user: { sub: string; email?: string },
  secret: string,
  ttlMs: number = DEFAULT_SESSION_TTL_MS
): Promise<string> {
  const now = Date.now();
  const payload: SessionTokenPayload = {
    sub: user.sub,
    ...(user.email ? { email: user.email } : {}),
    iat: now,
    exp: now + ttlMs,
  };
  const payloadB64 = toBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const key = await getHmacKey(secret);
  const sig = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, textEncoder.encode(payloadB64))
  );
  return `${payloadB64}.${toBase64Url(sig)}`;
}

export async function verifySessionToken(
  token: string,
  secret: string
): Promise<SessionTokenPayload | null> {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const sigBytes = fromBase64Url(sigB64);
  if (!sigBytes) return null;

  const key = await getHmacKey(secret);
  const validSig = await crypto.subtle.verify(
    "HMAC",
    key,
    sigBytes as BufferSource,
    textEncoder.encode(payloadB64)
  );
  if (!validSig) return null;

  const payloadBytes = fromBase64Url(payloadB64);
  if (!payloadBytes) return null;

  try {
    const parsed = JSON.parse(textDecoder.decode(payloadBytes)) as SessionTokenPayload;
    if (!parsed || typeof parsed.sub !== "string" || typeof parsed.exp !== "number") {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function generateEphemeralSecret(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

export function extractBearerOrCookieToken(
  authHeader: string | null | undefined,
  cookieHeader: string | null | undefined,
  cookieName = "milkypy_session"
): string | null {
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  if (cookieHeader) {
    const pairs = cookieHeader.split(";");
    for (const pair of pairs) {
      const idx = pair.indexOf("=");
      if (idx === -1) continue;
      const k = pair.slice(0, idx).trim();
      if (k === cookieName) {
        const val = decodeURIComponent(pair.slice(idx + 1).trim());
        if (val) return val;
      }
    }
  }
  return null;
}

export function buildSessionCookieHeader(token: string, maxAgeSeconds = 2592000): string {
  return `milkypy_session=${encodeURIComponent(
    token
  )}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSeconds}`;
}

export function buildClearSessionCookieHeader(): string {
  return "milkypy_session=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0";
}
