import { NextResponse } from "next/server";
import { verifyReportContext } from "@/lib/auditor/context";
import { getEvidence } from "@/lib/auditor/solana";
import { investigate } from "@/lib/auditor/agent";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length") ?? 0) > 65_000) return NextResponse.json({ error: "Follow-up request is too large." }, { status: 413 });
    const body = await request.json() as { question?: unknown; mint?: unknown; contextToken?: unknown };
    if (typeof body.question !== "string" || body.question.length > 500 || typeof body.mint !== "string" || body.mint.length < 32 || body.mint.length > 44 || typeof body.contextToken !== "string") return NextResponse.json({ error: "Invalid follow-up request." }, { status: 400 });
    if (!process.env.GROQ_API_KEY) return NextResponse.json({ error: "GROQ_API_KEY is not configured in the server environment." }, { status: 503 });
    const context = verifyReportContext(body.contextToken, process.env.GROQ_API_KEY, body.mint);
    const evidence = await getEvidence(context.mint);
    const result = await investigate(`Follow-up question about this tokenomics investigation: ${body.question}`, context.mint, context.claims, evidence, process.env.GROQ_API_KEY);
    return NextResponse.json({ answer: result.explanation, findings: result.findings, evidence }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message.slice(0, 350) : "Follow-up failed." }, { status: 502 });
  }
}
