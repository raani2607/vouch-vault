"use client";

import { CLUSTER, EXPLORER, PROGRAM_ID } from "@/lib/config";
import { shorten } from "@/lib/format";
import { CopyButton } from "./CopyButton";
import { ArrowUpRightIcon } from "./Icons";

export function NetworkStats({
  rpcVerified,
  balance,
  connected,
  managedCount,
  discoveredCount,
  programReady,
}: {
  rpcVerified: boolean | null;
  balance: number | null;
  connected: boolean;
  managedCount: number;
  discoveredCount: number;
  programReady: boolean | null;
}) {
  const lowSol = connected && balance !== null && balance < 0.02;

  return (
    <section className="stats" aria-label="Environment summary">
      <div className="stat">
        <div className="stat-head">
          <label>Network verification</label>
          <span
            className={`pulse-dot ${rpcVerified ? "live text-ok" : rpcVerified === false ? "text-err" : "text-warn"}`}
            aria-hidden="true"
          />
        </div>
        <strong className="stat-md">
          {rpcVerified === null
            ? "Checking…"
            : rpcVerified
              ? CLUSTER === "devnet"
                ? "Devnet confirmed"
                : "Localnet confirmed"
              : "Not verified"}
        </strong>
        <small>
          {CLUSTER === "devnet"
            ? "Genesis hash matched"
            : "Local validator loopback RPC"}
        </small>
      </div>
      <div className="stat accent-cyan">
        <div className="stat-head">
          <label>Wallet SOL</label>
        </div>
        <strong className="tabular">
          {balance === null ? "—" : balance.toFixed(4)}
        </strong>
        <small className={lowSol ? "stat-warn" : undefined}>
          {!connected
            ? "Connect a wallet"
            : lowSol
              ? "Low balance · creator lifecycle needs ~0.014 SOL"
              : "Confirmed wallet balance"}
        </small>
      </div>
      <div className="stat accent-violet">
        <div className="stat-head">
          <label>Startup tokens</label>
        </div>
        <strong className="tabular">
          {connected ? managedCount : discoveredCount}
        </strong>
        <small>
          {connected
            ? `${managedCount} managed · ${discoveredCount} total onchain`
            : "Discovered on configured cluster"}
        </small>
      </div>
      <div className="stat">
        <div className="stat-head">
          <label>Program status</label>
          <span
            className={`pulse-dot ${programReady ? "live text-ok" : programReady === false ? "text-err" : "text-warn"}`}
            aria-hidden="true"
          />
        </div>
        <strong className="stat-md">
          {programReady === null
            ? "Checking…"
            : programReady
              ? "Deployed"
              : "Unavailable"}
        </strong>
        <small className="inline-meta">
          <a
            className="mono inline"
            href={EXPLORER(PROGRAM_ID.toBase58())}
            target="_blank"
            rel="noreferrer"
          >
            {shorten(PROGRAM_ID.toBase58(), 8, 6)}
            <ArrowUpRightIcon size={12} />
          </a>
          <CopyButton value={PROGRAM_ID.toBase58()} label="Copy program ID" />
        </small>
      </div>
    </section>
  );
}
