import { NextResponse } from "next/server";
import {
  growthServerDb,
  requireGrowthWalletSession,
  sameOrigin,
  consumeGrowthActionRateLimit,
} from "@/lib/growth-auth.server";
import {
  asHex,
  readGrowthCampaign,
  stateName,
} from "@/lib/growth-chain.server";
import { createHash } from "node:crypto";
import {
  retrieveEvidence,
  validateEvidenceUrl,
} from "@/lib/growth-evidence-fetch.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type CampaignRow = {
  id: string;
  campaign_pda: string;
  startup_wallet: string;
  selected_creator_wallet: string | null;
};
type EvidenceRow = {
  id: string;
  campaign_id: string;
  proposal_id: string | null;
  submitter_wallet: string;
  evidence_type: string;
  canonical_url: string;
  retrieval_url: string | null;
  content_hash: string | null;
  retrieved_at: string | null;
  provenance: string;
  verification_status: string;
  privacy_classification: string;
  retrieval_error: string | null;
  retrieved_excerpt: string | null;
  verification_result: Record<string, unknown>;
  created_at: string;
};
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
const bytea = (hex: string) => `\\x${hex}`;

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireGrowthWalletSession(request);
    const { id } = await context.params;
    const campaigns = await growthServerDb<CampaignRow[]>(
      `growth_campaigns?select=id,campaign_pda,startup_wallet,selected_creator_wallet&campaign_pda=eq.${encodeURIComponent(id)}&limit=1`,
    );
    const campaign = campaigns[0];
    if (!campaign) return json({ error: "Campaign not found." }, 404);
    const rows = await growthServerDb<EvidenceRow[]>(
      `growth_evidence?select=id,campaign_id,proposal_id,submitter_wallet,evidence_type,canonical_url,retrieval_url,content_hash,retrieved_at,provenance,verification_status,privacy_classification,retrieval_error,retrieved_excerpt,verification_result,ai_review,created_at&campaign_id=eq.${campaign.id}&order=created_at.desc&limit=100`,
    );
    return json({
      evidence:
        session.wallet === campaign.startup_wallet
          ? rows
          : rows.filter(
              (row) =>
                row.submitter_wallet === session.wallet ||
                row.privacy_classification === "public",
            ),
    });
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error ? error.message : "Could not load evidence.",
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
  if (Number(request.headers.get("content-length") ?? 0) > 4096)
    return json({ error: "Request is too large." }, 413);
  try {
    const session = await requireGrowthWalletSession(request);
    if (
      !(await consumeGrowthActionRateLimit(session.wallet, "evidence", 6, 3600))
    )
      return json({ error: "Evidence retrieval rate limit reached." }, 429);
    const { id } = await context.params;
    const body = (await request.json()) as {
      url?: unknown;
      proposalId?: unknown;
      evidenceType?: unknown;
    };
    if (
      typeof body.url !== "string" ||
      body.url.length > 2048 ||
      (body.proposalId !== undefined && typeof body.proposalId !== "string")
    )
      return json(
        { error: "Evidence URL or proposal reference is invalid." },
        400,
      );
    const submittedUrl = validateEvidenceUrl(body.url).toString();
    const campaigns = await growthServerDb<CampaignRow[]>(
      `growth_campaigns?select=id,campaign_pda,startup_wallet,selected_creator_wallet&campaign_pda=eq.${encodeURIComponent(id)}&limit=1`,
    );
    const campaign = campaigns[0];
    if (!campaign) return json({ error: "Campaign not found." }, 404);
    const chain = await readGrowthCampaign(campaign.campaign_pda);
    const state = stateName(chain.campaign.state);
    if (
      chain.campaign.startup.toBase58() !== campaign.startup_wallet ||
      chain.campaign.creator.toBase58() !== session.wallet ||
      campaign.selected_creator_wallet !== session.wallet ||
      !["funded", "submitted"].includes(state)
    )
      return json(
        {
          error:
            "Only the selected creator can submit evidence to a funded campaign.",
        },
        403,
      );
    let proposalId: string | null = null;
    if (body.proposalId) {
      const proposals = await growthServerDb<
        Array<{ id: string; creator_wallet: string }>
      >(
        `growth_proposals?select=id,creator_wallet&id=eq.${encodeURIComponent(body.proposalId)}&campaign_id=eq.${campaign.id}&limit=1`,
      );
      if (!proposals[0] || proposals[0].creator_wallet !== session.wallet)
        return json(
          {
            error:
              "Proposal reference does not match the authenticated creator.",
          },
          403,
        );
      proposalId = proposals[0].id;
    }
    let fetched: Awaited<ReturnType<typeof retrieveEvidence>> | null = null;
    let retrievalError: string | null = null;
    try {
      fetched = await retrieveEvidence(submittedUrl);
    } catch (error) {
      retrievalError =
        error instanceof Error
          ? error.message
          : "Evidence content could not be retrieved.";
    }
    const saved = await growthServerDb<EvidenceRow[]>(
      "growth_evidence?select=id,campaign_id,proposal_id,submitter_wallet,evidence_type,canonical_url,retrieval_url,content_hash,retrieved_at,provenance,verification_status,privacy_classification,retrieval_error,retrieved_excerpt,verification_result,created_at",
      {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          campaign_id: campaign.id,
          proposal_id: proposalId,
          submitter_wallet: session.wallet,
          evidence_type:
            typeof body.evidenceType === "string" &&
            body.evidenceType.length <= 80
              ? body.evidenceType
              : "public_url",
          canonical_url: fetched?.canonicalUrl ?? submittedUrl,
          retrieval_url: fetched?.retrievalUrl ?? null,
          content_hash: fetched ? bytea(fetched.contentHash) : null,
          retrieved_at: fetched?.retrievedAt ?? null,
          provenance: fetched ? "third_party_report" : "user_submitted_claim",
          verification_status: fetched
            ? "retrieved_unverified"
            : "retrieval_failed",
          privacy_classification: "participants",
          retrieval_error: retrievalError,
          retrieved_excerpt: fetched?.extractedText ?? null,
          verification_result: fetched
            ? {
                reachableAtRetrieval: true,
                contentType: fetched.contentType,
                byteLength: fetched.byteLength,
                statement: "Reachability does not prove authorship or truth.",
              }
            : { reachableAtRetrieval: false },
        }),
      },
    );
    if (!saved[0])
      return json(
        {
          error:
            "Evidence was retrieved but could not be persisted. Retry this evidence submission; on-chain state is unchanged.",
        },
        502,
      );
    return json(
      {
        evidence: saved[0],
        retrieved: !!fetched,
        retrievalError,
        chainSubmissionReady: !!fetched,
        canonicalUrl: fetched?.canonicalUrl ?? submittedUrl,
        onChainContentHash: fetched?.contentHash ?? null,
      },
      fetched ? 201 : 202,
    );
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error ? error.message : "Could not submit evidence.",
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
      evidenceId?: unknown;
      signature?: unknown;
    };
    if (
      typeof body.evidenceId !== "string" ||
      typeof body.signature !== "string" ||
      !/^[1-9A-HJ-NP-Za-km-z]{80,100}$/.test(body.signature)
    )
      return json(
        { error: "Evidence reconciliation details are invalid." },
        400,
      );
    const campaigns = await growthServerDb<CampaignRow[]>(
      `growth_campaigns?select=id,campaign_pda,startup_wallet,selected_creator_wallet&campaign_pda=eq.${encodeURIComponent(id)}&limit=1`,
    );
    const campaign = campaigns[0];
    if (!campaign) return json({ error: "Campaign not found." }, 404);
    const chain = await readGrowthCampaign(campaign.campaign_pda);
    if (
      chain.campaign.startup.toBase58() !== campaign.startup_wallet ||
      chain.campaign.creator.toBase58() !== session.wallet ||
      campaign.selected_creator_wallet !== session.wallet ||
      ![
        "submitted",
        "disputed",
        "paid",
        "resolvedPaid",
        "resolvedRefund",
        "resolvedSplit",
      ].includes(stateName(chain.campaign.state))
    )
      return json(
        {
          error:
            "On-chain evidence does not belong to this creator and campaign.",
        },
        409,
      );
    const evidence = await growthServerDb<EvidenceRow[]>(
      `growth_evidence?select=id,canonical_url,content_hash,retrieved_at&campaign_id=eq.${campaign.id}&id=eq.${encodeURIComponent(body.evidenceId)}&submitter_wallet=eq.${encodeURIComponent(session.wallet)}&limit=1`,
    );
    if (!evidence[0] || !evidence[0].content_hash || !evidence[0].retrieved_at)
      return json({ error: "Retrieved evidence record was not found." }, 404);
    const urlHash = createHash("sha256")
      .update(evidence[0].canonical_url, "utf8")
      .digest("hex");
    const contentHash = evidence[0].content_hash
      .replace(/^\\x|^\\\\x/, "")
      .toLowerCase();
    if (
      asHex(chain.campaign.evidenceUrlHash) !== urlHash ||
      asHex(chain.campaign.evidenceContentHash) !== contentHash
    )
      return json(
        {
          error:
            "On-chain evidence hashes do not match the saved retrieval record.",
        },
        409,
      );
    const updated = await growthServerDb<EvidenceRow[]>(
      `growth_evidence?select=id,verification_status,chain_transaction_signature,on_chain_evidence_url_hash,on_chain_content_hash&id=eq.${encodeURIComponent(body.evidenceId)}&campaign_id=eq.${campaign.id}&submitter_wallet=eq.${encodeURIComponent(session.wallet)}`,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          verification_status: "retrieved_unverified_onchain",
          chain_transaction_signature: body.signature,
          on_chain_evidence_url_hash: `\\x${urlHash}`,
          on_chain_content_hash: `\\x${contentHash}`,
        }),
      },
    );
    if (!updated[0])
      return json(
        {
          error: `The chain transaction ${body.signature} succeeded but evidence reconciliation failed. Retry the save.`,
        },
        502,
      );
    return json({ evidence: updated[0], reconciled: true });
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not reconcile on-chain evidence.",
      },
      400,
    );
  }
}
