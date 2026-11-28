import { createHmac, timingSafeEqual } from "node:crypto";
import { parseClaims } from "./research";
import type { PublicClaim } from "./types";

type ContextPayload = { mint: string; claims: PublicClaim[] };

export function signReportContext(payload: ContextPayload, secret: string) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifyReportContext(token: string, secret: string, expectedMint: string): ContextPayload {
  if (token.length > 60_000) throw new Error("Investigation context is too large. Run the audit again.");
  const [encoded, supplied, extra] = token.split(".");
  if (!encoded || !supplied || extra) throw new Error("Investigation context is invalid. Run the audit again.");
  const expected = createHmac("sha256", secret).update(encoded).digest();
  let actual: Buffer;
  try { actual = Buffer.from(supplied, "base64url"); } catch { throw new Error("Investigation context is invalid. Run the audit again."); }
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) throw new Error("Investigation context was changed or expired. Run the audit again.");
  let decoded: unknown;
  try { decoded = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")); } catch { throw new Error("Investigation context is malformed. Run the audit again."); }
  if (!decoded || typeof decoded !== "object") throw new Error("Investigation context is invalid. Run the audit again.");
  const payload = decoded as Record<string, unknown>;
  if (payload.mint !== expectedMint || !Array.isArray(payload.claims) || payload.claims.length > 30) throw new Error("Investigation context does not match this mint. Run the audit again.");
  const claims: PublicClaim[] = [];
  for (const item of payload.claims) {
    if (!item || typeof item !== "object") throw new Error("Investigation context contains an invalid claim.");
    const claim = item as Record<string, unknown>;
    if (typeof claim.sourceUrl !== "string" || typeof claim.pageTitle !== "string" || typeof claim.extractedAt !== "string") throw new Error("Investigation context contains an invalid source.");
    claims.push(parseClaims({ claims: [claim] }, claim.sourceUrl, claim.pageTitle, claim.extractedAt)[0]);
  }
  return { mint: expectedMint, claims };
}
