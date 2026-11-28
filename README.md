# VouchVault

**Create transparent tokenomics. Prove them on-chain.** VouchVault creates fixed-supply SPL tokens, records four declared allocation vaults, supports founder-authorized capped transfers from three allocation buckets, and places beneficiary vesting in program-controlled escrow. The public inspector reads Solana accounts directly so users can compare declared state with actual balances.

VouchVault is an early-stage Devnet product for founders, investors, and communities who want to inspect token supply, allocation custody, mint controls, and vesting claims. It is not a launchpad, swap router, liquidity manager, or investment product.

## Current status

| Capability                                                      | Status                                                                    |
| --------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Fixed supply initialization, four vaults, funding, finalization | Implemented, tested, deployed on Devnet                                   |
| Mint authority revocation and absent freeze authority           | Implemented, tested, demonstrated, RPC verified                           |
| Market/startup/community capped distribution                    | Implemented, local-validator tested, deployed; shown in founder dashboard |
| Locked reserve vesting escrow, activation, beneficiary claim    | Implemented, tested, deployed, demonstrated, RPC verified                 |
| Public lookup and account inspection                            | Implemented; reads direct from Devnet RPC                                 |
| Fee split calculations                                          | Integer math and simulator only; no fee collection or swap execution      |
| Canonical project names / metadata                              | Not implemented; names saved by the creator are browser-local             |
| Mainnet                                                         | Not deployed; this release targets Devnet only                            |

Setup is resumable, but not atomic end to end: initialization, four vault creations, funding, and finalization are separate wallet-approved transactions. Vesting creation and activation are also separate transactions. Each individual program instruction is atomic.

## Devnet deployment and reference project

