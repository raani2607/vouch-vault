# Public verification results

Verification performed against canonical Devnet RPC on 2026-11-28. The reusable read-only command is `node scripts/verify-reference-demo.mjs`.

- RPC genesis matches `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG`.
- Program account exists, is executable, and is owned by `BPFLoaderUpgradeab1e11111111111111111111111`.
- Solana CLI reports ProgramData `9UjRcWF2r8EyHxCGoYwwxz9Lttb8ASB7q2mpPC8T9ER9`, expected upgrade authority, and deployed data length 367,328 bytes.
- Mint supply is 1,000,000 base units at 6 decimals; mint authority and freeze authority are both null.
- Vault balances are 75,000 / 100,000 / 100,000 / 100,000 (375,000 total); 25,000 market units were distributed to the beneficiary, 600,000 moved from the locked reserve into vesting escrow, and 300,700 of escrow tokens were claimed. The conservation check is `375,000 vault + 25,000 distributed + 299,300 escrow + 300,700 claimed = 1,000,000`.
- Distribution destination/recipient and transfer amount are on the `AllocationDistributed` event and confirmed transaction.
- Vesting schedule is active, beneficiary matches the recorded demo wallet, claimed is 300,700 of 600,000, and escrow balance is 299,300.
- Beneficiary token balance is 325,700 (25,000 allocation distribution + 300,700 vesting claim).
- All 14 deployment/reference transaction signatures report finalized status and no error.

The direct RPC account read verifies current values. The explorer page may display additional token metadata or RPC presentation beyond the program state. Public display names remain browser-local and are not verified by these checks.
