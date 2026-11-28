# Smart contract changes

## `distribute_allocation`

Arguments: `bucket: AllocationBucket`, `amount: u64`.

- Requires finalized startup and the founder authority signer.
- Constrains startup and allocation ledger PDAs and their relationship.
- Constrains all three source vaults to the addresses saved in the ledger, the correct mint, and canonical mint-authority PDA.
- Requires the destination to be a Token Program account for the configured mint.
- Rejects zero amounts and the locked-reserve bucket.
- Uses checked cumulative accounting per bucket and enforces `distributed <= declared allocation`.
- Transfers using the canonical mint-authority PDA signer seeds.
- Emits `AllocationDistributed` with source/destination/recipient/mint, amount, cumulative distributed, and remaining allocation.

The allocation limit is cumulative and does not depend on current vault balance alone. Normal token account authority constraints also prevent direct external spending from PDA-owned vaults. The token transfer and ledger write occur in one Solana instruction and roll back together on failure.

## Account layout

`AllocationLedger` now stores three `u64` distributed counters for market, startup reserve, and community reserve. The locked reserve is tracked by existing `locked_amount_assigned` and vesting schedule accounting. No live accounts needed migration because the program address was unoccupied before deployment.

## Frontend

The generated Anchor IDL/types were rebuilt and synced. The founder overview offers recipient and token amount inputs for the three distributable buckets, creates the recipient ATA idempotently, displays current balance/distributed/remaining amounts, and renders recipient/destination details when the RPC activity decoder finds the distribution event. The app validates the configured cluster before transaction submission.

## Other protocol guarantees preserved

Allocation conservation, four canonical vaults, fixed supply, mint authority removal, no freeze authority, locked reserve escrow ownership, beneficiary signer checks, and checked vesting calculations are preserved. Vesting semantics were not changed.
