# Deployer Wallet Setup

- Public wallet address: `6QZmvsvqYLNqVmyck1YNPxpboVPAocEh2JR3zkzbA6v2`
- Keypair file path: `/home/farmers-boy/.config/solana/vouchvault-devnet-deployer.json`
- Permission status: keypair file mode `600`; parent directory mode `700`.
- Devnet configuration status: separate CLI config `/home/farmers-boy/.config/solana/vouchvault-devnet-config.yml` points to canonical Devnet RPC and this wallet (`confirmed` commitment); config mode `600`. It is not the global Solana CLI config or active Anchor wallet. The keypair itself is network-agnostic.
- Secret material exposure: none. The keypair contents and seed phrase were not displayed, copied into reports, or transmitted.

