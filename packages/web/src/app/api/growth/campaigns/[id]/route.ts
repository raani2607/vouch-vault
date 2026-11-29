import { NextResponse } from "next/server";
import {
  growthServerDb,
  requireGrowthWalletSession,
  sameOrigin,
} from "@/lib/growth-auth.server";
import { asHex, readGrowthCampaign } from "@/lib/growth-chain.server";
import { GROWTH_SETTLEMENT_POLICY_HASH } from "@/lib/growth-terms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CampaignRow = {
  id: string;
  campaign_pda: string | null;
  startup_wallet: string;
  visibility: "private" | "public";
  publication_status: string;
  terms_hash: string;
  settlement_policy_hash: string;
  deliverable_specification: Record<string, unknown>;
};

function dbHex(value: string) {
  return value.replace(/^\\x/, "").toLowerCase();
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > 4096) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  try {
    const session = await requireGrowthWalletSession(request);
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Campaign draft identifier is invalid." }, { status: 400 });
    const rows = await growthServerDb<CampaignRow[]>(
      `growth_campaigns?select=id,campaign_pda,startup_wallet,visibility,publication_status,terms_hash,settlement_policy_hash,deliverable_specification&id=eq.${encodeURIComponent(id)}&startup_wallet=eq.${encodeURIComponent(session.wallet)}&limit=1`,
    );
    const draft = rows[0];
    if (!draft) return NextResponse.json({ error: "Campaign draft not found for this wallet." }, { status: 404 });
    const body = await request.json() as { campaignPda?: unknown; publish?: unknown };
    if (typeof body.campaignPda !== "string") return NextResponse.json({ error: "An on-chain campaign PDA is required." }, { status: 400 });
    const { address, campaign } = await readGrowthCampaign(body.campaignPda);
    if (campaign.startup.toBase58() !== session.wallet || address.toBase58() !== body.campaignPda)
      return NextResponse.json({ error: "On-chain campaign does not belong to the authenticated startup wallet." }, { status: 403 });
    if (asHex(campaign.termsHash) !== dbHex(draft.terms_hash) || asHex(campaign.settlementPolicyHash) !== dbHex(draft.settlement_policy_hash) || asHex(campaign.settlementPolicyHash) !== GROWTH_SETTLEMENT_POLICY_HASH)
      return NextResponse.json({ error: "Database terms and on-chain terms do not agree." }, { status: 409 });
    const terms = draft.deliverable_specification;
    if (
      String(terms.budgetBaseUnits) !== campaign.budget.toString() ||
      String(terms.deadline) !== campaign.deadline.toString() ||
      String(terms.reviewSeconds) !== campaign.reviewSeconds.toString()
    ) return NextResponse.json({ error: "Stored campaign amounts or deadlines differ from chain state." }, { status: 409 });
    const status = Object.keys(campaign.state)[0] ?? "unknown";
    if (body.publish === true && (status !== "open" || draft.visibility !== "public"))
      return NextResponse.json({ error: "Only a public campaign that is open on-chain can be published." }, { status: 409 });
    if (draft.campaign_pda && draft.campaign_pda !== address.toBase58())
      return NextResponse.json({ error: "This draft is already linked to a different campaign PDA." }, { status: 409 });
    const update = {
      campaign_pda: address.toBase58(),
      on_chain_status: status,
      publication_status: body.publish === true ? "published" : draft.publication_status,
    };
    const updated = await growthServerDb<CampaignRow[]>(
      `growth_campaigns?select=id,campaign_pda,startup_wallet,visibility,publication_status,terms_hash,settlement_policy_hash,deliverable_specification&id=eq.${encodeURIComponent(id)}&startup_wallet=eq.${encodeURIComponent(session.wallet)}&or=(campaign_pda.is.null,campaign_pda.eq.${encodeURIComponent(address.toBase58())})`,
      { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(update) },
    );
    if (!updated[0]) return NextResponse.json({ error: "Campaign reconciliation did not update the expected draft." }, { status: 409 });
    return NextResponse.json({ campaign: updated[0], onChainStatus: status }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not reconcile campaign metadata.";
    const status = /not configured|unavailable/i.test(message) ? 503 : /verified wallet session|origin/i.test(message) ? 401 : 400;
    return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
