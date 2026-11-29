import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import {
  growthServerDb,
  requireGrowthWalletSession,
  sameOrigin,
} from "@/lib/growth-auth.server";
import { asHex, readGrowthCampaigns, stateName } from "@/lib/growth-chain.server";
import { campaignTermsPayload, GROWTH_SETTLEMENT_POLICY_HASH } from "@/lib/growth-terms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CampaignRow = {
  id: string;
  campaign_pda: string | null;
  startup_wallet: string;
  selected_creator_wallet: string | null;
  title: string;
  public_summary: string;
  public_terms: string;
  private_brief?: string;
  deliverable_specification: Record<string, unknown>;
  on_chain_status: string;
  publication_status: string;
  terms_version: string;
  terms_hash: string;
  settlement_policy_hash: string;
  visibility: "private" | "public";
  created_at: string;
  updated_at: string;
};

function text(value: unknown, max: number) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

function dbHex(value: string) {
  return value.replace(/^\\\\x|^\\x/, "").toLowerCase();
}

function hashBytes(hex: string) {
  return `\\x${hex}`;
}

async function publicCampaigns(request: Request) {
  const url = new URL(request.url);
  const limit = Math.min(25, Math.max(1, Number(url.searchParams.get("limit") ?? 12) || 12));
  const offset = Math.min(500, Math.max(0, Number(url.searchParams.get("offset") ?? 0) || 0));
  const rows = await growthServerDb<CampaignRow[]>(
    `growth_campaigns?select=id,campaign_pda,startup_wallet,selected_creator_wallet,title,public_summary,public_terms,deliverable_specification,publication_status,terms_version,terms_hash,settlement_policy_hash,visibility,created_at,updated_at&campaign_pda=not.is.null&visibility=eq.public&publication_status=eq.published&order=created_at.desc&limit=${limit}&offset=${offset}`,
  );
  if (!rows.length) return NextResponse.json({ campaigns: [], nextOffset: null }, { headers: { "Cache-Control": "no-store" } });
  const addresses = rows.flatMap((row) => row.campaign_pda ? [row.campaign_pda] : []);
  const chainEntries = await readGrowthCampaigns(addresses);
  const campaigns = rows.flatMap((row, index) => {
    const chain = chainEntries[index];
    if (!row.campaign_pda || !chain) return [];
    const c = chain.campaign;
    const status = stateName(c.state);
    if (
      status !== "open" ||
      c.startup.toBase58() !== row.startup_wallet ||
      asHex(c.termsHash) !== dbHex(row.terms_hash) ||
      asHex(c.settlementPolicyHash) !== dbHex(row.settlement_policy_hash)
    ) return [];
    return [{
      id: row.id,
      campaignPda: row.campaign_pda,
      startupWallet: row.startup_wallet,
      title: row.title,
      publicSummary: row.public_summary,
      publicTerms: row.public_terms,
      deliverableSpecification: row.deliverable_specification,
      termsVersion: row.terms_version,
      termsHash: asHex(c.termsHash),
      settlementPolicyHash: asHex(c.settlementPolicyHash),
      status,
      budgetBaseUnits: c.budget.toString(),
      deadline: c.deadline.toString(),
      reviewSeconds: c.reviewSeconds.toString(),
      createdAt: row.created_at,
    }];
  });
  return NextResponse.json({ campaigns, nextOffset: rows.length === limit ? offset + limit : null }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  try {
    if (new URL(request.url).searchParams.get("mine") === "1") {
      const session = await requireGrowthWalletSession(request);
      const rows = await growthServerDb<CampaignRow[]>(
        `growth_campaigns?select=*&startup_wallet=eq.${encodeURIComponent(session.wallet)}&order=updated_at.desc&limit=50`,
      );
      return NextResponse.json({ campaigns: rows }, { headers: { "Cache-Control": "no-store" } });
    }
    return await publicCampaigns(request);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load campaigns.";
    const status = /not configured|unavailable/i.test(message) ? 503 : /verified wallet session/i.test(message) ? 401 : 502;
    return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > 24_000) return NextResponse.json({ error: "Campaign draft is too large." }, { status: 413 });
  if (!request.headers.get("content-type")?.includes("application/json")) return NextResponse.json({ error: "Send a JSON request." }, { status: 415 });
  try {
    const session = await requireGrowthWalletSession(request);
    const body = await request.json() as Record<string, unknown>;
    if (!text(body.title, 180) || typeof body.title !== "string" || !text(body.publicTerms, 12000) || typeof body.publicTerms !== "string")
      return NextResponse.json({ error: "Campaign title and complete public terms are required." }, { status: 400 });
    if (typeof body.privateBrief !== "string" || body.privateBrief.length > 12000 || typeof body.publicSummary !== "string" || body.publicSummary.length > 5000)
      return NextResponse.json({ error: "Campaign summary or private brief is invalid." }, { status: 400 });
    if (!body.deliverableSpecification || typeof body.deliverableSpecification !== "object" || Array.isArray(body.deliverableSpecification))
      return NextResponse.json({ error: "Deliverable specification must be a JSON object." }, { status: 400 });
    if (body.visibility !== "private" && body.visibility !== "public")
      return NextResponse.json({ error: "Campaign visibility is invalid." }, { status: 400 });
    if (typeof body.budgetBaseUnits !== "string" || !/^\d{1,20}$/.test(body.budgetBaseUnits) || BigInt(body.budgetBaseUnits) <= 0n)
      return NextResponse.json({ error: "Campaign budget is invalid." }, { status: 400 });
    if (typeof body.deadline !== "string" || !/^\d{1,12}$/.test(body.deadline) || typeof body.reviewSeconds !== "string" || !/^\d{1,8}$/.test(body.reviewSeconds))
      return NextResponse.json({ error: "Campaign deadline or review period is invalid." }, { status: 400 });
    if (typeof body.resolver !== "string") return NextResponse.json({ error: "Configured resolver is missing." }, { status: 400 });
    const resolver = new PublicKey(body.resolver).toBase58();
    const payload = campaignTermsPayload({
      resolver,
      title: body.title,
      terms: body.publicTerms,
      budgetBaseUnits: body.budgetBaseUnits,
      deadline: body.deadline,
      reviewSeconds: body.reviewSeconds,
    });
    const termsHash = createHash("sha256").update(payload, "utf8").digest("hex");
    const row = {
      campaign_pda: null,
      startup_wallet: session.wallet,
      title: body.title.trim(),
      public_summary: body.publicSummary.trim(),
      private_brief: body.privateBrief,
      public_terms: body.publicTerms.trim(),
      deliverable_specification: { ...body.deliverableSpecification as Record<string, unknown>, budgetBaseUnits: body.budgetBaseUnits, deadline: body.deadline, reviewSeconds: body.reviewSeconds, resolver },
      on_chain_status: "draft",
      publication_status: "draft",
      terms_version: "settlement-policy-v1",
      terms_hash: hashBytes(termsHash),
      settlement_policy_hash: hashBytes(GROWTH_SETTLEMENT_POLICY_HASH),
      visibility: body.visibility,
    };
    const created = await growthServerDb<CampaignRow[]>("growth_campaigns?select=id,campaign_pda,startup_wallet,title,public_summary,public_terms,private_brief,deliverable_specification,on_chain_status,publication_status,terms_version,terms_hash,settlement_policy_hash,visibility,created_at,updated_at", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(row),
    });
    if (!created[0]) throw new Error("Campaign draft was not saved.");
    return NextResponse.json({ draft: created[0], termsHash }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save campaign draft.";
    const status = /not configured|unavailable/i.test(message) ? 503 : /verified wallet session|origin/i.test(message) ? 401 : 400;
    return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
