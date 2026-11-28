# Deployment Authority Policy

The intended program upgrade authority is the dedicated Devnet deployer, `6QZmvsvqYLNqVmyck1YNPxpboVPAocEh2JR3zkzbA6v2`. The deployment script passes `ANCHOR_WALLET` as `--upgrade-authority`. No program is deployed yet, so no on-chain upgrade authority is currently assigned; the authority is intended for the initial deployment.

This authority is distinct from the token mint authority. The mint authority is a program-derived address used by the program to mint allocations and is revoked by the finalization instruction. The upgrade authority is the wallet that can replace the deployed program code. Retaining it permits bug fixes and upgrades, and also means the program is not immutable and users must trust the authority's key custody and governance.

Revoking upgrade authority would make the deployed program immutable and prevent all future upgrades, including fixes for defects or security issues. Revocation should follow independent review and explicit approval, not be treated as routine finalization.

**Temporary hackathon policy:** keep the dedicated deployer secured; clearly disclose that the deployed program remains upgradeable; record the program ID, deployment signature, deployed artifact hash, and upgrade authority after any separately authorized deployment; consider revocation only after independent review and explicit approval. No authority was revoked in this work.
