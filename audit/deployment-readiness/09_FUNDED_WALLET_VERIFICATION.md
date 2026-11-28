# Funded Devnet Wallet Verification

**Observed:** 2026-11-28 16:46 UTC (19:46 EAT, approximate command time)

- Address: `6QZmvsvqYLNqVmyck1YNPxpboVPAocEh2JR3zkzbA6v2`
- RPC: `https://api.devnet.solana.com`
- Cluster: Solana Devnet; genesis hash returned `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG`, matching the pinned Devnet genesis.
- Balance: **10.000000 SOL**, queried read-only at confirmed commitment.
- Address validity: accepted by Solana CLI and derived from the configured deployer keypair; the private file contents were not displayed.

The five most recent signature query returned two successful system transfers of 5 SOL each to this address, at 2026-11-28 16:32:28 UTC and 16:32:52 UTC. Both signatures reported no execution error. This supports the reported funding; the current balance query is the authoritative balance observation.

No transaction, transfer, or airdrop was initiated by this verification.
