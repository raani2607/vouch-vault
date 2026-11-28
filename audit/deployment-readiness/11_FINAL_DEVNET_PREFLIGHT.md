# Final Read-Only Devnet Preflight

**Observed:** 2026-11-28 16:46 UTC (19:46 EAT, approximate command time)

The repository preflight ran with explicit `ANCHOR_PROVIDER_URL=https://api.devnet.solana.com`, the dedicated deployer file in `ANCHOR_WALLET`, and the external program keypair in `VOUCHVAULT_PROGRAM_KEYPAIR`. No deployment or transaction command was invoked.

## Results

- Devnet RPC genesis: `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG` (matches expected).
- Deployer balance: `10.000000 SOL`.
- Program ID: `3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet`; Rust `declare_id!`, Anchor localnet entry, generated IDL address, frontend config, and external program keypair all match. The frontend JSON IDL matches the generated IDL.
- Program address: unoccupied at confirmed commitment; fresh deployment would be required.
- Artifact: `target/deploy/vouchvault_token.so`, 340,976 bytes; SHA-256 `b8edb92a027ad037d36c586ff1a49f3d71b13a683ba518d8470a24f356e76922`. This matches the previously recorded artifact.
- Conservative funding estimate: **about 1.7640 SOL**, comprising current RPC rent-exemption estimates for the program data and program accounts plus the script's 0.03 SOL transaction margin. The 10 SOL balance exceeds this estimate by about 8.236 SOL.
- Pinned Node, pnpm, Anchor, Solana CLI, and platform-tools versions passed the preflight checks.
- **Preflight status: passed.**

## Configuration findings

`Anchor.toml` defaults its provider to `Localnet` and a local payer. This is intentional for development and local tests. The Devnet deployment script invokes the preflight (whose RPC is explicitly hard-coded to canonical Devnet), then invokes `solana program deploy` with explicit Devnet `--url`, dedicated `--keypair`, program keypair, and upgrade authority. It does not rely on Anchor's provider cluster. Do not change global Solana configuration or Anchor's localnet default for this preflight.

`deploy/devnet.toml` is absent. The only reader is `scripts/devnet-preflight.mjs`; it conditionally cross-checks seven literal fields if the file exists and explicitly skips the check if absent. Neither the deployment script nor other inspected source requires it. No manifest was invented or added.

No deployment transaction was sent. A future deployment remains a separate, explicitly authorized action.
