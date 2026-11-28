# Testing and Deployment

## Test inventory

| Type | Evidence | Audit status |
|---|---|---|
| Rust unit | 4 tests in `lib.rs:717-864` | Executed: 4 passed. Covers vesting math boundaries and fee split reference/remainders. |
| Shared package unit | `packages/chain-config/test/index.test.ts` | Executed: 35 passed. Cluster/config and fee split helpers. |
| Frontend utility/unit | `packages/web/src/lib/core.test.ts`, `startup-history.test.ts` | Executed: 22 passed. Pure logic, config, PDA derivation, transaction state and history. No DOM/browser rendering. |
| Anchor integration | `tests/token-lifecycle.ts:91-626` | Discovered, not run. Three integration tests cover invalid initialization, full supply/finalization, and vesting/unauthorized claim. |
| Browser/e2e/property/security | None discovered | Not implemented. |

Totals: **64 test cases discovered** (4 Rust + 35 shared TypeScript + 22 web TypeScript + 3 validator integration); **61 executed, all passed, 0 executed failures**. The 3 integration cases were not executed.

## Commands executed

| Command | Exit | Result |
|---|---:|---|
| `pnpm test` | 0 | Shared 35/35, web 22/22 passed. |
| `pnpm typecheck` | 0 | Shared and web strict TS checks passed. |
| `cargo test --workspace --locked` | 0 | 4 passed, 0 failed; Anchor macro `unexpected cfg` warnings. |
| `pnpm idl:check` | 0 | Web generated IDL equals `target/idl` and expected program address. |
| `pnpm verify:env` | 0 | Node 24.22, pnpm 12.11.2, Rust 1.99.1, Anchor 1.2.2, Solana 4.1.2, tools v1.57 matched. |
| `pnpm devnet:preflight` | 1 | Read-only RPC/genesis succeeds; no program account exists at target ID; blocked because expected program keypair path is inside repo and default permissions are too open, and `ANCHOR_WALLET` absent. No transaction sent. Estimated funding printed ~1.7640 SOL. |
| `pnpm rust:fmt:check` | 1 | Environment lacks `cargo-fmt` for pinned Rust toolchain. |

Integration wrapper intentionally not run: `scripts/test-local-validator.mjs:42-45` rewrites `target/idl/vouchvault_token.json` before starting its isolated validator. Full build/lint/format/validator suite was not run. No commands altered tracked files; repository was clean before report creation.

## Deployment status

`declare_id!`, Anchor localnet/devnet config, generated IDL, and frontend program ID agree on `3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet`. Local `target/deploy/vouchvault_token.so` exists (340,976 bytes; SHA-256 observed by preflight `b8edb92a027ad037d36c586ff1a49f3d71b13a683ba518d8470a24f356e76922`), but build provenance/reproducibility and source hash matching were not established. Preflight queries canonical Devnet and found **no program account** at the configured ID. README deployment parameters are placeholders; no deployment signature, mint address, finalize transaction, or manifest exists. Do not describe as deployed.

The local `.so` and generated IDL are artifacts, not deployment evidence. The preflight did verify Devnet genesis hash. Its program keypair default path is under target/repository and gets blocked by its own external-key policy; a dedicated external key and private parent directory are required. No deployment action was performed.

## Reproducibility gaps

- `deploy/devnet.toml` absent; binary reproducible build not verified.
- Program upgrade authority would be retained by deployment authority per script; that is distinct from mint authority and must be disclosed/managed.
- No exact dependency/toolchain image digest documented in results.
- Validator wrapper rewrites generated IDL during execution; improve test runner so inspection/test setup does not rewrite project artifacts, then run the lifecycle suite.
- No deployed demo address or independently checkable transaction link.
- `pnpm build`, lint, Clippy, `typecheck:tests`, formatting, Anchor SBF build and validator integration results remain unknown.
