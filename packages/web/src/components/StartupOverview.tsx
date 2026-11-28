"use client";

import { useState } from "react";
import type { PublicKey } from "@solana/web3.js";
import { decodeStartupId, EXPLORER } from "@/lib/config";
import {
  BUCKET_METADATA,
  STARTUP_OPERATION_LABELS,
  address,
  formatPercent,
  formatUnits,
  localStorageName,
  shorten,
  uint,
  type TxRow,
} from "@/lib/format";
import { lifecycleStateName, type StartupData } from "@/lib/chain";
import {
  countCompletedLifecycleSteps,
  getStartupLifecycleSteps,
} from "@/lib/lifecycle";
import { CopyButton } from "./CopyButton";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
  ChevronDownIcon,
  LockIcon,
  RefreshIcon,
  SearchIcon,
  SendIcon,
  ShieldCheckIcon,
} from "./Icons";

const RING_COLORS = ["#14F195", "#38BDF8", "#F59E0B", "#A855F7"] as const;

type BucketFormState = Record<0 | 1 | 2, { recipient: string; amount: string }>;

export function AllocationDonut({
  amounts,
  total,
}: {
  amounts: bigint[];
  total: bigint;
}) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const segments = amounts.reduce<
    { color: string; length: number; offset: number }[]
  >((acc, amount, idx) => {
    if (total <= 0n || amount <= 0n) return acc;
    const prevOffset =
      acc.length > 0
        ? acc[acc.length - 1]!.offset + acc[acc.length - 1]!.length
        : 0;
    const share = Number((amount * 10_000n) / total) / 10_000;
    const length = share * circumference;
    acc.push({
      color: RING_COLORS[idx] ?? "#14F195",
      length,
      offset: prevOffset,
    });
    return acc;
  }, []);

  return (
    <div
      className="donut-wrap"
      aria-label="Token allocation distribution chart"
    >
      <svg width="144" height="144" viewBox="0 0 144 144">
        <circle
          cx="72"
          cy="72"
          r={radius}
          fill="none"
          stroke="rgba(148, 163, 184, 0.14)"
          strokeWidth="15"
        />
        {segments.map((seg, idx) => (
          <circle
            key={idx}
            cx="72"
            cy="72"
            r={radius}
            fill="none"
            stroke={seg.color}
            strokeWidth="15"
            strokeDasharray={`${Math.max(0, seg.length - 2)} ${circumference}`}
            strokeDashoffset={-seg.offset}
            strokeLinecap="butt"
            transform="rotate(-90 72 72)"
          />
        ))}
      </svg>
      <div className="donut-center">
        <div>
          <strong>4 Vaults</strong>
          <small>100% Cap</small>
        </div>
      </div>
    </div>
  );
}

