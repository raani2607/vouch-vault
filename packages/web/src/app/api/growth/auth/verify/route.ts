import { NextResponse } from "next/server";
import {
  authenticateWallet,
  growthSessionCookie,
  sameOrigin,
} from "@/lib/growth-auth.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameOrigin(request))
    return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > 4096)
    return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  if (!request.headers.get("content-type")?.includes("application/json"))
    return NextResponse.json({ error: "Send a JSON request." }, { status: 415 });
  try {
    const body = await request.json() as { wallet?: unknown; nonce?: unknown; signature?: unknown };
    if (typeof body.wallet !== "string" || typeof body.nonce !== "string" || typeof body.signature !== "string")
      return NextResponse.json({ error: "Wallet, challenge nonce and signature are required." }, { status: 400 });
    const session = await authenticateWallet(request, body.wallet, body.nonce, body.signature);
    const response = NextResponse.json({ wallet: session.wallet, expiresAt: session.expiresAt.toISOString() }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(growthSessionCookie.name, session.cookieValue, {
      httpOnly: true,
      secure: new URL(request.url).protocol === "https:",
      sameSite: "strict",
      path: "/api/growth",
      maxAge: growthSessionCookie.maxAge,
    });
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Wallet authentication failed.";
    const status = /not configured|unavailable/i.test(message) ? 503 : /too many/i.test(message) ? 429 : 401;
    return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
