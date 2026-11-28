# Validator Integration Test Results

**Result: 3 passed, 0 failed.** All three cases in `tests/token-lifecycle.ts` ran against a temporary local `solana-test-validator`:

1. Invalid allocation inputs are rejected without creating startup or mint accounts.
2. Exact fixed supply is funded across four controlled vaults, then finalization revokes mint authority.
3. Locked reserve tokens are escrowed and only vested amounts can be claimed by the beneficiary.

The validator bound to `127.0.0.1` and used a generated temporary local payer. The wrapper's local airdrops and test transactions targeted only that validator. The Devnet deployer and program deployment keypair were not used. Tests ran in a detached temporary Git worktree with copied build artifact and IDL. The test runner invocation was adjusted in that disposable worktree to call the already-installed `ts-mocha` binary directly, avoiding pnpm's automatic dependency check; the original wrapper and checkout were not edited by the test run. The second run exited successfully with `3 passing (7s)`.

The temporary validator, payer, ledger, and worktree were cleaned up. `git worktree list` showed only the original checkout afterward. Generated IDL changes remained in the temporary worktree and were discarded with it. The original source checkout was unchanged by the tests.
