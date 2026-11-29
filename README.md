<div align="center">

# VouchVault — Verifiable Startup Distribution

**Fund growth. Verify campaigns. Prove where the money went.**

_VouchVault pairs programmable campaign escrows and milestone payouts with fixed-supply tokenomics verification on Solana giving startups and creators auditable proof of spend and delivery while keeping the existing Devnet tokenomics program intact and independently addressable_

<p>
  <a href="https://explorer.solana.com/address/3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet?cluster=devnet">
    <img src="https://img.shields.io/badge/Solana-Devnet-14F195?style=for-the-badge&logo=solana&logoColor=000000" alt="Solana Devnet" />
  </a>
  <a href="https://www.anchor-lang.com/">
    <img src="https://img.shields.io/badge/Anchor-1.2.2-512BD4?style=for-the-badge&logo=anchor&logoColor=white" alt="Anchor 1.2.2" />
  </a>
  <a href="https://www.typescriptlang.org/">
    <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 5.9" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-F7DF1E?style=for-the-badge&logoColor=black" alt="License: MIT" />
  </a>
</p>

[Live Demo](https://vouch-vault-beta.vercel.app/) • [Growth local route](http://localhost:3000/growth) • [Tokenomics program](https://explorer.solana.com/address/3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet?cluster=devnet) • [Quickstart](#9-quickstart--local-verification)

</div>

---

## VouchVault Growth — current implementation status

Growth is a separate startup-distribution product. Startups commit fixed campaign terms and a test budget; a selected creator proposes and submits evidence; a startup or configured resolver signs a permitted settlement. The Growth program controls campaign-specific escrow. The Tokenomics Verifier and its deployed program remain separate and unchanged.

**Growth is deployed and initialized on Devnet, but no campaign has been created.** A confirmed Devnet RPC check on 2026-11-29 found the Growth program executable, its GlobalConfig initialized and unpaused, and the configured vUSDC mint present. The program and test-token bootstrap are complete; campaign escrow has not yet been exercised on Devnet. The same RPC check found no Growth campaign accounts, so there is no campaign funding, payout, refund, or dispute transaction to report. The Growth UI checks deployment and configuration before enabling program operations.

| Growth item              | Current value/status                                                                                                                                                                                                         |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Growth Anchor program ID | `CBaXRnfCpbwwoUb6dKdvkM4BdCcr2tkFGzo3aMjmQCZU` — deployed and executable on Devnet; [view on Explorer](https://explorer.solana.com/address/CBaXRnfCpbwwoUb6dKdvkM4BdCcr2tkFGzo3aMjmQCZU?cluster=devnet) |
| GlobalConfig             | `97hARg47TDg9bUQAXNCndU2KcPxbxnsSPnYCLi3WrfpS` — initialized, version 1, unpaused; [initialization transaction](https://explorer.solana.com/tx/8TVEaUkNxEPN5tJURNtjdixnTNrjcgGt6xjW88eWGeyh6qUHMxNheHGoMjb3YyPnGYpbCX3p7PSMBENZJYcionm?cluster=devnet) |
| vUSDC mint address       | `7dJaRYQYfnP4RaxTgeMy6dnacCyUyfzcv5Xy3GBHGMGs` — standard SPL Token mint on Devnet |
| vUSDC setup              | Six decimals; fixed supply 100,000 (100,000,000,000 base units); mint and freeze authorities revoked |
| Allowed asset            | vUSDC test token only. It is not USDC, redeemable, or backed by USD; it has no real-world value. |
| Campaign state           | No Growth campaign accounts were found in the confirmed Devnet RPC check on 2026-11-29. No campaign funding, payout, refund, or dispute transaction is claimed. |
| Local verification       | `pnpm test:validator` deploys both programs to a disposable local validator and runs the token lifecycle plus Growth funding, payout/refund and negative authorization cases. These local tests do not demonstrate a Devnet campaign lifecycle. |
| Settlement policy        | Creator signature is required before exact-budget funding. The resolver may release or refund; seven days after dispute escalation without resolver action, anyone may execute the fixed 50/50 split, with any odd base unit returned to the startup. |
| Supabase metadata        | Five additive migrations are present. RLS is enabled and browser roles have no direct table privileges. Server wallet sessions and authenticated persistence routes are implemented; see the migration and route tests for covered cases. |
| Proposal and evidence    | Authenticated applications/proposals and startup selection reconciliation are implemented. Evidence uses bounded HTTPS retrieval with DNS/IP and redirect validation, stores provenance and content hashes, and can reconcile on-chain evidence submissions. |
| Campaign reports         | Authenticated reports snapshot chain state, transaction signatures, evidence references, and accounting totals. The chain remains authoritative for funds and settlement. |
| Evidence and AI          | Retrieval establishes reachability at a recorded time; it does not establish authorship or truth. Optional bounded Groq explanations are separate from deterministic evidence and human wallet decisions. |

vUSDC may appear only as **DEVNET TEST TOKEN**. It has no real-world value. This software is not ready for Mainnet or real-money campaigns and has not received an independent security audit. A Vercel Production deployment is listed for the project and protected by SSO. This README status update does not deploy the application or claim authenticated browser acceptance of the campaign lifecycle.

### Growth program and local demo setup

```bash
pnpm install
pnpm dev:devnet
# Open http://localhost:3000/growth
node scripts/test-local-validator.mjs
```

The separate Growth program is deployed to Devnet at `CBaXRnfCpbwwoUb6dKdvkM4BdCcr2tkFGzo3aMjmQCZU`; its GlobalConfig is initialized and the program has its own upgrade key. It does not use the Tokenomics program as an escrow authority. The Growth program keypair is stored outside the checkout; `target/deploy/vouchvault_growth-keypair.json` is an ignored symlink to that external file. Generated Growth IDL and TypeScript types are in `packages/web/src/generated/`.

The vUSDC setup script is repeatable and fixed-supply. The Devnet mint has six decimals, a fixed supply of 100,000, and no mint or freeze authority; it is a test asset and is not redeemable for dollars. The former authority key cannot mint more tokens. The setup script reads keypair **paths** only; never paste secret bytes into a command, environment example, report, or repository file. The manifest at [`audit/growth-implementation/09_DEVNET_DEPLOYMENT_MANIFEST.md`](audit/growth-implementation/09_DEVNET_DEPLOYMENT_MANIFEST.md) is local audit evidence and may not be included in a public checkout; use the linked Devnet Explorer records above for independently accessible deployment evidence.

```bash
export ANCHOR_WALLET=/absolute/path/outside/repository/growth-deployer.json
export VUSDC_MINT_KEYPAIR=/absolute/path/outside/repository/vusdc-mint.json
export VUSDC_AUTHORITY_KEYPAIR=/absolute/path/outside/repository/vusdc-authority.json
pnpm vusdc:devnet:verify
# `pnpm vusdc:devnet:create` creates the bounded supply only if the configured
# payer already has sufficient Devnet SOL and aggregate spending remains within 2.5 SOL.
```

The Growth Devnet bootstrap command initializes the GlobalConfig with a separate resolver and creates funded startup/creator test profiles from external keypair files. The generated test wallets remain in `/home/farmers-boy/.config/solana/`; their public addresses and profile PDAs are listed in the deployment manifest. The user will create and test campaign records through the authenticated application.

Growth server routes require `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (preferred) or the backward-compatible `SUPABASE_SERVICE_ROLE_KEY`, and `VOUCHVAULT_SESSION_SECRET` in server-only environments. Never expose privileged keys through `NEXT_PUBLIC_` variables. Next.js runs from `packages/web`, so local web secrets belong in `packages/web/.env.local`; the repository-root `.env.local` is not loaded by that app. Vercel production environment inspection on 2026-11-29 confirmed `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and `VOUCHVAULT_SESSION_SECRET` are configured. The application reads `SUPABASE_URL` only in a server-only module and does not use `NEXT_PUBLIC_SUPABASE_URL`.

For a local-validator transaction demo use `pnpm test:validator`; it exercises a complete local campaign lifecycle with generated test wallets and an ephemeral test mint. It does not create Devnet balances or prove Devnet deployment. Read deployed state with Solana CLI/RPC only after the manifest has real Devnet addresses and signatures.

---

## 1. The Problem & Why VouchVault Exists

Early-stage builders, student founders, and emerging-market startups face a structural trust deficit when bootstrapping community distribution:

1. **Opaque Token & Marketing Budgets:** Supporters cannot verify whether allocations or growth fees stay ring-fenced or quietly leak into insider wallets.
2. **Inflation & Rug Risk:** Unverified mint authorities, freeze authorities, and informal team lockups leave early communities exposed to sudden supply dilution or instant token dumps.
3. **Off-Chain Indexer Drift:** Many Web3 launchpads rely on centralized backends and mutable databases to display project metrics, creating a gap between UI claims and verifiable on-chain truth.

**VouchVault addresses this with on-chain evidence on Solana.** A project setup is a resumable sequence of wallet-approved transactions (`Created -> Funded -> Finalized`), not one atomic lifecycle transaction. Finalization permanently revokes the project's mint authority, supply is partitioned across four deterministic Program Derived Address (PDA) vaults, and founder-controlled distributions from the market, startup, and community buckets are capped by each declared allocation. The locked allocation backs beneficiary vesting escrow. The `50 bps` / `50-30-20` growth-treasury fee split remains checked integer math and a UI simulator; no fee collection, swap, or routing is implemented.

---

## 2. Core Value Proposition

| Dimension                     | Traditional Launch / Fundraising          | VouchVault Protocol                                                                                                                                     |
| :---------------------------- | :---------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Supply Integrity**          | Mint authority often retained by deployer | **Permanently revoked** on-chain at `Finalized` state                                                                                                   |
| **Allocation Custody**        | Held in founder EOAs or multisigs         | Partitioned across **4 deterministic PDA vaults**                                                                                                       |
| **Allocation Distribution**   | Informal treasury transfers               | Founder-authorized transfers from three buckets, capped cumulatively at each declared allocation; locked reserve is vesting-only                        |
| **Team & Insider Locks**      | Off-chain promises or revocable scripts   | **Immutable on-chain cliff + linear vesting PDAs**                                                                                                      |
| **Growth Treasury Economics** | Opaque off-chain fee math                 | **Checked `u128` / `bigint` basis-point split (`50 bps` / `50-30-20`)** with exact remainder conservation; calculation/simulator only, no fee execution |
| **Data Source of Truth**      | Centralized API / PostgreSQL cache        | **Zero-backend, RPC-reconciled** direct on-chain state                                                                                                  |

---

## 3. System Architecture (Chain-Authoritative, Optional Read-Only Auditor)

The existing builder remains wallet-to-RPC for transactions and client-side lifecycle workflows. The optional AI Auditor adds a read-only Next.js server route: Firecrawl v2 extracts public claims, Devnet RPC returns token/program account state, deterministic TypeScript rules assign findings, and Groq function calling explains evidence and can retrieve transaction status. The Auditor has no database persistence or Supabase client, wallet signing, token transfer, or program mutation. Project display names remain browser-local rather than canonical on-chain metadata.

```mermaid
flowchart TB
  subgraph ClientLayer["Client Layer (Next.js App Router + React + TypeScript)"]
    UI["Public Verification, Builder Lifecycle, Distribution and Vesting Dashboard"]
    SIM["Deterministic Fee and Growth Treasury Simulator"]
    WALLET["Solana Wallet Adapter (Phantom and Solflare)"]
  end

  subgraph AuditorLayer["Optional Server-Side Auditor (read-only)"]
    AUDITUI["AI Auditor UI"]
    ROUTE["Bounded API Route"]
    FIRECRAWL["Firecrawl v2 public claim extraction"]
    GROQ["Groq tool-calling explanation"]
    VERIFY["Deterministic comparison"]
  end

  subgraph SharedLayer["Shared Config and Generated Web IDL"]
    IDL["Generated Anchor IDL (vouchvault_token) and Strict Types"]
    CONFIG["@vouchvault/chain-config Cluster Guards and Explorer URLs"]
    MATH["Checked Basis-Point Engine (50 bps / 50-30-20 Split)"]
  end

  subgraph SolanaLayer["Solana Network (Authoritative On-Chain State)"]
    PROG["VouchVault Anchor Program (vouchvault_token)"]
    MINT["Fixed-Supply SPL Mint (Mint Authority Revoked on Finalize)"]
    V1["Vault 0: Market Inventory PDA"]
    V2["Vault 1: Startup Reserve PDA"]
    V3["Vault 2: Community Reserve PDA"]
    V4["Vault 3: Locked Reserve PDA"]
    VEST["VestingSchedule and Escrow PDAs"]
  end

  UI --> CONFIG
  UI --> IDL
  SIM --> MATH
  UI --> WALLET
  AUDITUI --> ROUTE
  ROUTE --> FIRECRAWL
  ROUTE --> GROQ
  ROUTE --> VERIFY
  ROUTE -->|"Read only"| SolanaLayer
  WALLET -->|"Wallet-Signed Transactions"| PROG
  SharedLayer -->|"Direct RPC Reads and Genesis Verification"| SolanaLayer
  PROG --> MINT
  PROG --> V1
  PROG --> V2
  PROG --> V3
  PROG --> V4
  PROG --> VEST
```

---

## 4. On-Chain State Machine & Vault Architecture

VouchVault uses the Original SPL Token Program (no Token-2022 extensions, `freeze_authority = None`) to maximize composability and eliminate hidden transfer hooks or freeze risks.

### Deterministic Lifecycle: `Created -> Funded -> Finalized`

```mermaid
stateDiagram-v2
  [*] --> Created: initialize_startup
  Created --> Created: create_allocation_vault x4
  Created --> Funded: fund_allocations
  Funded --> Finalized: finalize_startup and revoke mint authority
  Finalized --> Finalized: distribute_allocation from buckets 0-2
  Finalized --> Finalized: create_vesting_schedule, activate_vesting_schedule, and claim_vested
```

- **`Created` (`initialize_startup` + `create_allocation_vault`):** Initializes the `StartupConfig` PDA (`["startup", authority, startup_id]`) and `AllocationLedger` PDA (`["allocation", authority, startup_id]`), creates the SPL Mint (`["mint", authority, startup_id]`) with a canonical `MintAuthority` PDA (`["mint-authority", authority, startup_id]`) and `freeze_authority = None`, and initializes four distinct token-account vaults (`["vault", startup_config, bucket_index]` for `0..=3`). Checked integer arithmetic asserts `market_inventory + startup_reserve + community_reserve + locked_reserve == total_supply`.
- **`Funded` (`fund_allocations`):** Mints the exact configured base-unit allocation into each of the four PDA vaults and verifies `mint.supply == total_supply`. Built-in UI recovery steppers detect incomplete `Created` or `Funded` states and allow builders to resume safely without orphaned accounts or double-minting.
- **`Finalized` (`finalize_startup`):** Verifies all four vault balances and absence of freeze authority on-chain, permanently revokes mint authority (`SetAuthority::MintTokens -> None`), and records `finalized_at`. No additional tokens can ever be minted. The market, startup, and community vaults have a founder-authorized distribution instruction with a cumulative cap; the locked reserve can only fund vesting escrows.

### Four-Vault Supply Partition

| Vault PDA (`bucket_index`)     | On-Chain Enforcement                                                                                                                                                                                                                                                                                                                                                        |
| :----------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **0. Market Inventory Vault**  | Founder may distribute to any destination token account for this mint, capped cumulatively at the declared market allocation; the instruction emits recipient and transfer data.                                                                                                                                                                                            |
| **1. Startup Reserve Vault**   | Founder may distribute to any destination token account for this mint, capped cumulatively at the declared startup allocation; transfers are publicly inspectable.                                                                                                                                                                                                          |
| **2. Community Reserve Vault** | Founder may distribute to any destination token account for this mint, capped cumulatively at the declared community allocation; transfers are publicly inspectable.                                                                                                                                                                                                        |
| **3. Locked Reserve Vault**    | Backing reserve for immutable, capped vesting schedules (`create_vesting_schedule`, `activate_vesting_schedule`, `claim_vested`) using `VestingSchedule` (`["vesting", startup_config, schedule_id]`) and `Escrow` (`["vesting-escrow", startup_config, schedule_id]`) PDAs. Beneficiary claims execute atomically with idempotent Associated Token Account (ATA) creation. |

`distribute_allocation` requires the startup authority, a finalized project, the ledger-pinned source vaults, the configured mint, and a destination token account for that mint. It rejects the locked bucket and records cumulative outflow per distributable bucket in the allocation ledger. The founder selects recipients; the program does not enforce a recipient allowlist or community governance policy. The event and RPC activity reveal recipient and transfer details.

---

## 5. Deterministic Economic & Treasury Split Specification

All protocol fee and vesting math executes strictly in checked integer base units (`u64` / `u128` in Rust `vouchvault_token::treasury_math`, `bigint` in `@vouchvault/chain-config::calculateTreasuryFeeSplit`). Floating-point arithmetic is prohibited. Fees round down conservatively, and remainder conservation guarantees zero base-unit leakage.

> **Scope Note:** The `50 bps` / `50-30-20` fee split engine is a parity-tested deterministic math module in Rust (`treasury_math`) and TypeScript (`@vouchvault/chain-config`), wired to the **Treasury simulator** tab in the web UI. It is not an operating treasury: there is no on-chain fee collection, swap, or fee-routing instruction on Devnet.

### Fee & Allocation Formulas

For any non-negative gross quote notional amount $Q$ (in integer base units):

- **Total Protocol + LP Fee ($\text{50 bps} = 0.50\%$):**

  $$F = \left\lfloor \frac{Q \times 50}{10{,}000} \right\rfloor$$

- **Protocol Share ($\text{20 bps} = 0.20\%$):**

  $$P = \left\lfloor \frac{Q \times 20}{10{,}000} \right\rfloor$$

- **Liquidity Pool Retained Fee ($\text{30 bps} = 0.30\%$):**

  $$L = F - P$$

The protocol share $P$ is deterministically partitioned across three accounting buckets so that $T_{\text{growth}} + T_{\text{protocol}} + T_{\text{risk}} \equiv P$:

- **Builder Growth Treasury ($50\%$):**

  $$T_{\text{growth}} = \left\lfloor \frac{P \times 50}{100} \right\rfloor$$

- **Protocol Sustainability Reserve ($30\%$):**

  $$T_{\text{protocol}} = \left\lfloor \frac{P \times 30}{100} \right\rfloor$$

- **Risk & Operations Buffer ($20\%$ remainder):**

  $$T_{\text{risk}} = P - T_{\text{growth}} - T_{\text{protocol}}$$

### Worked Reference Vector (`1,000.000000 USDC`, 6 decimals)

| Metric                               | Formula                     | Exact Base Units | Human-Readable |
| :----------------------------------- | :-------------------------- | ---------------: | -------------: |
| **Gross Notional ($Q$)**             | Input                       |  `1,000,000,000` | `1,000.000000` |
| **Effective Net Notional ($Q - F$)** | `1,000,000,000 - 5,000,000` |    `995,000,000` |   `995.000000` |
| **Total Fee ($F$, 50 bps)**          | `floor(Q * 50 / 10_000)`    |      `5,000,000` |     `5.000000` |
| **LP Fee Retained ($L$, 30 bps)**    | `F - P`                     |      `3,000,000` |     `3.000000` |
| **Protocol Fee ($P$, 20 bps)**       | `floor(Q * 20 / 10_000)`    |      `2,000,000` |     `2.000000` |
| **↳ Builder Growth Treasury (50%)**  | `floor(P * 50 / 100)`       |      `1,000,000` |     `1.000000` |
| **↳ Protocol Reserve (30%)**         | `floor(P * 30 / 100)`       |        `600,000` |     `0.600000` |
| **↳ Risk & Ops Buffer (20%)**        | `P - 1,000,000 - 600,000`   |        `400,000` |     `0.400000` |

> **Transparency Guarantee:** Deterministic PDA custody and checked integer splits prove capital allocation rules by construction—they make no unbacked financial return promises or off-chain performance guarantees.

---

## 6. Security & Engineering Invariants

- **Zero Server Custody:** Private keys never touch a server or browser environment variable; every state transition is signed directly by the user's connected wallet (Phantom, Solflare).
- **No Freeze Authority / No Hidden Extensions:** Mints are created via `initialize_mint2` with `freeze_authority = None` using the original SPL Token Program (no Token-2022 extensions).
- **Permanent Supply Cap:** `finalize_startup` revokes mint authority on-chain and verifies exact vault balances before setting `LifecycleState::Finalized`.
- **Checked Arithmetic Everywhere:** All Rust instructions and math helpers use `checked_add`, `checked_sub`, `checked_mul`, and `checked_div` (`u128` intermediate precision) to prevent overflow or silent truncation.
- **Wallet-Switch State Isolation:** Switching wallets in the browser immediately clears pending transaction states, cached signer context, and simulation drafts to prevent cross-account signing errors.
- **Cluster Guardrails:** `@vouchvault/chain-config` validates genesis hashes and canonical RPC endpoints (`devnet` or loopback `localnet`) prior to constructing transactions.
- **Capped Allocation Transfers:** Founder-authorized market, startup, and community distributions are tied to canonical vaults and capped against cumulative declared allocations; the locked reserve has a separate vesting-only path.
- **Upgrade Authority Disclosure:** The program remains upgradeable under the dedicated Devnet deployer. This control is separate from the project mint authority and is disclosed below.
- **Audit Status:** No independent external security audit has been performed. Local validator and Devnet results are functional evidence, not a security certification.

---

## 7. Live Devnet Deployment & Verification

The program and reference lifecycle below are deployed and independently checked against Solana Devnet RPC.

| Parameter                        | Verified Value                                                                                                                                                                                                                                                                                        |
| :------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Network**                      | Solana Devnet (`https://api.devnet.solana.com`)                                                                                                                                                                                                                                                       |
| **Genesis Hash**                 | `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG`                                                                                                                                                                                                                                                        |
| **Program ID**                   | [`3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet`](https://explorer.solana.com/address/3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet?cluster=devnet)                                                                                                                                                     |
| **Deployment Signature**         | [`2SbjXHQEK29okyi5sDrdHR8qczsWHj61uzvW3UCz9RRvLZTLBiqYKhUCBcFJZKsoTFMQSTAJ9YAiDcG69upV5UxA`](https://explorer.solana.com/tx/2SbjXHQEK29okyi5sDrdHR8qczsWHj61uzvW3UCz9RRvLZTLBiqYKhUCBcFJZKsoTFMQSTAJ9YAiDcG69upV5UxA?cluster=devnet)                                                                  |
| **Deployment Time**              | 2026-11-28 17:03:42 UTC (20:03:42 EAT)                                                                                                                                                                                                                                                                |
| **Program Binary**               | 367,328 bytes · SHA-256 `8fba4bae7ac71d3db5c1ee20c02f1aa243d1e86f5c7e9ec28979d427043eda0e`                                                                                                                                                                                                            |
| **ProgramData**                  | [`9UjRcWF2r8EyHxCGoYwwxz9Lttb8ASB7q2mpPC8T9ER9`](https://explorer.solana.com/address/9UjRcWF2r8EyHxCGoYwwxz9Lttb8ASB7q2mpPC8T9ER9?cluster=devnet)                                                                                                                                                     |
| **Deployer / Upgrade Authority** | [`6QZmvsvqYLNqVmyck1YNPxpboVPAocEh2JR3zkzbA6v2`](https://explorer.solana.com/address/6QZmvsvqYLNqVmyck1YNPxpboVPAocEh2JR3zkzbA6v2?cluster=devnet), retained; the program remains upgradeable                                                                                                          |
| **Reference Project PDA**        | [`FD9pYMVGvddNJwUDHWscGWN9g5UWcoLcyf9gySRUVpA8`](https://explorer.solana.com/address/FD9pYMVGvddNJwUDHWscGWN9g5UWcoLcyf9gySRUVpA8?cluster=devnet)                                                                                                                                                     |
| **Demo Project Mint**            | [`Dwm8jCcQCTdewECYSm2uMZ831XZcDHFYKcoJinv7zCFV`](https://explorer.solana.com/address/Dwm8jCcQCTdewECYSm2uMZ831XZcDHFYKcoJinv7zCFV?cluster=devnet) · 6 decimals · supply 1,000,000 base units · mint/freeze authority `None`                                                                           |
| **Finalization TX**              | [`onSuKWPpM6jWnf8hxLoBYN1dfqxD8tYiM2QMqo3XrhmD91TicRWZi1HdAewgfg4MWXkzKWJDDLxoDtPRq6jnMVX`](https://explorer.solana.com/tx/onSuKWPpM6jWnf8hxLoBYN1dfqxD8tYiM2QMqo3XrhmD91TicRWZi1HdAewgfg4MWXkzKWJDDLxoDtPRq6jnMVX?cluster=devnet)                                                                    |
| **Distribution TX**              | [`1odch3KZ6qW1mgMCLU7MCNPKcrLukWRjwdctS9npAWNXaMKQ3GL3D14koNF9RY6aYmh5m1S5UujKfGH2E5FGSPE`](https://explorer.solana.com/tx/1odch3KZ6qW1mgMCLU7MCNPKcrLukWRjwdctS9npAWNXaMKQ3GL3D14koNF9RY6aYmh5m1S5UujKfGH2E5FGSPE?cluster=devnet)                                                                    |
| **Vesting Schedule / Escrow**    | [`2ABEmaAumVDSNNgLehXA79PtRxb7JnNnTSX84gJitnY6`](https://explorer.solana.com/address/2ABEmaAumVDSNNgLehXA79PtRxb7JnNnTSX84gJitnY6?cluster=devnet) / [`9rGeAuzp7mdUHNGv6VJcHmo5otZz91R8vKXZzkXZik8B`](https://explorer.solana.com/address/9rGeAuzp7mdUHNGv6VJcHmo5otZz91R8vKXZzkXZik8B?cluster=devnet) |
| **Beneficiary / Claim TX**       | `D3akzaMC8ygM1K6B8sKLxMHNkZehPUQyELpdPrEdQmy` / [`SrCRFKY3y4znBG5NUdrqJ7zPob3QzZieupEkT6FC5zeRLYT6Dikq2aWv7BpNCweLJmW3f4zNVHKC74ZM7qEY4eK`](https://explorer.solana.com/tx/SrCRFKY3y4znBG5NUdrqJ7zPob3QzZieupEkT6FC5zeRLYT6Dikq2aWv7BpNCweLJmW3f4zNVHKC74ZM7qEY4eK?cluster=devnet)                    |

_All deployment artifacts and transactions can be independently verified on [Solana Explorer (Devnet)](https://explorer.solana.com/?cluster=devnet). The demo claim transferred 300,700 base units; the escrow retains 299,300. The deployer started with 10 SOL and holds 8.10520808 SOL after deployment/demo (1.89479192 SOL spent, below the 3 SOL limit). No faucet request was made._

### Reference vault addresses and transaction evidence

Reference allocation amounts were 100,000 / 100,000 / 100,000 / 700,000 base units (market / startup / community / locked). Final vault balances are 75,000 / 100,000 / 100,000 / 100,000; 25,000 market units were distributed. The beneficiary token account holds 325,700 units, and the escrow holds 299,300, reconciling the total supply to 1,000,000.

| Operation                                            | Address or finalized transaction                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Market vault                                         | [`8BgGzg1J4RAzeuPf4FWZ17KPw8jAApNx9od43qLohUCc`](https://explorer.solana.com/address/8BgGzg1J4RAzeuPf4FWZ17KPw8jAApNx9od43qLohUCc?cluster=devnet)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Startup reserve vault                                | [`CAMP3msRJABp3RbeXMdroikqSwdjjf8SkiD86UtbfwUN`](https://explorer.solana.com/address/CAMP3msRJABp3RbeXMdroikqSwdjjf8SkiD86UtbfwUN?cluster=devnet)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Community reserve vault                              | [`53vEdbcye8ASmTEs1L38LeoLxfKTBLKeXzwXiJHmfFdq`](https://explorer.solana.com/address/53vEdbcye8ASmTEs1L38LeoLxfKTBLKeXzwXiJHmfFdq?cluster=devnet)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Locked reserve vault                                 | [`7QEp2bcUEjMs5TAfhwpdyP2JWW2ndp1BizCzfzeCPx1d`](https://explorer.solana.com/address/7QEp2bcUEjMs5TAfhwpdyP2JWW2ndp1BizCzfzeCPx1d?cluster=devnet)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Beneficiary token account                            | [`6ZUrNVjkop1sZ3ixE7fgyqWkrbiDD3rfsFtbkQSLgD64`](https://explorer.solana.com/address/6ZUrNVjkop1sZ3ixE7fgyqWkrbiDD3rfsFtbkQSLgD64?cluster=devnet)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Beneficiary fee funding                              | [`5aW5iaAbGjE8j8eTaKv7ADiiZDRAgR6P7VHvkHSJDduK9AhCWxgdrcra7xekxwZU6HDWkneCxRUv9jkCXW25cUCZ`](https://explorer.solana.com/tx/5aW5iaAbGjE8j8eTaKv7ADiiZDRAgR6P7VHvkHSJDduK9AhCWxgdrcra7xekxwZU6HDWkneCxRUv9jkCXW25cUCZ?cluster=devnet)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Startup initialization                               | [`4yRddU2absE8DVDZk9hp6cdFcSijLCvP4BPLGdYJvmBecWdF9niS53ydSHBMdAdNmMCcxuecLqS3WTR9H6A8gBF5`](https://explorer.solana.com/tx/4yRddU2absE8DVDZk9hp6cdFcSijLCvP4BPLGdYJvmBecWdF9niS53ydSHBMdAdNmMCcxuecLqS3WTR9H6A8gBF5?cluster=devnet)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Market / startup / community / locked vault creation | [`3guWZdKaqcDHjN86UhTgq9NMqES31pRdfWto7KB9KGaqg6fKTPjBoJYzdDah5pfMmeBTgFkEoiurbjSfukUQGGiw`](https://explorer.solana.com/tx/3guWZdKaqcDHjN86UhTgq9NMqES31pRdfWto7KB9KGaqg6fKTPjBoJYzdDah5pfMmeBTgFkEoiurbjSfukUQGGiw?cluster=devnet) · [`62qfCCNW82SdcFmHpeVVsTryF6EsVHamQwzWkPajx13KdvZBYezTZoietTTNLw6vs4K7MGoi46Znt5U4Dmcsyxoc`](https://explorer.solana.com/tx/62qfCCNW82SdcFmHpeVVsTryF6EsVHamQwzWkPajx13KdvZBYezTZoietTTNLw6vs4K7MGoi46Znt5U4Dmcsyxoc?cluster=devnet) · [`2JowckyUVvn3qE5kQVU7qwNxxvwDGEZECqtkdJysWJ6GiC8GsukGy9r89BEVbmaFUCymDTz2tAZ1Ru8SpNtjSdHx`](https://explorer.solana.com/tx/2JowckyUVvn3qE5kQVU7qwNxxvwDGEZECqtkdJysWJ6GiC8GsukGy9r89BEVbmaFUCymDTz2tAZ1Ru8SpNtjSdHx?cluster=devnet) · [`5Yhd1YVmifE3mdDxoxetUc1xP7PZnkFWVELd63ZyC69Tf5vFUh19mW2VcwxjnegfbeGSeWmgBHo4io6xYbMDwLRy`](https://explorer.solana.com/tx/5Yhd1YVmifE3mdDxoxetUc1xP7PZnkFWVELd63ZyC69Tf5vFUh19mW2VcwxjnegfbeGSeWmgBHo4io6xYbMDwLRy?cluster=devnet) |
| Allocation funding                                   | [`2DvFjA43uRq99De2pdsgYhk38kGHUnPY1hjaHBx8GvG8K6cSC88zPsmVL24BG99BXkQwKFZeERDTxbW4HC16HYYF`](https://explorer.solana.com/tx/2DvFjA43uRq99De2pdsgYhk38kGHUnPY1hjaHBx8GvG8K6cSC88zPsmVL24BG99BXkQwKFZeERDTxbW4HC16HYYF?cluster=devnet)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Finalization and mint authority revocation           | [`onSuKWPpM6jWnf8hxLoBYN1dfqxD8tYiM2QMqo3XrhmD91TicRWZi1HdAewgfg4MWXkzKWJDDLxoDtPRq6jnMVX`](https://explorer.solana.com/tx/onSuKWPpM6jWnf8hxLoBYN1dfqxD8tYiM2QMqo3XrhmD91TicRWZi1HdAewgfg4MWXkzKWJDDLxoDtPRq6jnMVX?cluster=devnet)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Beneficiary ATA creation                             | [`pqzYypDHkd9DYzyHN59RBQaWXgkgDASRBhBhfj8Y5rFDEMcxkiPsoApiFbWJUWm23BvDUtxTXPdVhZCDdWeMjxM`](https://explorer.solana.com/tx/pqzYypDHkd9DYzyHN59RBQaWXgkgDASRBhBhfj8Y5rFDEMcxkiPsoApiFbWJUWm23BvDUtxTXPdVhZCDdWeMjxM?cluster=devnet)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Market allocation distribution                       | [`1odch3KZ6qW1mgMCLU7MCNPKcrLukWRjwdctS9npAWNXaMKQ3GL3D14koNF9RY6aYmh5m1S5UujKfGH2E5FGSPE`](https://explorer.solana.com/tx/1odch3KZ6qW1mgMCLU7MCNPKcrLukWRjwdctS9npAWNXaMKQ3GL3D14koNF9RY6aYmh5m1S5UujKfGH2E5FGSPE?cluster=devnet)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Vesting schedule creation / activation               | [`33ncHNfG3ouZCkNGhfPidECGpKxQCkvmhJw8G9Lm253WGHHdGdJGShrNkNjmftsZ1NfsuQvyh1T6uAUnYr719jFs`](https://explorer.solana.com/tx/33ncHNfG3ouZCkNGhfPidECGpKxQCkvmhJw8G9Lm253WGHHdGdJGShrNkNjmftsZ1NfsuQvyh1T6uAUnYr719jFs?cluster=devnet) · [`2Ytbja7rAokC5uf4D9Bam955NJogf7hRtaUisqqHBbdnvUT2idy6EB1hHXVtNuMdvrorXYvk4bNS5qDuWCrQV5yW`](https://explorer.solana.com/tx/2Ytbja7rAokC5uf4D9Bam955NJogf7hRtaUisqqHBbdnvUT2idy6EB1hHXVtNuMdvrorXYvk4bNS5qDuWCrQV5yW?cluster=devnet)                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Beneficiary claim                                    | [`SrCRFKY3y4znBG5NUdrqJ7zPob3QzZieupEkT6FC5zeRLYT6Dikq2aWv7BpNCweLJmW3f4zNVHKC74ZM7qEY4eK`](https://explorer.solana.com/tx/SrCRFKY3y4znBG5NUdrqJ7zPob3QzZieupEkT6FC5zeRLYT6Dikq2aWv7BpNCweLJmW3f4zNVHKC74ZM7qEY4eK?cluster=devnet)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

The deployment, initialization, vault, funding, finalization, distribution, vesting, and claim transactions are finalized on Devnet. The exact account addresses and transaction signatures are listed above and in the verification script `scripts/verify-reference-demo.mjs`. No private key is stored in this repository. The program upgrade authority remains retained and is distinct from the reference mint authority, which is revoked. The project has not had an independent external security audit.

---

## 8. Repository Structure

```text
vouch-vault/
├── programs/
│   └── vouchvault-token/
│       ├── Cargo.toml           # Crate manifest (vouchvault-token / vouchvault_token)
│       └── src/lib.rs           # Anchor 1.2.2 program (lifecycle, capped allocation distribution, vesting, treasury_math)
├── packages/
│   ├── chain-config/
│   │   ├── package.json         # @vouchvault/chain-config
│   │   ├── src/index.ts         # Cluster guards, explorer URLs, checked integer fee math
│   │   └── test/index.test.ts   # Vitest suite (cluster guards + 1,000.000000 reference vector)
│   └── web/
│       ├── package.json         # @vouchvault/web (Next.js 16 App Router)
│       ├── next.config.ts       # Webpack & wallet-adapter configuration
│       ├── AGENTS.md            # Next.js repository guidance
│       └── src/
│           ├── app/             # Layout, global styles, main workspace view
│           ├── components/      # Overview, CreateStartupWizard, VestingManager, TreasurySimulator
│           ├── generated/       # Synced Anchor IDL & TS types (vouchvault_token)
│           └── lib/             # Chain client, config, lifecycle state, wallet guards, tests
├── scripts/
│   ├── check-web-idl.mjs        # Verifies packages/web/src/generated matches target/idl
│   ├── deploy-devnet.sh         # Guarded Devnet deployment script
│   ├── devnet-preflight.mjs     # Read-only Devnet toolchain, ELF, and authority preflight
│   ├── devnet-reference-demo.mjs # Reproducible Devnet startup/distribution/vesting demo
│   ├── verify-reference-demo.mjs # Independent read-only Devnet account/signature checks
│   ├── test-local-validator.mjs # Ephemeral solana-test-validator integration test runner
│   └── verify-env.mjs           # Pinned Node/pnpm/Rust/Anchor/Solana version verifier
├── tests/
│   └── token-lifecycle.ts       # Anchor integration tests against local validator
├── toolchain/
│   ├── Containerfile            # Reproducible Ubuntu 24.04 + Solana/Anchor build environment
│   └── run-verification.sh      # Full isolated verification script (Podman/Docker)
├── Anchor.toml                  # Anchor workspace & localnet program configuration
├── Cargo.toml                   # Rust workspace manifest
├── eslint.config.mjs            # Root ESLint 9 flat config
├── package.json                 # pnpm monorepo scripts (build, test, lint, typecheck, idl:sync)
├── .npmrc                       # pnpm workspace configuration
├── pnpm-workspace.yaml          # pnpm workspace definition
├── .nvmrc                       # Node.js major version pin
├── tsconfig.base.json           # Shared TypeScript strict compiler options
├── tsconfig.json                # Root test TypeScript project config
└── README.md
```

---

## 9. Quickstart & Local Verification

### AI Auditor configuration

The Auditor is optional and its secrets are server-only. Add `FIRECRAWL_API_KEY`, `GROQ_API_KEY`, and optionally `GROQ_MODEL` to `packages/web/.env.local` for local development or the Vercel Production environment. Do not prefix these values with `NEXT_PUBLIC_`. The root `.env.local` is not read by Next.js because the app root is `packages/web`. The local Firecrawl CLI login is separate from application credentials. Without both keys, the Auditor shows a setup error and existing on-chain product pages continue to work.

For reliability, configure an optional `NEXT_PUBLIC_VOUCHVAULT_RPC_URL` with an HTTPS Devnet endpoint. This URL is public in the browser bundle, so restrict it by origin and usage in the RPC provider dashboard; do not put a server-only secret in it. The app verifies the Devnet genesis hash before enabling wallet transactions. Without an override it uses the public Devnet endpoint, which can rate-limit bursts of directory and activity reads.

Vercel production configuration requires `NEXT_PUBLIC_VOUCHVAULT_CLUSTER=devnet`, `FIRECRAWL_API_KEY`, `GROQ_API_KEY`, and the server-only Growth variables `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (or legacy `SUPABASE_SERVICE_ROLE_KEY`), and `VOUCHVAULT_SESSION_SECRET`; `GROQ_MODEL` and `NEXT_PUBLIC_VOUCHVAULT_RPC_URL` are optional. See [AI Auditor architecture](docs/intelligence-architecture.md), [security notes](docs/security.md), and [Growth release evidence](audit/growth-implementation/11_FINAL_RELEASE_AND_VERIFICATION.md).

### Prerequisites

- **Node.js** `>= 24 < 25` (`v24.22.0` recommended, see `.nvmrc`) & **pnpm** `12.11.2`
- **Rust** `1.99.1`, **Solana CLI** `4.1.2`, and **Anchor CLI** `1.2.2` (for SBF builds, `idl:check`, and local validator tests; or use `./toolchain/run-verification.sh` with Podman/Docker)

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Run Full Verification Suite (Config, Math Parity, Web UI & Typecheck)

```bash
# Run shared chain-config, cluster guards, and deterministic integer math tests
pnpm --filter @vouchvault/chain-config test

# Run frontend component, IDL, PDA, and treasury math parity tests
pnpm --filter @vouchvault/web test

# Verify strict TypeScript compilation, linting, and production build
pnpm typecheck
pnpm lint
pnpm build

# Run Rust unit tests (vesting math + treasury_math parity tests)
cargo test --workspace --locked
cargo fmt --all -- --check
cargo clippy --workspace --all-targets --locked
```

### 3. Build Anchor Program, Sync IDL & Run Validator Integration Tests

Requires the Solana/Anchor toolchain (`anchor build` + `solana-test-validator`):

```bash
pnpm anchor:build
pnpm idl:sync
pnpm idl:check
pnpm test:validator
```

`pnpm test:validator` starts an isolated local validator and runs the Anchor lifecycle integration tests, including authorized allocation distribution, unauthorized signer, over-allocation rejection, locked-reserve rejection, and vesting claims. The equivalent `anchor test` command is also available, but Anchor CLI 1.2.2 requires Surfpool for its test runner; install Surfpool first if you prefer that runner.

### 4. Start the Web Application Locally

```bash
pnpm --filter @vouchvault/web dev
```

Open `http://localhost:3000` to inspect live Devnet projects without a wallet, run the optional AI Auditor (when server keys are configured), simulate growth treasury fee splits in the **Treasury simulator** tab, or connect Phantom/Solflare on Devnet to initialize a project, resume a lifecycle, distribute a capped amount from a market/startup/community vault, create and activate vesting, or claim vested tokens. Setup steps require separate wallet approvals; they are resumable, not one atomic transaction. The treasury fee simulator does not submit a swap or collect fees.

The deployed reference accounts can be independently checked with `node scripts/verify-reference-demo.mjs`. The Devnet deployment helper `scripts/devnet-reference-demo.mjs` uses external keypair paths; never copy private key contents into this repository. Both scripts verify the canonical Devnet genesis hash before any transaction-producing operation. Auditor tests cover exact unit normalization, contradictory/missing claims, ambiguous allocation concepts, source injection as untrusted text, signed follow-up context, read-only agent restrictions, and private URL rejection. The optional live Devnet evidence-reader check is `VOUCHVAULT_LIVE_AUDITOR_TEST=1 pnpm --filter @vouchvault/web exec vitest run src/lib/auditor/solana.live.test.ts`. Live Firecrawl/Groq calls require the server keys above.

Final recorded checks: 4 Rust unit tests, 35 shared package tests, 22 web tests, and 3 local-validator integration cases passed. TypeScript typecheck, lint, Rust formatting, Clippy, IDL consistency, and the Next.js production build passed. The repo-wide Prettier check still flags 20 files, mainly existing audit reports and generated files. No independent external security audit has been performed.

---

## License

This project is open-source and licensed under the [MIT License](./LICENSE).
