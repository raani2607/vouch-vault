# Repository Architecture

## Repository map

```text
programs/vouchvault-token/src/lib.rs    Anchor program, state, account contexts, math, Rust tests
tests/token-lifecycle.ts                Anchor local-validator integration tests
packages/chain-config/src/index.ts      shared cluster guards, explorer helpers, integer fee math
packages/chain-config/test/index.test.ts Vitest shared package tests
packages/web/src/app/page.tsx           client application, wallet state, refresh and user journeys
packages/web/src/components/             startup wizard, overview, vesting, simulator, common UI
packages/web/src/lib/chain.ts           Anchor client, PDA derivation, RPC reads, transaction builders
packages/web/src/lib/config.ts          cluster, ID, units, vesting display and helper exports
packages/web/src/generated/             committed IDL and generated TypeScript client type
scripts/                                IDL check, env, validator, Devnet preflight/deployment
toolchain/                              container build and verification runner
Anchor.toml, Cargo.toml, package.json    workspace and pinned toolchain/package orchestration
```

There is one Rust crate (`programs/vouchvault-token`, Anchor 1.2.2, edition 2021), SPL Token via `anchor-spl` feature `token`, and no Token-2022 path. Solana/Agave is pinned at 4.1.2. The frontend uses Next.js 16 App Router, React 19, TypeScript 5.9, Anchor JS Core 1.2.2, `@solana/web3.js` 1.99, Phantom and Solflare wallet adapters. Shared package uses TypeScript/Vitest. No server API, database, or external indexer is present.

## Components and data flow

1. `providers.tsx` wraps the app in wallet-adapter providers; `page.tsx` obtains the selected wallet and coordinates overview/create/vesting/simulator panes.
2. `config.ts` chooses devnet by default (or explicit localnet), pins RPC/program ID, checks the network genesis hash, parses base units and validates inputs.
3. `chain.ts` instantiates Anchor `Program` from committed generated IDL; derives startup, allocation, mint authority, mint, vault, schedule and escrow PDAs; reads account state via RPC and builds wallet-signed transactions.
4. `lib.rs` validates signers, PDAs, state, SPL accounts, transfers and mint authority; emits events and persists authoritative account state.
5. Frontend refresh fetches public and wallet-owned accounts, schedules, token balances and up to ten recent signatures per activity target. It merges localStorage history with RPC logs. User-facing name is stored locally, not in the program.

There is no actual application server. Transaction signatures and confirmed state are on-chain; selected startup names and some locally recorded transaction metadata are browser-local hints and are not authoritative.

## On-chain architecture and account relationships

- `StartupConfig`: PDA `["startup", authority, startup_id]`; authority, mint, lifecycle state and bumps.
- `AllocationLedger`: PDA `["allocation", authority, startup_id]`; startup link, total, decimals, four amounts/addresses, vault bitmask, locked assignment and finalization time.
- mint: PDA `["mint", authority, startup_id]`, owned by original SPL Token Program. `MintAuthority` PDA `["mint-authority", authority, startup_id]` is temporary mint authority and token-account owner.
- allocation vault token accounts: PDA `["vault", startup_config, bucket_index]`, four indices 0..3, mint- and authority-constrained.
- `VestingSchedule`: PDA `["vesting", startup_config, schedule_id]`; beneficiary, mint, schedule times, total, claimed, active.
- escrow token account: PDA `["vesting-escrow", startup_config, schedule_id]`, token authority is schedule PDA.

Rust instruction entry points (`lib.rs:16-369`): `initialize_startup`, `create_allocation_vault`, `fund_allocations`, `finalize_startup`, `create_vesting_schedule`, `activate_vesting_schedule`, `claim_vested`. No on-chain instruction performs a swap or fee distribution. No account close or schedule update instruction exists.

## Entry points / journeys

- App entry: `packages/web/src/app/layout.tsx`, `app/page.tsx`.
- Wallet providers: `components/providers.tsx`; wallet selection UI in `TopBar.tsx`.
- Create: `CreateStartupWizard.tsx` → `createStartup` → initialize, four vault setup transactions, funding, finalization.
- Resume: `StartupOverview.tsx` → `resumeStartup`, refetch state and execute missing lifecycle instructions.
- Public lookup/read: `fetchStartupByAddressOrMint`, `listPublicStartups`, `StartupOverview.tsx`.
- Vesting create/activate/claim: `VestingManager.tsx` → corresponding `chain.ts` builders.
- Fee preview: `TreasurySimulator.tsx` → shared bigint `calculateTreasuryFeeSplit`; it never sends a transaction.

## Configuration / deployment

`Anchor.toml` declares the same program ID for localnet and devnet, but provider defaults Localnet. The ID is consistent across `declare_id!`, generated IDL and frontend. `devnet-preflight.mjs` checks hashes, tool versions, binary and RPC address; it found no program account at the declared ID and blocked on absence of an external deployer keypair. The IDL comparison passes against `target/idl`; this is local consistency, not a deployment proof. `deploy/devnet.toml` is absent. No transaction signature or deployment manifest exists.

## External dependencies / limits

RPC is the public canonical Solana endpoint selected by `chain-config`; no RPC vendor key is required. Directory and activity rely on RPC account scans/log history without an indexer. Large-scale directory scans and sequential RPC loads may not scale. The local verification script uses Podman/Docker, and its validator subscript rewrites a generated target IDL file before running tests.
