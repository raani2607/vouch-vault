# User Action Required

1. Review the public address `6QZmvsvqYLNqVmyck1YNPxpboVPAocEh2JR3zkzbA6v2` and manually fund it on Devnet. Current recommendation: 1.80 Devnet SOL; the preflight calculation is in `05_DEPLOYMENT_COST_ESTIMATE.md`.
2. Preserve the existing program keypair. Arrange an external private location for that same keypair and confirm the derived public key remains `3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet`. Do not share secret material.
3. Decide whether a demo with zero market, startup, and community balances is acceptable, since those vaults have no distribution instruction.
4. Review the intended retained program upgrade authority and prepare a Devnet deployment manifest.
5. If desired, request a separate isolated run of the three validator integration tests, then a later deployment-planning step. This report does not authorize deployment.

Devnet wallet explorer: https://explorer.solana.com/address/6QZmvsvqYLNqVmyck1YNPxpboVPAocEh2JR3zkzbA6v2?cluster=devnet

Official Solana Devnet faucet: https://faucet.solana.com/

