# Implementation plan and decisions

## Existing functionality retained

- Anchor PDAs for startup config, allocation ledger, original SPL mint, mint/vault authority, allocation vaults, vesting schedules, and vesting escrow.
- Checked fixed-supply allocation sum, exact funding, mint-authority revocation, and locked-reserve vesting escrow/claims.
- Direct RPC public discovery and account reads, wallet cluster verification, resumable setup, and transaction status handling.

## Gaps addressed

1. Add a founder-authorized, per-bucket capped distribution instruction for market, startup reserve, and community reserve. Preserve locked reserve exclusively for vesting.
2. Record cumulative outflow in the allocation ledger and emit an event containing bucket, source, destination, recipient, amount, cumulative outflow, and remaining declared allocation.
3. Add a founder UI form, exact base-unit conversion, recipient ATA creation, and explicit disclosure of recipient authority and allocation caps.
4. Add integration coverage for authorized transfer, unauthorized founder, over-allocation, and blocked locked-reserve transfer.
5. Build, test, deploy to the authorized Devnet target, demonstrate a real startup/distribution/vesting/claim workflow, independently reread RPC state, and replace outdated README placeholders and claims.

## Decisions and implications

- No recipient allowlist was added because the current product policy allows the founder to choose recipient token accounts. The ledger enforces total bucket outflow, and the emitted event makes each recipient inspectable. This is a founder-controlled policy and must not be described as permissionless or immutable recipient governance.
- `AllocationLedger` gained `distributed: [u64; 3]`. No program had previously been deployed at the target address, so no live account migration was needed. Future layout changes will require a migration or a new account/program design.
- Existing vesting timestamps and economics remain unchanged. Schedule activation remains a separate founder gate; past starts can create immediately claimable amounts.
- The reference demo uses only Devnet and project-controlled wallets; no faucet request or unrelated transfer was made.

## Deployment dependencies

Pinned Anchor/Solana toolchain, existing external program keypair, dedicated Devnet deployer, matching IDs across Rust/Anchor/IDL/frontend, a green local validator suite, canonical Devnet genesis verification, artifact hash and cost preflight, and total spending under 3 SOL.
