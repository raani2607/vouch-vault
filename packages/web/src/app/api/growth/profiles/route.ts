import { NextResponse } from "next/server";
import { growthServerDb, requireGrowthWalletSession, sameOrigin } from "@/lib/growth-auth.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Profile = Record<string, unknown>;
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
const boundedText = (value: unknown, min: number, max: number): value is string => typeof value === "string" && value.trim().length >= min && value.length <= max;

export async function GET(request: Request) {
  try {
    const session = await requireGrowthWalletSession(request);
    const [startups, creators] = await Promise.all([
      growthServerDb<Profile[]>(`startup_profiles?select=id,owner_wallet,display_name,logo_reference,description,website,verification_status,metadata,created_at,updated_at&owner_wallet=eq.${encodeURIComponent(session.wallet)}&limit=1`),
      growthServerDb<Profile[]>(`creator_profiles?select=id,owner_wallet,display_name,social_handles,description,content_categories,portfolio_references,payout_wallet,verification_status,created_at,updated_at&owner_wallet=eq.${encodeURIComponent(session.wallet)}&limit=1`),
    ]);
    return json({ startup: startups[0] ?? null, creator: creators[0] ?? null });
  } catch (error) { return json({ error: error instanceof Error ? error.message : "Could not load wallet profiles." }, 401); }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Request origin is not allowed." }, 403);
  if (Number(request.headers.get("content-length") ?? 0) > 12000) return json({ error: "Profile is too large." }, 413);
  if (!request.headers.get("content-type")?.includes("application/json")) return json({ error: "Send a JSON request." }, 415);
  try {
    const session = await requireGrowthWalletSession(request);
    const body = await request.json() as Record<string, unknown>;
    const displayName = body.displayName;
    if (body.role !== "startup" && body.role !== "creator") return json({ error: "Profile type is invalid." }, 400);
    if (!boundedText(displayName, 1, 120)) return json({ error: "Display name must contain 1 to 120 characters." }, 400);
    if (typeof body.description !== "string" || body.description.length > 4000) return json({ error: "Profile description is invalid." }, 400);
    if (body.role === "startup") {
      if (body.website !== undefined && body.website !== "") {
        let website: URL;
        try { website = new URL(String(body.website)); } catch { return json({ error: "Website URL is invalid." }, 400); }
        if (website.protocol !== "https:" || website.username || website.password) return json({ error: "Website must use HTTPS." }, 400);
      }
      const saved = await growthServerDb<Profile[]>("startup_profiles?on_conflict=owner_wallet&select=id,owner_wallet,display_name,logo_reference,description,website,verification_status,metadata,created_at,updated_at", {
        method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify({ owner_wallet: session.wallet, display_name: displayName.trim(), description: body.description, website: body.website || null, logo_reference: typeof body.logoReference === "string" && body.logoReference.length <= 2048 ? body.logoReference : null }),
      });
      return saved[0] ? json({ profile: saved[0] }, 201) : json({ error: "Startup profile could not be saved." }, 502);
    }
    const handles = body.socialHandles ?? [];
    const categories = body.contentCategories ?? [];
    const portfolio = body.portfolioReferences ?? [];
    if (!Array.isArray(handles) || handles.length > 20 || !handles.every((x) => typeof x === "string" && x.length <= 200)) return json({ error: "Social handles are invalid." }, 400);
    if (!Array.isArray(categories) || categories.length > 30 || !categories.every((x) => typeof x === "string" && x.length <= 80)) return json({ error: "Content categories are invalid." }, 400);
    if (!Array.isArray(portfolio) || portfolio.length > 30 || !portfolio.every((x) => typeof x === "string" && x.length <= 2048)) return json({ error: "Portfolio references are invalid." }, 400);
    const saved = await growthServerDb<Profile[]>("creator_profiles?on_conflict=owner_wallet&select=id,owner_wallet,display_name,social_handles,description,content_categories,portfolio_references,payout_wallet,verification_status,created_at,updated_at", {
      method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({ owner_wallet: session.wallet, display_name: displayName.trim(), description: body.description, social_handles: handles, content_categories: categories, portfolio_references: portfolio, payout_wallet: session.wallet }),
    });
    return saved[0] ? json({ profile: saved[0] }, 201) : json({ error: "Creator profile could not be saved." }, 502);
  } catch (error) { return json({ error: error instanceof Error ? error.message : "Could not save wallet profile." }, 400); }
}