| Deployment field       | Verified value                                                                                                                                                                                                                                                                      |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cluster / RPC          | Solana Devnet · `https://api.devnet.solana.com`                                                                                                                                                                                                                                     |
| Genesis hash           | `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG`                                                                                                                                                                                                                                      |
| Program                | [`3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet`](https://explorer.solana.com/address/3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet?cluster=devnet)                                                                                                                                   |
| Deployment transaction | [`2SbjXHQEK29okyi5sDrdHR8qczsWHj61uzvW3UCz9RRvLZTLBiqYKhUCBcFJZKsoTFMQSTAJ9YAiDcG69upV5UxA`](https://explorer.solana.com/tx/2SbjXHQEK29okyi5sDrdHR8qczsWHj61uzvW3UCz9RRvLZTLBiqYKhUCBcFJZKsoTFMQSTAJ9YAiDcG69upV5UxA?cluster=devnet)                                                |
| Deployment time        | 2026-11-28 17:03:42 UTC (20:03:42 EAT)                                                                                                                                                                                                                                              |
| Artifact               | 367,328 bytes · SHA-256 `8fba4bae7ac71d3db5c1ee20c02f1aa243d1e86f5c7e9ec28979d427043eda0e`                                                                                                                                                                                          |
| ProgramData            | [`9UjRcWF2r8EyHxCGoYwwxz9Lttb8ASB7q2mpPC8T9ER9`](https://explorer.solana.com/address/9UjRcWF2r8EyHxCGoYwwxz9Lttb8ASB7q2mpPC8T9ER9?cluster=devnet)                                                                                                                                   |
| Upgrade authority      | [`6QZmvsvqYLNqVmyck1YNPxpboVPAocEh2JR3zkzbA6v2`](https://explorer.solana.com/address/6QZmvsvqYLNqVmyck1YNPxpboVPAocEh2JR3zkzbA6v2?cluster=devnet); retained for the hackathon, so it can replace program code. Mint-authority revocation does not revoke program upgrade authority. |

### Reference project

- Startup PDA: [`FD9pYMVGvddNJwUDHWscGWN9g5UWcoLcyf9gySRUVpA8`](https://explorer.solana.com/address/FD9pYMVGvddNJwUDHWscGWN9g5UWcoLcyf9gySRUVpA8?cluster=devnet)
- Mint: [`Dwm8jCcQCTdewECYSm2uMZ831XZcDHFYKcoJinv7zCFV`](https://explorer.solana.com/address/Dwm8jCcQCTdewECYSm2uMZ831XZcDHFYKcoJinv7zCFV?cluster=devnet), 6 decimals, supply 1,000,000 base units (1 displayed token), mint authority `None`, freeze authority `None`.
- Founder: `6QZmvsvqYLNqVmyck1YNPxpboVPAocEh2JR3zkzbA6v2`
- Vaults, in market / startup / community / locked order: [`8BgGzg1J4RAzeuPf4FWZ17KPw8jAApNx9od43qLohUCc`](https://explorer.solana.com/address/8BgGzg1J4RAzeuPf4FWZ17KPw8jAApNx9od43qLohUCc?cluster=devnet), [`CAMP3msRJABp3RbeXMdroikqSwdjjf8SkiD86UtbfwUN`](https://explorer.solana.com/address/CAMP3msRJABp3RbeXMdroikqSwdjjf8SkiD86UtbfwUN?cluster=devnet), [`53vEdbcye8ASmTEs1L38LeoLxfKTBLKeXzwXiJHmfFdq`](https://explorer.solana.com/address/53vEdbcye8ASmTEs1L38LeoLxfKTBLKeXzwXiJHmfFdq?cluster=devnet), [`7QEp2bcUEjMs5TAfhwpdyP2JWW2ndp1BizCzfzeCPx1d`](https://explorer.solana.com/address/7QEp2bcUEjMs5TAfhwpdyP2JWW2ndp1BizCzfzeCPx1d?cluster=devnet).
- Final balances: 75,000 / 100,000 / 100,000 / 100,000 base units. The market vault sent 25,000 units to the beneficiary token account.
- Vesting schedule: [`2ABEmaAumVDSNNgLehXA79PtRxb7JnNnTSX84gJitnY6`](https://explorer.solana.com/address/2ABEmaAumVDSNNgLehXA79PtRxb7JnNnTSX84gJitnY6?cluster=devnet); escrow: [`9rGeAuzp7mdUHNGv6VJcHmo5otZz91R8vKXZzkXZik8B`](https://explorer.solana.com/address/9rGeAuzp7mdUHNGv6VJcHmo5otZz91R8vKXZzkXZik8B?cluster=devnet).
- Beneficiary: `D3akzaMC8ygM1K6B8sKLxMHNkZehPUQyELpdPrEdQmy`; token account: [`6ZUrNVjkop1sZ3ixE7fgyqWkrbiDD3rfsFtbkQSLgD64`](https://explorer.solana.com/address/6ZUrNVjkop1sZ3ixE7fgyqWkrbiDD3rfsFtbkQSLgD64?cluster=devnet). It received a finalized claim of 300,700 base units and the escrow retains 299,300.

Key lifecycle signatures (all independently confirmed finalized):

- Beneficiary fee funding: [`5aW5iaAbGjE8j8eTaKv7ADiiZDRAgR6P7VHvkHSJDduK9AhCWxgdrcra7xekxwZU6HDWkneCxRUv9jkCXW25cUCZ`](https://explorer.solana.com/tx/5aW5iaAbGjE8j8eTaKv7ADiiZDRAgR6P7VHvkHSJDduK9AhCWxgdrcra7xekxwZU6HDWkneCxRUv9jkCXW25cUCZ?cluster=devnet)
- Initialize: [`4yRddU2absE8DVDZk9hp6cdFcSijLCvP4BPLGdYJvmBecWdF9niS53ydSHBMdAdNmMCcxuecLqS3WTR9H6A8gBF5`](https://explorer.solana.com/tx/4yRddU2absE8DVDZk9hp6cdFcSijLCvP4BPLGdYJvmBecWdF9niS53ydSHBMdAdNmMCcxuecLqS3WTR9H6A8gBF5?cluster=devnet)
- Funding: [`2DvFjA43uRq99De2pdsgYhk38kGHUnPY1hjaHBx8GvG8K6cSC88zPsmVL24BG99BXkQwKFZeERDTxbW4HC16HYYF`](https://explorer.solana.com/tx/2DvFjA43uRq99De2pdsgYhk38kGHUnPY1hjaHBx8GvG8K6cSC88zPsmVL24BG99BXkQwKFZeERDTxbW4HC16HYYF?cluster=devnet)
- Finalize and revoke mint authority: [`onSuKWPpM6jWnf8hxLoBYN1dfqxD8tYiM2QMqo3XrhmD91TicRWZi1HdAewgfg4MWXkzKWJDDLxoDtPRq6jnMVX`](https://explorer.solana.com/tx/onSuKWPpM6jWnf8hxLoBYN1dfqxD8tYiM2QMqo3XrhmD91TicRWZi1HdAewgfg4MWXkzKWJDDLxoDtPRq6jnMVX?cluster=devnet)
- Beneficiary associated token account: [`pqzYypDHkd9DYzyHN59RBQaWXgkgDASRBhBhfj8Y5rFDEMcxkiPsoApiFbWJUWm23BvDUtxTXPdVhZCDdWeMjxM`](https://explorer.solana.com/tx/pqzYypDHkd9DYzyHN59RBQaWXgkgDASRBhBhfj8Y5rFDEMcxkiPsoApiFbWJUWm23BvDUtxTXPdVhZCDdWeMjxM?cluster=devnet)
- Allocation distribution: [`1odch3KZ6qW1mgMCLU7MCNPKcrLukWRjwdctS9npAWNXaMKQ3GL3D14koNF9RY6aYmh5m1S5UujKfGH2E5FGSPE`](https://explorer.solana.com/tx/1odch3KZ6qW1mgMCLU7MCNPKcrLukWRjwdctS9npAWNXaMKQ3GL3D14koNF9RY6aYmh5m1S5UujKfGH2E5FGSPE?cluster=devnet)
- Vesting creation / activation: [`33ncHNfG3ouZCkNGhfPidECGpKxQCkvmhJw8G9Lm253WGHHdGdJGShrNkNjmftsZ1NfsuQvyh1T6uAUnYr719jFs`](https://explorer.solana.com/tx/33ncHNfG3ouZCkNGhfPidECGpKxQCkvmhJw8G9Lm253WGHHdGdJGShrNkNjmftsZ1NfsuQvyh1T6uAUnYr719jFs?cluster=devnet), [`2Ytbja7rAokC5uf4D9Bam955NJogf7hRtaUisqqHBbdnvUT2idy6EB1hHXVtNuMdvrorXYvk4bNS5qDuWCrQV5yW`](https://explorer.solana.com/tx/2Ytbja7rAokC5uf4D9Bam955NJogf7hRtaUisqqHBbdnvUT2idy6EB1hHXVtNuMdvrorXYvk4bNS5qDuWCrQV5yW?cluster=devnet)
- Beneficiary claim: [`SrCRFKY3y4znBG5NUdrqJ7zPob3QzZieupEkT6FC5zeRLYT6Dikq2aWv7BpNCweLJmW3f4zNVHKC74ZM7qEY4eK`](https://explorer.solana.com/tx/SrCRFKY3y4znBG5NUdrqJ7zPob3QzZieupEkT6FC5zeRLYT6Dikq2aWv7BpNCweLJmW3f4zNVHKC74ZM7qEY4eK?cluster=devnet)

The deployer started with 10 SOL and has 8.10520808 SOL after deployment and the reference demo: 1.89479192 SOL spent, within the 3 SOL authorization. No faucet request or unrelated transfer was made.

## Protocol design

The Anchor program uses the original SPL Token Program. PDA seeds are `startup/authority/startup_id`, `allocation/authority/startup_id`, `mint-authority/authority/startup_id`, `mint/authority/startup_id`, `vault/startup/bucket_index`, `vesting/startup/schedule_id`, and `vesting-escrow/startup/schedule_id`.

Instructions: `initialize_startup`, `create_allocation_vault`, `fund_allocations`, `finalize_startup`, `distribute_allocation`, `create_vesting_schedule`, `activate_vesting_schedule`, and `claim_vested`. Distribution requires the startup authority, a finalized startup, canonical ledger-pinned vaults, the configured mint, and a destination token account for that mint. Only market, startup, and community buckets may distribute; cumulative outflow is recorded in the ledger and capped at the declared allocation. The locked bucket can only fund vesting escrows. The founder chooses recipient addresses for permitted distributions; no recipient allowlist or vesting update/cancel path exists.

Vesting uses linear release from `start_ts` after the cliff gate, rounds down in base units, and releases the full balance at `end_ts`. Creating a schedule moves tokens into the schedule-owned escrow; a separate founder activation enables claims. Past start times are allowed, so delayed activation can make part of a schedule claimable immediately.

The Next.js client derives PDAs, verifies the configured cluster genesis before transactions, reads program accounts, mint data, token accounts, and recent transaction history from RPC, and submits wallet-signed transactions. Project display names and some cached history are browser-local, not canonical on-chain metadata. RPC scans may not scale as the project directory grows.

## Development

Prerequisites: Node `24.22.0`, pnpm `12.11.2`, Rust `1.99.1`, Solana CLI `4.1.2`, Anchor `1.2.2`, platform tools `v1.57`.

```sh
pnpm install
pnpm dev:devnet
pnpm test
pnpm typecheck
pnpm lint
pnpm build
cargo test --workspace --locked
pnpm anchor:build
pnpm idl:sync
pnpm idl:check
pnpm test:validator
```

The frontend defaults to Devnet. `NEXT_PUBLIC_VOUCHVAULT_CLUSTER` can be `devnet` or `localnet`; the client selects the canonical RPC endpoint for that cluster. For local validator testing, the runner binds to loopback and uses a temporary payer. Deployment keys must remain outside the repository. The dedicated program keypair and deployer are stored under `~/.config/solana/` with restrictive permissions; never put key contents in `.env`.

To independently recheck deployment and demo state, run `node scripts/verify-reference-demo.mjs`. The deployment preflight is read-only. Deployment uses `pnpm devnet:deploy` with the externally stored paths and explicit `VOUCHVAULT_DEPLOY_AUTHORIZED=YES`; the script verifies the Devnet genesis hash before submitting.

## Security and limits

The Devnet program remains upgradeable under the deployer authority. The project token's mint authority is permanently revoked after finalization; this does not make program code immutable. No independent external security audit is claimed. Three allocation distributions and vesting behavior are tested against a local validator, but this small project has not received adversarial economic review. Distribution recipient selection is founder-controlled within the allocation cap. The fee simulator does not collect fees, route swaps, or operate a treasury. No Token-2022 extensions, on-chain canonical metadata, indexer, or mainnet release is included. A reproducible source-to-binary comparison is not claimed: the deployed ELF was read back from Devnet, while a post-format local rebuild produced the same size with a different hash. Rust source changes after deployment were formatting-only, and no upgrade was submitted for formatting-only output. A live browser walkthrough was unavailable because the environment browser host could not connect; frontend build/typecheck and direct RPC verification passed.

Automated results from this implementation: 4 Rust unit tests passed; 35 shared package tests and 22 web tests passed; 3 local-validator lifecycle tests passed; TypeScript typecheck, lint, Rust formatting, Clippy, IDL consistency, and Next.js production build passed. The repository-wide Prettier check still reports 20 files, mostly existing audit notes and generated Anchor files. Build/Clippy output includes existing Anchor macro configuration warnings. This is not an independent audit.

See [`audit/implementation/`](audit/implementation/) for the plan, change record, security review, test evidence, deployment record, demo record, verification findings, final status, limitations, and demo guide.

## License

MIT
