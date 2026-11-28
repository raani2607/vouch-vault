# AI Engineering Handoff

## Project

VouchVault is a Solana tokenomics prototype: founders initialize a fixed-supply SPL Token mint, partition supply across four deterministic token accounts, finalize by revoking mint authority, and optionally escrow a portion of the locked reserve in beneficiary vesting schedules. The product idea is independently verifiable token allocations and vesting for startup communities.

## System map

- On-chain code: `programs/vouchvault-token/src/lib.rs` (Anchor 1.2.2, original SPL Token only).
- Web: `packages/web/src/app/page.tsx` and components; client uses Phantom/Solflare wallet adapter.
- RPC/Anchor transactions and PDAs: `packages/web/src/lib/chain.ts`; cluster/units: `lib/config.ts`; generated IDL/types: `packages/web/src/generated/`.
- Shared math/config: `packages/chain-config/src/index.ts`.
- Tests: Rust unit tests in `lib.rs`; Vitest under both packages; local validator suite `tests/token-lifecycle.ts`.
- Configuration: `Anchor.toml` program ID `3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet`, same in source, IDL and frontend.

PDA layout: startup `[startup, authority, startup_id]`; ledger `[allocation, authority, startup_id]`; mint authority `[mint-authority, authority, startup_id]`; mint `[mint, authority, startup_id]`; allocation vault `[vault, startup_config, bucket_index]`; schedule `[vesting, startup_config, schedule_id]`; escrow `[vesting-escrow, startup_config, schedule_id]`.

## Implemented

- Exact checked allocation sum and supply declaration.
- Four Token Program vault PDAs; mint funding requires four created vaults.
- Finalization checks supply/balances/freeze authority and permanently sets mint authority to None.
- Locked reserve can be assigned to finalized-project vesting escrow; founder activates; beneficiary claims checked linear vesting after cliff.
- Client can resume partially completed setup, checks Devnet/localnet genesis before transactions, tracks submitted signatures, directly reads accounts and displays an explicitly local fee simulator.

## Gaps / security notes

- No deployed Devnet program at configured ID (read-only RPC query confirmed absent); README deployment fields are placeholders. No demo mint/finalization signatures.
- Setup is multiple wallet-signed transactions, not atomic across the lifecycle; recovery exists. README overstates atomicity.
- Market, startup and community reserve vaults have no spending/distribution instructions; balances will be stuck under current code.
- Treasury fee math is helper + simulator only; no swap CPI, fee collection, distribution, fee recipient, or treasury PDA.
- Vesting is on chain, but schedule creation escrows immediately and founder activation is a separate gate. Start may be in past.
- Display startup names and local history are browser storage; not canonical/shared.
- Upgrade authority policy is not established by source review; mint authority revocation does not revoke program upgrade authority.
- No critical/high exploit was established in the implemented paths, but this is not an independent audit. Validator tests were not run.

## Build/test state observed

- `pnpm test`: pass, shared 35; web 22.
- `pnpm typecheck`: pass.
- `cargo test --workspace --locked`: pass, 4 Rust tests, Anchor macro cfg warnings.
- `pnpm idl:check`: pass; generated web IDL matches target IDL.
- `pnpm verify:env`: pass pinned versions.
- Devnet preflight: blocked (expected dedicated keypair inside repository/open parent and `ANCHOR_WALLET` unset); confirmed no program account at target; no deployment sent.
- Rust fmt check: failed because `cargo-fmt` component unavailable.
- Anchor validator integration suite: not run; wrapper writes target IDL before execution. Full build/lint/Clippy also not run.

## Recommended sequence

1. Resolve product scope and correct atomicity/treasury claims.
2. Decide spend controls for three reserve buckets; remove or relabel them if no usable path is intended.
3. Use explicit authorization and secure external Devnet keys to produce a reference deployment/project with transaction links, after passing preflight.
4. Adjust validator runner to avoid mutating generated project files, then run runtime integration suite.
5. Build the public verifier around declared/actual allocations, mint authority, freeze state, schedule/escrow state and event links; add portable project metadata.

Detailed evidence and findings are in `REPORT_03_SMART_CONTRACT_AUDIT.md`, `REPORT_06_TESTING_AND_DEPLOYMENT.md`, and `REPORT_09_PRIORITIZED_ACTION_PLAN.md`. Treat the 55/100 hackathon score as provisional and source-based.
