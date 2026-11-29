import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { growthServerDb } from "@/lib/growth-auth.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type PublicProfile = Record<string, unknown>;
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(_request: Request, context: { params: Promise<{ wallet: string }> }) {
  try {
    const { wallet: rawWallet } = await context.params;
    const wallet = new PublicKey(rawWallet).toBase58();
    const [startup, creator] = await Promise.all([
      growthServerDb<PublicProfile[]>(`startup_profiles?select=owner_wallet,display_name,logo_reference,description,website,verification_status,created_at&owner_wallet=eq.${encodeURIComponent(wallet)}&limit=1`),
      growthServerDb<PublicProfile[]>(`creator_profiles?select=owner_wallet,display_name,social_handles,description,content_categories,portfolio_references,verification_status,created_at&owner_wallet=eq.${encodeURIComponent(wallet)}&limit=1`),
    ]);
    if (!startup[0] && !creator[0]) return json({ error: "Public profile not found." }, 404);
    return json({ startup: startup[0] ?? null, creator: creator[0] ?? null });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load public profile.";
    return json({ error: /not configured|unavailable/i.test(message) ? "Public profiles are temporarily unavailable." : "Wallet address is invalid." }, /temporarily unavailable/i.test(message) ? 503 : 400);
  }
}
