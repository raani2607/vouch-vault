"use client";

import { useState } from "react";
import type {
  Finding,
  OnchainEvidence,
  PublicClaim,
} from "@/lib/auditor/types";
import { ArrowUpRightIcon, ShieldCheckIcon, SparklesIcon } from "./Icons";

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

export function Auditor({ activeMint = "" }: { activeMint?: string }) {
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
        body: JSON.stringify({
          question,
          mint,
          contextToken: result.contextToken,
        }),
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
            ? {
                ...previous,
                evidence: body.evidence!,
                findings: body.findings!,
              }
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
        <div className="eyebrow eyebrow-pill">
          <ShieldCheckIcon size={12} />
          VOUCHVAULT AI AUDITOR · DEVNET
        </div>
        <h2>Investigate the promise. Check the chain.</h2>
        <p>
          Firecrawl extracts explicit public commitments. Solana RPC supplies
          verified current account evidence. Deterministic rules assign each
          status; Groq synthesizes the audit explanation.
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
            <div className="inline-input-btn">
              <input
                id="auditor-mint"
                required
                minLength={32}
                maxLength={44}
                placeholder="Devnet SPL mint address"
                value={mint}
                onChange={(e) => setMint(e.target.value)}
              />
              {activeMint && (
                <button
                  type="button"
                  className="quiet"
                  disabled={busy}
                  onClick={() => setMint(activeMint)}
                  title="Fill with the mint address of the currently selected startup"
                >
                  Use active mint
                </button>
              )}
            </div>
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
        <div style={{ marginTop: 14 }}>
          <button className="primary emerald" disabled={busy}>
            <SparklesIcon size={14} />
            <span>
              {busy
                ? "Investigating…"
                : result
                  ? "Run investigation again"
                  : "Start investigation"}
            </span>
          </button>
        </div>
        {busy && (
          <ol className="audit-progress">
            <li>1. Reading public tokenomics source</li>
            <li>2. Fetching current Solana Devnet state</li>
            <li>3. Comparing claims with deterministic rules</li>
            <li>4. Preparing evidence explanation</li>
          </ol>
        )}
        {error && (
          <div className="audit-error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="quiet"
              onClick={() => void executeAudit()}
            >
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
              <a
                className="quiet inline"
                href={result.evidence.explorerUrl}
                target="_blank"
                rel="noreferrer"
              >
                <span>Open mint in Explorer</span>
                <ArrowUpRightIcon size={12} />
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
                <strong
                  className={
                    result.evidence.mintAuthority === null ? "text-ok" : ""
                  }
                >
                  {result.evidence.mintAuthority ?? "None (Revoked)"}
                </strong>
              </div>
              <div>
                <small>Freeze authority</small>
                <strong
                  className={
                    result.evidence.freezeAuthority === null ? "text-ok" : ""
                  }
                >
                  {result.evidence.freezeAuthority ?? "None"}
                </strong>
              </div>
              {result.evidence.startup && (
                <>
                  <div>
                    <small>Startup account</small>
                    <strong>
                      <a
                        className="inline"
                        href={`https://explorer.solana.com/address/${result.evidence.startup.address}?cluster=devnet`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {result.evidence.startup.address}
                        <ArrowUpRightIcon size={11} />
                      </a>
                    </strong>
                  </div>
                  <div>
                    <small>Lifecycle</small>
                    <strong className="text-cyan">
                      {result.evidence.startup.state}
                    </strong>
                  </div>
                </>
              )}
            </div>
            <small className="smallnote">
              Observed {new Date(result.evidence.observedAt).toLocaleString()} ·
              Account state is a snapshot; it does not establish future use.
            </small>
          </section>

          <section className="card">
            <div className="eyebrow">DETERMINISTIC COMPARISON</div>
            <h2>Findings ({result.findings.length})</h2>
            <div className="findings">
              {result.findings.map((f, i) => {
                const claimUnit = result.claims.find(
                  (c) => c.label === f.claim,
                )?.unit;
                return (
                  <article className="finding" key={`${f.claim}-${i}`}>
                    <div className="finding-top">
                      <h3>{f.claim}</h3>
                      <span
                        className={`finding-status ${f.status.toLowerCase()}`}
                      >
                        {label[f.status]}
                      </span>
                    </div>
                    <div className="finding-diff">
                      <div className="finding-col">
                        <span>Public Claim</span>
                        <p>
                          {f.publishedValue ?? "No claim found"}
                          {claimUnit ? ` ${claimUnit}` : ""}
                        </p>
                      </div>
                      <div className="finding-col">
                        <span>On-Chain Truth</span>
                        <p className="mono">
                          {f.onchainValue ??
                            "Not established from available evidence"}
                        </p>
                      </div>
                    </div>
                    <p>{f.explanation}</p>
                    {f.source && (
                      <blockquote>
                        “{f.source.excerpt}”
                        <a
                          href={f.source.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <span>{f.source.title}</span>
                          <ArrowUpRightIcon size={12} />
                        </a>
                      </blockquote>
                    )}
                    {f.evidence && (
                      <a
                        className="inline smallnote"
                        href={f.evidence.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <span>{f.evidence.label}</span>
                        <ArrowUpRightIcon size={11} />
                      </a>
                    )}
                  </article>
                );
              })}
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
            {answer && (
              <p className="audit-explanation" style={{ marginTop: 12 }}>
                {answer}
              </p>
            )}
          </section>
        </>
      )}
    </section>
  );
}
