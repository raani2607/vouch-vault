import { NextResponse } from "next/server";
import { growthServerDb, requireGrowthWalletSession, sameOrigin } from "@/lib/growth-auth.server";
import { readGrowthCampaign, stateName } from "@/lib/growth-chain.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Campaign = { id: string; campaign_pda: string; startup_wallet: string; visibility: string; publication_status: string };
type Application = { id: string; campaign_id: string; creator_wallet: string; application_content: string; application_state: string; submitted_at: string; reviewed_at: string | null; reviewer_wallet: string | null; reviewer_notes: string };
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

async function findCampaign(pda: string) {
  const rows = await growthServerDb<Campaign[]>(`growth_campaigns?select=id,campaign_pda,startup_wallet,visibility,publication_status&campaign_pda=eq.${encodeURIComponent(pda)}&limit=1`);
  return rows[0] ?? null;
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireGrowthWalletSession(request);
    const { id } = await context.params;
    const campaign = await findCampaign(id);
    if (!campaign) return json({ error: "Campaign not found." }, 404);
    let query = `growth_creator_applications?select=id,campaign_id,creator_wallet,application_content,application_state,submitted_at,reviewed_at,reviewer_wallet,reviewer_notes&campaign_id=eq.${campaign.id}&order=submitted_at.desc&limit=100`;
    if (session.wallet !== campaign.startup_wallet) query += `&creator_wallet=eq.${encodeURIComponent(session.wallet)}`;
    const applications = await growthServerDb<Application[]>(query);
    return json({ applications });
  } catch (error) { return json({ error: error instanceof Error ? error.message : "Could not load applications." }, 401); }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(request)) return json({ error: "Request origin is not allowed." }, 403);
  if (Number(request.headers.get("content-length") ?? 0) > 10000) return json({ error: "Application is too large." }, 413);
  if (!request.headers.get("content-type")?.includes("application/json")) return json({ error: "Send a JSON request." }, 415);
  try {
    const session = await requireGrowthWalletSession(request);
    const { id } = await context.params;
    const body = await request.json() as { content?: unknown };
    if (typeof body.content !== "string" || !body.content.trim() || body.content.length > 8000) return json({ error: "Application content must contain 1 to 8,000 characters." }, 400);
    const campaign = await findCampaign(id);
    if (!campaign || campaign.visibility !== "public" || campaign.publication_status !== "published") return json({ error: "Campaign is not accepting public applications." }, 409);
    if (campaign.startup_wallet === session.wallet) return json({ error: "A startup cannot apply to its own campaign." }, 403);
    const profile = await growthServerDb<Array<{ owner_wallet: string }>>(`creator_profiles?select=owner_wallet&owner_wallet=eq.${encodeURIComponent(session.wallet)}&limit=1`);
    if (!profile[0]) return json({ error: "Create and save a creator profile before applying." }, 409);
    const chain = await readGrowthCampaign(campaign.campaign_pda);
    if (chain.campaign.startup.toBase58() !== campaign.startup_wallet || stateName(chain.campaign.state) !== "open") return json({ error: "On-chain campaign is not open for applications." }, 409);
    const saved = await growthServerDb<Application[]>("growth_creator_applications?on_conflict=campaign_id,creator_wallet&select=id,campaign_id,creator_wallet,application_content,application_state,submitted_at,reviewed_at,reviewer_wallet,reviewer_notes", {
      method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify({ campaign_id: campaign.id, creator_wallet: session.wallet, application_content: body.content.trim() }),
    });
    if (saved[0]) return json({ application: saved[0] }, 201);
    const existing = await growthServerDb<Application[]>(`growth_creator_applications?select=id,campaign_id,creator_wallet,application_content,application_state,submitted_at,reviewed_at,reviewer_wallet,reviewer_notes&campaign_id=eq.${campaign.id}&creator_wallet=eq.${encodeURIComponent(session.wallet)}&limit=1`);
    return existing[0] ? json({ application: existing[0], existing: true }) : json({ error: "Application could not be saved." }, 502);
  } catch (error) { return json({ error: error instanceof Error ? error.message : "Could not save application." }, 400); }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(request)) return json({ error: "Request origin is not allowed." }, 403);
  try {
    const session = await requireGrowthWalletSession(request);
    const { id } = await context.params;
    const body = await request.json() as { creatorWallet?: unknown; decision?: unknown; reviewerNotes?: unknown };
    if (typeof body.creatorWallet !== "string" || !["approved", "rejected"].includes(String(body.decision)) || (body.reviewerNotes !== undefined && (typeof body.reviewerNotes !== "string" || body.reviewerNotes.length > 4000))) return json({ error: "Application decision is invalid." }, 400);
    const campaign = await findCampaign(id);
    if (!campaign || campaign.startup_wallet !== session.wallet) return json({ error: "Only the campaign startup can review applications." }, 403);
    const chain = await readGrowthCampaign(campaign.campaign_pda);
    if (chain.campaign.startup.toBase58() !== session.wallet || stateName(chain.campaign.state) !== "open") return json({ error: "Applications can only be reviewed while the on-chain campaign is open." }, 409);
    if (body.creatorWallet === session.wallet) return json({ error: "A startup cannot approve its own creator application." }, 403);
    const saved = await growthServerDb<Application[]>(`growth_creator_applications?campaign_id=eq.${campaign.id}&creator_wallet=eq.${encodeURIComponent(body.creatorWallet)}&application_state=eq.pending&select=id,campaign_id,creator_wallet,application_content,application_state,submitted_at,reviewed_at,reviewer_wallet,reviewer_notes`, {
      method: "PATCH", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ application_state: body.decision, reviewed_at: new Date().toISOString(), reviewer_wallet: session.wallet, reviewer_notes: body.reviewerNotes ?? "" }),
    });
    if (saved[0]) return json({ application: saved[0] });
    const existing = await growthServerDb<Application[]>(`growth_creator_applications?select=id,campaign_id,creator_wallet,application_content,application_state,submitted_at,reviewed_at,reviewer_wallet,reviewer_notes&campaign_id=eq.${campaign.id}&creator_wallet=eq.${encodeURIComponent(body.creatorWallet)}&limit=1`);
    return existing[0]?.application_state === body.decision ? json({ application: existing[0], existing: true }) : json({ error: "Pending application not found." }, 404);
  } catch (error) { return json({ error: error instanceof Error ? error.message : "Could not review application." }, 400); }
}
