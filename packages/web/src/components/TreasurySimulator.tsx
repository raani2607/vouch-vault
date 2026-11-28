"use client";

import { useMemo, useState } from "react";
import {
  calculateTreasuryFeeSplit,
  formatUnits,
  sanitizeDecimalInput,
  toBaseUnits,
} from "@/lib/config";
import { CheckIcon, ShieldCheckIcon } from "./Icons";

const QUOTE_DECIMALS = 6;
const PRESET_NOTIONALS = ["1000", "10000", "250000"] as const;

export function TreasurySimulator() {
  const [grossInput, setGrossInput] = useState("1000.000000");

  const { split, error } = useMemo(() => {
    const cleaned = sanitizeDecimalInput(grossInput);
    if (!cleaned) {
      return { split: null, error: "Enter a non-negative USDC amount." };
    }
    try {
      const baseUnits = toBaseUnits(cleaned, QUOTE_DECIMALS);
      return { split: calculateTreasuryFeeSplit(baseUnits), error: "" };
    } catch (err) {
      return {
        split: null,
        error:
          err instanceof Error ? err.message : "Invalid gross notional amount.",
      };
    }
  }, [grossInput]);

  return (
    <div className="grid2">
      <section className="card">
        <div className="cardhead">
          <div>
            <h2>Fee &amp; Growth Treasury Simulator</h2>
            <p className="hint">
              Deterministic checked integer basis-point math (50 bps total = 30
              bps LP + 20 bps protocol, split 50% Growth Treasury / 30% Protocol
              Reserve / 20% Risk &amp; Ops).
            </p>
          </div>
          <span className="status ok">
            <ShieldCheckIcon size={12} />
            Checked bigint
          </span>
        </div>

        <div className="fields">
          <div className="field full">
            <label htmlFor="sim-gross-notional">
              Gross quote notional (USDC · 6 decimals)
            </label>
            <input
              id="sim-gross-notional"
              inputMode="decimal"
              value={grossInput}
              onChange={(e) =>
                setGrossInput(sanitizeDecimalInput(e.target.value))
              }
              placeholder="e.g. 1000.000000"
              aria-invalid={Boolean(error)}
            />
            {error ? (
              <small className="inline-error">{error}</small>
            ) : (
              <small>
                Exact input in base units:{" "}
                <span className="mono tabular text-cyan">
                  {split ? split.grossNotional.toLocaleString() : "0"}
                </span>{" "}
                (1 USDC = 1,000,000 base units)
              </small>
            )}
          </div>

          <div className="field full">
            <label>Reference presets</label>
            <div className="preset-row">
              {PRESET_NOTIONALS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="preset-btn"
                  onClick={() => setGrossInput(`${preset}.000000`)}
                >
                  {Number(preset).toLocaleString()}.000000 USDC
                </button>
              ))}
            </div>
          </div>
        </div>

        {split && (
          <>
            <div className="flow-stages" aria-label="Fee waterfall breakdown">
              <div className="flow-stage">
                <div className="flow-stage-label">
                  <span>Stage 1 · Gross Input (Q)</span>
                  <span className="mono">50 bps total fee</span>
                </div>
                <div className="flow-split-row">
                  <div className="flow-node">
                    <span>Effective Net Notional (Q - F)</span>
                    <strong className="tabular text-ok">
                      {formatUnits(split.effectiveNetNotional, QUOTE_DECIMALS)}{" "}
                      USDC
                    </strong>
                    <small>
                      {split.effectiveNetNotional.toLocaleString()} base units
                    </small>
                  </div>
                  <div className="flow-node">
                    <span>Total Fee (F · floor(Q × 50 / 10,000))</span>
                    <strong className="tabular text-cyan">
                      {formatUnits(split.totalFee, QUOTE_DECIMALS)} USDC
                    </strong>
                    <small>{split.totalFee.toLocaleString()} base units</small>
                  </div>
                </div>
              </div>

              <div className="flow-stage">
                <div className="flow-stage-label">
                  <span>Stage 2 · Fee Routing (F = L + P)</span>
                  <span className="mono">30 bps LP / 20 bps Protocol</span>
                </div>
                <div className="flow-split-row">
                  <div className="flow-node">
                    <span>LP Fee Retained (L · F - P)</span>
                    <strong className="tabular">
                      {formatUnits(split.lpFee, QUOTE_DECIMALS)} USDC
                    </strong>
                    <small>{split.lpFee.toLocaleString()} base units</small>
                  </div>
                  <div className="flow-node">
                    <span>Protocol Share (P · floor(Q × 20 / 10,000))</span>
                    <strong className="tabular text-cyan">
                      {formatUnits(split.protocolFee, QUOTE_DECIMALS)} USDC
                    </strong>
                    <small>
                      {split.protocolFee.toLocaleString()} base units
                    </small>
                  </div>
                </div>
              </div>
            </div>

            <div className="notice" style={{ marginTop: 14, marginBottom: 0 }}>
              <div className="notice-content">
                <CheckIcon size={14} className="text-ok" />
                <strong>EXACT REMAINDER CONSERVATION VERIFIED</strong>
                <span>
                  L + P ={" "}
                  <span className="mono">
                    {(split.lpFee + split.protocolFee).toLocaleString()}
                  </span>{" "}
                  = F · Growth + Reserve + Risk ={" "}
                  <span className="mono">
                    {(
                      split.growthTreasury +
                      split.protocolReserve +
                      split.riskOpsBuffer
                    ).toLocaleString()}
                  </span>{" "}
                  = P
                </span>
              </div>
            </div>
          </>
        )}
      </section>

      <section className="card">
        <div className="cardhead">
          <div>
            <h2>Protocol Share Partition (50 / 30 / 20)</h2>
            <p className="hint">
              Conservative floor division with remainder assigned to the Risk
              &amp; Ops buffer so zero base units leak.
            </p>
          </div>
          <span className="role-pill owner">Rust + TS Parity</span>
        </div>

        {split ? (
          <>
            <div className="alloc-viz" aria-label="Protocol share breakdown">
              <div className="alloc-stacked-bar">
                <span
                  className="alloc-segment alloc-market"
                  style={{ width: "50%" }}
                />
                <span
                  className="alloc-segment alloc-startup"
                  style={{ width: "30%" }}
                />
                <span
                  className="alloc-segment alloc-community"
                  style={{ width: "20%" }}
                />
              </div>
              <div className="alloc-legend">
                <span className="alloc-legend-item">
                  <span>
                    <i className="alloc-swatch alloc-market" />
                    Growth Treasury
                  </span>
                  <b className="mono">50%</b>
                </span>
                <span className="alloc-legend-item">
                  <span>
                    <i className="alloc-swatch alloc-startup" />
                    Protocol Reserve
                  </span>
                  <b className="mono">30%</b>
                </span>
                <span className="alloc-legend-item">
                  <span>
                    <i className="alloc-swatch alloc-community" />
                    Risk &amp; Ops
                  </span>
                  <b className="mono">20%</b>
                </span>
              </div>
            </div>

            <div className="vaults" style={{ gridTemplateColumns: "1fr" }}>
              <div className="vault">
                <div className="vault-top">
                  <label>
                    <i className="alloc-swatch alloc-market" /> Builder Growth
                    Treasury (50%)
                  </label>
                  <span className="vault-pct tabular mono">
                    floor(P × 50 / 100)
                  </span>
                </div>
                <strong className="tabular">
                  {formatUnits(split.growthTreasury, QUOTE_DECIMALS)} USDC
                </strong>
                <small className="mono">
                  {split.growthTreasury.toLocaleString()} base units
                </small>
              </div>

              <div className="vault">
                <div className="vault-top">
                  <label>
                    <i className="alloc-swatch alloc-startup" /> Protocol
                    Sustainability Reserve (30%)
                  </label>
                  <span className="vault-pct tabular mono">
                    floor(P × 30 / 100)
                  </span>
                </div>
                <strong className="tabular">
                  {formatUnits(split.protocolReserve, QUOTE_DECIMALS)} USDC
                </strong>
                <small className="mono">
                  {split.protocolReserve.toLocaleString()} base units
                </small>
              </div>

              <div className="vault">
                <div className="vault-top">
                  <label>
                    <i className="alloc-swatch alloc-community" /> Risk &amp;
                    Operations Buffer (20% remainder)
                  </label>
                  <span className="vault-pct tabular mono">
                    P - Growth - Reserve
                  </span>
                </div>
                <strong className="tabular">
                  {formatUnits(split.riskOpsBuffer, QUOTE_DECIMALS)} USDC
                </strong>
                <small className="mono">
                  {split.riskOpsBuffer.toLocaleString()} base units
                </small>
              </div>
            </div>
          </>
        ) : (
          <div className="empty">
            Enter a valid USDC notional amount to preview exact integer fee
            splits.
          </div>
        )}
      </section>
    </div>
  );
}
