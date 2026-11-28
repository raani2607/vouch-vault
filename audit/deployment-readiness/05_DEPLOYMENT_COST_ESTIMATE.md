# Devnet Deployment Cost Estimate

The current `target/deploy/vouchvault_token.so` is 340,976 bytes. The read-only Devnet preflight queried current rent-exempt balances for the program-data account size (binary length plus 64 bytes) and program account, then added a 0.03 SOL transaction-fee margin. Its result was **about 1.7640 SOL**.

Recommended initial Devnet funding: **1.80 SOL**, derived by rounding the current 1.7640 SOL estimate upward by 0.0360 SOL. This estimate is specific to the current artifact and queried rent values; run the read-only preflight again after any rebuild and before a later deployment. The wallet currently has 0 SOL. This is Devnet SOL only.

