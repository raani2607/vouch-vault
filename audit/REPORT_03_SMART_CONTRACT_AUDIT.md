# Smart Contract Audit

Reviewed the sole Rust source file, `programs/vouchvault-token/src/lib.rs` (864 lines). Findings are source review observations, not a formal audit. Severity reflects impact in the present code and deployment state.

## Instructions reviewed

| Instruction | Accounts / authority / PDAs | State and CPI | Assessment |
|---|---|---|---|
| `initialize_startup` (`16-67`) | startup-authority signer pays; initializes startup and ledger PDAs; checks mint-authority PDA; initializes mint PDA under original Token Program | Created state, declared allocation sum; `initialize_mint2`, decimals ≤9, no freeze authority | Proper signer/PDA/account ownership setup; atomic instruction. |
| `create_allocation_vault` (`69-91`) | startup authority signer/address; linked startup/ledger; canonical authority PDA; mint address; init vault PDA with Token Program mint and owner constraints | Created-only, bitmask duplicate guard; records vault address | Properly scoped; one bucket per transaction. |
| `fund_allocations` (`93-159`) | startup authority; linked config/ledger; mint authority PDA; four ledger-addressed token accounts with correct mint/authority | Created-only, complete bitmask, zero mint supply and correct authority; four conditional `mint_to` CPI calls; verifies final supply then Funded | Transaction atomicity protects partial CPI failure. |
| `finalize_startup` (`161-222`) | startup authority; linked config/ledger; canonical mint/authority, four ledger-addressed vaults | Funded-only; exact mint/vault balance, absent freeze authority, expected mint authority; `set_authority(MintTokens,None)` then Finalized | Revocation is irreversible for this Token Program mint: null authority cannot later sign a restore. No reserve destination/transfer validation needed. |
| `create_vesting_schedule` (`224-295`) | startup authority; linked startup/ledger, mint, locked vault, vault authority PDA; initialized schedule/escrow PDAs; beneficiary system account | Finalized-only; time/amount/locked cap checked; moves locked tokens to schedule-owned escrow; records inactive schedule | Strong escrow custody. `locked_amount_assigned` is cumulative assignment, not reduced as schedules pay; correctly prevents assigning over original reserve. |
| `activate_vesting_schedule` (`297-318`) | startup authority address; startup PDA; schedule PDA linked to startup | Only checks inactive/nonzero, flips active | Founder can delay activation indefinitely; schedule's start time may already be in the past. No funds lost, but effective vesting may start before public activation. |
| `claim_vested` (`320-369`) | beneficiary signer; schedule PDA; exact escrow PDA/address; beneficiary-owned token account of schedule mint; mint address; Token Program | Active and beneficiary checks; computes claimable, transfers under schedule PDA signer and updates claimed | Correct beneficiary isolation, bounded accounting, atomic state/transfer. No zero claim, repeat after fully claimed fails. |

## Security analysis

**PDA/account validation:** seed sets are distinct by prefix and fixed-size fields. Startup, ledger, mint authority, mint, vault, schedule and escrow are constrained on relevant paths (`438-571`). Ledger startup links are checked on mutation. The funding/finalization accounts are matched to ledger-stored vault keys and validate mint and token authority. Schedule creation requires vault index 3 and correct mint/authority. Claims derive schedule/escrow from stored startup/id and check the schedule's mint. No arbitrary token program is accepted (`Program<Token>`). No account close instruction exists.

**Authorization:** founder must sign creation, vault creation, funding, finalization, vesting creation and activation. Beneficiary alone claims. Founders cannot change stored allocations or modify an existing schedule because no update instruction exists. This is immutability by absence of instructions, but also means schedule recovery/cancellation is impossible. No unauthorized treasury withdrawal path exists because no withdrawals are implemented.

**Supply/lifecycle:** `initialize_startup` requires positive supply, decimals ≤9 and checked exact allocation sum. All allocation vaults are created in Created state; funding requires all four, zero supply and valid mint authority; state changes to Funded only after exact mint supply check; finalization checks all four balances and revokes authority before state update. Solana transaction rollback makes CPI/state failure atomic per instruction. Lifecycle is not a single atomic multi-instruction transaction. Each instruction rechecks state; repeated fund/finalize fail. After finalization mint authority is `None`; no program path can restore it.

**Arithmetic:** checked u64 sum, checked locked assignment, u128 vesting product and u128 fee intermediates. Vesting uses floor division; exact cliff starts release at the linear fraction elapsed, not a cliff-unlock of accrued amount. At end/maturity, full amount releases. `now` comes from Clock and supplied schedule times are non-negative/order checked. No negative duration possible through creation. Fee math is standalone code, not protocol execution.

**CPI:** SPL Token CPI targets are fixed by `Program<Token>`. All CPI calls are original Token Program `initialize_mint2`, `mint_to`, `set_authority`, `transfer`. PDA signer seeds correspond to account constraints. No external arbitrary program CPI surface.

## Findings

### HIGH — Three funded allocation buckets have no usable program path

**Evidence:** only instruction set in `lib.rs:16-369`; minting places supply in market/startup/community/locked vaults (`93-158`); only locked reserve has a withdrawal-like transfer (`224-267`).

**Issue / impact:** allocations 0-2 remain controlled by an off-curve PDA with no implemented instruction to spend or distribute. This means the stated market inventory, startup reserve, and community incentive purposes are not currently usable, despite the initial supply being fixed. This is primarily a functionality/product blocker, not a demonstrated theft vulnerability.

**Remediation:** specify each vault's allowed recipient, authority policy, caps and event/accounting model; implement guarded instructions and negative authorization tests, or remove/relabel buckets until such policy exists.

### MEDIUM — On-chain schedule activation is a separate founder-controlled gate

**Evidence:** schedule is created inactive at `268-281`; activation requires only founder address and sets active (`297-317`).

**Issue / impact:** a fully escrowed schedule does not become claimable until a second founder transaction. A founder can withhold activation, and because the start timestamp is caller-supplied, a late activation can expose tokens immediately according to past elapsed time. This behavior is not a bypass of the written schedule math, but the UI should not present creation as an active lock.

**Remediation:** make create+activate one instruction/transaction where possible, or define explicit activation semantics and display `pending activation` distinctly. Consider anchoring start to activation if that is intended.

### LOW — SPL Token program has no explicit constraint on initialization mint account beyond owner and PDA

**Evidence:** `InitializeStartup` uses `UncheckedAccount` with `init`, fixed `owner=token_program.key()`, PDA and exact space (`438-455`), then initializes via fixed token program (`47-57`).

**Issue / impact:** review confirms ownership and seeds are constrained and initialization failure rolls back; no exploitable weakness found. Typed mint cannot be used before initialization. This is a maintainability note only; no finding is raised.

## Instruction inventory summary

Seven instructions, three account state types, seven event types, one error enum, no admin upgrade controls in-program, no close/update instruction, no treasury instruction, no Token-2022 extension path. Deployment upgrade authority is separate from mint authority and is not evidenced as renounced.

## Important unverified items

No on-chain integration test was executed in this audit. Rust unit tests do not invoke Solana runtime or prove account constraints. Local-validator tests exist at `tests/token-lifecycle.ts:91-626`, but wrapper rewrites a generated target IDL, so running it would violate inspection-only. No independent audit or deployed binary/source hash match was supplied.
