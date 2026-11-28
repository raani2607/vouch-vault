# Environment Inventory

Assessment date: 2026-11-27. This report records the current workspace and local toolchain; it is not a deployment authorization.

## Configuration and tools

| Item | Current finding |
|---|---|
| Anchor provider cluster | `Localnet` in `Anchor.toml`; the provider wallet path is `toolchain/localnet-payer.json`, which is currently missing. |
| Anchor program entries | Localnet and Devnet both use `3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet`. |
| Frontend cluster | Defaults to Devnet; `NEXT_PUBLIC_VOUCHVAULT_CLUSTER` can select Devnet or Localnet. `.env.example` sets Devnet for the frontend and Localnet for the backend. |
| Global Solana CLI | `solana-cli 4.1.2`; global CLI RPC currently points to Mainnet and a personal wallet path. This global selection was not used for funding or changed. |
| Anchor CLI | `anchor-cli 1.2.2`. |
| Rust / Cargo | `rustc 1.99.1`; `cargo 1.99.1`. |
| Node / pnpm | Node `v24.22.0`; pnpm `12.11.2`. |
| Validator / platform tools | `solana-test-validator 4.1.2`; `avm platform-tools resolve` reports v1.57. |
| Existing deployment artifact | `target/deploy/vouchvault_token.so`, 340,976 bytes; SHA-256 `b8edb92a027ad037d36c586ff1a49f3d71b13a683ba518d8470a24f356e76922`. |
| Program keypair | `target/deploy/vouchvault_token-keypair.json` exists, file mode 600, and derives the configured program ID. It is under the repository and its parent directory is mode 775, so it is not suitable as-is for the external deployment-key policy. |
| Environment variables | `ANCHOR_WALLET` and `VOUCHVAULT_PROGRAM_KEYPAIR` were absent in the inspected shell. No `.env` values were read or reported. |
| Deployment manifest | `deploy/devnet.toml` is absent. |

The repository `.gitignore` excludes `target/`, `.env*` (except `.env.example`), and localnet payer files. The existing program keypair is ignored because it is in `target/`; ignore status does not make an in-repository secret an acceptable deployment setup.

The requested deployer wallet was created outside the repository. A separate CLI config at `~/.config/solana/vouchvault-devnet-config.yml` points to canonical Devnet RPC and this deployer key, with commitment `confirmed` and mode 600. It is used only when explicitly passed with `--config`; the global Solana CLI URL/keypair selection remains unchanged. The existing `~/.config/solana` directory permissions were tightened from 775 to 700 so the recommended wallet path has a private parent.

## Build and IDL checks

`pnpm anchor:build` completed with exit status 0. Cargo emitted the existing Anchor macro `unexpected cfg` warnings and a crate-type/LTO warning. `pnpm idl:check` passed: generated web IDL matches `target/idl` and the approved address. This confirms a current local build and IDL agreement, but not reproducibility, validator integration behavior, or deployment readiness.

## Relevant scripts

- `pnpm devnet:preflight` / `scripts/devnet-preflight.mjs`: explicit canonical Devnet RPC and genesis checks; reads accounts and rent only.
- `pnpm devnet:deploy` / `scripts/deploy-devnet.sh`: guarded by `VOUCHVAULT_DEPLOY_AUTHORIZED=YES`; if run, it submits a program deployment transaction. It was not run.
- `pnpm test:validator` / `scripts/test-local-validator.mjs`: starts a loopback-only local validator, creates a temporary payer, and uses a local-only airdrop; it also rewrites `target/idl/vouchvault_token.json` in the current checkout before running tests.

