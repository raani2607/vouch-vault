# Test results

Run on 2026-11-28 after the distribution implementation.

| Check                                             | Result                                                                                                                                                                              |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cargo test --workspace --locked`                 | Pass: 4 Rust unit tests                                                                                                                                                             |
| `pnpm test`                                       | Pass: 35 chain-config tests + 22 web tests                                                                                                                                          |
| `pnpm test:validator`                             | Pass: 3 local-validator integration cases                                                                                                                                           |
| `pnpm typecheck`                                  | Pass                                                                                                                                                                                |
| `pnpm lint`                                       | Pass                                                                                                                                                                                |
| `pnpm --filter @vouchvault/web build`             | Pass: Next.js production static build                                                                                                                                               |
| `pnpm idl:check`                                  | Pass: web IDL matches generated IDL and approved program ID                                                                                                                         |
| `pnpm anchor:build`                               | Pass; existing Anchor macro cfg/crate-type warnings                                                                                                                                 |
| `cargo fmt --all -- --check`                      | Pass                                                                                                                                                                                |
| `cargo clippy --workspace --all-targets --locked` | Pass; existing Anchor macro configuration warnings                                                                                                                                  |
| `pnpm format:check`                               | Fails repository-wide on 20 files, mainly existing audit notes, generated Anchor output, and untouched simulator/script files; edited web/docs files were formatted where supported |

Validator cases cover invalid initialization, exact fixed supply/finalization, vesting claim controls, and now allocation distribution: valid transfer/accounting, unauthorized signer, over-allocation, and locked-reserve rejection. Validator transactions used loopback only; the Devnet deployer and program keypair were not used by tests.

The frontend build logs the existing optional bigint native binding warning and falls back to JavaScript. No test failures remain in the final run.

Anchor build completed with the repository's existing macro/crate-type warnings. Anchor also reported an ignored local program-keypair mismatch after the approved matching keypair had been moved outside the checkout. Deployment explicitly used the external matching keypair; the ignored generated local keypair was removed, and independent RPC confirms the deployed address and authority. No private key was added to Git.
