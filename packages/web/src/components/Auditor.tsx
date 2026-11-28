"use client";

import { useState } from "react";
import type { Finding, OnchainEvidence, PublicClaim } from "@/lib/auditor/types";

type Result = {
  claims: PublicClaim[];
  evidence: OnchainEvidence;
  findings: Finding[];
  explanation: string;
  toolCalls: Array<{ name: string; result: unknown }>;
  contextToken: string;
  cluster: string;
};
const label: Record<Finding["status"], string> = {
  MATCH: "MATCH",
  DISCREPANCY: "DISCREPANCY",
  UNVERIFIABLE: "UNVERIFIABLE",
  NOT_DISCLOSED: "NOT DISCLOSED",
};

export function Auditor() {
  const [website, setWebsite] = useState("");
  const [mint, setMint] = useState("");
  const [prompt, setPrompt] = useState(
    "Compare the project's public tokenomics commitments with the current Devnet evidence. Explain gaps and uncertainties.",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");

  async function executeAudit() {
    setBusy(true);
    setError("");
    setAnswer("");
    try {
      const response = await fetch("/api/auditor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ website, mint, prompt }),
      });
      const body = (await response.json()) as Result & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Investigation failed.");
      setResult(body);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Investigation failed. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function run(event: React.FormEvent) {
    event.preventDefault();
    await executeAudit();
  }

  async function followup(event: React.FormEvent) {
    event.preventDefault();
    if (!result) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auditor/followup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, mint, contextToken: result.contextToken }),
      });
      const body = (await response.json()) as {
        answer?: string;
        error?: string;
        evidence?: OnchainEvidence;
        findings?: Finding[];
      };
      if (!response.ok) throw new Error(body.error ?? "Follow-up failed.");
      setAnswer(body.answer ?? "No answer returned.");
      if (body.evidence && body.findings) {
        setResult((previous) =>
          previous
            ? { ...previous, evidence: body.evidence!, findings: body.findings! }
            : previous,
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Follow-up failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auditor-layout">
      <div className="card auditor-intro">
        <div className="eyebrow">VOUCHVAULT AI AUDITOR · DEVNET</div>
        <h2>Investigate the promise. Check the chain.</h2>
        <p>
          Firecrawl finds explicit public commitments. Solana RPC supplies
          current account evidence. Deterministic code assigns each status;
          Groq helps explain the evidence.
        </p>
      </div>
      <form className="card auditor-form" onSubmit={run}>
        <div className="fields">
          <div className="field">
            <label htmlFor="auditor-site">Project website</label>
            <input
              id="auditor-site"
              type="url"
              required
              placeholder="https://project.example/tokenomics"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="auditor-mint">Solana token mint</label>
            <input
              id="auditor-mint"
              required
              minLength={32}
              maxLength={44}
              placeholder="Devnet SPL mint address"
              value={mint}
              onChange={(e) => setMint(e.target.value)}
            />
          </div>
          <div className="field full">
            <label htmlFor="auditor-prompt">Investigation request</label>
            <textarea
              id="auditor-prompt"
              rows={3}
              maxLength={1200}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </div>
        </div>
        <button className="primary" disabled={busy}>
          {busy
            ? "Investigating…"
            : result
              ? "Run investigation again"
              : "Start investigation"}
        </button>
        {busy && (
          <ol className="audit-progress">
            <li>Reading public tokenomics source</li>
            <li>Fetching current Solana Devnet state</li>
            <li>Comparing claims with deterministic rules</li>
            <li>Preparing evidence explanation</li>
          </ol>
        )}
        {error && (
          <div className="audit-error" role="alert">
            {error}{" "}
            <button type="button" onClick={() => void executeAudit()}>
              Retry
            </button>
          </div>
        )}
      </form>
      {result && (
        <>
          <section className="card">
            <div className="cardhead">
              <div>
                <div className="eyebrow">EVIDENCE SNAPSHOT</div>
                <h2>Solana {result.cluster}</h2>
              </div>
              <a href={result.evidence.explorerUrl} target="_blank" rel="noreferrer">
                Open mint in Explorer ↗
              </a>
            </div>
            <div className="evidence-grid">
              <div>
                <small>Supply</small>
                <strong>{result.evidence.supplyBaseUnits} base units</strong>
              </div>
              <div>
                <small>Decimals</small>
                <strong>{result.evidence.decimals}</strong>
              </div>
              <div>
                <small>Mint authority</small>
                <strong>{result.evidence.mintAuthority ?? "None"}</strong>
              </div>
              <div>
                <small>Freeze authority</small>
                <strong>{result.evidence.freezeAuthority ?? "None"}</strong>
              </div>
              {result.evidence.startup && (
                <>
                  <div>
                    <small>Startup account</small>
                    <strong>
                      <a
                        href={`https://explorer.solana.com/address/${result.evidence.startup.address}?cluster=devnet`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {result.evidence.startup.address}
                      </a>
                    </strong>
                  </div>
                  <div>
                    <small>Lifecycle</small>
                    <strong>{result.evidence.startup.state}</strong>
                  </div>
                </>
              )}
            </div>
            <small>
              Observed {new Date(result.evidence.observedAt).toLocaleString()} ·
              Account state is a snapshot; it does not establish future use.
            </small>
          </section>
          <section className="card">
            <div className="eyebrow">DETERMINISTIC COMPARISON</div>
            <h2>Findings</h2>
            <div className="findings">
              {result.findings.map((finding, index) => (
                <article className="finding" key={`${finding.claim}-${index}`}>
                  <div className="finding-top">
                    <h3>{finding.claim}</h3>
                    <span
                      className={`finding-status ${finding.status.toLowerCase()}`}
                    >
                      {label[finding.status]}
                    </span>
                  </div>
                  <p>
                    <b>Public claim:</b> {finding.publishedValue ?? "No claim found"}
                    {result.claims.find((claim) => claim.label === finding.claim)
                      ?.unit
                      ? ` ${result.claims.find((claim) => claim.label === finding.claim)?.unit}`
                      : ""}
                  </p>
                  <p>
                    <b>On-chain:</b>{" "}
                    {finding.onchainValue ?? "Not established from available evidence"}
                  </p>
                  <p>{finding.explanation}</p>
                  {finding.source && (
                    <blockquote>
                      “{finding.source.excerpt}”
                      <a href={finding.source.url} target="_blank" rel="noreferrer">
                        {finding.source.title} ↗
                      </a>
                    </blockquote>
                  )}
                  {finding.evidence && (
                    <a href={finding.evidence.url} target="_blank" rel="noreferrer">
                      {finding.evidence.label} ↗
                    </a>
                  )}
                </article>
              ))}
            </div>
          </section>
          <section className="card">
            <div className="eyebrow">GROQ EXPLANATION</div>
            <h2>What the evidence says</h2>
            <p className="audit-explanation">{result.explanation}</p>
            <form className="followup" onSubmit={followup}>
              <label htmlFor="followup">Ask about this investigation</label>
              <div>
                <input
                  id="followup"
                  required
                  maxLength={500}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="What should I inspect next?"
                />
                <button className="primary" disabled={busy}>
                  Ask
                </button>
              </div>
            </form>
            {answer && <p className="audit-explanation">{answer}</p>}
          </section>
        </>
      )}
    </section>
  );
}
