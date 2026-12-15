import type { NextRequest } from "next/server";

export const SESSION_COOKIE_NAME = "isdlab_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(input: string): Uint8Array | null {
  try {
    const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function getHmacKey(secret: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  // Derive a fixed-length key material for HMAC-SHA256
  const keyDigest = await crypto.subtle.digest("SHA-256", encoder.encode(`isdlab-auth:${secret}`));
  return crypto.subtle.importKey(
    "raw",
    keyDigest,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

/**
 * Constant-time password check using SHA-256 digests so lengths are never leaked.
 */
export async function verifyAdminPassword(inputPassword: string, expectedPassword: string): Promise<boolean> {
  if (!expectedPassword || !inputPassword) return false;
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(inputPassword)),
    crypto.subtle.digest("SHA-256", encoder.encode(expectedPassword)),
  ]);
  const viewA = new Uint8Array(a);
  const viewB = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < viewA.length; i++) {
    diff |= viewA[i] ^ viewB[i];
  }
  return diff === 0;
}

/**
 * Creates a signed stateless session token bound to the configured admin password.
 */
export async function createSessionToken(secret: string): Promise<string> {
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + SESSION_MAX_AGE_SECONDS;
  const nonceBytes = crypto.getRandomValues(new Uint8Array(16));
  const payload = JSON.stringify({
    iat: issuedAt,
    exp: expiresAt,
    nonce: toBase64Url(nonceBytes),
  });
  const payloadB64 = toBase64Url(new TextEncoder().encode(payload));
  const key = await getHmacKey(secret);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payloadB64));
  const sigB64 = toBase64Url(new Uint8Array(signature));
  return `${payloadB64}.${sigB64}`;
}

/**
 * Verifies the signed session token signature and expiration timestamp.
 */
export async function verifySessionToken(
  token: string | undefined,
  secret: string | undefined
): Promise<boolean> {
  if (!token || !secret) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [payloadB64, sigB64] = parts;
  const sigBytes = fromBase64Url(sigB64);
  const payloadBytes = fromBase64Url(payloadB64);
  if (!sigBytes || !payloadBytes) return false;

  try {
    const key = await getHmacKey(secret);
    const sigBuffer = new Uint8Array(sigBytes).buffer;
    const payloadBuffer = new TextEncoder().encode(payloadB64);
    const valid = await crypto.subtle.verify("HMAC", key, sigBuffer, payloadBuffer);
    if (!valid) return false;

    const decoded = JSON.parse(new TextDecoder().decode(payloadBytes)) as { exp?: number };
    if (typeof decoded.exp !== "number") return false;
    return decoded.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export function shouldUseSecureCookie(request: NextRequest): boolean {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const isHttps = forwardedProto === "https" || request.nextUrl.protocol === "https:";
  const host = request.nextUrl.hostname;
  const isLocalhost = host === "localhost" || host === "127.0.0.1" || host === "::1";
  return isHttps || (process.env.NODE_ENV === "production" && !isLocalhost);
}
