import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import { verifyWalletSignature } from "./growth-auth-crypto";

const SESSION_COOKIE = "vv_growth_session";
const SESSION_SECONDS = 60 * 60;
const CHALLENGE_SECONDS = 5 * 60;

type ChallengeRow = {
  nonce_hash: string;
  wallet: string;
  domain: string;
  origin: string;
  cluster: string;
  issued_at: string;
  expires_at: string;
  used_at: string | null;
};

type SessionRow = { wallet: string; expires_at: string };

function serviceConfig() {
  const url = process.env.SUPABASE_URL;
  const modernKey = process.env.SUPABASE_SECRET_KEY;
  const legacyKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const key = modernKey || legacyKey;
  const secret = process.env.VOUCHVAULT_SESSION_SECRET;
  const validModernKey = !!modernKey && modernKey.startsWith("sb_secret_");
  const validLegacyKey =
    !!legacyKey &&
    (() => {
      try {
        const payload = legacyKey.split(".")[1];
        return (
          JSON.parse(Buffer.from(payload, "base64url").toString("utf8"))
            .role === "service_role"
        );
      } catch {
        return false;
      }
    })();
  const placeholder =
    !secret ||
    /^(change[-_ ]?me|development|dev[-_ ]?secret|secret|your[-_ ].*|example|test)$/i.test(
      secret.trim(),
    );
  const entropyShape =
    !!secret &&
    Buffer.byteLength(secret, "utf8") >= 32 &&
    /[A-Z]/.test(secret) &&
    /[a-z]/.test(secret) &&
    /[0-9]/.test(secret) &&
    /[^A-Za-z0-9]/.test(secret);
  if (
    !url ||
    !key ||
    !(validModernKey || (!modernKey && validLegacyKey)) ||
    placeholder ||
    !entropyShape
  )
    throw new Error("Wallet authentication is not configured.");
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost")
    throw new Error("Supabase server URL must use HTTPS.");
  return { base: parsed, key, secret };
}

async function db<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { base, key } = serviceConfig();
  const url = new URL(path, `${base.origin}/rest/v1/`);
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok)
    throw new Error("Wallet authentication storage is unavailable.");
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const growthServerDb = db;

function bytea(hex: string) {
  return `\\x${hex}`;
}

function hmac(value: string, secret: string) {
  return createHmac("sha256", secret).update(value).digest();
}

function hashRateKey(kind: string, value: string, secret: string) {
  return createHmac("sha256", secret)
    .update(`growth-rate-v1\0${kind}\0${value}`)
    .digest("hex");
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export async function createWalletChallenge(
  request: Request,
  walletValue: string,
) {
  const { secret } = serviceConfig();
  const wallet = new PublicKey(walletValue).toBase58();
  const origin = new URL(request.url).origin;
  const originHeader = request.headers.get("origin");
  if (!originHeader || new URL(originHeader).origin !== origin)
    throw new Error("Request origin could not be verified.");
  const domain = new URL(origin).host;
  const cluster = process.env.NEXT_PUBLIC_VOUCHVAULT_CLUSTER ?? "devnet";
  if (cluster !== "devnet")
    throw new Error("Wallet sign-in is enabled for Devnet only.");

  const nonce = randomBytes(32).toString("base64url");
  const nonceHash = createHmac("sha256", secret).update(nonce).digest("hex");
  const issuedAt = new Date();
  const expiresAt = new Date(issuedAt.getTime() + CHALLENGE_SECONDS * 1000);

  const forwarded = request.headers.get("x-real-ip") ?? "unknown";
  const limits = await Promise.all([
    consumeRateLimit(hashRateKey("wallet", wallet, secret), 5, 600),
    consumeRateLimit(hashRateKey("ip", forwarded, secret), 20, 600),
  ]);
  if (limits.some((allowed) => !allowed))
    throw new Error("Too many wallet challenges. Try again in a few minutes.");

  const row = {
    nonce_hash: bytea(nonceHash),
    wallet,
    domain,
    origin,
    cluster,
    issued_at: issuedAt.toISOString(),
    expires_at: expiresAt.toISOString(),
  };
  await db<unknown>("wallet_challenges", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify(row),
  });
  const message = [
    "VouchVault Growth wallet ownership challenge",
    `Domain: ${domain}`,
    `URI: ${origin}`,
    `Cluster: ${cluster}`,
    `Wallet: ${wallet}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt.toISOString()}`,
    `Expiration Time: ${expiresAt.toISOString()}`,
    "Statement: Sign this message to prove wallet ownership. This does not authorize a token transfer.",
  ].join("\n");
  return { wallet, nonce, message, expiresAt: expiresAt.toISOString() };
}

async function consumeRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
) {
  const result = await db<boolean>("rpc/consume_growth_rate_limit", {
    method: "POST",
    body: JSON.stringify({
      p_rate_key: key,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    }),
  });
  return result;
}

export async function consumeGrowthActionRateLimit(
  wallet: string,
  action: string,
  limit: number,
  windowSeconds: number,
) {
  const { secret } = serviceConfig();
  return consumeRateLimit(
    hashRateKey(action, wallet, secret),
    limit,
    windowSeconds,
  );
}

