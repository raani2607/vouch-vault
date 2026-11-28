# Known limitations

- Devnet-only release; test tokens have no real-world value.
- Upgrade authority is retained by one dedicated deployer. It can replace program code.
- Founder chooses recipients for the market/startup/community transfers. The program enforces mint, vault, and cumulative declared-budget constraints but has no allowlist, timelock, or multisig policy.
- Locked reserve can only be assigned to vesting escrow; there is no cancellation/recovery path for a schedule or escrow.
- Schedule creation and activation are separate; the founder may delay activation. Past start times are accepted, so late activation may expose an already accrued claim.
- Project names and descriptions are browser-local; canonical on-chain metadata is not implemented.
- Activity uses standard RPC signature history, limited to recent results in the client; no indexer or pagination service exists.
- Fee split feature is checked integer math and a simulator. No actual fee collection, swaps, liquidity, or treasury routing occurs.
- Original SPL Token only; no Token-2022 extensions.
- No independent external security audit. Local validator and Devnet demonstration are functional evidence, not a security certification.
- Repository-wide Prettier check reports 21 files, mostly existing audit notes and generated Anchor files; Rust formatting and Clippy pass.
- The deployed ELF was independently extracted from the confirmed Devnet ProgramData account and its SHA-256 matches the deployment record. A later local rebuild after Rust formatting produced the same 367,328-byte length but a different hash (`dee69333660459c002a85319ccee6577096eb8566af19132a5e7d837db6389e6`); the source changes were formatting-only, and no program upgrade was submitted for formatting-only output. A reproducible source-to-binary build comparison is not claimed.
- A live browser walkthrough could not run because the environment's browser host and Chrome remote-debugging endpoint were unavailable. Frontend typecheck/build passed, and underlying public account state was independently read from Devnet RPC.
