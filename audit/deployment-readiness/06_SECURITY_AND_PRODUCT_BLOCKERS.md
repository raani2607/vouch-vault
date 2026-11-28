# Security and Product Blockers

## Allocation vaults

The contract creates and funds four PDA-controlled SPL token accounts. Only the locked reserve has a transfer path, into vesting escrows. Market inventory, startup reserve, and community reserve have no spending or distribution instruction and are not operational treasuries. A safe reference demonstration can use zero allocations in these three buckets and a positive locked reserve; the code accepts zero bucket allocations. This demonstrates the fixed supply and vesting flow, but does not demonstrate operational market/startup/community treasuries. Nonzero balances in those buckets remain unusable until policy and guarded distribution instructions exist.

## Vesting activation and claiming

`create_vesting_schedule` moves the allocated tokens into a schedule escrow and records an inactive schedule. `activate_vesting_schedule` is a separate founder-authorized instruction/transaction. Until activation, the beneficiary cannot claim. Schedule times are supplied at creation; a past start time can mean some vesting is already accrued when the founder activates later. The UI currently creates and then activates as two transactions. A safe demo should show both confirmations and clearly state the timestamps, escrow balance, activation, and beneficiary. The beneficiary then claims only vested amounts using the beneficiary wallet; each claim is a separate transaction.

## Startup lifecycle transaction sequence

The current frontend flow is not atomic across the full lifecycle. It submits seven sequential transactions for a new startup: (1) initialize startup and mint, (2–5) create each of four allocation vaults, (6) fund allocations, and (7) finalize and revoke mint authority. Each instruction is atomic individually, not as a group. The frontend can resume a partially completed lifecycle by reading state and creating missing vaults or continuing from Funded. Record every signature and verify the resulting mint and balances.

## Mint authority versus program upgrade authority

`finalize_startup` removes the SPL mint authority for the created token mint; it cannot be restored through this program. This does not make the Solana program immutable. The deployment script passes the deployer wallet as `--upgrade-authority`, retaining the ability to replace program code unless separately relinquished through Solana's upgradeable loader. For a demo, document the program ID, deployment signature, binary hash, current upgrade authority, and whether it remains retained or is deliberately revoked. Never imply mint-authority revocation also revokes upgrade authority.

## Validator integration testing

Three local-validator integration tests remain unverified. `scripts/test-local-validator.mjs` starts a validator bound to `127.0.0.1`, creates a temporary payer, uses only a local validator airdrop, and removes its temporary ledger/payer on exit. It also rewrites `target/idl/vouchvault_token.json` in the checkout. To run without changing this checkout or its generated artifacts, use a disposable worktree or temporary copy; place the current `.so`, IDL, and generated types there, install/link dependencies for that isolated path, and run `pnpm test:validator` from it. Inspect and discard that temporary tree afterward. Do not point this runner at Devnet.

