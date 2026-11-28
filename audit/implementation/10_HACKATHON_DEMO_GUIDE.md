# Hackathon demo guide

## Public walk-through

1. Open the Devnet app and connect a Devnet wallet, or leave disconnected to inspect public records.
2. Search for the reference Startup PDA `FD9pYMVGvddNJwUDHWscGWN9g5UWcoLcyf9gySRUVpA8` or mint `Dwm8jCcQCTdewECYSm2uMZ831XZcDHFYKcoJinv7zCFV`.
3. Compare declared supply (1,000,000 base units, 6 decimals) with the live mint supply, four vault balances, mint authority, and freeze authority.
4. Inspect the market allocation distribution transaction `1odch3KZ6qW1mgMCLU7MCNPKcrLukWRjwdctS9npAWNXaMKQ3GL3D14koNF9RY6aYmh5m1S5UujKfGH2E5FGSPE` and verify recipient account, 25,000-unit transfer, and remaining allocation.
5. Inspect vesting schedule `2ABEmaAumVDSNNgLehXA79PtRxb7JnNnTSX84gJitnY6`: 600,000 initially escrowed, 300,700 claimed, 299,300 remaining in escrow.
6. Open the actual claim signature in Explorer: `SrCRFKY3y4znBG5NUdrqJ7zPob3QzZieupEkT6FC5zeRLYT6Dikq2aWv7BpNCweLJmW3f4zNVHKC74ZM7qEY4eK`.
7. Confirm the program upgrade authority is retained and explain that this is distinct from the project's revoked mint authority.

## Reproduce local checks

```sh
pnpm test
pnpm typecheck
pnpm lint
pnpm build
cargo test --workspace --locked
pnpm test:validator
node scripts/verify-reference-demo.mjs
```

No faucet request is required. Do not repeat the Devnet creation flow using the published demo identity because its PDAs already exist. New Devnet deployments or demos spend Devnet SOL and require checking the authorized budget first.

## Honest product framing

VouchVault is an evidence-first allocation and vesting protocol prototype. It proves the listed Devnet account and transaction facts. It does not prove project quality, market liquidity, financial performance, founder intent, or that a project is safe. Fee routing and canonical project metadata are not implemented.
