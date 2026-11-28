# Safe Deployment Runbook (Preparation Only)

This runbook does not authorize or perform a deployment. The repository's absolute assignment boundary is no deployment, no token or SOL transfer, and no blockchain transaction. The user's separate manual Devnet faucet funding is the only intended funding step here.

## Before any later deployment phase

1. Preserve the existing program keypair and program ID. Move or securely provision the existing matching keypair outside the repository; do not regenerate it. Verify its derived public address equals `3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet` without printing its contents.
2. Keep `~/.config/solana/vouchvault-devnet-deployer.json` as the dedicated Devnet authority and explicitly use Devnet RPC in a command-scoped environment. Do not change the global CLI wallet or endpoint to accomplish this.
3. Obtain the user's manual funding of the public address, targeting 1.80 Devnet SOL based on the current read-only estimate. Re-run `pnpm devnet:preflight` with `ANCHOR_PROVIDER_URL=https://api.devnet.solana.com`, `ANCHOR_WALLET` set to the deployer path, and `VOUCHVAULT_PROGRAM_KEYPAIR` set to the externally secured matching program keypair path.
4. Add and review a deployment manifest for the Devnet RPC/genesis, address, pinned toolchain, artifact hash, deployer, and intended upgrade authority.
5. Record the preflight output and artifact hash. Confirm the address remains unoccupied, the frontend targets the same program ID on Devnet, and the lifecycle limitations in `06_SECURITY_AND_PRODUCT_BLOCKERS.md` are acceptable for the intended reference demo.
6. Have the user explicitly authorize a separate deployment task if deployment is desired. `pnpm devnet:deploy` submits a transaction and is out of scope for this setup assignment.

## Safe command-scoped read-only preflight

After the program keypair has an approved secure external path, the preflight can be run without changing global Solana CLI configuration:

```sh
ANCHOR_PROVIDER_URL=https://api.devnet.solana.com \
ANCHOR_WALLET="$HOME/.config/solana/vouchvault-devnet-deployer.json" \
VOUCHVAULT_PROGRAM_KEYPAIR="/absolute/external/path/vouchvault-token-program-keypair.json" \
pnpm devnet:preflight
```

Do not run the deploy script as part of this readiness phase.

