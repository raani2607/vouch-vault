# Devnet Deployment Readiness

## Read-only preflight results

| Check | Result |
|---|---|
| Pinned Devnet RPC genesis | Passed: `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG`. |
| Target program account | No account found at the configured program ID; a first deployment would be required. |
| Program keypair address | Matches the configured program ID, but its current location inside the repository and its mode-775 parent directory fail deployment key policy. |
| Dedicated deployer | Valid local keypair at the external path, private permissions; balance is 0 SOL. |
| Anchor cluster | Localnet. Must be explicitly scoped to Devnet for any future Devnet preflight/deployment workflow. |
| Program build | `pnpm anchor:build` exited 0 with warnings. |
| IDL | `pnpm idl:check` passed. |
| Environment | `ANCHOR_WALLET` and `VOUCHVAULT_PROGRAM_KEYPAIR` were absent before checks; the preflight was run with only `ANCHOR_WALLET` temporarily set to the dedicated wallet path. No `.env` file values were exposed. |
| Upgrade authority | Not yet established on-chain because the program address is unoccupied. The deployment script would set the deployer as upgrade authority. |
| Deployment script | Explicit authorization guard and hard-coded Devnet RPC are present. It calls `solana program deploy` after its preflight and therefore submits a transaction when authorized; it was not run. |
| Frontend program target | Correct address, with Devnet as default cluster. Production/demo environment should set Devnet explicitly and verify genesis before transactions. |

The read-only preflight is blocked by the in-repository program keypair, missing funding, and the absence of a `deploy/devnet.toml` manifest. No deployment signature or program account currently exists at the target address. A successful local build and unit-level checks do not remove these blockers.

