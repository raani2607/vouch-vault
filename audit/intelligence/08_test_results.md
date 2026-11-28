# Test results

Ran `pnpm --filter @vouchvault/web test`: pass, 35 passed and 1 intentionally skipped live integration test. Ran `VOUCHVAULT_LIVE_AUDITOR_TEST=1 pnpm --filter @vouchvault/web exec vitest run src/lib/auditor/solana.live.test.ts`: pass, 1 live read-only Devnet test. Ran web typecheck and lint: pass. Ran `pnpm build`: pass.

The unit tests cover deterministic unit/precision comparisons, missing and contradictory claims, allocation concept safety, Anchor ledger offsets, signed-context tamper rejection, prompt injection retained as data, agent secret/wallet-action restrictions and fixed tool allowlist, and malformed/private URL rejection. The live test called canonical Devnet RPC read-only and verified the reference mint supply, decimals, authorities, startup state, allocations and vault balances. Firecrawl/Groq were not called. Full Rust/validator tests and live provider tests were not run in this feature pass.
