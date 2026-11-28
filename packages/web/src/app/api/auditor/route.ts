import { NextResponse } from "next/server";
import { validatePublicUrl, extractClaims } from "@/lib/auditor/research";
import { getEvidence } from "@/lib/auditor/solana";
import { investigate } from "@/lib/auditor/agent";
import { signReportContext } from "@/lib/auditor/context";

export const runtime = "nodejs";
export const maxDuration = 90;

export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length") ?? 0) > 12_000) return NextResponse.json({ error: "Investigation request is too large." }, { status: 413 });
    const body = await request.json() as { website?: unknown; mint?: unknown; prompt?: unknown };
    if (typeof body.website !== "string" || typeof body.mint !== "string" || typeof body.prompt !== "string") return NextResponse.json({ error: "Website, mint address and investigation prompt are required." }, { status: 400 });
    if (body.prompt.length > 1200) return NextResponse.json({ error: "Investigation prompts are limited to 1,200 characters." }, { status: 400 });
    if (body.website.length > 2048) return NextResponse.json({ error: "Website URL is too long." }, { status: 400 });
    if (!process.env.FIRECRAWL_API_KEY || !process.env.GROQ_API_KEY) return NextResponse.json({ error: "Auditor setup is incomplete. Configure FIRECRAWL_API_KEY and GROQ_API_KEY in the server environment." }, { status: 503 });
    const url = await validatePublicUrl(body.website);
    const mintAddress = body.mint.trim();
    if (mintAddress.length < 32 || mintAddress.length > 44) return NextResponse.json({ error: "Enter a valid Solana token mint address." }, { status: 400 });
    const claims = await extractClaims(url, process.env.FIRECRAWL_API_KEY);
    const evidence = await getEvidence(mintAddress);
    const result = await investigate(body.prompt.trim().slice(0, 1200), mintAddress, claims, evidence, process.env.GROQ_API_KEY);
    const contextToken = signReportContext({ mint: mintAddress, claims }, process.env.GROQ_API_KEY);
    return NextResponse.json({ claims, evidence, ...result, contextToken, cluster: "Devnet" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The investigation failed unexpectedly.";
    return NextResponse.json({ error: message.slice(0, 350) }, { status: 502 });
  }
}
