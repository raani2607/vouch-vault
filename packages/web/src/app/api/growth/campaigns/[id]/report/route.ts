import { NextResponse } from "next/server";
import {
  growthServerDb,
  requireGrowthWalletSession,
  sameOrigin,
} from "@/lib/growth-auth.server";
import {
  readGrowthCampaign,
  stateName,
  verifyGrowthTransaction,
} from "@/lib/growth-chain.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type CampaignRow = {
  id: string;
  campaign_pda: string;
  startup_wallet: string;
  selected_creator_wallet: string | null;
};
type ReportRow = {
  id: string;
  campaign_pda: string;
  on_chain_state_snapshot: Record<string, unknown>;
  transaction_signatures: string[];
  evidence_references: string[];
  settlement_refund_information: Record<string, unknown>;
  generated_at: string;
};
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

async function getCampaign(pda: string) {
  const rows = await growthServerDb<CampaignRow[]>(
    `growth_campaigns?select=id,campaign_pda,startup_wallet,selected_creator_wallet&campaign_pda=eq.${encodeURIComponent(pda)}&limit=1`,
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
    const campaign = await getCampaign(id);
    if (!campaign) return json({ error: "Campaign report not found." }, 404);
    if (
      session.wallet !== campaign.startup_wallet &&
      session.wallet !== campaign.selected_creator_wallet
    )
      return json({ error: "Campaign participant authorization failed." }, 403);
    const reports = await growthServerDb<ReportRow[]>(
      `growth_campaign_reports?select=id,campaign_pda,on_chain_state_snapshot,transaction_signatures,evidence_references,settlement_refund_information,generated_at&campaign_pda=eq.${encodeURIComponent(id)}&order=generated_at.desc&limit=100`,
    );
    return json({ reports });
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not load campaign report.",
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
  if (Number(request.headers.get("content-length") ?? 0) > 2048)
    return json({ error: "Report request is too large." }, 413);
  try {
    const session = await requireGrowthWalletSession(request);
    const { id } = await context.params;
    const body = (await request.json()) as { signature?: unknown };
    if (
      typeof body.signature !== "string" ||
      !/^[1-9A-HJ-NP-Za-km-z]{80,100}$/.test(body.signature)
    )
      return json(
        { error: "A confirmed Growth transaction signature is required." },
        400,
      );
    const campaign = await getCampaign(id);
    if (!campaign) return json({ error: "Campaign not found." }, 404);
    const chain = await readGrowthCampaign(id);
    const startup = chain.campaign.startup.toBase58();
    const creator = chain.campaign.creator.toBase58();
    if (
      startup !== campaign.startup_wallet ||
      (session.wallet !== startup && session.wallet !== creator)
    )
      return json({ error: "Campaign participant authorization failed." }, 403);
    const prior = await growthServerDb<ReportRow[]>(
      `growth_campaign_reports?select=id,campaign_pda,on_chain_state_snapshot,transaction_signatures,evidence_references,settlement_refund_information,generated_at&campaign_pda=eq.${encodeURIComponent(id)}&order=generated_at.desc&limit=100`,
    );
    const existing = prior.find((report) =>
      report.transaction_signatures.includes(body.signature as string),
    );
    if (existing) return json({ report: existing, existing: true });
    if (!(await verifyGrowthTransaction(body.signature, id)))
      return json(
        {
          error:
            "Transaction was not a successful Growth program transaction for this campaign.",
        },
        409,
      );
    const evidence = await growthServerDb<Array<{ id: string }>>(
      `growth_evidence?select=id&campaign_id=eq.${campaign.id}&order=created_at.asc&limit=500`,
    );
    const state = stateName(chain.campaign.state);
    const snapshot = {
      campaignPda: id,
      startupWallet: startup,
      creatorWallet: creator,
      mint: chain.campaign.mint.toBase58(),
      state,
      termsHash: Buffer.from(chain.campaign.termsHash).toString("hex"),
      settlementPolicyHash: Buffer.from(
        chain.campaign.settlementPolicyHash,
      ).toString("hex"),
      creatorAccepted: chain.campaign.creatorAccepted,
      deadline: chain.campaign.deadline.toString(),
      reviewSeconds: chain.campaign.reviewSeconds.toString(),
      observedAt: new Date().toISOString(),
    };
    const settlement = {
      budgetBaseUnits: chain.campaign.budget.toString(),
      fundedBaseUnits: chain.campaign.funded.toString(),
      releasedBaseUnits: chain.campaign.released.toString(),
      refundedBaseUnits: chain.campaign.refunded.toString(),
      state,
      transactionSignature: body.signature,
    };
    const saved = await growthServerDb<ReportRow[]>(
      "growth_campaign_reports?select=id,campaign_pda,on_chain_state_snapshot,transaction_signatures,evidence_references,settlement_refund_information,generated_at",
      {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          campaign_pda: id,
          on_chain_state_snapshot: snapshot,
          transaction_signatures: [body.signature],
          evidence_references: evidence.map((row) => row.id),
          settlement_refund_information: settlement,
        }),
      },
    );
    if (!saved[0])
      return json(
        {
          error: `Growth transaction ${body.signature} succeeded, but its report could not be saved. Retry report reconciliation.`,
        },
        502,
      );
    return json({ report: saved[0], reconciled: true }, 201);
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not reconcile campaign report.",
      },
      400,
    );
  }
}
