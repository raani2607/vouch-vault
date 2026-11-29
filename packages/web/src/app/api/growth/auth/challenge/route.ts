import { NextResponse } from "next/server";
import { createWalletChallenge, sameOrigin } from "@/lib/growth-auth.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameOrigin(request))
    return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > 2048)
    return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  if (!request.headers.get("content-type")?.includes("application/json"))
    return NextResponse.json({ error: "Send a JSON request." }, { status: 415 });
  try {
    const body = await request.json() as { wallet?: unknown };
    if (typeof body.wallet !== "string" || body.wallet.length > 44)
      return NextResponse.json({ error: "A valid wallet public key is required." }, { status: 400 });
    const challenge = await createWalletChallenge(request, body.wallet);
    return NextResponse.json(challenge, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create a wallet challenge.";
    const status = /not configured|unavailable/i.test(message) ? 503 : /too many/i.test(message) ? 429 : 400;
    return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
