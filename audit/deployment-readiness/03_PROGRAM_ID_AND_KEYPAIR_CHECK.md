# Program ID and Keypair Check

## Address consistency

The following all agree on `3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet`:

- Rust `declare_id!` in `programs/vouchvault-token/src/lib.rs`.
- Anchor Localnet and Devnet entries in `Anchor.toml`.
- `target/idl/vouchvault_token.json` address.
- Frontend `PROGRAM_ID` in `packages/web/src/lib/config.ts`.
- Existing program keypair's derived public key.

The keypair exists at `target/deploy/vouchvault_token-keypair.json`, has file mode 600, and matches the current program ID. It has not been regenerated or modified. Its current repository location and mode-775 parent directory fail the external/private-parent requirements enforced by the preflight. Preserve this keypair and arrange an approved secure external path before deployment; do not generate a replacement or change the program ID.

The generated web IDL passes `pnpm idl:check`. The pinned Anchor build completed successfully. The SBF artifact is present at 340,976 bytes with SHA-256 `b8edb92a027ad037d36c586ff1a49f3d71b13a683ba518d8470a24f356e76922`; a reproducible build comparison/source provenance has not been established.

