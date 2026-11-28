# Security review

This is an implementation review and test record, not an independent security audit.

## Distribution controls reviewed

- Founder signature and finalized lifecycle required.
- Canonical startup/ledger relationships and ledger-stored vault addresses required.
- Correct mint, Token Program, and canonical PDA vault authority required.
- Destination mint constrained to the startup mint.
- Only the first three allocation buckets are distributable; locked reserve remains vesting-only.
- Checked cumulative outflow cannot exceed the original declaration.
- PDA signing seeds are the existing `mint-authority / founder / startup_id` seeds.
- Event data exposes destination owner and token account for audit.

## Remaining trust and risk

- Founder chooses any destination token account for the same mint within the declared budget; no recipient allowlist, timelock, multisig, or community vote exists.
- The program upgrade authority is retained by the dedicated deployer and can replace program code.
- The vesting founder can delay activation; a schedule with a past start can be immediately partly claimable after activation.
- No schedule update/cancel instruction or account-close path exists.
- Public discovery and recent activity depend on standard RPC scans/history and may be incomplete at scale.
- No independent external audit has been performed. Devnet testing does not prove mainnet security.

## Deployment controls

Deployment and demo scripts hard-code the canonical Devnet RPC and check the expected Devnet genesis hash before sending transactions. The Solana CLI global config remained on Mainnet and was not used. Private keys remain in restrictive external files and are never written to repo files or reports. Verified spend was 1.89479192 SOL from the 10 SOL baseline, below the authorized 3 SOL limit.
