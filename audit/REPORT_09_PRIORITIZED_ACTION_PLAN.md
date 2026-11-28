# Prioritized Action Plan

Effort is an estimate for one experienced engineer; “risk” means chance of regressions in existing behavior.

## P0 — Critical blockers

| Task | Problem / paths | Change and why | Dependencies | Effort / regression risk | Acceptance criteria |
|---|---|---|---|---|---|
| Establish a verifiable Devnet demo | No program account and placeholders: `README.md:145-159`, `scripts/devnet-preflight.mjs`, `deploy/devnet.toml` absent | Configure authorized external deployer/program keypair, pass read-only preflight, deploy only under explicit authorization, create disposable reference startup, record addresses/signatures/hash. Makes all claims independently testable. | Dedicated secure Devnet key and sufficient Devnet SOL; no source change needed for deployment. | 0.5–1 day; low code risk, high operational sensitivity. | Independent Explorer/RPC checks confirm executable program, mint, fixed supply, vaults, finalization; README contains real links and reproducible steps. |
| Correct claims and setup expectations | README says “atomic” at `21`, `42-53`; `chain.ts:494-664` sequences instructions | Say resumable multi-transaction setup and show partial states/fees; alternatively design a transaction plan only after size/compute validation. Prevent judge/user misinformation. | Product language decision. | 2–4 hours; low. | README/UI accurately disclose separate signatures and recovery. |
| Decide how funded vaults become usable | `lib.rs:69-221`; no spending path for buckets 0–2 | Define per-vault transfer policy and then implement narrowly scoped instructions, or remove/rename buckets and supply claims. User value requires spendable allocations. | Product/authority policy; security review. | 1–3 days; medium/high. | Each live bucket has documented recipient/authority/cap rules, tests and no unauthorized transfer paths; or UI clearly labels inaccessible balances as reserved. |

## P1 — High impact

| Task | Problem / paths | Change and why | Dependencies | Effort / regression risk | Acceptance criteria |
|---|---|---|---|---|---|
| Run and publish local-validator evidence | Integration source exists but unexecuted; wrapper modifies target IDL (`scripts/test-local-validator.mjs:42-45`) | Make runner use a temporary copy or leave IDL untouched; run all lifecycle tests. Gives runtime evidence for account constraints/CPI. | Preserve inspection-only until audit done; then implementation authorization. | 0.5–1 day; medium. | Clean-tree before/after; 3 integration cases pass and logs recorded. |
| Ship public verification view as product centerpiece | `chain.ts:297-479`, `StartupOverview.tsx` | Present declared vs observed amounts, mint/freeze authority, lifecycle, schedules, escrows and event/Explorer links; label local identity/history. Turns existing primitives into useful independent verification. | Devnet demo and UX acceptance criteria. | 1–2 days; medium. | A visitor without wallet can inspect reference project and reconcile every displayed field. |
| Define vesting activation semantics | `lib.rs:224-318`, `VestingManager.tsx` | Combine schedule creation/activation or clearly gate “pending activation”; decide whether start time is fixed at create or activation. Reduces founder-controlled ambiguity. | Tokenomics policy decision. | 0.5–1 day; medium. | Tests prove intended exact-cliff, late-activation and claim behavior. |
| Add public metadata identity | `CreateStartupWizard.tsx`, `lib/format.ts`, `chain.ts` | Make project name/info portable through a specified URI/hash/on-chain record; retain provenance and avoid treating browser name as chain fact. | Metadata format/hosting choice. | 1–2 days; medium. | Independent browser resolves same canonical name and verifies metadata reference. |

## P2 — Important enhancements

| Task | Problem / paths | Change and why | Dependencies | Effort / regression risk | Acceptance criteria |
|---|---|---|---|---|---|
| Scale public discovery | `chain.ts:331-354` full `all()` and per-account hydration | Add indexed pagination or a small reconciled indexer only if deployment usage needs it; account scans remain source of truth. | Expected project count/provider behavior. | 2–5 days; medium. | Directory pages quickly at target dataset size; every result reconciles to RPC accounts. |
| Broaden invariant/security tests | Rust tests only math; integration covers main lifecycle but not every invalid account/state | Add randomized math and account substitution/state transition/rollback cases. | Stable validator runner. | 1–2 days; medium. | CI includes all named invariants; deterministic seed/reproducibility. |
| Document upgrade authority | `scripts/deploy-devnet.sh:20-25`, README deployment section | State whether program upgrade authority remains, who controls it and planned governance/renunciation. Distinguish it from irreversible mint authority. | Deployment policy. | 2–4 hours; low. | Public key/policy independently verifiable and presented in demo. |

## P3 — Optional

| Task | Problem / paths | Change and why | Dependencies | Effort / regression risk | Acceptance criteria |
|---|---|---|---|---|---|
| UX polish for account refresh/error provenance | `app/page.tsx`, `chain.ts:994-1032` | Show last refresh, RPC source, partial/unavailable activity and confirmation vs finalization. | None. | 0.5–1 day; low. | RPC outage/partial history is visibly distinguished from verified empty state. |
| Consider measurable transparency indicators | current account facts | Add simple evidence checks only after the verifier exists; never imply overall project quality from a single score. | Defined methodology and user validation. | 1–2 days; medium. | Every indicator has transparent inputs and documented limitations. |

## Recommended sequence

1. Resolve claim and vault utility/product scope decisions.
2. Produce Devnet demo evidence with guarded deployment flow.
3. Run runtime integration tests using a non-mutating wrapper.
4. Ship public verifier UX and canonical project identity.
5. Only then expand treasury economics or add indexing.
