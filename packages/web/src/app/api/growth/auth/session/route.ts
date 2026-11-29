import { NextResponse } from "next/server";
import { getGrowthWalletSession, sameOrigin } from "@/lib/growth-auth.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await getGrowthWalletSession(request);
    return NextResponse.json(
      session ? { authenticated: true, ...session } : { authenticated: false },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ authenticated: false }, { headers: { "Cache-Control": "no-store" } });
  }
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request))
    return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  try {
    const { revokeGrowthWalletSession, growthSessionCookie } = await import("@/lib/growth-auth.server");
    await revokeGrowthWalletSession(request);
    const response = NextResponse.json({ authenticated: false }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(growthSessionCookie.name, "", {
      httpOnly: true,
      secure: new URL(request.url).protocol === "https:",
      sameSite: "strict",
      path: "/api/growth",
      maxAge: 0,
    });
    return response;
  } catch {
    return NextResponse.json({ error: "Could not end the wallet session." }, { status: 503 });
  }
}
