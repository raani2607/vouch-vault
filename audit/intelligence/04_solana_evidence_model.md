# Solana evidence model

The evidence reader pins RPC to Devnet, uses the protected program ID `3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet`, the generated IDL discriminators, and the source-defined account offsets/seeds. It reads SPL mint supply/decimals/authorities, finds a `StartupConfig` linked to the mint, derives and ownership-checks the allocation ledger from authority and startup ID, reads allocations/distribution counters, and validates four vault token mints and balances. Explorer URLs and evidence observation time are included. The opt-in live test passed against the reference mint and expected vault balances.

This proves current account state only. It does not establish intended future vault use. Vesting schedule enumeration and history scans are not implemented in this phase; vesting commitments return UNVERIFIABLE. Evidence is limited to one VouchVault-linked startup per mint.

The work added no program deployment or transaction. Existing on-chain records are documented in `audit/implementation/` and linked from the README.
