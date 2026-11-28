# Program Keypair Secure Migration

**Result: complete.** The existing keypair was preserved and moved from the ignored build output into the dedicated external key directory.

- Before migration, the keyfile was mode `600`; its `target/deploy` parent directory was mode `775`. Git reported it ignored by `target/` and not tracked.
- External directory: `~/.config/solana/vouchvault-program-keys/`, mode `700`.
- External file: `~/.config/solana/vouchvault-program-keys/vouchvault_token-keypair.json`, mode `600`.
- The derived public key was checked with both `solana-keygen pubkey` and `solana address --keypair`; both matched `3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet`.
- Only after those checks succeeded, the repository copy was removed. A search under `target` found no `*keypair*.json` file. The external copy is outside Git and is not tracked.

No key contents were printed or included in this report. No replacement keypair was generated.