export async function authenticateWallet(
  request: Request,
  walletValue: string,
  nonce: string,
  signatureValue: string,
) {
  const { secret } = serviceConfig();
  const wallet = new PublicKey(walletValue).toBase58();
  if (!/^[A-Za-z0-9_-]{43}$/.test(nonce))
    throw new Error("Challenge is invalid or expired.");
  if (!/^[A-Za-z0-9_-]{86}$/.test(signatureValue))
    throw new Error("Wallet signature is invalid.");
  const nonceHash = createHmac("sha256", secret).update(nonce).digest("hex");
  const origin = new URL(request.url).origin;
  const rows = await db<ChallengeRow[]>(
    `wallet_challenges?select=nonce_hash,wallet,domain,origin,cluster,issued_at,expires_at,used_at&nonce_hash=eq.${encodeURIComponent(bytea(nonceHash))}&wallet=eq.${encodeURIComponent(wallet)}&used_at=is.null&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&limit=1`,
  );
  const challenge = rows[0];
  if (
    !challenge ||
    challenge.origin !== origin ||
    challenge.domain !== new URL(origin).host ||
    challenge.cluster !== "devnet"
  )
    throw new Error(
      "Challenge is invalid, expired or bound to a different origin.",
    );
  const message = [
    "VouchVault Growth wallet ownership challenge",
    `Domain: ${challenge.domain}`,
    `URI: ${challenge.origin}`,
    `Cluster: ${challenge.cluster}`,
    `Wallet: ${challenge.wallet}`,
    `Nonce: ${nonce}`,
    `Issued At: ${new Date(challenge.issued_at).toISOString()}`,
    `Expiration Time: ${new Date(challenge.expires_at).toISOString()}`,
    "Statement: Sign this message to prove wallet ownership. This does not authorize a token transfer.",
  ].join("\n");
  const signature = Buffer.from(signatureValue, "base64url");
  if (!verifyWalletSignature(wallet, message, signature))
    throw new Error("Wallet signature did not verify.");

  const claimed = await db<ChallengeRow[]>(
    `wallet_challenges?nonce_hash=eq.${encodeURIComponent(bytea(nonceHash))}&wallet=eq.${encodeURIComponent(wallet)}&domain=eq.${encodeURIComponent(challenge.domain)}&origin=eq.${encodeURIComponent(origin)}&cluster=eq.devnet&used_at=is.null&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=nonce_hash`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ used_at: new Date().toISOString() }),
    },
  );
  if (claimed.length !== 1) throw new Error("Challenge has already been used.");

  const now = new Date();
  const sessionId = randomBytes(32).toString("base64url");
  const sessionHash = createHmac("sha256", secret)
    .update(sessionId)
    .digest("hex");
  const expiresAt = new Date(now.getTime() + SESSION_SECONDS * 1000);
  await db<unknown>("wallet_identities?on_conflict=wallet", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      wallet,
      last_seen_at: now.toISOString(),
      revoked_at: null,
    }),
  });
  await db<unknown>("wallet_sessions", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      session_hash: bytea(sessionHash),
      wallet,
      issued_at: now.toISOString(),
      expires_at: expiresAt.toISOString(),
    }),
  });
  const cookieValue = `${sessionId}.${hmac(sessionId, secret).toString("base64url")}`;
  return { wallet, cookieValue, expiresAt };
}

function parseCookie(request: Request) {
  const value = request.headers.get("cookie") ?? "";
  const cookie = value
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${SESSION_COOKIE}=`));
  return cookie?.slice(SESSION_COOKIE.length + 1) ?? null;
}

export async function getGrowthWalletSession(request: Request) {
  const { secret } = serviceConfig();
  const value = parseCookie(request);
  const [sessionId, signature, extra] = value?.split(".") ?? [];
  if (
    !sessionId ||
    !signature ||
    extra ||
    !/^[A-Za-z0-9_-]{43}$/.test(sessionId)
  )
    return null;
  const expected = hmac(sessionId, secret);
  const received = Buffer.from(signature, "base64url");
  if (
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  )
    return null;
  const sessionHash = createHmac("sha256", secret)
    .update(sessionId)
    .digest("hex");
  const rows = await db<SessionRow[]>(
    `wallet_sessions?select=wallet,expires_at&session_hash=eq.${encodeURIComponent(bytea(sessionHash))}&revoked_at=is.null&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&limit=1`,
  );
  return rows[0]
    ? { wallet: rows[0].wallet, expiresAt: rows[0].expires_at }
    : null;
}

export async function requireGrowthWalletSession(request: Request) {
  const origin = request.headers.get("origin");
  if (
    request.method !== "GET" &&
    request.method !== "HEAD" &&
    !sameOrigin(request)
  )
    throw new Error("Request origin is not allowed.");
  if (origin && !sameOrigin(request))
    throw new Error("Request origin is not allowed.");
  const session = await getGrowthWalletSession(request);
  if (!session) throw new Error("A verified wallet session is required.");
  return session;
}

export async function revokeGrowthWalletSession(request: Request) {
  const { secret } = serviceConfig();
  const value = parseCookie(request);
  const [sessionId, signature, extra] = value?.split(".") ?? [];
  if (!sessionId || !signature || extra) return;
  const expected = hmac(sessionId, secret);
  const received = Buffer.from(signature, "base64url");
  if (
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  )
    return;
  const sessionHash = createHmac("sha256", secret)
    .update(sessionId)
    .digest("hex");
  await db<unknown>(
    `wallet_sessions?session_hash=eq.${encodeURIComponent(bytea(sessionHash))}&revoked_at=is.null`,
    {
      method: "PATCH",
      body: JSON.stringify({ revoked_at: new Date().toISOString() }),
    },
  );
}

export const growthSessionCookie = {
  name: SESSION_COOKIE,
  maxAge: SESSION_SECONDS,
} as const;
