# Vesting and Tokenomics

## Supply and four vaults

`initialize_startup` stores a declared total and four exact base-unit allocations, rejecting overflow and any sum mismatch (`lib.rs:16-46, 398-412`). Decimals are limited to 9. The four categories in `AllocationBucket` are MarketInventory, StartupReserve, CommunityReserve, LockedReserve (`414-429`). Four separately created token accounts use deterministic bucket-index PDAs and common PDA authority (`459-475`). Funding mints each nonzero allocation into its account and checks total supply (`93-158`). Finalization checks every account's exact amount before revoking mint authority (`161-221`).

After creation/funding, token holders can transfer normally under SPL Token rules; the vaults themselves cannot be moved without their authority. Since no instructions spend buckets 0-2, those balances are stuck in practice. Locked reserve is incrementally transferred to per-schedule escrow; there is no allocation decrease, but cumulative `locked_amount_assigned` caps commitments at the original locked amount (`241-282`).

## Vesting

Schedule inputs require `start >= 0`, `start < end`, and `start <= cliff <= end`, and positive amount (`224-250`). The schedule reserves tokens immediately into a PDA escrow and is initially inactive (`256-281`). Founder activates it separately (`297-317`).

`vested_amount` returns zero before either start or cliff; at/after end it returns all tokens; otherwise floor(`total_locked × (now − start) / (end − start)`) (`372-396`). Therefore at exact cliff the beneficiary gets the linear amount accrued from start to cliff, not an all-at-once cliff grant. Claim is `vested − claimed`, requires positive amount and cumulative claimed ≤ total, and moves tokens atomically to a beneficiary-owned account (`320-369`).

Beneficiary cannot be swapped after creation; update/cancel instruction absent. Only recorded beneficiary can claim. The UI can create an ATA idempotently in the same transaction as claim (`chain.ts:928-991`). Schedule is enforced on-chain, not just displayed.

Rust unit tests cover before cliff, exact cliff, mid-schedule, end and post-end (`lib.rs:739-747`). Local-validator test source covers early/partial/full claims, no extra claim and attacker claim rejection (`tests/token-lifecycle.ts:402-625`), but was not executed.

## Treasury / fee math

Rust `treasury_math::calculate_fee_split` performs 50 bps total and 20 bps protocol, with LP remainder; protocol split 50/30/remainder in u128 (`lib.rs:757-833`). Shared TS implementation exists and Rust/TS unit tests cover one reference vector and selected edge amounts. No instruction calls Rust fee math. No DEX/swap CPI, fee recipient, collector, treasury PDA, distribution transaction, duplicate protection or on-chain fee accounting exists. `TreasurySimulator.tsx:14-32` calculates a preview in browser only. README's scope note correctly admits no fee-routing instruction; other broad claims about treasury economics should be qualified.

## Invariants

| Invariant | Source-level status | Evidence / limit |
|---|---|---|
| Total allocations equal initial supply | Enforced | checked sum at `lib.rs:23-27`; positive supply, successful funding verifies mint supply. |
| Total claimed ≤ schedule allocation | Enforced | checked `claimed + amount` and cap at `330-337`. |
| Escrow cannot be overdrawn by program | Enforced by accounting and Token Program | amount computed against vested/claimed; CPI fails if escrow insufficient; atomic transaction. |
| Unauthorized user cannot alter allocations | Enforced by founder signer/address; no edit instruction | contexts at `460-497`; absence of update path. |
| Finalized project cannot mint more | Enforced for this mint | mint authority set to None at `199-210`; fixed Token Program; no restore path. |
| Finalization cannot repeat | Enforced | Funded-only state at `161-165`, then state Finalized. |
| Fee distributions conserve units | Math-only | remainder equality in unit tests; no actual distribution exists. |
| Beneficiary cannot claim another's allocation | Enforced | signer plus equality check at `320-327`; destination owner constraint at `566-567`. |
| Four vaults cannot be duplicated/substituted | Enforced | bitmask and stored address match at `77-84`, `490-497`. |

## Edge cases

At exactly cliff, accrued linear amount is claimable; one second before cliff none. At maturity and afterward full remainder is claimable. Repeated claims only transfer newly vested amount; tiny schedules floor until a base unit vests. Zero-value schedule rejected, zero-value claim rejected, schedule total bounded by reserve. `i64` range arithmetic uses checked subtraction and `u128` multiplication. No user-supplied negative timestamp accepted. Schedule times can be in the past/future; activation may be late. Claim requires a pre-existing escrow and correct token account; front end handles ATA creation atomically.

## Status

- Fixed supply creation/funding/revocation: **IMPLEMENTED BUT NOT FULLY VERIFIED** (source strong, validator suite not run, no deployment).
- Four allocation accounts: **IMPLEMENTED AND VERIFIED in source**, purposes not operational beyond locked reserve.
- Vesting escrow and claims: **IMPLEMENTED BUT NOT FULLY VERIFIED** (runtime integration source exists, not executed).
- Treasury fee arithmetic: **IMPLEMENTED AND VERIFIED as local math**.
- Treasury collection/routing/swap: **NOT IMPLEMENTED**.
