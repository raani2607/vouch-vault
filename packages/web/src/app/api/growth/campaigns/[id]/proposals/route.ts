import { NextResponse } from "next/server";
import {
  growthServerDb,
  requireGrowthWalletSession,
  sameOrigin,
} from "@/lib/growth-auth.server";
import { readGrowthCampaign, stateName } from "@/lib/growth-chain.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Campaign = {
  id: string;
  campaign_pda: string | null;
  startup_wallet: string;
  visibility: string;
  publication_status: string;
};
type Proposal = {
  id: string;
  campaign_id: string;
  creator_wallet: string;
  proposal_content: string;
  proposed_deliverables: Record<string, unknown>;
  proposed_price_base_units: string | null;
  proposed_terms: Record<string, unknown>;
  submitted_at: string;
  selection_state: string;
  selected_at: string | null;
};
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

async function campaignByPda(pda: string) {
  const rows = await growthServerDb<Campaign[]>(
    `growth_campaigns?select=id,campaign_pda,startup_wallet,visibility,publication_status&campaign_pda=eq.${encodeURIComponent(pda)}&limit=1`,
  );
  return rows[0] ?? null;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireGrowthWalletSession(request);
    const { id } = await context.params;
    const campaign = await campaignByPda(id);
    if (!campaign) return json({ error: "Campaign not found." }, 404);
    const rows = await growthServerDb<Proposal[]>(
      `growth_proposals?select=id,campaign_id,creator_wallet,proposal_content,proposed_deliverables,proposed_price_base_units,proposed_terms,submitted_at,selection_state,selected_at&campaign_id=eq.${campaign.id}&order=submitted_at.desc&limit=100`,
    );
    if (session.wallet !== campaign.startup_wallet) {
      const own = rows.filter((row) => row.creator_wallet === session.wallet);
      return json({ proposals: own });
    }
    return json({ proposals: rows });
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error ? error.message : "Could not load proposals.",
      },
      401,
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!sameOrigin(request))
    return json({ error: "Request origin is not allowed." }, 403);
  if (Number(request.headers.get("content-length") ?? 0) > 24_000)
    return json({ error: "Proposal is too large." }, 413);
  if (!request.headers.get("content-type")?.includes("application/json"))
    return json({ error: "Send a JSON request." }, 415);
  try {
    const session = await requireGrowthWalletSession(request);
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    if (
      typeof body.content !== "string" ||
      !body.content.trim() ||
      body.content.length > 8000
    )
      return json({ error: "Proposal content is invalid." }, 400);
    if (
      !body.deliverables ||
      typeof body.deliverables !== "object" ||
      Array.isArray(body.deliverables)
    )
      return json({ error: "Proposed deliverables must be an object." }, 400);
    if (
      body.priceBaseUnits !== undefined &&
      (typeof body.priceBaseUnits !== "string" ||
        !/^\d{1,30}$/.test(body.priceBaseUnits))
    )
      return json({ error: "Proposed price is invalid." }, 400);
    if (
      !body.terms ||
      typeof body.terms !== "object" ||
      Array.isArray(body.terms)
    )
      return json({ error: "Proposed terms must be an object." }, 400);
    const campaign = await campaignByPda(id);
    if (
      !campaign?.campaign_pda ||
      campaign.visibility !== "public" ||
      campaign.publication_status !== "published"
    )
      return json({ error: "Campaign is not open for public proposals." }, 409);
    const application = await growthServerDb<Array<{ application_state: string }>>(
      `growth_creator_applications?select=application_state&campaign_id=eq.${campaign.id}&creator_wallet=eq.${encodeURIComponent(session.wallet)}&application_state=eq.approved&limit=1`,
    );
    if (!application[0]) return json({ error: "An approved creator application is required before submitting a proposal." }, 403);
    const chain = await readGrowthCampaign(campaign.campaign_pda);
    if (
      chain.campaign.startup.toBase58() !== campaign.startup_wallet ||
      stateName(chain.campaign.state) !== "open"
    )
      return json(
        { error: "On-chain campaign is not open for proposals." },
        409,
      );
    const inserted = await growthServerDb<Proposal[]>(
      "growth_proposals?on_conflict=campaign_id,creator_wallet&select=id,campaign_id,creator_wallet,proposal_content,proposed_deliverables,proposed_price_base_units,proposed_terms,submitted_at,selection_state,selected_at",
      {
        method: "POST",
        headers: {
          Prefer: "resolution=ignore-duplicates,return=representation",
        },
        body: JSON.stringify({
          campaign_id: campaign.id,
          creator_wallet: session.wallet,
          proposal_content: body.content.trim(),
          proposed_deliverables: body.deliverables,
          proposed_price_base_units: body.priceBaseUnits ?? null,
          proposed_terms: body.terms,
        }),
      },
    );
    if (inserted[0])
      return json({ proposal: inserted[0], persisted: true }, 201);
    const existing = await growthServerDb<Proposal[]>(
      `growth_proposals?select=id,campaign_id,creator_wallet,proposal_content,proposed_deliverables,proposed_price_base_units,proposed_terms,submitted_at,selection_state,selected_at&campaign_id=eq.${campaign.id}&creator_wallet=eq.${encodeURIComponent(session.wallet)}&limit=1`,
    );
    return existing[0]
      ? json({ proposal: existing[0], persisted: true, existing: true })
      : json({ error: "Proposal could not be saved." }, 502);
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error ? error.message : "Could not save proposal.",
      },
      400,
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!sameOrigin(request))
    return json({ error: "Request origin is not allowed." }, 403);
  try {
    const session = await requireGrowthWalletSession(request);
    const { id } = await context.params;
    const body = (await request.json()) as {
      proposalId?: unknown;
      creatorWallet?: unknown;
      signature?: unknown;
    };
    if (
      typeof body.proposalId !== "string" ||
      typeof body.creatorWallet !== "string" ||
      typeof body.signature !== "string"
    )
      return json(
        { error: "Selection reconciliation details are required." },
        400,
      );
    const campaign = await campaignByPda(id);
    if (!campaign?.campaign_pda || campaign.startup_wallet !== session.wallet)
      return json({ error: "Campaign startup authorization failed." }, 403);
    const chain = await readGrowthCampaign(campaign.campaign_pda);
    if (
      chain.campaign.startup.toBase58() !== session.wallet ||
      chain.campaign.creator.toBase58() !== body.creatorWallet ||
      stateName(chain.campaign.state) !== "selected"
    )
      return json(
        { error: "On-chain selected creator does not match this proposal." },
        409,
      );
    const proposals = await growthServerDb<Proposal[]>(
      `growth_proposals?select=id,creator_wallet&campaign_id=eq.${campaign.id}&id=eq.${encodeURIComponent(body.proposalId)}&limit=1`,
    );
    if (!proposals[0] || proposals[0].creator_wallet !== body.creatorWallet)
      return json(
        { error: "Proposal does not belong to the selected on-chain creator." },
        409,
      );
    const result = await growthServerDb<unknown>(
      "rpc/reconcile_growth_proposal_selection",
      {
        method: "POST",
        body: JSON.stringify({
          p_campaign_id: campaign.id,
          p_proposal_id: body.proposalId,
          p_creator_wallet: body.creatorWallet,
          p_signature: body.signature,
        }),
      },
    );
    if (result !== true)
      return json(
        { error: "Proposal selection could not be reconciled." },
        409,
      );
    return json({
      selected: true,
      campaignPda: campaign.campaign_pda,
      creatorWallet: body.creatorWallet,
    });
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not reconcile proposal selection.",
      },
      400,
    );
  }
}
