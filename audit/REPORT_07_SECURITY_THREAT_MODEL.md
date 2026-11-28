# Security Threat Model

## Assets

- Fixed-supply SPL mint and integrity of its final authority state.
- Allocation vault balances and locked-reserve escrow tokens.
- Beneficiary identity, claim accounting, and vesting schedule parameters.
- Startup/ledger PDA state and public correctness claims.
- Deployment key and any retained program upgrade authority.
- User wallet SOL and transaction intent.

## Trust boundaries and actors

- Browser UI and localStorage are untrusted presentation/client state.
- Solana runtime, original SPL Token Program, account ownership and PDA derivation are execution boundaries.
- Founder controls startup creation and schedule creation/activation.
- Beneficiary controls claims only for their own key.
- RPC is a data transport/provider; client checks genesis but does not cryptographically prove account completeness against a malicious RPC.
- Deployment authority (not evidenced on Devnet) may control program upgrades if an upgradeable loader deployment is used.

## Attack surface / scenarios

| Scenario | Existing mitigations | Residual / impact |
|---|---|---|
| Attacker creates vault for victim startup or substitutes mint/vault | Founder signer/address, startup/ledger PDAs, mint address, stored vault address and token authority constraints (`lib.rs:459-497`) | Integration test source covers attacker and mint substitution. Not runtime-executed here. |
| Unauthorized minting after finalization | Fixed SPL Token Program; finalization validates expected authority and sets MintTokens authority None (`161-210`) | Source establishes irreversible authority removal for this mint. No Devnet execution evidence. |
| Duplicate funding/finalization or reinit | State checks; init-only PDAs; fund requires zero supply; finalization requires Funded | Test source checks repeats. |
| Claim another beneficiary's schedule or redirect to victim | beneficiary signer/equality; destination token account must belong to signer and match mint (`320-353`, `558-570`) | Source strong; integration tests exist, not run. |
| Drain vesting escrow by substituting escrow or mint | Escrow address/seeds and schedule authority constraints; mint address checked | SPL Token CPI also validates authority/balance. |
| Founder never activates a schedule | Founder-only activation means no attacker takeover | Availability/governance issue: escrow is stuck until founder acts; this is a functional risk. |
| Founder chooses misleading metadata/allocation names | On-chain fixed quantities/IDs, but display names local and no canonical metadata protocol | UI can display user-local labels; public independent verification lacks human-readable identity provenance. |
| RPC lies, omits accounts or rate-limits | Genesis check and direct account decoding | Genesis only identifies cluster; it does not authenticate RPC response data. Availability and completeness concerns remain. |
| Deployment key compromise / malicious upgrade | Deployment script requires explicit env authorization, preflight checks key location/permissions | No Devnet deployment found. Upgrade authority is intended to remain with deployer; threat requires documented timelock/multisig/renounce policy before production. |
| Client sends wrong cluster or replay-like stale transaction | genesis check before mutation; recent blockhash; wallet signature; preflight; confirmation tracking | Retry and user misunderstandings remain possible; transaction helper preserves signature on confirmation timeout. |
| Treasury/swap fee diversion | No executable fee/swap code exists | No current attack path in program; do not imply fee security. |

## Security findings and severity

- **HIGH functional risk:** three vaults have no withdrawal/distribution instruction, leaving assets inaccessible for intended purposes (`lib.rs:93-221`, no other spending instructions). This is not a demonstrated attacker drain.
- **MEDIUM availability/governance:** escrow is funded at schedule creation but only founder can activate (`224-317`), enabling founder-created claims to remain disabled indefinitely.
- No critical/high exploit was confirmed in source review of the existing implemented instruction set. No claim of security certification is warranted.

## Recommended tests

1. Run local validator lifecycle tests in a runner that leaves tracked/generated source untouched; record validator version and exact output.
2. Add negative tests for every instruction state, account substitution, wrong token program, wrong mint, wrong vault, mismatched ledger/startup, incorrect schedule PDA, non-beneficiary and destination ATA ownership.
3. Add property/fuzz invariants for allocations, fee math `u64::MAX`, vesting monotonicity, cliff/start/end order, cumulative claims, reserve assignment and rounding.
4. Add runtime tests for repeated/partial lifecycle recovery, creator/beneficiary separation, failed CPI rollback and late activation semantics.
5. Before any real-value deployment: independent Anchor/SPL review, documented upgrade authority policy, reproducible ELF/IDL comparison, devnet smoke test with disposable wallet, and explicit authorization for mainnet (none was attempted).