export function StartupOverview({
  connected,
  walletKey,
  startups,
  discoveredStartups,
  current,
  selected,
  onSelect,
  history,
  isRefreshing,
  busy,
  onRefresh,
  onNavigateCreate,
  onResumeStartup,
  onDistribute,
  onLookupStartup,
}: {
  connected: boolean;
  walletKey: PublicKey | null;
  startups: StartupData[];
  discoveredStartups: StartupData[];
  current: StartupData | undefined;
  selected: string;
  onSelect: (startupAddress: string) => void;
  history: TxRow[];
  isRefreshing: boolean;
  busy: boolean;
  onRefresh: () => void;
  onNavigateCreate: () => void;
  onResumeStartup: (startup: StartupData) => void;
  onDistribute: (
    startup: StartupData,
    bucketIndex: 0 | 1 | 2,
    recipient: string,
    amount: string,
  ) => void;
  onLookupStartup: (query: string) => Promise<void>;
}) {
  const [directoryTab, setDirectoryTab] = useState<"managed" | "all">(
    connected ? "managed" : "all",
  );
  const [lookupInput, setLookupInput] = useState("");
  const [lookupError, setLookupError] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [openBucket, setOpenBucket] = useState<0 | 1 | 2 | null>(null);
  const [distributionForms, setDistributionForms] = useState<BucketFormState>({
    0: { recipient: "", amount: "" },
    1: { recipient: "", amount: "" },
    2: { recipient: "", amount: "" },
  });

  const visibleList =
    directoryTab === "managed" && connected ? startups : discoveredStartups;
  const activeTab = !connected ? "all" : directoryTab;

  const handleLookup = async (event: React.FormEvent) => {
    event.preventDefault();
    setLookupError("");
    if (!lookupInput.trim()) return;
    setLookingUp(true);
    try {
      await onLookupStartup(lookupInput);
      setLookupInput("");
    } catch (err) {
      setLookupError(
        err instanceof Error ? err.message : "Could not locate startup.",
      );
    } finally {
      setLookingUp(false);
    }
  };

  const updateBucketForm = (
    bucketIndex: 0 | 1 | 2,
    field: "recipient" | "amount",
    value: string,
  ) => {
    setDistributionForms((prev) => ({
      ...prev,
      [bucketIndex]: { ...prev[bucketIndex], [field]: value },
    }));
  };

  const selectedName = current
    ? localStorageName(current, walletKey?.toBase58())
    : "";
  const currentStage = current
    ? lifecycleStateName(current.config.state)
    : "uninitialized";
  const isOwner = Boolean(
    current && walletKey && current.config.authority.equals(walletKey),
  );
  const lifecycleSteps = current
    ? getStartupLifecycleSteps(currentStage, Number(current.ledger.vaultMask))
    : [];
  const completedSteps = current
    ? countCompletedLifecycleSteps(
        currentStage,
        Number(current.ledger.vaultMask),
      )
    : 0;

  const creationRecord = history.find(
    (row) =>
      row.operation === "startup-creation" ||
      row.events.some((event) => event.name === "StartupTokenCreated"),
  );
  const finalizedRecord = history.find(
    (row) =>
      row.operation === "startup-finalization" ||
      row.events.some((event) => event.name === "TokenInitializationFinalized"),
  );

  const allocatedAmounts = current
    ? [
        uint(current.ledger.allocations.marketInventory),
        uint(current.ledger.allocations.startupReserve),
        uint(current.ledger.allocations.communityReserve),
        uint(current.ledger.allocations.lockedReserve),
      ]
    : [];
  const totalDeclared = current ? uint(current.ledger.totalSupply) : 0n;

  return (
    <div className="grid2">
      <section className="card">
        <div className="cardhead">
          <div>
            <div className="inline">
              <h2>
                {current
                  ? selectedName || "Startup token detail"
                  : "Startup token inspector"}
              </h2>
              {current && (
                <span className={`role-pill ${isOwner ? "owner" : "readonly"}`}>
                  {isOwner ? "Your authority" : "Read-only"}
                </span>
              )}
            </div>
            <p className="hint">
              {current
                ? `Authority ${shorten(address(current.config.authority))} · PDA ${shorten(current.address.toBase58())}`
                : "Inspect any onchain startup record or connect a wallet to create and manage your own."}
            </p>
          </div>
          <span
            className={`status ${
              current && currentStage === "finalized" ? "ok" : "warn"
            }`}
          >
            {current
              ? currentStage
              : connected
                ? "No selection"
                : "Public view"}
          </span>
        </div>

        {isRefreshing && !current ? (
          <div className="skeleton-stack" aria-label="Loading startup accounts">
            <div className="skeleton-line lg" />
            <div className="skeleton-grid">
              <div className="skeleton-box" />
              <div className="skeleton-box" />
              <div className="skeleton-box" />
            </div>
            <div className="skeleton-grid two">
              <div className="skeleton-box tall" />
              <div className="skeleton-box tall" />
            </div>
          </div>
        ) : !current ? (
          <div className="empty">
            {connected
              ? "No startup token records were found for this wallet. Look up an existing startup on the right, or initialize a new startup token."
              : "No startup token selected. Choose a discovered startup from the directory or look up a Startup PDA / Mint address."}
            {connected && (
              <div style={{ marginTop: 14 }}>
                <button
                  type="button"
                  className="quiet"
                  onClick={onNavigateCreate}
                >
                  Create a startup token
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div
              className="trust-badges"
              aria-label="On-chain security guarantees"
            >
              <span
                className={`trust-pill ${
                  current.mintState.mintAuthority === null
                    ? "verified"
                    : "pending"
                }`}
              >
                <ShieldCheckIcon size={13} />
                {current.mintState.mintAuthority === null
                  ? "Mint Authority Revoked (Fixed Cap)"
                  : "Temporary Mint Authority Active"}
              </span>
              <span
                className={`trust-pill ${
                  current.mintState.freezeAuthority === null
                    ? "verified"
                    : "pending"
                }`}
              >
                <LockIcon size={13} />
                {current.mintState.freezeAuthority === null
                  ? "Freeze Authority: None"
                  : "Freeze Authority Present"}
              </span>
            </div>

            {currentStage !== "finalized" && (
              <div className="resume-card">
                <div className="resume-head">
                  <div>
                    <span className="eyebrow">
                      INCOMPLETE LIFECYCLE · {completedSteps} OF 7 STEPS DONE
                    </span>
                    <h3>Complete startup initialization</h3>
                    <p className="hint">
                      {isOwner
                        ? "This startup has pending on-chain steps. Resume directly from the current PDA state without re-entering configuration."
                        : "Connect the startup authority wallet to complete the remaining setup steps."}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="primary emerald"
                    disabled={!isOwner || busy}
                    onClick={() => onResumeStartup(current)}
                  >
                    {busy ? "Resuming…" : "Resume & complete setup"}
                  </button>
                </div>
                <ol className="stepper-list">
                  {lifecycleSteps.map((s) => (
                    <li
                      key={s.operation}
                      className={`stepper-item ${s.status}`}
                    >
                      <span className="stepper-dot">
                        {s.status === "done" ? (
                          <CheckIcon size={12} />
                        ) : s.status === "next" ? (
                          <ArrowRightIcon size={12} />
                        ) : (
                          s.index + 1
                        )}
                      </span>
                      <div>
                        <strong>{s.title}</strong>
                        <small>{s.detail}</small>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div className="detailgrid">
              <div className="detail">
                <label>Startup identity · 32 bytes</label>
                <div className="mono detail-row">
                  <span
                    title={decodeStartupId(current.config.startupId)}
                    aria-label={`Full startup identity ${decodeStartupId(current.config.startupId)}`}
                  >
                    {shorten(decodeStartupId(current.config.startupId), 12, 10)}
                  </span>
                  <CopyButton
                    value={decodeStartupId(current.config.startupId)}
                    label="Copy startup identity"
                  />
                </div>
              </div>
              <div className="detail">
                <label>Mint address</label>
                <div className="mono detail-row">
                  <a
                    className="inline"
                    href={EXPLORER(address(current.config.mint))}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {shorten(address(current.config.mint), 10, 8)}
                    <ArrowUpRightIcon size={12} />
                  </a>
                  <CopyButton
                    value={address(current.config.mint)}
                    label="Copy mint address"
                  />
                </div>
              </div>
              <div className="detail">
                <label>Actual SPL mint supply</label>
                <div className="tabular mono">
                  {formatUnits(
                    current.mintState.supply,
                    current.mintState.decimals,
                  )}{" "}
                  tokens
                </div>
              </div>
              <div className="detail">
                <label>Mint authority</label>
                <div
                  className={
                    current.mintState.mintAuthority === null ? "text-ok" : ""
                  }
                >
                  {current.mintState.mintAuthority === null
                    ? "Revoked · None"
                    : shorten(current.mintState.mintAuthority.toBase58())}
                </div>
              </div>
              <div className="detail">
                <label>Freeze authority</label>
                <div
                  className={
                    current.mintState.freezeAuthority === null ? "text-ok" : ""
                  }
                >
                  {current.mintState.freezeAuthority === null
                    ? "None"
                    : shorten(current.mintState.freezeAuthority.toBase58())}
                </div>
              </div>
              <div className="detail">
                <label>Finalized at</label>
                <div>
                  {uint(current.ledger.finalizedAt)
                    ? new Date(
                        Number(current.ledger.finalizedAt) * 1000,
                      ).toLocaleString()
                    : "Not finalized"}
                </div>
              </div>
              <div className="detail">
                <label>Creation transaction</label>
                <div>
                  {creationRecord ? (
                    <>
                      <div className="detail-row">
                        <a
                          className="mono inline"
                          href={EXPLORER(creationRecord.signature, "tx")}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {shorten(creationRecord.signature, 9, 7)}
                          <ArrowUpRightIcon size={12} />
                        </a>
                        <CopyButton
                          value={creationRecord.signature}
                          label="Copy creation signature"
                        />
                      </div>
                      <small className="smallnote">
                        {creationRecord.recordedStatus ??
                          (creationRecord.err ? "Failed" : "Confirmed")}{" "}
                        · {creationRecord.source ?? "RPC discovered"}
                      </small>
                    </>
                  ) : (
                    "No creation signature in local records or recent RPC history."
                  )}
                </div>
              </div>
              <div className="detail">
                <label>Finalization transaction</label>
                <div>
                  {finalizedRecord ? (
                    <>
                      <div className="detail-row">
                        <a
                          className="mono inline"
                          href={EXPLORER(finalizedRecord.signature, "tx")}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {shorten(finalizedRecord.signature, 9, 7)}
                          <ArrowUpRightIcon size={12} />
                        </a>
                        <CopyButton
                          value={finalizedRecord.signature}
                          label="Copy finalization signature"
                        />
                      </div>
                      <small className="smallnote">
                        {finalizedRecord.recordedStatus ??
                          (finalizedRecord.err ? "Failed" : "Confirmed")}{" "}
                        · {finalizedRecord.source ?? "RPC discovered"}
                      </small>
                    </>
                  ) : (
                    "No finalization signature in local records or recent RPC history."
                  )}
                </div>
              </div>
              <div className="detail">
                <label>Startup config PDA</label>
                <div className="mono detail-row">
                  <a
                    className="inline"
                    href={EXPLORER(current.address.toBase58())}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {shorten(current.address.toBase58(), 9, 7)}
                    <ArrowUpRightIcon size={12} />
                  </a>
                  <CopyButton
                    value={current.address.toBase58()}
                    label="Copy startup PDA"
                  />
                </div>
              </div>
            </div>

            <div className="section-subhead">
              <h2>
                Allocation vaults{" "}
                <span className="smallnote">
                  · program-controlled PDAs & live balances
                </span>
              </h2>
            </div>

            {totalDeclared > 0n && (
              <div
                className="alloc-overview-grid"
                aria-label="Token allocation shares"
              >
                <AllocationDonut
                  amounts={allocatedAmounts}
                  total={totalDeclared}
                />
                <div className="alloc-legend">
                  {BUCKET_METADATA.map((meta, i) => {
                    const amount = allocatedAmounts[i] ?? 0n;
                    return (
                      <span key={meta.label} className="alloc-legend-item">
                        <span>
                          <i className={`alloc-swatch ${meta.colorClass}`} />
                          {meta.shortLabel}
                        </span>
                        <b className="tabular mono">
                          {formatPercent(amount, totalDeclared)}
                        </b>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="vaults">
              {current.vaults.map((vault, i) => {
                const meta = BUCKET_METADATA[i]!;
                const allocated = allocatedAmounts[i] ?? 0n;
                const balance = current.balances[i] ?? 0n;
                const distributed =
                  i < 3 ? uint(current.ledger.distributed[i]!) : 0n;
                const remainingAllocation = allocated - distributed;
                const remainingPct =
                  allocated > 0n
                    ? Math.min(
                        100,
                        Math.max(0, Number((balance * 100n) / allocated)),
                      )
                    : 0;
                const isInitialized =
                  vault !== "11111111111111111111111111111111";
                const bucketIdx = i as 0 | 1 | 2;
                const form = i < 3 ? distributionForms[bucketIdx] : null;
                const isFormOpen = i < 3 && openBucket === bucketIdx;

                return (
                  <div className="vault" key={`${meta.label}-${vault}-${i}`}>
                    <div className="vault-top">
                      <label>
                        <i className={`alloc-swatch ${meta.colorClass}`} />{" "}
                        {meta.label}
                      </label>
                      <span className="vault-pct tabular mono">
                        {formatPercent(allocated, totalDeclared)}
                      </span>
                    </div>
                    <strong className="tabular">
                      {formatUnits(balance, current.ledger.decimals)}
                    </strong>
                    <div className="vault-progress">
                      <div
                        className={`vault-progress-fill ${meta.colorClass}`}
                        style={{ width: `${remainingPct}%` }}
                      />
                    </div>
                    <small>
                      Current balance ·{" "}
                      {formatUnits(allocated, current.ledger.decimals)}{" "}
                      allocated
                    </small>
                    {i < 3 && (
                      <small>
                        Distributed{" "}
                        {formatUnits(distributed, current.ledger.decimals)} ·
                        remaining{" "}
                        {formatUnits(
                          remainingAllocation,
                          current.ledger.decimals,
                        )}
                      </small>
                    )}
                    {isInitialized ? (
                      <>
                        <small className="detail-row">
                          <a
                            className="inline"
                            href={EXPLORER(vault)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Vault {shorten(vault, 10, 8)}
                            <ArrowUpRightIcon size={11} />
                          </a>
                          <CopyButton
                            value={vault}
                            label="Copy vault address"
                          />
                        </small>
                        <small className="detail-row">
                          <a
                            className="inline"
                            href={EXPLORER(current.vaultAuthority.toBase58())}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Authority{" "}
                            {shorten(current.vaultAuthority.toBase58(), 8, 6)}
                            <ArrowUpRightIcon size={11} />
                          </a>
                          <CopyButton
                            value={current.vaultAuthority.toBase58()}
                            label="Copy vault authority"
                          />
                        </small>
                      </>
                    ) : (
                      <small className="stat-warn">Vault not created yet</small>
                    )}

                    {i < 3 &&
                      currentStage === "finalized" &&
                      isOwner &&
                      form && (
                        <>
                          <button
                            type="button"
                            className="quiet distribution-toggle"
                            disabled={remainingAllocation <= 0n}
                            onClick={() =>
                              setOpenBucket(isFormOpen ? null : bucketIdx)
                            }
                          >
                            <SendIcon size={12} />
                            <span>
                              {isFormOpen
                                ? "Hide distribution"
                                : `Distribute ${meta.shortLabel}`}
                            </span>
                            <ChevronDownIcon size={13} />
                          </button>
                          {isFormOpen && (
                            <div className="distribution-form">
                              <input
                                aria-label={`${meta.label} recipient wallet`}
                                placeholder="Recipient wallet address"
                                value={form.recipient}
                                onChange={(event) =>
                                  updateBucketForm(
                                    bucketIdx,
                                    "recipient",
                                    event.target.value,
                                  )
                                }
                              />
                              <div className="inline-input-btn">
                                <input
                                  aria-label={`${meta.label} amount`}
                                  placeholder="Amount in tokens"
                                  inputMode="decimal"
                                  value={form.amount}
                                  onChange={(event) =>
                                    updateBucketForm(
                                      bucketIdx,
                                      "amount",
                                      event.target.value,
                                    )
                                  }
                                />
                                <button
                                  type="button"
                                  className="quiet"
                                  disabled={remainingAllocation <= 0n || busy}
                                  onClick={() =>
                                    updateBucketForm(
                                      bucketIdx,
                                      "amount",
                                      formatUnits(
                                        remainingAllocation,
                                        current.ledger.decimals,
                                      ),
                                    )
                                  }
                                >
                                  Max
                                </button>
                              </div>
                              <button
                                type="button"
                                className="primary emerald"
                                disabled={
                                  busy || !form.recipient || !form.amount
                                }
                                onClick={() =>
                                  onDistribute(
                                    current,
                                    bucketIdx,
                                    form.recipient,
                                    form.amount,
                                  )
                                }
                              >
                                Distribute from {meta.shortLabel}
                              </button>
                              <small>
                                Founder-authorized · capped at remaining
                                declared allocation
                              </small>
                            </div>
                          )}
                        </>
                      )}
                  </div>
                );
              })}
            </div>
            <div className="smallnote" style={{ marginTop: 12 }}>
              The founder may distribute the market, startup, and community
              buckets to any token account for this mint, up to each bucket’s
              declared allocation. The locked reserve can only fund vesting
              escrows.
            </div>
          </>
        )}
      </section>

      <section className="card">
        <div className="cardhead">
          <div>
            <h2>Startup directory</h2>
            <p className="hint">
              Switch between startups managed by your wallet or inspect any
              onchain startup.
            </p>
          </div>
          <button
            type="button"
            className="quiet"
            onClick={onRefresh}
            disabled={isRefreshing}
          >
            <RefreshIcon size={13} />
            <span>{isRefreshing ? "Refreshing…" : "Refresh"}</span>
          </button>
        </div>

        <form className="lookup-form" onSubmit={handleLookup}>
          <label htmlFor="startup-lookup" className="sr-only">
            Lookup startup PDA or mint address
          </label>
          <input
            id="startup-lookup"
            value={lookupInput}
            onChange={(e) => {
              setLookupInput(e.target.value);
              setLookupError("");
            }}
            placeholder="Lookup by Startup PDA or Mint address…"
          />
          <button
            type="submit"
            className="quiet"
            disabled={lookingUp || !lookupInput.trim()}
          >
            <SearchIcon size={13} />
            <span>{lookingUp ? "Finding…" : "Inspect"}</span>
          </button>
        </form>
        {lookupError && <p className="inline-error">{lookupError}</p>}

        {connected && (
          <div
            className="segmented directory-toggle"
            role="group"
            aria-label="Startup directory filter"
          >
            <button
              type="button"
              className={activeTab === "managed" ? "selected" : ""}
              onClick={() => setDirectoryTab("managed")}
            >
              My startups ({startups.length})
            </button>
            <button
              type="button"
              className={activeTab === "all" ? "selected" : ""}
              onClick={() => setDirectoryTab("all")}
            >
              All onchain ({discoveredStartups.length})
            </button>
          </div>
        )}

        {isRefreshing && visibleList.length === 0 ? (
          <div className="skeleton-stack">
            <div className="skeleton-box" />
            <div className="skeleton-box" />
          </div>
        ) : visibleList.length === 0 ? (
          <div className="empty">
            {activeTab === "managed"
              ? "No startup records created by this wallet yet."
              : "No onchain startup records found on this cluster."}
          </div>
        ) : (
          <div className="tokenlist">
            {visibleList.map((item) => {
              const itemStage = lifecycleStateName(item.config.state);
              const isSelected =
                current?.address.equals(item.address) ||
                selected === item.address.toBase58();
              const owned = Boolean(
                walletKey && item.config.authority.equals(walletKey),
              );
              return (
                <button
                  type="button"
                  className={`tokenitem ${isSelected ? "selected" : ""}`}
                  key={item.address.toBase58()}
                  onClick={() => onSelect(item.address.toBase58())}
                >
                  <span>
                    <strong>
                      {localStorageName(item, walletKey?.toBase58()) ||
                        shorten(
                          decodeStartupId(item.config.startupId),
                          12,
                          10,
                        ) ||
                        shorten(item.address.toBase58())}
                    </strong>
                    <small>
                      {shorten(address(item.config.mint), 10, 8)} ·{" "}
                      <span
                        className={
                          itemStage === "finalized" ? "text-ok" : "text-warn"
                        }
                      >
                        {itemStage}
                      </span>
                      {owned ? " · yours" : ""}
                    </small>
                  </span>
                  <span className="amount tabular">
                    {formatUnits(
                      item.mintState.supply > 0n
                        ? item.mintState.supply
                        : uint(item.ledger.totalSupply),
                      item.ledger.decimals,
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div style={{ marginTop: 22 }}>
          <div className="cardhead">
            <div>
              <h2>Recent activity</h2>
              <p className="hint">
                Merged locally recorded signatures and recent confirmed RPC
                account history.
              </p>
            </div>
          </div>
          {!history.length ? (
            <div className="smallnote">
              No transaction records are saved for this startup, and recent RPC
              discovery returned no activity.
            </div>
          ) : (
            <div className="siglist">
              {history.map((row) => {
                const statusText =
                  row.recordedStatus ?? (row.err ? "Failed" : "Confirmed");
                return (
                  <div className="sig sig-activity" key={row.signature}>
                    <div className="sig-meta">
                      <strong>
                        {row.operation
                          ? STARTUP_OPERATION_LABELS[row.operation]
                          : row.events.length
                            ? row.events
                                .map((event) =>
                                  event.name.replace(/([A-Z])/g, " $1"),
                                )
                                .join(", ")
                            : "Program transaction"}
                      </strong>
                      <small>
                        {row.slot ? `Slot ${row.slot} · ` : ""}
                        {row.timestamp
                          ? `${new Date(row.timestamp * 1000).toLocaleString()} · `
                          : ""}
                        <span
                          className={
                            statusText === "failed" || statusText === "Failed"
                              ? "text-err"
                              : "text-ok"
                          }
                        >
                          {statusText}
                        </span>{" "}
                        · {row.source ?? "RPC discovered"}
                      </small>
                      {row.events
                        .filter(
                          (event) => event.name === "AllocationDistributed",
                        )
                        .map((event) => {
                          const recipient = String(event.data.recipient ?? "");
                          const destination = String(
                            event.data.destination ?? "",
                          );
                          return (
                            <small key={recipient + destination}>
                              Distribution · {String(event.data.amount ?? "?")}{" "}
                              base units to{" "}
                              {recipient ? (
                                <a
                                  className="inline"
                                  href={EXPLORER(recipient)}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  {shorten(recipient, 8, 6)}
                                  <ArrowUpRightIcon size={11} />
                                </a>
                              ) : (
                                "unknown recipient"
                              )}
                              {destination ? (
                                <>
                                  {" "}
                                  · token account{" "}
                                  <a
                                    className="inline"
                                    href={EXPLORER(destination)}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    {shorten(destination, 8, 6)}
                                    <ArrowUpRightIcon size={11} />
                                  </a>
                                </>
                              ) : null}
                            </small>
                          );
                        })}
                    </div>
                    <div className="inline">
                      <CopyButton
                        value={row.signature}
                        label="Copy transaction signature"
                      />
                      <a
                        className="inline"
                        href={EXPLORER(row.signature, "tx")}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {shorten(row.signature, 8, 6)}
                        <ArrowUpRightIcon size={12} />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
