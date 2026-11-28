# Final Deployment Readiness Checklist

## Verified

- [x] Dedicated deployer address is valid and holds 10 SOL on canonical Devnet.
- [x] RPC genesis matches pinned Devnet genesis.
- [x] Existing program keypair moved outside the repository, permissions are `700` directory / `600` file, and public key matches program ID.
- [x] No program keypair remains under repository `target`; external file is outside Git.
- [x] Rust, Anchor config, generated and frontend IDL, frontend program ID, and program keypair agree.
- [x] Current artifact exists and hash matches the prior report.
- [x] Program account is currently unoccupied.
- [x] Read-only preflight passed, including the current rent estimate and balance margin.
- [x] Three local validator integration tests passed in an isolated worktree; original checkout remained unchanged by the tests.
- [x] Deployment script intends the dedicated deployer as upgrade authority; no deployment or revocation occurred.

## Before a separately authorized deployment

- [ ] Re-run the read-only preflight immediately before deployment and review its output.
- [ ] Independently verify the dedicated deployer and program keypair file paths and permissions.
- [ ] Confirm the intended artifact hash and program ID with the project owner.
- [ ] Obtain explicit authorization for the deployment task. The deployment script separately requires `VOUCHVAULT_DEPLOY_AUTHORIZED=YES`.
- [ ] After deployment, record the signature, slot/time, artifact hash, program ID, and upgrade authority; verify the deployed program state.
- [ ] Disclose upgradeability and the vault spending limitations in the demo.

**Readiness assessment:** environment and artifact preflight are ready for a separate, explicitly authorized Devnet deployment task. This report itself does not authorize or perform deployment.
